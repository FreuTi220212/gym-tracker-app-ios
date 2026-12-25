import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropIndex, slide } from '../src/sort.ts';

const h = [100, 50, 200];

test('a dragged row lands where its leading edge passed the middle of a neighbour', () => {
  assert.deepEqual([0, 30, 40, 150, 200].map(dy => dropIndex(h, 10, 0, dy)), [0, 0, 1, 1, 2]);
  assert.deepEqual([0, -30, -40, -130].map(dy => dropIndex(h, 10, 2, dy)), [2, 2, 1, 0]);
});

test('the others make room and the held row gets exactly the free place', () => {
  assert.deepEqual([0, 1, 2].map(i => slide(h, 10, 0, 2, i)), [270, -110, -110]);
  assert.deepEqual([0, 1, 2].map(i => slide(h, 10, 2, 0, i)), [210, 210, -170]);
  assert.deepEqual([0, 1, 2].map(i => slide(h, 10, 1, 1, i)), [0, 0, 0]);
});
