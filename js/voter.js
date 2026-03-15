/**
 * Voter page logic for the Calendar Voting app.
 * Handles drag-and-drop tile placement on the 2D voting field.
 */
const Voter = (() => {
    'use strict';

    let pollDays = [];       // Array of { ordinal, dayOfWeek }
    let placements = {};     // Map of dayKey -> { x, y } (percentages 0-100)
    let activeDrag = null;   // Currently dragged tile info

    // DOM references
    let votingUI, errorState, successState;
    let stagingTiles, votingField;
    let voterName, voterEmail, nameError, emailError;
    let submitBtn, submitStatus, placementStatus;

    function init() {
        votingUI = document.getElementById('voting-ui');
        errorState = document.getElementById('error-state');
        successState = document.getElementById('success-state');
        stagingTiles = document.getElementById('staging-tiles');
        votingField = document.getElementById('voting-field');
        voterName = document.getElementById('voter-name');
        voterEmail = document.getElementById('voter-email');
        nameError = document.getElementById('name-error');
        emailError = document.getElementById('email-error');
        submitBtn = document.getElementById('submit-btn');
        submitStatus = document.getElementById('submit-status');
        placementStatus = document.getElementById('placement-status');

        // Parse poll config from URL hash
        const config = parsePollFromHash();
        if (!config) {
            errorState.style.display = '';
            return;
        }

        pollDays = config.days;
        votingUI.style.display = '';

        createGridLines();
        createTiles();
        setupFieldDropZone();
        setupSubmit();
        updatePlacementStatus();
    }

    function parsePollFromHash() {
        const hash = window.location.hash;
        if (!hash || !hash.startsWith('#poll=')) {
            return null;
        }
        const encoded = hash.substring(6); // Remove '#poll='
        const result = Validation.decodePollConfig(encoded);
        if (!result.valid) {
            return null;
        }
        return { days: result.days };
    }

    function createGridLines() {
        // Horizontal lines at 25%, 50%, 75%
        [25, 50, 75].forEach(pct => {
            const line = document.createElement('div');
            line.className = `grid-line grid-line-h${pct === 50 ? ' grid-line-50' : ''}`;
            line.style.top = `${pct}%`;
            votingField.appendChild(line);
        });

        // Vertical lines at 25%, 50%, 75%
        [25, 50, 75].forEach(pct => {
            const line = document.createElement('div');
            line.className = `grid-line grid-line-v${pct === 50 ? ' grid-line-50' : ''}`;
            line.style.left = `${pct}%`;
            votingField.appendChild(line);
        });
    }

    function dayKey(day) {
        return `${day.ordinal}-${day.dayOfWeek}`;
    }

    function createTiles() {
        pollDays.forEach((day, index) => {
            const tile = document.createElement('div');
            tile.className = 'day-tile';
            tile.textContent = `${day.ordinal} ${day.dayOfWeek}`;
            tile.dataset.key = dayKey(day);
            tile.dataset.index = index;
            tile.draggable = true;

            // Desktop drag events
            tile.addEventListener('dragstart', handleDragStart);
            tile.addEventListener('dragend', handleDragEnd);

            // Touch events for mobile
            tile.addEventListener('touchstart', handleTouchStart, { passive: false });
            tile.addEventListener('touchmove', handleTouchMove, { passive: false });
            tile.addEventListener('touchend', handleTouchEnd, { passive: false });

            stagingTiles.appendChild(tile);
        });
    }

    // ========================================
    // Desktop Drag & Drop
    // ========================================

    function handleDragStart(e) {
        const tile = e.target;
        activeDrag = {
            key: tile.dataset.key,
            element: tile
        };
        tile.classList.add('dragging');

        // Use a transparent drag image (we handle visual via CSS)
        if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', tile.dataset.key);
        }
    }

    function handleDragEnd(e) {
        e.target.classList.remove('dragging');
        votingField.classList.remove('drag-over');
        activeDrag = null;
    }

    function setupFieldDropZone() {
        votingField.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            votingField.classList.add('drag-over');
        });

        votingField.addEventListener('dragleave', () => {
            votingField.classList.remove('drag-over');
        });

        votingField.addEventListener('drop', (e) => {
            e.preventDefault();
            votingField.classList.remove('drag-over');

            if (!activeDrag) return;

            const rect = votingField.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;

            placeTile(activeDrag.key, clamp(x, 0, 100), clamp(y, 0, 100));
        });

        // Allow repositioning tiles already on the field by clicking
        votingField.addEventListener('mousedown', handleFieldMouseDown);
    }

    function handleFieldMouseDown(e) {
        const tile = e.target.closest('.day-tile.placed');
        if (!tile) return;

        e.preventDefault();
        const key = tile.dataset.key;
        const rect = votingField.getBoundingClientRect();

        function onMouseMove(e) {
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            const cx = clamp(x, 0, 100);
            const cy = clamp(y, 0, 100);

            tile.style.left = `${cx}%`;
            tile.style.top = `${cy}%`;
            placements[key] = { x: cx, y: cy };
        }

        function onMouseUp(e) {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            tile.classList.remove('dragging');

            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            placements[key] = { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
            updatePlacementStatus();
        }

        tile.classList.add('dragging');
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    // ========================================
    // Touch Support (mobile)
    // ========================================

    let touchTile = null;
    let touchClone = null;
    let touchOffsetX = 0;
    let touchOffsetY = 0;

    function handleTouchStart(e) {
        e.preventDefault();
        const tile = e.target.closest('.day-tile');
        if (!tile) return;

        const touch = e.touches[0];
        const tileRect = tile.getBoundingClientRect();

        touchTile = tile;
        touchOffsetX = touch.clientX - tileRect.left;
        touchOffsetY = touch.clientY - tileRect.top;

        // Create a visual clone for dragging
        touchClone = tile.cloneNode(true);
        touchClone.style.position = 'fixed';
        touchClone.style.zIndex = '1000';
        touchClone.style.pointerEvents = 'none';
        touchClone.style.opacity = '0.85';
        touchClone.style.transform = 'none';
        touchClone.style.left = `${touch.clientX - touchOffsetX}px`;
        touchClone.style.top = `${touch.clientY - touchOffsetY}px`;
        document.body.appendChild(touchClone);

        tile.classList.add('dragging');
    }

    function handleTouchMove(e) {
        e.preventDefault();
        if (!touchClone) return;

        const touch = e.touches[0];
        touchClone.style.left = `${touch.clientX - touchOffsetX}px`;
        touchClone.style.top = `${touch.clientY - touchOffsetY}px`;

        // Highlight the field if over it
        const fieldRect = votingField.getBoundingClientRect();
        const isOverField = (
            touch.clientX >= fieldRect.left && touch.clientX <= fieldRect.right &&
            touch.clientY >= fieldRect.top && touch.clientY <= fieldRect.bottom
        );
        votingField.classList.toggle('drag-over', isOverField);
    }

    function handleTouchEnd(e) {
        if (!touchTile || !touchClone) return;

        const touch = e.changedTouches[0];
        const fieldRect = votingField.getBoundingClientRect();

        const isOverField = (
            touch.clientX >= fieldRect.left && touch.clientX <= fieldRect.right &&
            touch.clientY >= fieldRect.top && touch.clientY <= fieldRect.bottom
        );

        if (isOverField) {
            const x = ((touch.clientX - fieldRect.left) / fieldRect.width) * 100;
            const y = ((touch.clientY - fieldRect.top) / fieldRect.height) * 100;
            placeTile(touchTile.dataset.key, clamp(x, 0, 100), clamp(y, 0, 100));
        }

        // Cleanup
        touchTile.classList.remove('dragging');
        if (touchClone.parentNode) {
            touchClone.parentNode.removeChild(touchClone);
        }
        votingField.classList.remove('drag-over');
        touchTile = null;
        touchClone = null;
    }

    // ========================================
    // Tile Placement
    // ========================================

    function placeTile(key, x, y) {
        // Validate position
        const posResult = Validation.validateTilePosition(x, y);
        if (!posResult.valid) return;

        placements[key] = { x, y };

        // Find the original tile in staging and move it to the field
        let tile = votingField.querySelector(`.day-tile[data-key="${key}"]`);

        if (!tile) {
            // First placement — move from staging to field
            tile = stagingTiles.querySelector(`.day-tile[data-key="${key}"]`);
            if (!tile) return;

            // Remove from staging
            stagingTiles.removeChild(tile);

            // Add to field as positioned element
            tile.classList.add('placed');
            votingField.appendChild(tile);

            // Re-attach touch events for repositioning on the field
            tile.addEventListener('touchstart', handleTouchStart, { passive: false });
            tile.addEventListener('touchmove', handleTouchMove, { passive: false });
            tile.addEventListener('touchend', handleTouchEnd, { passive: false });
        }

        tile.style.left = `${x}%`;
        tile.style.top = `${y}%`;

        updatePlacementStatus();
    }

    function updatePlacementStatus() {
        const placed = Object.keys(placements).length;
        const total = pollDays.length;
        const remaining = total - placed;

        if (remaining > 0) {
            placementStatus.textContent = `${placed} of ${total} tiles placed. ${remaining} remaining.`;
            submitBtn.disabled = true;
        } else {
            placementStatus.textContent = `All ${total} tiles placed! Ready to submit.`;
            submitBtn.disabled = false;
        }
    }

    // ========================================
    // Submit
    // ========================================

    function setupSubmit() {
        submitBtn.addEventListener('click', handleSubmit);
    }

    async function handleSubmit() {
        clearFormErrors();

        // Validate name
        const nameResult = Validation.validateName(voterName.value);
        if (!nameResult.valid) {
            showFieldError('voter-name', 'name-error', nameResult.error);
            return;
        }

        // Validate email
        const emailResult = Validation.validateEmail(voterEmail.value);
        if (!emailResult.valid) {
            showFieldError('voter-email', 'email-error', emailResult.error);
            return;
        }

        // Build placements array
        const placementArray = pollDays.map(day => {
            const key = dayKey(day);
            const pos = placements[key];
            return {
                dayKey: key,
                x: pos ? Math.round(pos.x * 100) / 100 : undefined,
                y: pos ? Math.round(pos.y * 100) / 100 : undefined
            };
        });

        // Validate all placements
        const placementResult = Validation.validateAllPlacements(placementArray, pollDays);
        if (!placementResult.valid) {
            showStatus('error', placementResult.error);
            return;
        }

        // Build submission data
        const submission = {
            name: nameResult.sanitized,
            email: emailResult.sanitized,
            timestamp: new Date().toISOString(),
            pollConfig: pollDays,
            placements: placementArray.map(p => ({
                day: p.dayKey,
                preference: p.x,        // 0=least preferred, 100=most preferred
                availability: 100 - p.y  // Convert: 0%=top(always)→100% avail, 100%=bottom(never)→0% avail
            }))
        };

        // Submit
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
        showStatus('info', 'Submitting your vote...');

        try {
            const result = await API.submitVote(submission);
            if (result.success) {
                votingUI.style.display = 'none';
                successState.style.display = '';
            } else {
                showStatus('error', result.error || 'Submission failed. Please try again.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Vote';
            }
        } catch (err) {
            showStatus('error', 'Network error. Please check your connection and try again.');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Vote';
        }
    }

    function showFieldError(inputId, errorId, message) {
        const input = document.getElementById(inputId);
        const error = document.getElementById(errorId);
        input.parentElement.classList.add('has-error');
        error.textContent = message;
        input.focus();
    }

    function clearFormErrors() {
        document.querySelectorAll('.form-group').forEach(g => g.classList.remove('has-error'));
        submitStatus.className = 'status-message';
        submitStatus.style.display = 'none';
    }

    function showStatus(type, message) {
        submitStatus.className = `status-message ${type}`;
        submitStatus.textContent = message;
        submitStatus.style.display = 'block';
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    // Public API (for testing)
    return {
        init,
        _getPlacements: () => ({ ...placements }),
        _getPollDays: () => [...pollDays],
        _placeTile: placeTile,
        _clamp: clamp,
        _parsePollFromHash: parsePollFromHash
    };
})();

document.addEventListener('DOMContentLoaded', Voter.init);
