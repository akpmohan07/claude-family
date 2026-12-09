// Usage: node scripts/check-permissions.mjs [.output/chrome-mv3]  — run after `npm run build`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { auditPermissions } from './permission-audit.js';

const dir = process.argv[2] ?? '.output/chrome-mv3';
const files = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : [p]);
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const sources = files(dir).filter((f) => f.endsWith('.js')).map((f) => readFileSync(f, 'utf8'));
const { unused, undeclared, unknown } = auditPermissions(manifest, sources);
const problems = [
  ...unused.map((p) => `declared but never used: ${p}`),
  ...undeclared.map((p) => `used but not declared: ${p}`),
  ...unknown.map((p) => `no audit rule for: ${p} (add one to scripts/permission-audit.js)`),
];
if (problems.length) {
  console.error(`Permission audit failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Permission audit passed: ${[...(manifest.permissions ?? []), ...(manifest.host_permissions ?? [])].join(', ')}`);
