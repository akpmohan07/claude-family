import { test } from 'vitest';
import assert from 'node:assert/strict';
import { lockMemoryToggle } from '../src/page/memory-lock.js';
import { makeDom, tick } from './helpers/dom.js';

// Shape captured from claude.ai's Memory dialog (docs/api-notes.md).
const dialog = (checked = 'false') => `
<div role="dialog" id="mem">
  <h2>Memory</h2>
  <div role="group" aria-labelledby="lbl">
    <div><span id="lbl">Use account memory</span><p>Allow Claude to share memory between this project and your chats outside of projects.</p></div>
    <div><span role="switch" id="sw" aria-checked="${checked}" aria-labelledby="lbl" tabindex="0"></span><input type="checkbox" id="cb"></div>
  </div>
</div>`;

function setup(html = dialog()) {
  const { doc, win } = makeDom(`<!doctype html><body>${html}</body>`);
  const sw = () => doc.getElementById('sw');
  // claude.ai's own handler: flips the switch.
  doc.addEventListener('click', (e) => {
    if (e.target.id === 'sw') sw().setAttribute('aria-checked', sw().getAttribute('aria-checked') === 'true' ? 'false' : 'true');
  });
  doc.addEventListener('keydown', (e) => {
    if (e.target.id === 'sw' && (e.key === ' ' || e.key === 'Enter')) sw().setAttribute('aria-checked', 'true');
  });
  return { doc, win, sw };
}

test('disables the toggle and shows who can change it', () => {
  const { doc, sw } = setup();
  assert.equal(lockMemoryToggle(doc, { ownerName: 'Alex' }), true);
  assert.equal(sw().getAttribute('aria-disabled'), 'true');
  assert.equal(doc.getElementById('cb').disabled, true);
  assert.equal(doc.querySelector('.cf-lock-note').textContent, 'Only Alex can change this.');
});

test('clicks and Space/Enter do not change it', () => {
  const { doc, win, sw } = setup();
  lockMemoryToggle(doc, { ownerName: 'Alex' });
  sw().click();
  sw().dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  sw().dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(sw().getAttribute('aria-checked'), 'false');
});

test('calling twice adds one note; a re-mounted dialog is locked again', async () => {
  const { doc, sw } = setup();
  lockMemoryToggle(doc, { ownerName: 'Alex' });
  lockMemoryToggle(doc, { ownerName: 'Alex' });
  assert.equal(doc.querySelectorAll('.cf-lock-note').length, 1);
  doc.getElementById('mem').remove();
  doc.body.insertAdjacentHTML('beforeend', dialog('true'));
  assert.equal(lockMemoryToggle(doc, { ownerName: 'Alex' }), true);
  sw().click();
  assert.equal(sw().getAttribute('aria-checked'), 'true');
  assert.equal(doc.querySelectorAll('.cf-lock-note').length, 1);
});

test('leaves other switches alone and reports when no toggle is present', () => {
  const { doc } = setup(`<div role="dialog"><div role="group" aria-labelledby="o"><span id="o">Something else</span><span role="switch" id="other" aria-labelledby="o"></span></div></div>`);
  assert.equal(lockMemoryToggle(doc, { ownerName: 'Alex' }), false);
  assert.equal(doc.getElementById('other').getAttribute('aria-disabled'), null);
});

test('the Instructions edit buttons are locked with the same note', async () => {
  const { lockInstructions } = await import('../src/page/memory-lock.js');
  const { doc } = makeDom('<!doctype html><body><main><div id="row"><div><span>Instructions</span><button aria-label="Edit instructions" id="e1"></button></div><button id="e2">Edit</button></div></main></body>');
  assert.equal(lockInstructions(doc, { ownerName: 'Alex' }), true);
  assert.ok(doc.getElementById('row').hasAttribute('data-cf-locked'));
  assert.equal(doc.getElementById('e1').getAttribute('aria-disabled'), 'true');
  assert.equal(doc.getElementById('e2').getAttribute('aria-disabled'), 'true');
  assert.match(doc.body.textContent, /Only Alex can change this\./);
});
