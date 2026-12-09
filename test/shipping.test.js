import { test } from 'vitest';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// The code that ships must not carry anyone's personal name (marketplace build). The names to look
// for are private, so they live in an untracked file: test/.private-names.txt, one per line.
const root = new URL('..', import.meta.url).pathname;
const namesFile = join(root, 'test', '.private-names.txt');
const names = existsSync(namesFile) ? readFileSync(namesFile, 'utf8').split('\n').map((n) => n.trim()).filter(Boolean) : [];
const SHIPPED = ['entrypoints', 'src', 'wxt.config.ts', 'package.json'];
const files = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : [p]);

test.skipIf(!names.length)('shipped files contain no personal names', () => {
  const pattern = new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
  for (const f of SHIPPED.flatMap((p) => files(join(root, p)))) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), pattern, f);
  }
});
