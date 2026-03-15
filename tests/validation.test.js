/**
 * Validation module tests.
 */
function ValidationTests() {

    // ==========================================
    // sanitizeString
    // ==========================================
    describe('Validation.sanitizeString', () => {
        it('should trim whitespace', () => {
            assertEqual(Validation.sanitizeString('  hello  '), 'hello');
        });

        it('should remove control characters', () => {
            assertEqual(Validation.sanitizeString('hello\x00world'), 'helloworld');
        });

        it('should return empty string for non-string input', () => {
            assertEqual(Validation.sanitizeString(null), '');
            assertEqual(Validation.sanitizeString(undefined), '');
            assertEqual(Validation.sanitizeString(123), '');
        });

        it('should preserve normal text', () => {
            assertEqual(Validation.sanitizeString('John Doe'), 'John Doe');
        });

        it('should preserve accented characters', () => {
            assertEqual(Validation.sanitizeString('José García'), 'José García');
        });
    });

    // ==========================================
    // validateName
    // ==========================================
    describe('Validation.validateName', () => {
        it('should accept valid names', () => {
            const result = Validation.validateName('Alice');
            assertTrue(result.valid, 'Should be valid');
            assertEqual(result.sanitized, 'Alice');
        });

        it('should reject empty name', () => {
            const result = Validation.validateName('');
            assertFalse(result.valid, 'Should be invalid');
            assertTrue(result.error.length > 0, 'Should have error message');
        });

        it('should reject whitespace-only name', () => {
            const result = Validation.validateName('   ');
            assertFalse(result.valid, 'Should be invalid');
        });

        it('should reject name over 100 characters', () => {
            const longName = 'A'.repeat(101);
            const result = Validation.validateName(longName);
            assertFalse(result.valid, 'Should be invalid');
        });

        it('should accept name exactly 100 characters', () => {
            const name = 'A'.repeat(100);
            const result = Validation.validateName(name);
            assertTrue(result.valid, 'Should be valid');
        });

        it('should trim the name', () => {
            const result = Validation.validateName('  Bob  ');
            assertTrue(result.valid);
            assertEqual(result.sanitized, 'Bob');
        });
    });

    // ==========================================
    // validateEmail
    // ==========================================
    describe('Validation.validateEmail', () => {
        it('should accept valid email', () => {
            const result = Validation.validateEmail('user@example.com');
            assertTrue(result.valid);
            assertEqual(result.sanitized, 'user@example.com');
        });

        it('should accept empty email (optional field)', () => {
            const result = Validation.validateEmail('');
            assertTrue(result.valid);
            assertEqual(result.sanitized, '');
        });

        it('should reject invalid email format', () => {
            assertFalse(Validation.validateEmail('notanemail').valid);
            assertFalse(Validation.validateEmail('@missing.local').valid);
            assertFalse(Validation.validateEmail('missing@').valid);
        });

        it('should accept email with subdomains', () => {
            assertTrue(Validation.validateEmail('user@mail.example.co.uk').valid);
        });

        it('should reject email over 254 characters', () => {
            const longEmail = 'a'.repeat(246) + '@test.com'; // 255 chars total
            assertFalse(Validation.validateEmail(longEmail).valid);
        });
    });

    // ==========================================
    // validateDaySelection
    // ==========================================
    describe('Validation.validateDaySelection', () => {
        it('should accept valid day selection', () => {
            assertTrue(Validation.validateDaySelection('1st', 'Friday').valid);
            assertTrue(Validation.validateDaySelection('3rd', 'Saturday').valid);
            assertTrue(Validation.validateDaySelection('5th', 'Sunday').valid);
        });

        it('should reject invalid ordinal', () => {
            assertFalse(Validation.validateDaySelection('6th', 'Friday').valid);
            assertFalse(Validation.validateDaySelection('', 'Friday').valid);
            assertFalse(Validation.validateDaySelection('first', 'Friday').valid);
        });

        it('should reject invalid day of week', () => {
            assertFalse(Validation.validateDaySelection('1st', 'Funday').valid);
            assertFalse(Validation.validateDaySelection('1st', '').valid);
        });
    });

    // ==========================================
    // validatePollConfig
    // ==========================================
    describe('Validation.validatePollConfig', () => {
        it('should accept valid config with 2 days', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '2nd', dayOfWeek: 'Saturday' }
            ];
            assertTrue(Validation.validatePollConfig(days).valid);
        });

        it('should reject fewer than 2 days', () => {
            assertFalse(Validation.validatePollConfig([{ ordinal: '1st', dayOfWeek: 'Friday' }]).valid);
        });

        it('should reject more than 10 days', () => {
            const days = [];
            for (let i = 0; i < 11; i++) {
                days.push({ ordinal: Validation.ORDINALS[i % 5], dayOfWeek: Validation.DAYS_OF_WEEK[i % 7] });
            }
            assertFalse(Validation.validatePollConfig(days).valid);
        });

        it('should reject duplicate days', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '1st', dayOfWeek: 'Friday' }
            ];
            assertFalse(Validation.validatePollConfig(days).valid);
        });

        it('should reject non-array input', () => {
            assertFalse(Validation.validatePollConfig('not an array').valid);
            assertFalse(Validation.validatePollConfig(null).valid);
        });

        it('should reject array with invalid entries', () => {
            assertFalse(Validation.validatePollConfig([null, null]).valid);
        });
    });

    // ==========================================
    // validateTilePosition
    // ==========================================
    describe('Validation.validateTilePosition', () => {
        it('should accept valid positions', () => {
            assertTrue(Validation.validateTilePosition(0, 0).valid);
            assertTrue(Validation.validateTilePosition(50, 50).valid);
            assertTrue(Validation.validateTilePosition(100, 100).valid);
            assertTrue(Validation.validateTilePosition(33.33, 66.67).valid);
        });

        it('should reject out-of-bounds positions', () => {
            assertFalse(Validation.validateTilePosition(-1, 50).valid);
            assertFalse(Validation.validateTilePosition(50, -1).valid);
            assertFalse(Validation.validateTilePosition(101, 50).valid);
            assertFalse(Validation.validateTilePosition(50, 101).valid);
        });

        it('should reject non-numeric positions', () => {
            assertFalse(Validation.validateTilePosition('50', 50).valid);
            assertFalse(Validation.validateTilePosition(50, null).valid);
        });

        it('should reject Infinity and NaN', () => {
            assertFalse(Validation.validateTilePosition(Infinity, 50).valid);
            assertFalse(Validation.validateTilePosition(50, NaN).valid);
        });
    });

    // ==========================================
    // validateAllPlacements
    // ==========================================
    describe('Validation.validateAllPlacements', () => {
        const days = [
            { ordinal: '1st', dayOfWeek: 'Friday' },
            { ordinal: '2nd', dayOfWeek: 'Saturday' }
        ];

        it('should accept valid placements', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 30, y: 70 },
                { dayKey: '2nd-Saturday', x: 80, y: 20 }
            ];
            assertTrue(Validation.validateAllPlacements(placements, days).valid);
        });

        it('should reject missing placements', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 30, y: 70 }
            ];
            assertFalse(Validation.validateAllPlacements(placements, days).valid);
        });

        it('should reject unexpected day keys', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 30, y: 70 },
                { dayKey: '3rd-Monday', x: 80, y: 20 }
            ];
            assertFalse(Validation.validateAllPlacements(placements, days).valid);
        });

        it('should reject duplicate day keys', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 30, y: 70 },
                { dayKey: '1st-Friday', x: 80, y: 20 }
            ];
            assertFalse(Validation.validateAllPlacements(placements, days).valid);
        });

        it('should reject non-array input', () => {
            assertFalse(Validation.validateAllPlacements('invalid', days).valid);
        });
    });

    // ==========================================
    // encodePollConfig / decodePollConfig
    // ==========================================
    describe('Validation.encodePollConfig / decodePollConfig', () => {
        it('should round-trip encode/decode correctly', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '3rd', dayOfWeek: 'Saturday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid);
            assertDeepEqual(decoded.days, days);
        });

        it('should reject empty string', () => {
            assertFalse(Validation.decodePollConfig('').valid);
        });

        it('should reject corrupted data', () => {
            assertFalse(Validation.decodePollConfig('not-valid-base64!!!').valid);
        });

        it('should reject valid base64 with invalid JSON', () => {
            assertFalse(Validation.decodePollConfig(btoa('not json')).valid);
        });

        it('should reject valid JSON without days array', () => {
            assertFalse(Validation.decodePollConfig(btoa(JSON.stringify({ foo: 'bar' }))).valid);
        });
    });

    // ==========================================
    // getNthDayOfMonth
    // ==========================================
    describe('Validation.getNthDayOfMonth', () => {
        it('should find the 1st Friday of January 2026', () => {
            // Jan 2026: Jan 1 is Thursday, so 1st Friday is Jan 2
            const date = Validation.getNthDayOfMonth(2026, 0, 5, 1); // Friday=5
            assertTrue(date !== null, 'Should find a date');
            assertEqual(date.getDate(), 2);
            assertEqual(date.getMonth(), 0);
        });

        it('should find the 2nd Saturday of March 2026', () => {
            // Mar 2026: Mar 1 is Sunday, so 1st Saturday is Mar 7, 2nd Saturday is Mar 14
            const date = Validation.getNthDayOfMonth(2026, 2, 6, 2); // Saturday=6
            assertTrue(date !== null);
            assertEqual(date.getDate(), 14);
        });

        it('should return null for 5th occurrence that does not exist', () => {
            // Feb 2026: 5th Monday doesn't exist
            const date = Validation.getNthDayOfMonth(2026, 1, 1, 5);
            assertTrue(date === null, 'Should return null for non-existent 5th occurrence');
        });

        it('should reject invalid n values', () => {
            assertTrue(Validation.getNthDayOfMonth(2026, 0, 5, 0) === null);
            assertTrue(Validation.getNthDayOfMonth(2026, 0, 5, 6) === null);
        });
    });

    // ==========================================
    // ordinalToNumber / dayOfWeekToIndex
    // ==========================================
    describe('Validation.ordinalToNumber / dayOfWeekToIndex', () => {
        it('should convert ordinals correctly', () => {
            assertEqual(Validation.ordinalToNumber('1st'), 1);
            assertEqual(Validation.ordinalToNumber('2nd'), 2);
            assertEqual(Validation.ordinalToNumber('3rd'), 3);
            assertEqual(Validation.ordinalToNumber('4th'), 4);
            assertEqual(Validation.ordinalToNumber('5th'), 5);
        });

        it('should return null for invalid ordinals', () => {
            assertEqual(Validation.ordinalToNumber('6th'), null);
            assertEqual(Validation.ordinalToNumber(''), null);
        });

        it('should convert day names correctly', () => {
            assertEqual(Validation.dayOfWeekToIndex('Sunday'), 0);
            assertEqual(Validation.dayOfWeekToIndex('Monday'), 1);
            assertEqual(Validation.dayOfWeekToIndex('Saturday'), 6);
        });

        it('should return -1 for invalid day names', () => {
            assertEqual(Validation.dayOfWeekToIndex('Funday'), -1);
        });
    });
}
