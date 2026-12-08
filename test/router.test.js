import { test } from 'vitest';
import assert from 'node:assert/strict';
import { patchHistory } from '../src/main-world.js';
import { watchNavigation } from '../src/lib/router.js';
import { makeDom, tick } from './helpers/dom.js';

test('fires once at start with the current path', () => {
  const { win } = makeDom(undefined, 'https://claude.ai/new');
  const seen = [];
  const stop = watchNavigation(win, (p) => seen.push(p), { pollMs: 10_000 });
  assert.deepEqual(seen, ['/new']);
  stop();
});

test('fires on cf:navigate after pushState, once per real change', () => {
  const { win } = makeDom(undefined, 'https://claude.ai/new');
  const seen = [];
  const stop = watchNavigation(win, (p) => seen.push(p), { pollMs: 10_000 });
  win.history.pushState({}, '', '/chat/c1');
  win.dispatchEvent(new win.Event('cf:navigate'));
  win.dispatchEvent(new win.Event('cf:navigate'));
  assert.deepEqual(seen, ['/new', '/chat/c1']);
  stop();
});

test('fires on popstate', () => {
  const { win } = makeDom(undefined, 'https://claude.ai/new');
  const seen = [];
  const stop = watchNavigation(win, (p) => seen.push(p), { pollMs: 10_000 });
  win.history.pushState({}, '', '/projects');
  win.dispatchEvent(new win.PopStateEvent('popstate'));
  assert.deepEqual(seen, ['/new', '/projects']);
  stop();
});

test('poll catches a change with no event', async () => {
  const { win } = makeDom(undefined, 'https://claude.ai/new');
  const seen = [];
  const stop = watchNavigation(win, (p) => seen.push(p), { pollMs: 20 });
  win.history.pushState({}, '', '/chat/c2');
  await tick(60);
  assert.deepEqual(seen, ['/new', '/chat/c2']);
  stop();
});

test('stop removes listeners and the poll', async () => {
  const { win } = makeDom(undefined, 'https://claude.ai/new');
  const seen = [];
  const stop = watchNavigation(win, (p) => seen.push(p), { pollMs: 20 });
  stop();
  win.history.pushState({}, '', '/chat/c3');
  win.dispatchEvent(new win.Event('cf:navigate'));
  await tick(60);
  assert.deepEqual(seen, ['/new']);
});

test('main-world script wraps pushState and replaceState and fires cf:navigate', () => {
  const { win } = makeDom();
  patchHistory(win);
  let n = 0;
  win.addEventListener('cf:navigate', () => n++);
  win.history.pushState({}, '', '/chat/x');
  win.history.replaceState({}, '', '/chat/y');
  assert.equal(n, 2);
  assert.equal(win.location.pathname, '/chat/y');
});
