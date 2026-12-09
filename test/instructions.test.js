import { test } from 'vitest';
import assert from 'node:assert/strict';
import { withFamilyBlock, withoutFamilyBlock } from '../src/lib/instructions.js';
import { spaceInstructions, familyRules } from '../src/lib/copy.js';

const BLOCK = spaceInstructions();

test('the block is wrapped in <profile-instructions> tags around the rules, worded neutrally', () => {
  assert.equal(BLOCK, `<profile-instructions>\n${familyRules()}\n</profile-instructions>`);
  assert.doesNotMatch(BLOCK, /family|Claude Family|shared|who else|other people/i);
  assert.doesNotMatch(BLOCK, /You are talking with/);
});

test('the block goes on top of empty instructions', () => {
  assert.equal(withFamilyBlock(''), BLOCK);
  assert.equal(withFamilyBlock(undefined), BLOCK);
});

test('an old [Claude Family] block is replaced with the tagged one, own text kept below', () => {
  const old = "[Claude Family] This Project is Test's private space on a shared Claude account.\n- You are talking with Test.\n- Don't say who else uses this account.\n\nAnswer in Tamil.";
  assert.equal(withFamilyBlock(old), `${BLOCK}\n\nAnswer in Tamil.`);
});

test('an older <claude-family-instruction> block is replaced with the new one', () => {
  const old = '<claude-family-instruction>\nold rules\n\nmore\n</claude-family-instruction>\n\nMy notes';
  assert.equal(withFamilyBlock(old), `${BLOCK}\n\nMy notes`);
  assert.equal(withoutFamilyBlock(old), 'My notes');
});

test('a removed or edited tagged block is restored; blank lines inside it do not matter; nothing duplicates', () => {
  assert.equal(withFamilyBlock('Answer in Tamil.'), `${BLOCK}\n\nAnswer in Tamil.`);
  const edited = '<profile-instructions>\nsomething else\n\nmore\n</profile-instructions>\n\nMy notes';
  assert.equal(withFamilyBlock(edited), `${BLOCK}\n\nMy notes`);
  const once = withFamilyBlock('My notes');
  assert.equal(withFamilyBlock(once), once);
  assert.equal(withFamilyBlock(`My notes\n\n${BLOCK}`), `${BLOCK}\n\nMy notes`, 'moved block goes back on top');
});

test('withoutFamilyBlock leaves only the member\'s own text', () => {
  assert.equal(withoutFamilyBlock(`${BLOCK}\n\nMy notes`), 'My notes');
  assert.equal(withoutFamilyBlock("[Claude Family] old\n- line\n\nMy notes"), 'My notes');
  assert.equal(withoutFamilyBlock(BLOCK), '');
});

test('the rules forbid connectors such as Gmail even when asked', async () => {
  const { familyRules } = await import('../src/lib/copy.js');
  assert.match(familyRules(), /connectors/);
  assert.match(familyRules(), /Gmail/);
  assert.match(familyRules(), /even if asked/);
});

test('a custom rules text goes inside the tags instead of the default', () => {
  assert.equal(withFamilyBlock('My notes', 'Be kind.'), '<profile-instructions>\nBe kind.\n</profile-instructions>\n\nMy notes');
  assert.equal(withoutFamilyBlock('<profile-instructions>\nBe kind.\n</profile-instructions>\n\nMy notes'), 'My notes');
});
