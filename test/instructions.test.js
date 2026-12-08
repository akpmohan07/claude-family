import { test } from 'vitest';
import assert from 'node:assert/strict';
import { withFamilyBlock } from '../src/lib/instructions.js';
import { spaceInstructions } from '../src/lib/copy.js';

const BLOCK = spaceInstructions();

test('the Claude Family lines go on top of empty instructions', () => {
  assert.equal(withFamilyBlock(''), BLOCK);
  assert.equal(withFamilyBlock(undefined), BLOCK);
});

test('an old block naming one member is replaced, the member\'s own text kept below', () => {
  const old = "[Claude Family] This Project is Test's private space on a shared Claude account.\n- You are talking with Test.\n- Don't say who else uses this account.\n\nAnswer in Tamil.";
  assert.equal(withFamilyBlock(old), `${BLOCK}\n\nAnswer in Tamil.`);
});

test('removed lines come back; edited lines are restored; nothing is duplicated', () => {
  assert.equal(withFamilyBlock('Answer in Tamil.'), `${BLOCK}\n\nAnswer in Tamil.`);
  const edited = BLOCK.split('\n').slice(0, 2).join('\n') + '\n\nMy notes';
  assert.equal(withFamilyBlock(edited), `${BLOCK}\n\nMy notes`);
  const once = withFamilyBlock('My notes');
  assert.equal(withFamilyBlock(once), once);
});

test('the block speaks to shared Projects, not one named member', () => {
  assert.doesNotMatch(BLOCK, /You are talking with/);
  assert.match(BLOCK, /^\[Claude Family\]/);
});
