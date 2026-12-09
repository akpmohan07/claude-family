import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderExplainer } from '../src/ui/explainer.js';
import { scenes, memberAgreement } from '../src/lib/copy.js';
import { makeDom } from './helpers/dom.js';

function setup(opts = {}) {
  const { doc } = makeDom();
  const box = doc.createElement('div');
  doc.body.append(box);
  let agreed = 0;
  const ex = renderExplainer(box, {
    rooms: [{ label: 'Alex' }, { label: 'Sam', self: true }, { label: null }],
    agreement: memberAgreement(),
    onAgree: () => agreed++,
    reducedMotion: false,
    autoMs: 0,
    ...opts,
  });
  const q = (s) => box.querySelector(s);
  const click = (label) => [...box.querySelectorAll('button')].find((b) => b.textContent === label).click();
  return { box, ex, q, click, agreed: () => agreed };
}

test('renders one room per person, labelled, plus an unlabelled others room', () => {
  const { box } = setup();
  const rooms = [...box.querySelectorAll('.cf-room')];
  assert.equal(rooms.length, 3);
  assert.deepEqual(rooms.map((r) => r.querySelector('.cf-room-name')?.textContent ?? null), ['Alex', 'Sam', null]);
  assert.ok(rooms[1].classList.contains('cf-self'));
  assert.ok(rooms[2].classList.contains('cf-others'));
  assert.equal(box.querySelectorAll('.cf-curtain').length, 2);
});

test('Next steps through the five scenes with the spec words', () => {
  const { q, click } = setup();
  const words = [];
  for (let i = 0; i < 5; i++) {
    words.push(q('.cf-words').textContent);
    assert.equal(q('.cf-stage').dataset.scene, String(i + 1));
    if (i < 4) click('Next');
  }
  assert.deepEqual(words, scenes().map((s) => s.words));
});

test('Back from scene 1 stays at scene 1', () => {
  const { q, click } = setup();
  click('Back');
  assert.equal(q('.cf-stage').dataset.scene, '1');
});

test('agreement is a checklist: I agree unlocks only when every box is ticked, and fires once', () => {
  const { q, click, agreed } = setup();
  assert.equal(q('.cf-agreement').hidden, true);
  for (let i = 0; i < 4; i++) click('Next');
  assert.equal(q('.cf-agreement').hidden, false);
  const boxes = [...q('.cf-agreement').querySelectorAll('input[type="checkbox"]')];
  assert.deepEqual([...q('.cf-agreement').querySelectorAll('label')].map((l) => l.textContent), memberAgreement());
  assert.equal(boxes.length, 3);
  const agree = [...q('.cf-agreement').querySelectorAll('button')].find((b) => b.textContent === 'I agree');
  assert.equal(agree.disabled, true);
  boxes.slice(0, 2).forEach((b) => b.click());
  assert.equal(agree.disabled, true);
  click('I agree');
  assert.equal(agreed(), 0);
  boxes[2].click();
  assert.equal(agree.disabled, false);
  click('I agree');
  click('I agree');
  assert.equal(agreed(), 1);
});

test('each room has a person, and the curtain has a rod and pleats', () => {
  const { box } = setup();
  assert.equal(box.querySelectorAll('.cf-room .cf-person').length, 3);
  assert.ok(box.querySelector('.cf-rod'));
  for (const c of box.querySelectorAll('.cf-curtain')) assert.ok(c.querySelector('.cf-fold'));
});

test('Replay returns to scene 1', () => {
  const { q, click } = setup();
  click('Next');
  click('Next');
  click('Replay');
  assert.equal(q('.cf-stage').dataset.scene, '1');
});

test('reduced motion shows still frames', () => {
  const { q } = setup({ reducedMotion: true });
  assert.ok(q('.cf-explainer').classList.contains('cf-still'));
});

test('uses no Anthropic or Claude spark artwork', () => {
  const { box } = setup();
  assert.doesNotMatch(box.innerHTML, /spark|anthropic|claude-logo/i);
});

test('a notice with a link shows above the agreement, and an agreement line can carry a link', async () => {
  const { termsNotice, ownerAgreement, CONSUMER_TERMS_URL } = await import('../src/lib/copy.js');
  const t = setup({ agreement: ownerAgreement(), notice: termsNotice() });
  const notice = t.q('.cf-agreement .cf-notice');
  assert.ok(notice, 'notice inside the agreement');
  const links = [...t.box.querySelectorAll('.cf-agreement a')];
  assert.ok(links.length >= 2);
  for (const a of links) {
    assert.equal(a.getAttribute('href'), CONSUMER_TERMS_URL);
    assert.equal(a.target, '_blank');
    assert.equal(a.rel, 'noopener noreferrer');
  }
  const boxes = [...t.box.querySelectorAll('.cf-agreement input[type="checkbox"]')];
  assert.equal(boxes.length, ownerAgreement().length);
});
