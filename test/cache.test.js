import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createChatCache } from '../src/lib/cache.js';

test('refresh loads ids', async () => {
  const c = createChatCache({ load: async () => ['a', 'b'] });
  assert.equal(c.has('a'), false);
  await c.refresh();
  assert.equal(c.has('a'), true);
  assert.equal(c.size, 2);
});

test('refresh never drops an id added locally', async () => {
  const c = createChatCache({ load: async () => ['a'] });
  c.add('new1');
  await c.refresh();
  assert.equal(c.has('new1'), true);
  assert.equal(c.has('a'), true);
});

test('a cache starts from saved IDs and saves after each refresh', async () => {
  const saved = [];
  const c = createChatCache({ load: async () => ['b'], saved: ['a'], onSave: (ids) => saved.push(ids) });
  assert.equal(c.has('a'), true);
  await c.refresh();
  assert.deepEqual(saved, [['a', 'b']]);
});
