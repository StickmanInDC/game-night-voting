/**
 * Google Apps Script backend for the Calendar Voting app.
 *
 * IMPORTANT: This uses doGet() for BOTH health checks and vote submission.
 * Google Apps Script web apps have known issues with doPost():
 * - 302 redirects cause POST body to be lost
 * - CORS preflight failures
 * - 401/500 errors in various configurations
 * doGet() works reliably in all configurations.
 *
 * SETUP INSTRUCTIONS:
 * 1. Create a new Google Spreadsheet
 * 2. Go to Extensions > Apps Script
 * 3. Replace the default code with this file's contents
 * 4. Set the SPREADSHEET_ID variable below to your spreadsheet's ID
 *    (found in the spreadsheet URL: docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit)
 * 5. Click Deploy > New Deployment
 * 6. Select type: Web App
 * 7. Set "Execute as": Me
 * 8. Set "Who has access": Anyone
 * 9. Click Deploy and copy the web app URL
 * 10. Paste the URL into the app's configuration (js/api.js)
 *
 * See setup-guide.md for detailed instructions.
 */

// IMPORTANT: Replace with your actual spreadsheet ID
const SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID_HERE';

/**
 * Handle GET requests.
 * Routes based on the 'action' parameter:
 * - No action: returns health check status
 * - action=submitVote: processes a vote submission
 *
 * Supports JSONP via optional 'callback' parameter for cross-origin responses.
 */
function doGet(e) {
  try {
    const action = e.parameter.action;

    if (action === 'submitVote') {
      return handleSubmitVote(e);
    }

    // Default: health check
    return respond({ status: 'ok', message: 'Calendar Voting API is running.' }, e);
  } catch (err) {
    return respond({ success: false, error: 'Server error: ' + err.message }, e);
  }
}

/**
 * Handle vote submission from GET parameter.
 */
function handleSubmitVote(e) {
  try {
    // Get the payload from the URL parameter
    var rawData = e.parameter.payload;
    if (!rawData) {
      return respond({ success: false, error: 'No payload received.' }, e);
    }

    var data = JSON.parse(rawData);

    // Validate required fields
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
      return respond({ success: false, error: 'Name is required.' }, e);
    }
    if (data.name.length > 100) {
      return respond({ success: false, error: 'Name too long.' }, e);
    }
    if (!Array.isArray(data.placements) || data.placements.length === 0) {
      return respond({ success: false, error: 'No placements provided.' }, e);
    }
    if (data.placements.length > 10) {
      return respond({ success: false, error: 'Too many placements.' }, e);
    }

    // Validate each placement
    for (var i = 0; i < data.placements.length; i++) {
      var p = data.placements[i];
      if (typeof p.availability !== 'number' || typeof p.preference !== 'number') {
        return respond({ success: false, error: 'Invalid placement data.' }, e);
      }
      if (p.availability < 0 || p.availability > 100 || p.preference < 0 || p.preference > 100) {
        return respond({ success: false, error: 'Placement values out of range.' }, e);
      }
    }

    // Write to spreadsheet
    writeVoteToSheet(data);

    return respond({ success: true }, e);
  } catch (err) {
    return respond({ success: false, error: 'Server error: ' + err.message }, e);
  }
}

/**
 * Handle POST requests as a fallback.
 * Supports form-encoded data and raw JSON body.
 */
function doPost(e) {
  try {
    var rawData;
    if (e.parameter && e.parameter.payload) {
      rawData = e.parameter.payload;
    } else if (e.postData && e.postData.contents) {
      rawData = e.postData.contents;
    } else {
      return jsonResponse({ success: false, error: 'No data received.' });
    }
    var data = JSON.parse(rawData);

    // Validate required fields
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
      return jsonResponse({ success: false, error: 'Name is required.' });
    }
    if (data.name.length > 100) {
      return jsonResponse({ success: false, error: 'Name too long.' });
    }
    if (!Array.isArray(data.placements) || data.placements.length === 0) {
      return jsonResponse({ success: false, error: 'No placements provided.' });
    }
    if (data.placements.length > 10) {
      return jsonResponse({ success: false, error: 'Too many placements.' });
    }

    for (var i = 0; i < data.placements.length; i++) {
      var p = data.placements[i];
      if (typeof p.availability !== 'number' || typeof p.preference !== 'number') {
        return jsonResponse({ success: false, error: 'Invalid placement data.' });
      }
      if (p.availability < 0 || p.availability > 100 || p.preference < 0 || p.preference > 100) {
        return jsonResponse({ success: false, error: 'Placement values out of range.' });
      }
    }

    writeVoteToSheet(data);
    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ success: false, error: 'Server error: ' + err.message });
  }
}

