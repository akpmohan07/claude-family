import { test } from 'vitest';
import assert from 'node:assert/strict';
import { validateNewMember } from '../src/lib/members.js';

const existing = [{ name: 'Sam', projectId: 'p1' }];

test('accepts a new name and Project', () => {
  assert.equal(validateNewMember({ name: 'Jo', projectId: 'p2' }, existing), null);
});

test('refuses an empty name or missing Project', () => {
  assert.equal(validateNewMember({ name: '  ', projectId: 'p2' }, existing), "Type the member's name.");
  assert.equal(validateNewMember({ name: 'Jo', projectId: '' }, existing), "Pick the member's Project.");
});

test('refuses a Project that is already a member space', () => {
  assert.equal(validateNewMember({ name: 'Jo', projectId: 'p1' }, existing), "That Project is already Sam's space.");
});

test('refuses a name that already has a space, ignoring case and spaces', () => {
  assert.equal(validateNewMember({ name: ' sam ', projectId: 'p2' }, existing), 'sam already has a space.');
});

test('a member name over 40 characters is refused', () => {
  assert.equal(validateNewMember({ name: 'x'.repeat(41) }, []), 'Use a name of 40 characters or fewer.');
});
