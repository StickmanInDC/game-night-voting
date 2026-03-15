/**
 * Validation utilities for the Calendar Voting app.
 * All functions are pure and side-effect free for easy testing.
 */
const Validation = (() => {
    'use strict';

    const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];
    const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const NAME_MIN_LENGTH = 1;
    const NAME_MAX_LENGTH = 100;
    const EMAIL_MAX_LENGTH = 254;
    const MAX_DAYS_PER_POLL = 10;
    const MIN_DAYS_PER_POLL = 2;

    // Standard email regex (RFC 5322 simplified)
    const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

    /**
     * Sanitize a string by trimming whitespace and removing control characters.
     */
    function sanitizeString(str) {
        if (typeof str !== 'string') return '';
        // Remove control characters (except newline/tab) and trim
        return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
    }

    /**
     * Validate a voter's name.
     * @returns {{ valid: boolean, error?: string, sanitized?: string }}
     */
    function validateName(name) {
        const sanitized = sanitizeString(name);
        if (sanitized.length < NAME_MIN_LENGTH) {
            return { valid: false, error: 'Name is required.' };
        }
        if (sanitized.length > NAME_MAX_LENGTH) {
            return { valid: false, error: `Name must be ${NAME_MAX_LENGTH} characters or fewer.` };
        }
        return { valid: true, sanitized };
    }

    /**
     * Validate an email address (optional field).
     * @returns {{ valid: boolean, error?: string, sanitized?: string }}
     */
    function validateEmail(email) {
        const sanitized = sanitizeString(email);
        if (sanitized.length === 0) {
            return { valid: true, sanitized: '' }; // Email is optional
        }
        if (sanitized.length > EMAIL_MAX_LENGTH) {
            return { valid: false, error: `Email must be ${EMAIL_MAX_LENGTH} characters or fewer.` };
        }
        if (!EMAIL_REGEX.test(sanitized)) {
            return { valid: false, error: 'Please enter a valid email address.' };
        }
        return { valid: true, sanitized };
    }

    /**
     * Validate a single day selection (ordinal + day of week).
     * @param {string} ordinal - e.g., "1st", "2nd"
     * @param {string} dayOfWeek - e.g., "Friday", "Saturday"
     * @returns {{ valid: boolean, error?: string }}
     */
    function validateDaySelection(ordinal, dayOfWeek) {
        if (!ORDINALS.includes(ordinal)) {
            return { valid: false, error: `Invalid ordinal: "${ordinal}". Must be one of: ${ORDINALS.join(', ')}` };
        }
        if (!DAYS_OF_WEEK.includes(dayOfWeek)) {
            return { valid: false, error: `Invalid day: "${dayOfWeek}". Must be a valid day of the week.` };
        }
        return { valid: true };
    }

    /**
     * Validate the full poll configuration (array of day selections).
     * @param {Array<{ordinal: string, dayOfWeek: string}>} days
     * @returns {{ valid: boolean, error?: string }}
     */
    function validatePollConfig(days) {
        if (!Array.isArray(days)) {
            return { valid: false, error: 'Poll configuration must be an array of day selections.' };
        }
        if (days.length < MIN_DAYS_PER_POLL) {
            return { valid: false, error: `Select at least ${MIN_DAYS_PER_POLL} days for the poll.` };
        }
        if (days.length > MAX_DAYS_PER_POLL) {
            return { valid: false, error: `Maximum ${MAX_DAYS_PER_POLL} days allowed per poll.` };
        }

        // Validate each day and check for duplicates
        const seen = new Set();
        for (let i = 0; i < days.length; i++) {
            const day = days[i];
            if (!day || typeof day !== 'object') {
                return { valid: false, error: `Day selection at position ${i + 1} is invalid.` };
            }
            const result = validateDaySelection(day.ordinal, day.dayOfWeek);
            if (!result.valid) {
                return { valid: false, error: `Day ${i + 1}: ${result.error}` };
            }
            const key = `${day.ordinal}-${day.dayOfWeek}`;
            if (seen.has(key)) {
                return { valid: false, error: `Duplicate day: ${day.ordinal} ${day.dayOfWeek}` };
            }
            seen.add(key);
        }
        return { valid: true };
    }

    /**
     * Validate a tile position (percentage 0-100).
     * @param {number} x - Preference percentage (0=least preferred, 100=most preferred)
     * @param {number} y - Availability percentage (0=always, 100=never)
     * @returns {{ valid: boolean, error?: string }}
     */
    function validateTilePosition(x, y) {
        if (typeof x !== 'number' || typeof y !== 'number') {
            return { valid: false, error: 'Tile position must be numeric.' };
        }
        if (!isFinite(x) || !isFinite(y)) {
            return { valid: false, error: 'Tile position must be a finite number.' };
        }
        if (x < 0 || x > 100 || y < 0 || y > 100) {
            return { valid: false, error: 'Tile position must be between 0 and 100.' };
        }
        return { valid: true };
    }

    /**
     * Validate all tile placements for a vote submission.
     * @param {Array<{dayKey: string, x: number, y: number}>} placements
     * @param {Array<{ordinal: string, dayOfWeek: string}>} expectedDays
     * @returns {{ valid: boolean, error?: string }}
     */
    function validateAllPlacements(placements, expectedDays) {
        if (!Array.isArray(placements)) {
            return { valid: false, error: 'Placements must be an array.' };
        }

        const expectedKeys = new Set(expectedDays.map(d => `${d.ordinal}-${d.dayOfWeek}`));

        if (placements.length !== expectedDays.length) {
            return { valid: false, error: `All ${expectedDays.length} day tiles must be placed on the field.` };
        }

        const placedKeys = new Set();
        for (const placement of placements) {
            if (!placement || typeof placement !== 'object') {
                return { valid: false, error: 'Invalid placement entry.' };
            }
            if (!expectedKeys.has(placement.dayKey)) {
                return { valid: false, error: `Unexpected day key: "${placement.dayKey}"` };
            }
            if (placedKeys.has(placement.dayKey)) {
                return { valid: false, error: `Duplicate placement for: "${placement.dayKey}"` };
            }
            const posResult = validateTilePosition(placement.x, placement.y);
            if (!posResult.valid) {
                return { valid: false, error: `${placement.dayKey}: ${posResult.error}` };
            }
            placedKeys.add(placement.dayKey);
        }

        // Check all expected days are placed
        for (const key of expectedKeys) {
            if (!placedKeys.has(key)) {
                return { valid: false, error: `Missing placement for: "${key}"` };
            }
        }

        return { valid: true };
    }

    /**
     * Encode a poll config to a URL-safe base64 string.
     */
    function encodePollConfig(days) {
        const json = JSON.stringify({ days });
        return btoa(unescape(encodeURIComponent(json)));
    }

    /**
     * Decode a poll config from a URL-safe base64 string.
     * @returns {{ valid: boolean, days?: Array, error?: string }}
     */
    function decodePollConfig(encoded) {
        try {
            if (typeof encoded !== 'string' || encoded.length === 0) {
                return { valid: false, error: 'No poll configuration provided.' };
            }
            const json = decodeURIComponent(escape(atob(encoded)));
            const parsed = JSON.parse(json);
            if (!parsed || !Array.isArray(parsed.days)) {
                return { valid: false, error: 'Invalid poll configuration format.' };
            }
            const configResult = validatePollConfig(parsed.days);
            if (!configResult.valid) {
                return { valid: false, error: configResult.error };
            }
            return { valid: true, days: parsed.days };
        } catch (e) {
            return { valid: false, error: 'Could not decode poll configuration. The link may be corrupted.' };
        }
    }

    /**
     * Calculate the Nth occurrence of a given day of the week in a month.
     * @param {number} year
     * @param {number} month - 0-indexed (0=January)
     * @param {number} dayOfWeekIndex - 0=Sunday, 6=Saturday
     * @param {number} n - 1-based occurrence (1=1st, 2=2nd, etc.)
     * @returns {Date|null} - The date, or null if it doesn't exist in the month
     */
    function getNthDayOfMonth(year, month, dayOfWeekIndex, n) {
        if (n < 1 || n > 5) return null;

        const firstDay = new Date(year, month, 1);
        const firstDayOfWeek = firstDay.getDay();

        // Calculate the first occurrence
        let firstOccurrence = 1 + ((dayOfWeekIndex - firstDayOfWeek + 7) % 7);
        // Calculate the Nth occurrence
        let targetDay = firstOccurrence + (n - 1) * 7;

        // Check if the date is still in the same month
        const result = new Date(year, month, targetDay);
        if (result.getMonth() !== month) {
            return null; // This occurrence doesn't exist (e.g., 5th Friday)
        }
        return result;
    }

    /**
     * Get the ordinal index (1-5) from ordinal string.
     */
    function ordinalToNumber(ordinal) {
        const index = ORDINALS.indexOf(ordinal);
        return index >= 0 ? index + 1 : null;
    }

    /**
     * Get the day-of-week index (0-6) from day name.
     */
    function dayOfWeekToIndex(dayName) {
        return DAYS_OF_WEEK.indexOf(dayName);
    }

    // Public API
    return {
        ORDINALS,
        DAYS_OF_WEEK,
        NAME_MIN_LENGTH,
        NAME_MAX_LENGTH,
        EMAIL_MAX_LENGTH,
        MAX_DAYS_PER_POLL,
        MIN_DAYS_PER_POLL,
        sanitizeString,
        validateName,
        validateEmail,
        validateDaySelection,
        validatePollConfig,
        validateTilePosition,
        validateAllPlacements,
        encodePollConfig,
        decodePollConfig,
        getNthDayOfMonth,
        ordinalToNumber,
        dayOfWeekToIndex
    };
})();

// Export for testing in Node.js environments
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Validation;
}