/**
 * Return a response, optionally wrapped in JSONP callback.
 */
function respond(data, e) {
  var callback = e && e.parameter ? e.parameter.callback : null;

  if (callback) {
    // JSONP response: wraps JSON in a function call so <script> tags can read it
    var jsonStr = JSON.stringify(data);
    var output = callback + '(' + jsonStr + ');';
    return ContentService
      .createTextOutput(output)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  // Standard JSON response
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Return a plain JSON response (for doPost, which doesn't support JSONP).
 */
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Write a vote to the Raw Data sheet.
 */
function writeVoteToSheet(data) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // Get or create the Raw Data sheet
  var sheet = ss.getSheetByName('Raw Data');
  if (!sheet) {
    sheet = ss.insertSheet('Raw Data');
    // Write headers
    var headers = buildHeaders(data.placements);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  // Ensure we have enough columns for the headers
  var lastCol = sheet.getLastColumn();
  var existingHeaders = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var newHeaders = buildHeaders(data.placements);

  // Add any new day columns that don't exist yet
  for (var h = 0; h < newHeaders.length; h++) {
    if (existingHeaders.indexOf(newHeaders[h]) === -1) {
      var nextCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, nextCol).setValue(newHeaders[h]);
      existingHeaders.push(newHeaders[h]);
    }
  }

  // Build row matching existing header order
  var rowData = [];
  for (var r = 0; r < existingHeaders.length; r++) {
    rowData.push('');
  }
  rowData[existingHeaders.indexOf('Name')] = data.name;
  rowData[existingHeaders.indexOf('Email')] = data.email || '';
  rowData[existingHeaders.indexOf('Timestamp')] = data.timestamp || new Date().toISOString();

  for (var j = 0; j < data.placements.length; j++) {
    var p = data.placements[j];
    var availHeader = p.day + ' Availability';
    var prefHeader = p.day + ' Preference';
    var availIdx = existingHeaders.indexOf(availHeader);
    var prefIdx = existingHeaders.indexOf(prefHeader);
    if (availIdx >= 0) rowData[availIdx] = Math.round(p.availability * 10) / 10;
    if (prefIdx >= 0) rowData[prefIdx] = Math.round(p.preference * 10) / 10;
  }

  sheet.appendRow(rowData);

  // Update the analysis sheet
  updateAnalysisSheet(ss, sheet);
}

/**
 * Build headers array from placements.
 */
function buildHeaders(placements) {
  var headers = ['Name', 'Email', 'Timestamp'];
  for (var i = 0; i < placements.length; i++) {
    headers.push(placements[i].day + ' Availability');
    headers.push(placements[i].day + ' Preference');
  }
  return headers;
}

/**
 * Update or create the Analysis sheet with scoring and recommendations.
 */
function updateAnalysisSheet(ss, rawSheet) {
  var analysisSheet = ss.getSheetByName('Analysis');
  if (!analysisSheet) {
    analysisSheet = ss.insertSheet('Analysis');
  }

  analysisSheet.clear();

  var rawData = rawSheet.getDataRange().getValues();
  if (rawData.length < 2) return; // No data rows yet

  var headers = rawData[0];
  var dataRows = rawData.slice(1);

  // Find all day keys (columns ending in ' Availability')
  var dayKeys = [];
  for (var i = 0; i < headers.length; i++) {
    if (typeof headers[i] === 'string' && headers[i].indexOf(' Availability') !== -1) {
      dayKeys.push(headers[i].replace(' Availability', ''));
    }
  }

  if (dayKeys.length === 0) return;

  // Build analysis
  var analysisHeaders = [
    'Day', 'Avg Availability', 'Avg Preference',
    'Weighted Score', 'Min Availability', 'Any "Never" Votes',
    'Recommendation Rank', 'Notes'
  ];
  analysisSheet.getRange(1, 1, 1, analysisHeaders.length).setValues([analysisHeaders]);
  analysisSheet.getRange(1, 1, 1, analysisHeaders.length).setFontWeight('bold');

  var results = [];

  for (var d = 0; d < dayKeys.length; d++) {
    var dayKey = dayKeys[d];
    var availCol = headers.indexOf(dayKey + ' Availability');
    var prefCol = headers.indexOf(dayKey + ' Preference');

    if (availCol < 0 || prefCol < 0) continue;

    var totalAvail = 0, totalPref = 0, count = 0, minAvail = 100;
    var hasNeverVote = false;

    for (var row = 0; row < dataRows.length; row++) {
      var avail = parseFloat(dataRows[row][availCol]);
      var pref = parseFloat(dataRows[row][prefCol]);
      if (isNaN(avail) || isNaN(pref)) continue;

      totalAvail += avail;
      totalPref += pref;
      count++;
      minAvail = Math.min(minAvail, avail);
      if (avail < 20) hasNeverVote = true;
    }

    if (count === 0) continue;

    var avgAvail = totalAvail / count;
    var avgPref = totalPref / count;
    var weightedScore = (avgAvail * 0.7) + (avgPref * 0.3);

    results.push({
      dayKey: dayKey,
      avgAvail: Math.round(avgAvail * 10) / 10,
      avgPref: Math.round(avgPref * 10) / 10,
      weightedScore: Math.round(weightedScore * 10) / 10,
      minAvail: Math.round(minAvail * 10) / 10,
      hasNeverVote: hasNeverVote,
      count: count
    });
  }

  // Sort by weighted score descending, then by preference for tie-breaking
  results.sort(function(a, b) {
    if (Math.abs(a.weightedScore - b.weightedScore) < 0.5) {
      return b.avgPref - a.avgPref;
    }
    return b.weightedScore - a.weightedScore;
  });

  // Write results
  for (var ri = 0; ri < results.length; ri++) {
    var r = results[ri];
    var rank = ri + 1;
    var notes = '';

    if (rank === 1) {
      notes = 'RECOMMENDED';
    }
    if (r.hasNeverVote) {
      notes += (notes ? ' | ' : '') + 'Warning: Has player(s) with near-Never availability';
    }
    if (r.avgAvail >= 80) {
      notes += (notes ? ' | ' : '') + 'High overall availability';
    }

    var resultRow = [
      r.dayKey,
      r.avgAvail + '%',
      r.avgPref + '%',
      r.weightedScore,
      r.minAvail + '%',
      r.hasNeverVote ? 'YES' : 'No',
      rank,
      notes
    ];
    analysisSheet.getRange(ri + 2, 1, 1, resultRow.length).setValues([resultRow]);

    if (rank === 1) {
      analysisSheet.getRange(ri + 2, 1, 1, resultRow.length).setBackground('#e8f5e9');
    }
    if (r.hasNeverVote) {
      analysisSheet.getRange(ri + 2, 6, 1, 1).setBackground('#ffebee').setFontColor('#c62828');
    }
  }

  // Add summary
  var summaryRow = results.length + 3;
  analysisSheet.getRange(summaryRow, 1).setValue('Summary').setFontWeight('bold');
  analysisSheet.getRange(summaryRow + 1, 1).setValue('Total Voters:');
  analysisSheet.getRange(summaryRow + 1, 2).setValue(dataRows.length);
  analysisSheet.getRange(summaryRow + 2, 1).setValue('Best Date:');
  analysisSheet.getRange(summaryRow + 2, 2).setValue(results.length > 0 ? results[0].dayKey : 'N/A');
  analysisSheet.getRange(summaryRow + 3, 1).setValue('Scoring Formula:');
  analysisSheet.getRange(summaryRow + 3, 2).setValue('(Availability x 0.7) + (Preference x 0.3)');

  for (var c = 1; c <= analysisHeaders.length; c++) {
    analysisSheet.autoResizeColumn(c);
  }
}
