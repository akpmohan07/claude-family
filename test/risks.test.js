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

test('only the critical risks: terms, privacy, connectors and memory, full account access', () => {
  const text = ownerRisks().map((r) => `${r.title} ${r.body}`).join(' ');
  assert.equal(ownerRisks().length, 4);
  for (const word of [/terms/i, /privacy/i, /Gmail/, /memory/i, /billing/i]) assert.match(text, word);
  assert.doesNotMatch(text, /claude\.ai update|own pages/i);
});

test('risks Family Spaces can reduce say how, without claiming a hard block', () => {
  const t = setup();
  const helps = [...t.box.querySelectorAll('.cf-risk-helps')].map((p) => p.textContent);
  assert.equal(helps.length, 3, 'privacy, connectors and memory, account access');
  assert.ok(helps.every((h) => h.startsWith('How Family Spaces helps:')));
  assert.ok(helps.some((h) => /not a hard block/.test(h)));
});
