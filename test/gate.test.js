import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createGate } from '../src/lib/gate.js';
import { fakeArea } from './helpers/fakes.js';

test('the gate lets one check through per 5 minutes, shared by every tab using the same storage', async () => {
  let now = 1_000_000;
  const area = fakeArea();
  const tabA = createGate(area, 'family', { now: () => now });
  const tabB = createGate(area, 'family', { now: () => now });
  assert.equal(await tabA.pass(), true);
  assert.equal(await tabB.pass(), false, 'another tab within 5 minutes');
  now += 4 * 60_000;
  assert.equal(await tabA.pass(), false);
  now += 60_000;
  assert.equal(await tabB.pass(), true);
  assert.equal(await createGate(area, 'chats', { now: () => now }).pass(), true, 'gates are separate by name');
});
