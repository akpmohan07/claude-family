import { test } from 'vitest';
import assert from 'node:assert/strict';
import { auditPermissions } from '../scripts/permission-audit.js';

const manifest = (permissions, host_permissions = [], content_scripts = []) => ({ permissions, host_permissions, content_scripts });

test('passes when every declared permission is used and every used API is declared', () => {
  const r = auditPermissions(manifest(['storage', 'tabs'], ['https://claude.ai/*'], [{ matches: ['https://claude.ai/*'] }]), ['chrome.storage.local.get(x); chrome.tabs.query({})']);
  assert.deepEqual(r, { unused: [], undeclared: [], unknown: [] });
});

test('reports a declared permission that no code uses', () => {
  const r = auditPermissions(manifest(['storage', 'scripting']), ['chrome.storage.local.set({})']);
  assert.deepEqual(r.unused, ['scripting']);
});

test('reports an API used without its permission', () => {
  const r = auditPermissions(manifest(['storage']), ['chrome.storage.local.set({}); chrome.alarms.create("x", {})']);
  assert.deepEqual(r.undeclared, ['alarms']);
});

test('a host permission counts as used when a content script matches it or code calls that host', () => {
  assert.deepEqual(auditPermissions(manifest([], ['https://claude.ai/*'], [{ matches: ['https://claude.ai/*'] }]), ['']).unused, []);
  assert.deepEqual(auditPermissions(manifest([], ['https://example.com/*']), ['fetch("https://example.com/a")']).unused, []);
  assert.deepEqual(auditPermissions(manifest([], ['https://other.org/*']), ['']).unused, ['https://other.org/*']);
});

test('a permission with no rule is reported so the rule list stays honest', () => {
  assert.deepEqual(auditPermissions(manifest(['nativeMessaging']), ['']).unknown, ['nativeMessaging']);
});
