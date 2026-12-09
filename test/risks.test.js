import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderRisks } from '../src/ui/risks.js';
import { ownerRisks, CONSUMER_TERMS_URL } from '../src/lib/copy.js';
import { makeDom, tick } from './helpers/dom.js';

function setup() {
  const { doc } = makeDom();
  const box = doc.createElement('div');
  doc.body.append(box);
  const log = [];
  renderRisks(box, { onContinue: () => log.push('continue'), onBack: () => log.push('back') });
  const btn = (t) => [...box.querySelectorAll('button')].find((b) => b.textContent === t);
  return { doc, box, log, btn };
}

test('lists every risk with a heading and what can happen', () => {
  const t = setup();
  const items = [...t.box.querySelectorAll('.cf-risk')];
  assert.equal(items.length, ownerRisks().length);
  for (const [i, r] of ownerRisks().entries()) {
    assert.equal(items[i].querySelector('h3').textContent, r.title);
    assert.ok(items[i].textContent.includes(r.body));
  }
  assert.ok([...t.box.querySelectorAll('a')].some((a) => a.getAttribute('href') === CONSUMER_TERMS_URL && a.target === '_blank'));
});

test('Continue waits for "I understand these risks"; Not for me goes back', async () => {
  const t = setup();
  assert.equal(t.btn('Continue').disabled, true);
  const tickBox = t.box.querySelector('input[type="checkbox"]');
  tickBox.checked = true;
  tickBox.dispatchEvent(new t.doc.defaultView.Event('change'));
  assert.equal(t.btn('Continue').disabled, false);
  t.btn('Continue').click();
  t.btn('Not for me').click();
  await tick(5);
  assert.deepEqual(t.log, ['continue', 'back']);
});

test('the risks cover terms, privacy, connectors, usage, account access and breakage', () => {
  const titles = ownerRisks().map((r) => r.title).join(' | ');
  for (const word of [/terms/i, /lock/i, /Gmail|connectors/i, /limits/i, /settings|billing/i, /break/i]) assert.match(titles + ownerRisks().map((r) => r.body).join(' '), word);
});
