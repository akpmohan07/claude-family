// Store screenshots (1280×800) of the extension's own pages, with sample family data.
// Usage: npm run build && node scripts/store-screenshots.mjs  → docs/store-listings/screenshots/*.png
// claude.ai views need a signed-in profile, so they are taken by hand.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import * as F from '../src/lib/family.js';

const EXT = join(process.cwd(), '.output', 'chrome-mv3');
const OUT = join(process.cwd(), 'docs', 'store-listings', 'screenshots');
mkdirSync(OUT, { recursive: true });

// Sample family: generic names only.
let t = Date.now() - 3 * 24 * 3_600_000; // recent, so "Events this week" counts them
let n = 0;
const ctx = () => ({ now: new Date((t += 3_600_000)).toISOString(), newId: (p) => `${p}-${(++n).toString(16).padStart(8, '0')}` });
const P = { sam: '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10', trip: '1c0f3d52-6e8b-4a4f-8b32-7d9e3f5a8b21', jo: '2d1a4e63-7f9c-4b5a-9c43-8e0f4a6b9c32', home: '3e2b5f74-809d-4c6b-8d54-9f105b7cad43' };
let doc = F.newFamily('Alex', ctx());
const add = (name) => { const r = F.addMember(doc, name, ctx()); doc = r.doc; return r.memberId; };
const sam = add('Sam');
const jo = add('Jo');
const riya = add('Riya');
const share = (id, name) => { doc = F.shareProject(doc, { projectId: id, name }, ctx()); };
share(P.sam, "Sam's space");
share(P.jo, "Jo's space");
share(P.trip, 'Family trip');
share(P.home, 'Homework help');
for (const [m, p] of [[sam, P.sam], [jo, P.jo], [sam, P.trip], [jo, P.trip], [riya, P.trip], [riya, P.home]]) doc = F.grantAccess(doc, m, p, ctx());
doc = F.setAccessStatus(doc, jo, P.trip, 'deactivated', ctx());

async function withExtension(storage, shots) {
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const id = worker.url().split('/')[2];
  await worker.evaluate(async (s) => { await chrome.storage.local.clear(); await chrome.storage.local.set(s); }, storage);
  for (const p of context.pages()) if (p.url().includes('welcome.html')) await p.close();
  const page = await context.newPage();
  for (const { file, path, waitFor } of shots) {
    await page.goto('about:blank'); // a #section change alone doesn't reload the console
    await page.goto(`chrome-extension://${id}/${path}`);
    await page.waitForSelector(waitFor, { timeout: 40_000 });
    // No claude.ai sign-in here: hide the "showing this browser's copy" note and any toasts.
    await page.addStyleTag({ content: '.cf-note, #cf-toasts { display: none !important; }' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, file) });
    console.log('saved', file);
  }
  await context.close();
}

const owner = { role: 'owner', ownerName: 'Alex', familyId: 'fam1', browserId: 'b1', agreedAt: 't', family: doc, instructionsVersion: 99 };
await withExtension(owner, [
  { file: '1-owner-overview.png', path: 'options.html#overview', waitFor: '.cf-stat' },
  { file: '2-owner-members.png', path: 'options.html#members', waitFor: '.cf-table' },
  { file: '3-owner-member-detail.png', path: `options.html#members/${sam}`, waitFor: '.cf-tabs' },
  { file: '4-owner-shared-projects.png', path: 'options.html#projects', waitFor: '.cf-table' },
]);
await withExtension({ ...owner, onboarding: { step: 'risks', role: 'owner', members: [] } }, [
  { file: '5-owner-before-you-share.png', path: 'welcome.html', waitFor: '.cf-risks' },
]);
const member = { role: 'member', ownerName: 'Alex', memberName: 'Jo', familyId: 'fam1', memberId: jo, browserId: 'b2', agreedAt: 't', family: doc };
await withExtension(member, [
  { file: '6-member-your-projects.png', path: 'options.html#projects', waitFor: '.cf-card-row' },
]);
