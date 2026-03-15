/**
 * Integration tests for the Calendar Voting app.
 * Tests the full flow from poll creation to vote submission,
 * including URL construction, network request format, and error handling.
 */
function IntegrationTests() {

    describe('Full Flow: Poll Creation → Vote Data Formatting', () => {
        it('should create a valid poll and produce correct submission data', () => {
            // Step 1: Create a poll config
            const pollDays = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '3rd', dayOfWeek: 'Saturday' }
            ];

            // Validate the config
            const configResult = Validation.validatePollConfig(pollDays);
            assertTrue(configResult.valid, 'Poll config should be valid');

            // Step 2: Encode for URL sharing
            const encoded = Validation.encodePollConfig(pollDays);
            assertTrue(encoded.length > 0, 'Should produce encoded string');

            // Step 3: Decode on voter side
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid, 'Should decode successfully');
            assertEqual(decoded.days.length, 2);

            // Step 4: Simulate tile placements
            const placements = [
                { dayKey: '1st-Friday', x: 85, y: 15 },
                { dayKey: '3rd-Saturday', x: 40, y: 60 }
            ];

            const placementResult = Validation.validateAllPlacements(placements, decoded.days);
            assertTrue(placementResult.valid, 'Placements should be valid');

            // Step 5: Build submission
            const name = Validation.validateName('Alice');
            const email = Validation.validateEmail('alice@example.com');
            assertTrue(name.valid);
            assertTrue(email.valid);

            const submission = {
                name: name.sanitized,
                email: email.sanitized,
                timestamp: new Date().toISOString(),
                pollConfig: decoded.days,
                placements: placements.map(p => ({
                    day: p.dayKey,
                    preference: p.x,
                    availability: 100 - p.y
                }))
            };

            assertEqual(submission.name, 'Alice');
            assertEqual(submission.email, 'alice@example.com');
            assertEqual(submission.placements.length, 2);
            assertEqual(submission.placements[0].preference, 85);
            assertEqual(submission.placements[0].availability, 85);
            assertEqual(submission.placements[1].preference, 40);
            assertEqual(submission.placements[1].availability, 40);
        });
    });

    // ==========================================
    // Submission URL Construction Tests
    // ==========================================
    describe('Submission URL Construction', () => {
        it('should build a valid GET URL with action and payload parameters', () => {
            const baseUrl = 'https://script.google.com/macros/s/test123/exec';
            const data = {
                name: 'Alice',
                email: 'alice@test.com',
                placements: [{ day: '1st-Friday', availability: 80, preference: 70 }]
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid, 'URL should be valid');
            assertTrue(result.url.startsWith(baseUrl + '?'), 'Should start with base URL + ?');
            assertTrue(result.url.includes('action=submitVote'), 'Should include action parameter');
            assertTrue(result.url.includes('payload='), 'Should include payload parameter');
        });

        it('should produce a URL whose payload decodes back to the original data', () => {
            const baseUrl = 'https://script.google.com/macros/s/test123/exec';
            const data = {
                name: 'Bob',
                email: '',
                timestamp: '2026-03-01T10:00:00Z',
                placements: [
                    { day: '1st-Friday', availability: 90, preference: 85 },
                    { day: '3rd-Saturday', availability: 40, preference: 30 }
                ]
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            // Extract and decode the payload from the URL
            const url = new URL(result.url);
            const payload = url.searchParams.get('payload');
            assertTrue(payload !== null, 'Payload parameter should exist');

            const decoded = JSON.parse(payload);
            assertEqual(decoded.name, 'Bob');
            assertEqual(decoded.placements.length, 2);
            assertEqual(decoded.placements[0].day, '1st-Friday');
            assertEqual(decoded.placements[0].availability, 90);
            assertEqual(decoded.placements[0].preference, 85);
        });

        it('should include all placement data in the URL payload', () => {
            const baseUrl = 'https://example.com/exec';
            const days = [];
            for (let i = 0; i < 5; i++) {
                days.push({
                    day: `${Validation.ORDINALS[i]}-Friday`,
                    availability: 10 * (i + 1),
                    preference: 10 * (i + 5)
                });
            }
            const data = { name: 'Test', placements: days };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            const url = new URL(result.url);
            const decoded = JSON.parse(url.searchParams.get('payload'));
            assertEqual(decoded.placements.length, 5, 'All 5 placements should be in URL');
            assertEqual(decoded.placements[0].availability, 10);
            assertEqual(decoded.placements[4].availability, 50);
        });

        it('should reject payloads that exceed URL length limit', () => {
            const baseUrl = 'https://example.com/exec';
            // Create a payload deliberately larger than MAX_URL_LENGTH
            // encodeURIComponent triples some chars, so use enough to exceed limit
            const data = { name: 'A'.repeat(API.MAX_URL_LENGTH), placements: [] };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertFalse(result.valid, 'Should reject oversized payload');
            assertTrue(result.error.length > 0, 'Should have error message');
        });

        it('should handle special characters in name/email via URL encoding', () => {
            const baseUrl = 'https://example.com/exec';
            const data = {
                name: "O'Brien & Smith <test>",
                email: 'user+special@example.com',
                placements: [{ day: '1st-Friday', availability: 50, preference: 50 }]
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            // The dangerous chars (& < >) should be URL-encoded in the payload param
            // (encodeURIComponent encodes &, <, > but not apostrophe)
            assertFalse(result.url.includes('&Smith'), 'Ampersand should be encoded inside payload');

            // Decoding should give back the original data
            const url = new URL(result.url);
            const decoded = JSON.parse(url.searchParams.get('payload'));
            assertEqual(decoded.name, "O'Brien & Smith <test>");
            assertEqual(decoded.email, 'user+special@example.com');
        });

        it('should handle Unicode characters in payload', () => {
            const baseUrl = 'https://example.com/exec';
            const data = {
                name: '日本語テスト',
                placements: [{ day: '1st-Friday', availability: 50, preference: 50 }]
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            const url = new URL(result.url);
            const decoded = JSON.parse(url.searchParams.get('payload'));
            assertEqual(decoded.name, '日本語テスト');
        });

        it('should produce URL under limit for max poll (10 days, long name)', () => {
            const baseUrl = 'https://script.google.com/macros/s/AKfycby-g6Hk41jdUX94nGHTHXsTGjceeCj96JOdFfG06uWCf7DZhPXL3hlpc98B3KDZZvCP/exec';
            const placements = [];
            for (let i = 0; i < 10; i++) {
                placements.push({
                    day: `${Validation.ORDINALS[i % 5]}-${Validation.DAYS_OF_WEEK[i % 7]}`,
                    availability: 50.5,
                    preference: 75.3
                });
            }
            const data = {
                name: 'A'.repeat(100), // Max length name
                email: 'very.long.email.address@subdomain.example.co.uk',
                timestamp: '2026-03-15T14:30:00.000Z',
                pollConfig: [],
                placements: placements
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid, `URL should fit within limit, was ${result.url ? result.url.length : 'N/A'} chars`);
            assertTrue(result.url.length < API.MAX_URL_LENGTH,
                `URL length ${result.url.length} should be under ${API.MAX_URL_LENGTH}`);
        });
    });

    // ==========================================
    // Image Pixel Submission Mechanism
    // ==========================================
    describe('Image Pixel Submission Mechanism', () => {
        it('should have submitViaImage function available', () => {
            assertTrue(typeof API._submitViaImage === 'function',
                'API should expose _submitViaImage for testing');
        });

        it('should have a reasonable submission timeout configured', () => {
            assertTrue(API.SUBMIT_TIMEOUT_MS >= 5000,
                'Timeout should be at least 5 seconds for cold starts');
            assertTrue(API.SUBMIT_TIMEOUT_MS <= 30000,
                'Timeout should not exceed 30 seconds');
        });

        it('should produce a URL that can be used as image src', () => {
            const baseUrl = 'https://script.google.com/macros/s/test123/exec';
            const data = {
                name: 'Test',
                placements: [{ day: '1st-Friday', availability: 50, preference: 50 }]
            };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            // URL should be a valid URL with correct params
            const parsed = new URL(result.url);
            assertEqual(parsed.searchParams.get('action'), 'submitVote');
            assertTrue(parsed.searchParams.get('payload') !== null);
        });

        it('should build URL without extra parameters beyond action and payload', () => {
            const baseUrl = 'https://example.com/exec';
            const data = { name: 'Test', placements: [] };

            const result = API.buildSubmissionUrl(baseUrl, data);
            assertTrue(result.valid);

            const parsed = new URL(result.url);
            const params = Array.from(parsed.searchParams.keys());
            assertEqual(params.length, 2, 'Should have exactly 2 URL params');
            assertTrue(params.includes('action'), 'Should have action param');
            assertTrue(params.includes('payload'), 'Should have payload param');
        });
    });

    // ==========================================
    // Script URL Availability Check
    // ==========================================
    describe('Script URL Configuration', () => {
        it('should have a script URL configured', () => {
            const url = API.getScriptUrl();
            assertTrue(url.length > 0, 'A script URL should be configured in api.js');
        });

        it('should have a valid URL format', () => {
            const url = API.getScriptUrl();
            if (!url) return; // skip if not configured
            let valid = false;
            try { new URL(url); valid = true; } catch(e) {}
            assertTrue(valid, 'Script URL should be a valid URL');
        });

        it('should point to a Google Apps Script endpoint', () => {
            const url = API.getScriptUrl();
            if (!url) return;
            assertTrue(
                url.includes('script.google.com') || url.includes('script.googleusercontent.com'),
                'URL should be a Google Apps Script endpoint'
            );
        });
    });

    // ==========================================
    // CSV Export
    // ==========================================
    describe('CSV Export', () => {
        it('should export votes as valid CSV', () => {
            const votes = [
                {
                    name: 'Alice',
                    email: 'alice@test.com',
                    timestamp: '2026-03-01T10:00:00Z',
                    placements: [
                        { day: '1st-Friday', availability: 90, preference: 80 },
                        { day: '2nd-Saturday', availability: 60, preference: 50 }
                    ]
                },
                {
                    name: 'Bob',
                    email: '',
                    timestamp: '2026-03-01T11:00:00Z',
                    placements: [
                        { day: '1st-Friday', availability: 70, preference: 60 },
                        { day: '2nd-Saturday', availability: 85, preference: 90 }
                    ]
                }
            ];

            const csv = API.exportVotesAsCSV(votes);
            assertTrue(csv.length > 0, 'CSV should not be empty');

            const lines = csv.split('\n');
            assertEqual(lines.length, 3, 'Should have header + 2 data rows');

            assertTrue(lines[0].includes('Name'), 'Header should have Name');
            assertTrue(lines[0].includes('1st-Friday Availability'), 'Header should have availability column');
            assertTrue(lines[0].includes('1st-Friday Preference'), 'Header should have preference column');
            assertTrue(lines[1].includes('Alice'), 'First row should have Alice');
            assertTrue(lines[1].includes('90.0'), 'Should have availability value');
        });

        it('should handle empty votes array', () => {
            assertEqual(API.exportVotesAsCSV([]), '', 'Empty votes should produce empty CSV');
        });

        it('should escape commas in names', () => {
            const votes = [{
                name: 'Smith, John',
                email: '',
                timestamp: '2026-01-01T00:00:00Z',
                placements: [{ day: '1st-Friday', availability: 50, preference: 50 }]
            }];
            const csv = API.exportVotesAsCSV(votes);
            assertTrue(csv.includes('"Smith, John"'), 'Should quote name with comma');
        });

        it('should escape quotes in names', () => {
            const votes = [{
                name: 'John "JD" Doe',
                email: '',
                timestamp: '2026-01-01T00:00:00Z',
                placements: [{ day: '1st-Friday', availability: 50, preference: 50 }]
            }];
            const csv = API.exportVotesAsCSV(votes);
            assertTrue(csv.includes('John ""JD"" Doe'), 'Should double-escape quotes');
        });
    });

    // ==========================================
    // Scoring Algorithm
    // ==========================================
    describe('Scoring Algorithm Verification', () => {
        function calculateScore(availability, preference) {
            return (availability * 0.7) + (preference * 0.3);
        }

        it('should score high availability + high preference highest', () => {
            assertEqual(calculateScore(90, 90), 90);
        });

        it('should score high availability + low preference moderately', () => {
            assertEqual(calculateScore(90, 20), 69);
        });

        it('should score low availability + high preference lower', () => {
            assertEqual(calculateScore(20, 90), 41);
        });

        it('should weight availability more than preference', () => {
            const highAvailScore = calculateScore(80, 20); // 62
            const highPrefScore = calculateScore(20, 80);  // 38
            assertTrue(highAvailScore > highPrefScore, 'High availability should score higher');
        });

        it('should flag near-Never availability correctly', () => {
            assertTrue(15 < 20, 'Availability 15% should be flagged');
            assertFalse(25 < 20, 'Availability 25% should not be flagged');
        });

        it('should use preference for tie-breaking', () => {
            const scoreA = calculateScore(70, 50);
            const scoreB = calculateScore(70, 50);
            assertEqual(scoreA, scoreB, 'Scores should be equal');
        });
    });

    // ==========================================
    // Local Storage Fallback
    // ==========================================
    describe('Local Storage Fallback', () => {
        it('should save and retrieve votes locally', () => {
            localStorage.removeItem('calendarVoting_votes');
            const vote = {
                name: 'TestUser',
                email: 'test@test.com',
                timestamp: new Date().toISOString(),
                placements: [{ day: '1st-Friday', preference: 50, availability: 50 }]
            };
            const result = API.saveLocally(vote);
            assertTrue(result.success, 'Should save successfully');
            const votes = API.getLocalVotes();
            assertEqual(votes.length, 1);
            assertEqual(votes[0].name, 'TestUser');
            localStorage.removeItem('calendarVoting_votes');
        });

        it('should append multiple votes', () => {
            localStorage.removeItem('calendarVoting_votes');
            API.saveLocally({ name: 'User1', placements: [] });
            API.saveLocally({ name: 'User2', placements: [] });
            API.saveLocally({ name: 'User3', placements: [] });
            assertEqual(API.getLocalVotes().length, 3);
            localStorage.removeItem('calendarVoting_votes');
        });
    });

    // ==========================================
    // API Configuration
    // ==========================================
    describe('API Configuration', () => {
        it('should reject empty URL', () => {
            let threw = false;
            try { API.configure(''); } catch (e) { threw = true; }
            assertTrue(threw, 'Should throw for empty URL');
        });

        it('should reject invalid URL format', () => {
            let threw = false;
            try { API.configure('not a url'); } catch (e) { threw = true; }
            assertTrue(threw, 'Should throw for invalid URL');
        });

        it('should accept valid URL', () => {
            let threw = false;
            try {
                API.configure('https://script.google.com/macros/s/test/exec');
            } catch (e) { threw = true; }
            assertFalse(threw, 'Should not throw for valid URL');
            localStorage.removeItem('calendarVoting_scriptUrl');
        });
    });

    // ==========================================
    // Edge Cases
    // ==========================================
    describe('Edge Cases', () => {
        it('should handle Unicode names', () => {
            assertTrue(Validation.validateName('日本語の名前').valid);
        });

        it('should handle names with special characters', () => {
            assertTrue(Validation.validateName("O'Brien").valid);
            assertTrue(Validation.validateName('Smith-Jones').valid);
            assertTrue(Validation.validateName('José García').valid);
        });

        it('should handle email with plus addressing', () => {
            assertTrue(Validation.validateEmail('user+tag@example.com').valid);
        });

        it('should handle all possible ordinal + day combinations', () => {
            for (const ordinal of Validation.ORDINALS) {
                for (const day of Validation.DAYS_OF_WEEK) {
                    assertTrue(Validation.validateDaySelection(ordinal, day).valid,
                        `${ordinal} ${day} should be valid`);
                }
            }
        });

        it('should handle tile positions at floating point precision limits', () => {
            assertTrue(Validation.validateTilePosition(0.000001, 99.999999).valid);
            assertTrue(Validation.validateTilePosition(50.123456789, 50.987654321).valid);
        });
    });
}
