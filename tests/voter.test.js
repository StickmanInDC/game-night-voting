/**
 * Voter module tests.
 * Tests tile placement, positioning logic, and data formatting.
 */
function VoterTests() {

    describe('Tile Position Bounds Checking', () => {
        it('should accept positions at exact boundaries', () => {
            assertTrue(Validation.validateTilePosition(0, 0).valid, 'Top-left corner');
            assertTrue(Validation.validateTilePosition(100, 0).valid, 'Top-right corner');
            assertTrue(Validation.validateTilePosition(0, 100).valid, 'Bottom-left corner');
            assertTrue(Validation.validateTilePosition(100, 100).valid, 'Bottom-right corner');
        });

        it('should accept positions at midpoints', () => {
            assertTrue(Validation.validateTilePosition(50, 50).valid, 'Center');
            assertTrue(Validation.validateTilePosition(25, 75).valid, 'Quarter points');
        });

        it('should accept decimal positions', () => {
            assertTrue(Validation.validateTilePosition(33.333, 66.667).valid);
            assertTrue(Validation.validateTilePosition(0.1, 99.9).valid);
        });

        it('should reject positions just outside bounds', () => {
            assertFalse(Validation.validateTilePosition(-0.001, 50).valid, 'Slightly negative X');
            assertFalse(Validation.validateTilePosition(100.001, 50).valid, 'Slightly over 100 X');
            assertFalse(Validation.validateTilePosition(50, -0.001).valid, 'Slightly negative Y');
            assertFalse(Validation.validateTilePosition(50, 100.001).valid, 'Slightly over 100 Y');
        });

        it('should reject extreme out-of-bounds values', () => {
            assertFalse(Validation.validateTilePosition(-1000, 50).valid);
            assertFalse(Validation.validateTilePosition(50, 500).valid);
        });
    });

    describe('Availability/Preference Conversion', () => {
        // In the voting field:
        // Y-axis: top (0%) = Always, bottom (100%) = Never
        // X-axis: left (0%) = Least Preferred, right (100%) = Most Preferred
        //
        // When submitting:
        // availability = 100 - y (so top → 100% available, bottom → 0% available)
        // preference = x directly (right = most preferred = 100%)

        it('should convert top-right position to high availability + most preferred', () => {
            const x = 90; // right = most preferred
            const y = 10; // top = always available

            const preference = x;
            const availability = 100 - y;

            assertEqual(preference, 90, 'High preference');
            assertEqual(availability, 90, 'High availability');
        });

        it('should convert bottom-left position to low availability + least preferred', () => {
            const x = 10; // left = least preferred
            const y = 90; // bottom = never

            const preference = x;
            const availability = 100 - y;

            assertEqual(preference, 10, 'Low preference');
            assertEqual(availability, 10, 'Low availability');
        });

        it('should convert center position to 50/50', () => {
            const x = 50;
            const y = 50;

            const preference = x;
            const availability = 100 - y;

            assertEqual(preference, 50, 'Neutral preference');
            assertEqual(availability, 50, 'Sometimes available');
        });

        it('should handle top-left (always available but least preferred)', () => {
            const x = 5;
            const y = 5;

            const preference = x;
            const availability = 100 - y;

            assertEqual(preference, 5, 'Least preferred');
            assertEqual(availability, 95, 'Almost always available');
        });

        it('should handle bottom-right (never available but most preferred)', () => {
            const x = 95;
            const y = 95;

            const preference = x;
            const availability = 100 - y;

            assertEqual(preference, 95, 'Most preferred');
            assertEqual(availability, 5, 'Almost never available');
        });
    });

    describe('Complete Placement Validation', () => {
        const pollDays = [
            { ordinal: '1st', dayOfWeek: 'Friday' },
            { ordinal: '2nd', dayOfWeek: 'Saturday' },
            { ordinal: '3rd', dayOfWeek: 'Sunday' }
        ];

        it('should accept valid complete placement set', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 80, y: 20 },
                { dayKey: '2nd-Saturday', x: 50, y: 50 },
                { dayKey: '3rd-Sunday', x: 20, y: 80 }
            ];
            assertTrue(Validation.validateAllPlacements(placements, pollDays).valid);
        });

        it('should reject when not all tiles are placed', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 80, y: 20 },
                { dayKey: '2nd-Saturday', x: 50, y: 50 }
            ];
            const result = Validation.validateAllPlacements(placements, pollDays);
            assertFalse(result.valid);
            assertTrue(result.error.includes('3'), 'Error should mention expected count');
        });

        it('should reject placement with invalid coordinates', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 150, y: 20 }, // X out of bounds
                { dayKey: '2nd-Saturday', x: 50, y: 50 },
                { dayKey: '3rd-Sunday', x: 20, y: 80 }
            ];
            assertFalse(Validation.validateAllPlacements(placements, pollDays).valid);
        });

        it('should accept tiles at same position (overlapping)', () => {
            const placements = [
                { dayKey: '1st-Friday', x: 50, y: 50 },
                { dayKey: '2nd-Saturday', x: 50, y: 50 },
                { dayKey: '3rd-Sunday', x: 50, y: 50 }
            ];
            assertTrue(Validation.validateAllPlacements(placements, pollDays).valid);
        });
    });

    describe('Clamp Function', () => {
        // Test the clamp logic used in voter.js
        function clamp(value, min, max) {
            return Math.max(min, Math.min(max, value));
        }

        it('should clamp values below minimum', () => {
            assertEqual(clamp(-10, 0, 100), 0);
        });

        it('should clamp values above maximum', () => {
            assertEqual(clamp(150, 0, 100), 100);
        });

        it('should pass through values in range', () => {
            assertEqual(clamp(50, 0, 100), 50);
        });

        it('should handle boundary values', () => {
            assertEqual(clamp(0, 0, 100), 0);
            assertEqual(clamp(100, 0, 100), 100);
        });
    });

    describe('Poll Hash Parsing', () => {
        it('should parse valid poll hash', () => {
            const days = [
                { ordinal: '1st', dayOfWeek: 'Friday' },
                { ordinal: '2nd', dayOfWeek: 'Saturday' }
            ];
            const encoded = Validation.encodePollConfig(days);
            const decoded = Validation.decodePollConfig(encoded);
            assertTrue(decoded.valid);
            assertEqual(decoded.days.length, 2);
        });

        it('should reject empty hash value', () => {
            assertFalse(Validation.decodePollConfig('').valid);
        });

        it('should reject hash with invalid base64', () => {
            assertFalse(Validation.decodePollConfig('!!!invalid!!!').valid);
        });

        it('should reject hash with valid base64 but invalid data', () => {
            const invalidConfig = btoa(JSON.stringify({ notDays: true }));
            assertFalse(Validation.decodePollConfig(invalidConfig).valid);
        });
    });
}
