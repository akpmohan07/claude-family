import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spaceStatus, withStatus } from '../src/lib/space-status.js';

const base = '[Claude Family] This Project is Sam\'s private space on a shared Claude account.\n- You are talking with Sam.';

test('a space with only the privacy instructions is active', () => {
  assert.equal(spaceStatus(base), 'active');
  assert.equal(spaceStatus(''), 'active');
  assert.equal(spaceStatus(undefined), 'active');
});

test('each status line is read back', () => {
  for (const s of ['ended', 'removed', 'left']) assert.equal(spaceStatus(withStatus(base, s, 'note')), s);
});

test('a new status replaces the old one and keeps the other instructions', () => {
  const once = withStatus(base, 'left', 'Sam left.');
  const twice = withStatus(once, 'ended', 'Alex ended it.');
  assert.equal(spaceStatus(twice), 'ended');
  assert.equal(twice.match(/\[Claude Family (ended|removed|left)\]/g).length, 1);
  assert.ok(twice.includes(base));
  assert.ok(twice.startsWith('[Claude Family ended] Alex ended it.'));
});

test('active clears the status line', () => {
  assert.equal(withStatus(withStatus(base, 'removed', 'x'), 'active'), base);
});
