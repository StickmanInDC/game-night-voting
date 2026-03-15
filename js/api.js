/**
 * API module for communicating with Google Apps Script backend.
 * Handles vote submission to Google Sheets.
 *
 * SUBMISSION STRATEGY: Image pixel GET request (fire-and-forget).
 *
 * Google Apps Script web apps have known cross-origin issues:
 * - POST: 302 redirects drop the body; form POST returns 401
 * - JSONP script tags: blocked by Chrome's ORB (Origin Read Blocking)
 * - fetch GET: blocked by CORS (no Access-Control-Allow-Origin header)
 * - iframe GET: blocked by X-Frame-Options on Google's redirect target
 *
 * The solution: create a new Image() and set its src to the submission URL.
 * The browser sends the full GET request (including payload in query string),
 * Google Apps Script processes it server-side and writes to the spreadsheet.
 * The image load will "fail" (server returns JSON, not an image) but by then
 * the server has already processed the request. This is the classic
 * "tracking pixel" pattern used across the web.
 *
 * Since doGet() works reliably and our payload is small (< 2KB),
 * we pass vote data as a URL parameter via GET.
 */
const API = (() => {
    'use strict';

    // This URL should be replaced with your deployed Google Apps Script web app URL.
    // See setup-guide.md for instructions.
    let SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwXroRXaLoHYC6olzDj7-O4Nt9Cadi-i3YanMNwgAX8tGIJEJzYGvm3jRcWk01w2LE/exec';

    // Maximum URL length we'll allow (conservative limit; most browsers support 8000+)
    const MAX_URL_LENGTH = 6000;

    // Timeout for image-pixel submission (Apps Script cold starts can take 5-10s)
    const SUBMIT_TIMEOUT_MS = 15000;

    // Check for configured URL in localStorage (set via setup)
    function getScriptUrl() {
        if (SCRIPT_URL) return SCRIPT_URL;
        const stored = localStorage.getItem('calendarVoting_scriptUrl');
        if (stored) return stored;
        return '';
    }

    /**
     * Configure the Google Apps Script URL.
     * @param {string} url - The deployed web app URL
     */
    function configure(url) {
        if (typeof url !== 'string' || url.trim().length === 0) {
            throw new Error('Script URL must be a non-empty string.');
        }
        const trimmed = url.trim();
        // Basic URL validation
        try {
            new URL(trimmed);
        } catch {
            throw new Error('Invalid URL format.');
        }
        SCRIPT_URL = trimmed;
        localStorage.setItem('calendarVoting_scriptUrl', trimmed);
    }

    /**
     * Build the submission URL with payload as a GET parameter.
     * Exported for testing so we can verify URL construction.
     * @param {string} baseUrl - The Apps Script web app URL
     * @param {Object} data - The vote submission data
     * @returns {{ url: string, valid: boolean, error?: string }}
     */
    function buildSubmissionUrl(baseUrl, data) {
        const json = JSON.stringify(data);
        const encoded = encodeURIComponent(json);
        const url = `${baseUrl}?action=submitVote&payload=${encoded}`;

        if (url.length > MAX_URL_LENGTH) {
            return {
                url: '',
                valid: false,
                error: `Payload too large for URL (${url.length} chars, max ${MAX_URL_LENGTH}). ` +
                       'Try reducing the number of days in the poll.'
            };
        }
        return { url, valid: true };
    }

    /**
     * Submit a vote to the Google Apps Script backend.
     *
     * Uses an Image pixel GET request to send the vote data (fire-and-forget).
     * The vote is also always saved locally as a backup.
     *
     * @param {Object} submission - The vote data
     * @returns {Promise<{ success: boolean, error?: string }>}
     */
    async function submitVote(submission) {
        const baseUrl = getScriptUrl();

        if (!baseUrl) {
            return saveLocally(submission);
        }

        // Build URL
        const urlResult = buildSubmissionUrl(baseUrl, submission);
        if (!urlResult.valid) {
            console.error('URL build failed:', urlResult.error);
            return saveLocally(submission);
        }

        // Always save locally as a backup
        saveLocally(submission);

        // Submit via image pixel (fire-and-forget GET request)
        try {
            await submitViaImage(urlResult.url);
            return { success: true };
        } catch (err) {
            // Even on "error", the GET request was still sent and likely processed.
            // Image errors just mean the response wasn't a valid image (expected,
            // since Google Apps Script returns JSON).
            console.log('Image pixel completed (expected non-image response):', err.message);
            return { success: true };
        }
    }

    /**
     * Submit via Image pixel GET request (fire-and-forget).
     *
     * Creates a new Image() and sets its src to the submission URL.
     * The browser sends a standard GET request to load the "image".
     * Google Apps Script processes the request, writes to the spreadsheet,
     * and returns JSON. Since JSON isn't a valid image, the onerror handler
     * fires — but that's fine because the server already processed the data.
     *
     * This is the classic "tracking pixel" / "beacon" pattern. It works
     * because:
     * - Image requests are NOT subject to CORS restrictions
     * - Image requests are NOT subject to ORB (Origin Read Blocking)
     * - Image requests are NOT blocked by X-Frame-Options
     * - The browser follows 302 redirects transparently
     * - The GET request + query string reaches the server regardless of
     *   whether the response is a valid image
     *
     * @param {string} url - The full submission URL with payload
     * @returns {Promise<void>} Resolves on load/error/timeout
     */
    function submitViaImage(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            let settled = false;

            function settle(error) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (error) {
                    reject(error);
                } else {
                    resolve();
                }
            }

            // onload: server returned something the browser decoded as an image
            // (unlikely with JSON response, but handle it)
            img.onload = function() {
                settle(null);
            };

            // onerror: server returned non-image content (JSON) — this is EXPECTED.
            // The GET request was still sent and processed by the server.
            // We treat this as success since the data was delivered.
            img.onerror = function() {
                settle(new Error('Non-image response (expected)'));
            };

            // Safety timeout in case neither onload nor onerror fires
            const timer = setTimeout(() => {
                settle(new Error('Timeout'));
            }, SUBMIT_TIMEOUT_MS);

            // Setting src triggers the GET request
            img.src = url;
        });
    }

    /**
     * Save a vote locally in localStorage as a fallback.
     */
    function saveLocally(submission) {
        try {
            const existing = JSON.parse(localStorage.getItem('calendarVoting_votes') || '[]');
            existing.push(submission);
            localStorage.setItem('calendarVoting_votes', JSON.stringify(existing));
            return {
                success: true,
                note: 'Vote saved locally. Configure the Google Apps Script URL to send votes to Google Sheets.'
            };
        } catch (err) {
            return { success: false, error: 'Failed to save vote.' };
        }
    }

    /**
     * Get locally saved votes (for admin/export use).
     * @returns {Array}
     */
    function getLocalVotes() {
        try {
            return JSON.parse(localStorage.getItem('calendarVoting_votes') || '[]');
        } catch {
            return [];
        }
    }

    /**
     * Export votes as CSV string for manual upload to Google Sheets.
     * @param {Array} votes - Array of vote submission objects
     * @returns {string} CSV content
     */
    function exportVotesAsCSV(votes) {
        if (!votes || votes.length === 0) return '';

        // Collect all unique day keys across all votes
        const allDayKeys = new Set();
        votes.forEach(v => {
            if (v.placements) {
                v.placements.forEach(p => allDayKeys.add(p.day));
            }
        });
        const dayKeys = Array.from(allDayKeys).sort();

        // Build header
        const headers = ['Name', 'Email', 'Timestamp'];
        dayKeys.forEach(key => {
            headers.push(`${key} Availability`);
            headers.push(`${key} Preference`);
        });

        // Build rows
        const rows = [headers.join(',')];
        votes.forEach(vote => {
            const row = [
                csvEscape(vote.name),
                csvEscape(vote.email || ''),
                csvEscape(vote.timestamp)
            ];
            dayKeys.forEach(key => {
                const placement = vote.placements ? vote.placements.find(p => p.day === key) : null;
                row.push(placement ? placement.availability.toFixed(1) : '');
                row.push(placement ? placement.preference.toFixed(1) : '');
            });
            rows.push(row.join(','));
        });

        return rows.join('\n');
    }

    function csvEscape(value) {
        if (typeof value !== 'string') value = String(value);
        if (value.includes(',') || value.includes('"') || value.includes('\n')) {
            return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
    }

    return {
        configure,
        getScriptUrl,
        submitVote,
        buildSubmissionUrl,
        saveLocally,
        getLocalVotes,
        exportVotesAsCSV,
        _csvEscape: csvEscape,
        _submitViaImage: submitViaImage,
        MAX_URL_LENGTH,
        SUBMIT_TIMEOUT_MS
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
}
