import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ownerCss, memberCss, applyRules } from '../src/page/rules.js';
import { makeDom } from './helpers/dom.js';

test('owner rules hide member chats everywhere and member Projects in sidebars', () => {
  const css = ownerCss({ memberChatIds: ['m1', 'm2'], memberProjectIds: ['p1'], scopeToSidebar: false });
  assert.match(css, /a\[href\*="\/chat\/m1"\]/);
  assert.match(css, /a\[href\*="\/chat\/m2"\]/);
  assert.match(css, /\[data-testid="sidebar"\] a\[href\*="\/project\/p1"\]/);
  assert.match(css, /display: none !important/);
});

test('owner rules stay in the sidebar while the owner has opened a member page', () => {
  const css = ownerCss({ memberChatIds: ['m1'], memberProjectIds: ['p1'], scopeToSidebar: true });
  for (const rule of css.split('}').filter((r) => r.includes('/chat/m1'))) assert.match(rule, /\[data-testid="sidebar"\]|nav\[aria-label="Sidebar"\]/);
});

test('member rules keep only their Project, their chats and the collapse button', () => {
  const css = memberCss({ projectIds: ['p1'], chatIds: ['c1', 'c2'] });
  assert.match(css, /\[data-testid="sidebar"\] a\[href\]:not\(\[href\*="\/project\/p1"\]\):not\(\[href\*="\/chat\/c1"\]\):not\(\[href\*="\/chat\/c2"\]\)/);
  assert.match(css, /button:not\(\[aria-label="Hide sidebar"\]\):not\(\[aria-label="Show sidebar"\]\)/);
  assert.match(css, /a\[href\*="\/chat\/"\]:not\(\[href\*="\/chat\/c1"\]\):not\(\[href\*="\/chat\/c2"\]\)/);
  assert.match(css, /a\[href\*="\/project\/"\]:not\(\[href\*="\/project\/p1"\]\)/);
  assert.match(css, /a\[href="\/new"\]/);
});

test('ids are escaped so a strange id cannot break out of the selector', () => {
  const css = memberCss({ projectIds: ['p"1'], chatIds: [] });
  assert.match(css, /\/project\/p\\"1/);
});

test('applyRules keeps one style element and replaces its text', () => {
  const { doc } = makeDom();
  applyRules(doc, 'a{}');
  applyRules(doc, 'b{}');
  const styles = doc.querySelectorAll('style#cf-rules');
  assert.equal(styles.length, 1);
  assert.equal(styles[0].textContent, 'b{}');
});

test('member rules also hide the Chat/Code mode switch box in the sidebar', () => {
  const css = memberCss({ projectIds: ['p1'], chatIds: [] });
  assert.match(css, /\[data-testid="sidebar"\] \[role="radiogroup"\]/);
  assert.match(css, /nav\[aria-label="Sidebar"\] \[aria-label="Mode"\]/);
});

test('member rules remove the whole left bar and give the page its width back', () => {
  const css = memberCss({ projectIds: ['p1'], chatIds: [] });
  assert.match(css, /\[data-testid="sidebar"\],\s*nav\[aria-label="Sidebar"\],\s*aside\[aria-label="Sidebar"\]/);
  assert.match(css, /div:has\(> div > #page\)/);
  assert.match(css, /#page \{ margin-left: 0 !important; \}/);
});

test('member rules hide Project pinning and move-to-project, but keep chat pinning', () => {
  const css = memberCss({ projectIds: ['p1'], chatIds: [] });
  for (const s of ['[data-testid="move-to-project-trigger"]', 'button[aria-label="Pin project"]', 'button[aria-label="Unpin project"]']) assert.ok(css.includes(s), s);
  assert.ok(!css.includes('pin-session-trigger'));
  assert.ok(!css.includes('button[aria-label^="Pin"]'));
});

test('member rules keep every allowed Project visible', () => {
  const css = memberCss({ projectIds: ['p1', 'p2'], chatIds: [] });
  assert.match(css, /a\[href\*="\/project\/"\]:not\(\[href\*="\/project\/p1"\]\):not\(\[href\*="\/project\/p2"\]\)/);
});
