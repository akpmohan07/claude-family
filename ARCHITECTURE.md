# Architecture

Architecture reference and contribution guide for Family Spaces for Claude (repo: claude-family). This file is the source of truth;
`CLAUDE.md` points here.

## What it is

A Chrome extension (Manifest V3) that splits one shared claude.ai login into an **Owner** view and
locked **Member** views. Product spec: [`docs/spec.md`](docs/spec.md). Family data model:
[`docs/schema/`](docs/schema/README.md). Dropped and parked ideas: [`docs/wont-build.md`](docs/wont-build.md).

## Development

Built with **WXT** (wxt.dev), plain JavaScript. `manifest.json` is generated from `wxt.config.ts`
plus each entrypoint's own options — don't hand-edit a manifest.

- `npm run dev` — WXT dev browser with hot reload
- `npm run build` — production build into `.output/chrome-mv3/` (load this folder unpacked)
- `npm test` / `npm run test:coverage` — Vitest unit tests; coverage floors in `vitest.config.js`
- `npm run test:e2e` — build, then Playwright smoke tests in a headed Chromium
- `npm run zip` / `npm run zip:firefox` — store zips (Chrome/Edge; Firefox plus sources zip)

CI (`.github/workflows/ci.yml`): `unit` (tests + coverage floors + build) is the merge gate; `e2e`
runs on every push but never blocks.

## Layout

```
entrypoints/
  background.js            service worker → src/background.js (install, uninstall URL, re-enable sign-out)
  claude.content.js        claude.ai, isolated world → src/content.js (relay, sign-out, Owner/Member view)
  claude-nav.content.js    claude.ai, page world → src/main-world.js (reports pushState as cf:navigate)
  welcome/                 onboarding page (welcome.html)
  options/                 options console (options.html): Owner and Member
src/
  lib/    pure logic and claude.ai access: api, relay, storage, flow, invite, paths, cache, copy, signout
  page/   what runs on claude.ai: owner view, member view, pause, rules (stylesheet hiding), locks
  ui/     extension-page UI: console/ (shell, owner, member, family-service), add-member, explainer, confirm dialog, themes
test/     Vitest unit tests (jsdom built per test in test/helpers/dom.js)
e2e/      Playwright: loads .output/chrome-mv3 into Chromium
```

## How it works

- **Extension pages never call claude.ai themselves.** They message the content script in a
  claude.ai tab (`src/lib/relay.js`), which calls the internal API with the page's own login.
  Endpoints are recorded in [`docs/api-notes.md`](docs/api-notes.md); they are undocumented, so
  re-check them before each release.
- **Hiding is a stylesheet**, not class toggling: `src/page/rules.js` writes `<style id="cf-rules">`
  rules matched by `href`, so claude.ai's re-renders can't undo them. Elements are matched by
  `data-testid`, ARIA and `href`, never generated class names.
- **Owner view** fails open (claude.ai keeps working if the extension can't start); **Member view**
  fails closed (the page stays covered).
- **Family data** ([`docs/schema/`](docs/schema/README.md)): one `owner.json` knowledge file in a
  "Family Spaces" data Project (older setups: "Claude Family"). `src/lib/family.js` is the pure model (every change returns a new
  document and logs an activity event); `src/lib/family-store.js` reads the newest valid copy and
  writes by create-then-delete; only the options console writes (`ui/console/family-service.js`
  re-reads before each change). Every browser caches its last copy in `chrome.storage.local`; the
  content script re-reads it on load, when the tab comes back into view and on window focus
  (`src/lib/family-sync.js`; Owner tabs only watch the local copy) and reloads the page
  when what the view depends on changes.
- **The 5-minute gate** (`src/lib/gate.js`): every trigger that would fetch from claude.ai (page load,
  tab back into view, window focus) passes one gate per kind of data (`family`, `chats`), shared by all
  tabs through `chrome.storage.local`. Inside the gate, pages use what is saved: the family copy and
  chat IDs per Project (IDs only). Only when nothing is saved yet does a page fetch regardless. Chats
  not in the saved lists are still checked one by one as they appear, so a closed gate never shows a
  member's chat.
- **Member access** = member, shared Project and that access all `active`, and the family `active`.
  Otherwise the member view shows a full-page cover (paused / ended) with Leave member mode.
- **Sign-out** is verified: the extension opens `/logout`, clicks Log out only when it set a
  pending flag, and confirms the session is gone.

## Conventions

- Functional core / imperative shell: logic lives in small modules with injected dependencies so it
  can be unit-tested in jsdom; entrypoints only wire `chrome` in.
- Every user-facing string is in `src/lib/copy.js`. App text says "the Owner" / "the Member";
  names appear only where people must be told apart. Pronouns for members are "they/their".
- No personal names, emails, account or Project IDs in the repo. `test/shipping.test.js` checks
  shipped code against an untracked `test/.private-names.txt`.
- Work flows Issue → branch (`feat/…`, `fix/…`, `chore/…`) → PR with `Closes #N`.
