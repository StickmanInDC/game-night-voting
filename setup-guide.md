# Calendar Voting App - Setup Guide

## Overview

This app lets you create polls for game night scheduling. Players drag day tiles on a 2D field to indicate their availability and preference for each date option.

## Quick Start (Local Only)

1. Open `create.html` in your browser to create a poll
2. Select which recurring days of the month to include (e.g., "1st Friday", "3rd Saturday")
3. Copy the generated link and share it with your players
4. Players open the link, drag tiles onto the voting field, and submit

Without Google Sheets integration, votes are saved to the browser's localStorage. You can export them as CSV from the browser console:

```javascript
console.log(API.exportVotesAsCSV(API.getLocalVotes()));
```

## Google Sheets Integration Setup

### Step 1: Create a Google Spreadsheet

1. Go to [Google Sheets](https://sheets.google.com) and create a new spreadsheet
2. Name it something like "Game Night Voting Results"
3. Copy the **Spreadsheet ID** from the URL:
   ```
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_HERE/edit
   ```
   The ID is the long string between `/d/` and `/edit`

### Step 2: Set Up Google Apps Script

1. In your spreadsheet, go to **Extensions > Apps Script**
2. Delete any existing code in the editor
3. Copy the entire contents of `google-apps-script/Code.gs` and paste it into the editor
4. Near the top of the code, replace `YOUR_SPREADSHEET_ID_HERE` with your actual spreadsheet ID:
   ```javascript
   const SPREADSHEET_ID = 'your-actual-spreadsheet-id';
   ```
5. Click **Save** (Ctrl+S)

### Step 3: Deploy as Web App

1. Click **Deploy > New deployment**
2. Click the gear icon next to "Select type" and choose **Web app**
3. Set the following:
   - **Description**: "Calendar Voting Backend"
   - **Execute as**: Me (your Google account)
   - **Who has access**: Anyone
4. Click **Deploy**
5. You'll be asked to authorize the script - click **Authorize access** and follow the prompts
6. Copy the **Web app URL** (it looks like `https://script.google.com/macros/s/.../exec`)

### Step 4: Configure the App

**Recommended:** Edit `js/api.js` and set the `SCRIPT_URL` variable near the top of the file:
```javascript
let SCRIPT_URL = 'https://script.google.com/macros/s/your-script-id/exec';
```
Replace the value with the web app URL you copied in Step 3. This is the simplest approach and ensures all voters automatically use the correct URL.

**Alternative (per-browser):** Open `vote.html` in your browser, press F12 to open the developer console, go to the Console tab, and run:
```javascript
API.configure('YOUR_WEB_APP_URL_HERE');
```
This saves the URL in that browser's localStorage. Note: each voter would need to do this on their own browser, so editing `api.js` directly is usually easier.

### Step 5: Test It

1. Open `create.html` and create a test poll with 2-3 days
2. Open the generated vote link
3. Place all tiles and submit a test vote
4. Check your Google Spreadsheet - you should see:
   - **Raw Data** sheet with the vote
   - **Analysis** sheet with scoring and recommendations

## Understanding the Analysis

### Scoring Formula

Each day is scored using: `(Average Availability x 0.7) + (Average Preference x 0.3)`

- **Availability** is weighted more heavily (70%) because a date nobody can attend is useless regardless of preference
- **Preference** is used for differentiation (30%) when availability is similar

### Analysis Sheet Columns

| Column | Description |
|--------|-------------|
| Day | The day option (e.g., "1st-Friday") |
| Avg Availability | Average availability across all voters (0-100%) |
| Avg Preference | Average preference across all voters (0-100%) |
| Weighted Score | Combined score using the formula above |
| Min Availability | Lowest availability any single voter gave |
| Any "Never" Votes | Whether any voter marked availability below 20% |
| Recommendation Rank | 1 = best option |
| Notes | Highlights and warnings |

### Interpreting Results

- The day ranked #1 is the recommended date
- Days flagged with "Never" votes may exclude a player even if the overall score is high
- Consider choosing a date where no player has near-Never availability, even if it's not ranked #1

## Hosting Options

### Option A: File System (Simplest)
Just open `create.html` directly from your file system. Share the generated link with players.

> **Note**: The generated links will include `file:///` paths and only work if all players have access to the same file location (e.g., a shared network drive).

### Option B: Simple HTTP Server
Run a local HTTP server in the project directory:

```bash
# Python 3
python -m http.server 8080

# Node.js (if npx is available)
npx serve .
```

Then access the app at `http://localhost:8080/create.html`

### Option C: Static Hosting
Deploy the files to any static hosting service (GitHub Pages, Netlify, Vercel, etc.). No server-side processing is needed since the backend is Google Apps Script.

## Running Tests

Open `tests/test-runner.html` in your browser to run the full test suite. All tests should pass with green indicators.

## Troubleshooting

### Votes aren't appearing in Google Sheets
1. Verify the Google Apps Script is deployed and the URL is correct
2. Check the browser console for errors
3. Test the script URL by visiting it directly in your browser (should show a JSON response)
4. Make sure the spreadsheet ID in Code.gs is correct

### "5th" day option shows "N/A this month"
This is normal - not every month has a 5th occurrence of every day. The option will work for months that do have 5 occurrences.

### Tiles won't drag on mobile
Make sure you're using a touch-drag gesture (press and drag). The app supports both mouse and touch input.
