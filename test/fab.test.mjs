import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPosition, isDrag } from '../src/fab.js';

test('position stays inside viewport with margin', () => {
    assert.deepEqual(clampPosition({ x: -50, y: -10 }, 48, 400, 800), { x: 8, y: 8 });
    assert.deepEqual(clampPosition({ x: 1000, y: 1000 }, 48, 400, 800), { x: 344, y: 744 });
    assert.deepEqual(clampPosition({ x: 100, y: 200 }, 48, 400, 800), { x: 100, y: 200 });
});

test('bad saved position falls back to bottom-right', () => {
    assert.deepEqual(clampPosition(null, 48, 400, 800), { x: 344, y: 664 });
    assert.deepEqual(clampPosition({ x: 'a', y: NaN }, 48, 400, 800), { x: 344, y: 664 });
});

test('small moves are clicks, larger moves are drags', () => {
    assert.equal(isDrag({ x: 0, y: 0 }, { x: 3, y: 4 }), false);
    assert.equal(isDrag({ x: 0, y: 0 }, { x: 6, y: 0 }), true);
});
