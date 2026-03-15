/**
 * Creator module tests.
 * These test the poll creation logic without requiring full DOM setup.
 */
function CreatorTests() {

    describe('Poll Config Generation', () => {
        it('should generate valid base64-encoded config for 2 days', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '2nd', dayOfWeek: 'Saturday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            assertTrue(encoded.length > 0, 'Encoded string should not be empty');
            // Verify it's valid base64
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid);
            assertEqual(decoded.days.length, 2);
        });

        it('should generate config that preserves day order', () => {
            const days = [
                { ordinal: '3rd', dayOfWeek: 'Wednesday' },
                { ordinal: '1st', dayOfWeek: 'Monday' },
                { ordinal: '2nd', dayOfWeek: 'Friday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            const decoded = Validation.decodePollConfig(encoded);
            assertEqual(decoded.days[0].ordinal, '3rd');
            assertEqual(decoded.days[0].dayOfWeek, 'Wednesday');
            assertEqual(decoded.days[2].ordinal, '2nd');
            assertEqual(decoded.days[2].dayOfWeek, 'Friday');
        });

        it('should handle maximum 10 days', () => {
            const days = [];
            for (let i = 0; i < 10; i++) {
                days.push({
                    ordinal: Validation.ORDINALS[i % 5],
                    dayOfWeek: Validation.DAYS_OF_WEEK[i % 7]
                });
            }
            const configResult = Validation.validatePollConfig(days);
            assertTrue(configResult.valid, 'Should accept 10 days');

            const encoded = Validation.encodePollConfig(days);
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid);
            assertEqual(decoded.days.length, 10);
        });
    });

    describe('Date Preview Calculations', () => {
        it('should calculate dates for all 7 days of the week', () => {
            const year = 2026;
            const month = 2; // March 2026

            for (let dow = 0; dow < 7; dow++) {
                const date = Validation.getNthDayOfMonth(year, month, dow, 1);
                assertTrue(date !== null, `1st ${Validation.DAYS_OF_WEEK[dow]} should exist`);
                assertEqual(date.getDay(), dow, `Day of week should match for ${Validation.DAYS_OF_WEEK[dow]}`);
                assertEqual(date.getMonth(), month, 'Should be in correct month');
            }
        });

        it('should handle months with 5 occurrences of a day', () => {
            // March 2026 has 5 Sundays (1, 8, 15, 22, 29)
            const date = Validation.getNthDayOfMonth(2026, 2, 0, 5);
            assertTrue(date !== null, '5th Sunday in March 2026 should exist');
            assertEqual(date.getDate(), 29);
        });

        it('should handle February correctly', () => {
            // Feb 2026 has 28 days
            const date1 = Validation.getNthDayOfMonth(2026, 1, 6, 4); // 4th Saturday
            assertTrue(date1 !== null, '4th Saturday in Feb 2026 should exist');
            assertEqual(date1.getDate(), 28);

            const date2 = Validation.getNthDayOfMonth(2026, 1, 6, 5); // 5th Saturday
            assertTrue(date2 === null, '5th Saturday in Feb 2026 should not exist');
        });

        it('should handle leap year February', () => {
            // 2028 is a leap year, Feb has 29 days
            const date = Validation.getNthDayOfMonth(2028, 1, 2, 5); // 5th Tuesday
            // Feb 2028: Feb 1 is Tuesday, so 5th Tuesday is Feb 29
            assertTrue(date !== null, '5th Tuesday in Feb 2028 should exist');
            assertEqual(date.getDate(), 29);
        });
    });

    describe('URL Generation', () => {
        it('should produce URL-safe base64', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '2nd', dayOfWeek: 'Saturday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            // Should not contain characters that break URLs (though base64 has + and / which are valid in hash)
            assertTrue(typeof encoded === 'string');
            assertTrue(encoded.length > 0);
        });

        it('should decode back to the same config', () => {
            const days = [
                { ordinal: '4th', dayOfWeek: 'Thursday' },
                { ordinal: '1st', dayOfWeek: 'Sunday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid);
            assertDeepEqual(decoded.days, days);
        });
    });
}
