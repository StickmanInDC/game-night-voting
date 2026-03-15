/**
 * Poll Creator logic for the Calendar Voting app.
 * Manages adding/removing days and generating the shareable vote link.
 */
const Creator = (() => {
    'use strict';

    let selectedDays = [];

    // DOM references (initialized on DOMContentLoaded)
    let ordinalSelect, daySelect, addDayBtn, dayList, dayCountText;
    let addDayError, previewSection, datePreview, previewNote;
    let linkSection, generatedLinkInput, copyLinkBtn, copyFeedback;

    function init() {
        ordinalSelect = document.getElementById('ordinal-select');
        daySelect = document.getElementById('day-select');
        addDayBtn = document.getElementById('add-day-btn');
        dayList = document.getElementById('day-list');
        dayCountText = document.getElementById('day-count');
        addDayError = document.getElementById('add-day-error');
        previewSection = document.getElementById('preview-section');
        datePreview = document.getElementById('date-preview');
        previewNote = document.getElementById('preview-note');
        linkSection = document.getElementById('link-section');
        generatedLinkInput = document.getElementById('generated-link');
        copyLinkBtn = document.getElementById('copy-link-btn');
        copyFeedback = document.getElementById('copy-feedback');

        addDayBtn.addEventListener('click', handleAddDay);
        copyLinkBtn.addEventListener('click', handleCopyLink);

        // Allow Enter key to add a day
        daySelect.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleAddDay();
        });
        ordinalSelect.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleAddDay();
        });

        updateUI();
    }

    function showError(msg) {
        addDayError.textContent = msg;
        addDayError.style.display = 'block';
    }

    function clearError() {
        addDayError.style.display = 'none';
    }

    function handleAddDay() {
        clearError();

        const ordinal = ordinalSelect.value;
        const dayOfWeek = daySelect.value;

        if (!ordinal || !dayOfWeek) {
            showError('Please select both an occurrence and a day of the week.');
            return;
        }

        const result = Validation.validateDaySelection(ordinal, dayOfWeek);
        if (!result.valid) {
            showError(result.error);
            return;
        }

        // Check for duplicates
        const exists = selectedDays.some(d => d.ordinal === ordinal && d.dayOfWeek === dayOfWeek);
        if (exists) {
            showError(`${ordinal} ${dayOfWeek} is already in the poll.`);
            return;
        }

        // Check max limit
        if (selectedDays.length >= Validation.MAX_DAYS_PER_POLL) {
            showError(`Maximum ${Validation.MAX_DAYS_PER_POLL} days allowed per poll.`);
            return;
        }

        selectedDays.push({ ordinal, dayOfWeek });

        // Reset selects
        ordinalSelect.value = '';
        daySelect.value = '';
        ordinalSelect.focus();

        updateUI();
    }

    function handleRemoveDay(index) {
        if (index < 0 || index >= selectedDays.length) return;
        selectedDays.splice(index, 1);
        updateUI();
    }

    function handleCopyLink() {
        generatedLinkInput.select();
        navigator.clipboard.writeText(generatedLinkInput.value).then(() => {
            copyFeedback.style.display = 'block';
            setTimeout(() => {
                copyFeedback.style.display = 'none';
            }, 2000);
        }).catch(() => {
            // Fallback for older browsers
            document.execCommand('copy');
            copyFeedback.style.display = 'block';
            setTimeout(() => {
                copyFeedback.style.display = 'none';
            }, 2000);
        });
    }

    function updateUI() {
        renderDayList();
        updateDayCount();
        updatePreview();
        updateLink();
    }

    function renderDayList() {
        dayList.innerHTML = '';
        selectedDays.forEach((day, index) => {
            const li = document.createElement('li');
            li.className = 'day-list-item';
            li.innerHTML = `
                <span class="day-label">${day.ordinal} ${day.dayOfWeek}</span>
                <button class="remove-btn" title="Remove" data-index="${index}">&times;</button>
            `;
            li.querySelector('.remove-btn').addEventListener('click', () => handleRemoveDay(index));
            dayList.appendChild(li);
        });
    }

    function updateDayCount() {
        const count = selectedDays.length;
        if (count === 0) {
            dayCountText.textContent = 'No days added yet. Add at least 2 days.';
        } else if (count === 1) {
            dayCountText.textContent = '1 day added. Add at least 1 more.';
        } else {
            dayCountText.textContent = `${count} day${count > 1 ? 's' : ''} added.`;
        }
    }

    function updatePreview() {
        if (selectedDays.length === 0) {
            previewSection.style.display = 'none';
            return;
        }

        previewSection.style.display = '';
        datePreview.innerHTML = '';

        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const monthName = now.toLocaleString('default', { month: 'long' });
        let missingCount = 0;

        selectedDays.forEach(day => {
            const n = Validation.ordinalToNumber(day.ordinal);
            const dowIndex = Validation.dayOfWeekToIndex(day.dayOfWeek);
            const date = Validation.getNthDayOfMonth(year, month, dowIndex, n);

            const chip = document.createElement('span');
            chip.className = 'date-preview-chip';

            if (date) {
                chip.textContent = `${day.ordinal} ${day.dayOfWeek} (${monthName} ${date.getDate()})`;
            } else {
                chip.textContent = `${day.ordinal} ${day.dayOfWeek} (N/A this month)`;
                chip.style.background = 'var(--text-light)';
                missingCount++;
            }
            datePreview.appendChild(chip);
        });

        if (missingCount > 0) {
            previewNote.textContent = `Note: ${missingCount} date(s) don't exist this month (e.g., 5th occurrence). They will still appear in the poll for months where they apply.`;
        } else {
            previewNote.textContent = `Showing dates for ${monthName} ${year}.`;
        }
    }

    function updateLink() {
        if (selectedDays.length < Validation.MIN_DAYS_PER_POLL) {
            linkSection.style.display = 'none';
            return;
        }

        const configResult = Validation.validatePollConfig(selectedDays);
        if (!configResult.valid) {
            linkSection.style.display = 'none';
            return;
        }

        linkSection.style.display = '';

        const encoded = Validation.encodePollConfig(selectedDays);
        // Build the vote.html URL relative to the current page
        const baseUrl = window.location.href.replace(/[^/]*$/, '');
        const voteUrl = `${baseUrl}vote.html#poll=${encoded}`;

        generatedLinkInput.value = voteUrl;
    }

    // Public API (for testing)
    return {
        init,
        getSelectedDays: () => [...selectedDays],
        _setSelectedDays: (days) => { selectedDays = days; }, // For testing only
        _handleAddDay: () => handleAddDay(),
        _handleRemoveDay: (i) => handleRemoveDay(i)
    };
})();

document.addEventListener('DOMContentLoaded', Creator.init);
