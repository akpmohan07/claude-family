import { test } from 'vitest';
import assert from 'node:assert/strict';
import { busyButton, toast } from '../src/ui/busy.js';
import { makeDom, tick } from './helpers/dom.js';

test('a busy button is disabled while its action runs, ignores extra clicks, then comes back', async () => {
  const { doc } = makeDom();
  let release;
  let calls = 0;
  const b = busyButton(doc, 'Save', () => { calls++; return new Promise((r) => (release = r)); }, 'cf-btn');
  doc.body.append(b);
  b.click();
  await tick(1);
  assert.equal(b.disabled, true);
  assert.ok(b.classList.contains('cf-busy'));
  assert.equal(b.getAttribute('aria-busy'), 'true');
  b.click();
  b.click();
  assert.equal(calls, 1);
  release();
  await tick(5);
  assert.equal(b.disabled, false);
  assert.ok(!b.classList.contains('cf-busy'));
});

test('a failing action still re-enables the button and shows an error toast', async () => {
  const { doc } = makeDom();
  const b = busyButton(doc, 'Save', async () => { throw new Error('claude.ai did not answer.'); }, 'cf-btn');
  doc.body.append(b);
  b.click();
  await tick(5);
  assert.equal(b.disabled, false);
  const t = doc.querySelector('.cf-toast');
  assert.equal(t.textContent, 'claude.ai did not answer.');
  assert.ok(t.classList.contains('cf-toast-error'));
});

test('toasts stack in one region, are announced, and go away on their own', async () => {
  const { doc } = makeDom();
  toast(doc, 'Jo deactivated', { ms: 10 });
  toast(doc, 'Sam can open Trip', { ms: 10 });
  const region = doc.getElementById('cf-toasts');
  assert.equal(region.getAttribute('aria-live'), 'polite');
  assert.equal(region.children.length, 2);
  await tick(40);
  assert.equal(region.children.length, 0);
});
