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
