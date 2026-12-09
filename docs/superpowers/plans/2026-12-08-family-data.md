# Family data and options console Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace per-browser member lists and the Project-instructions status line with one Owner-written `owner.json` (family, members, shared Projects, access, activity) that every browser reads, and rebuild the options page as an Owner/Member console.

**Architecture:** A pure model (`src/lib/family.js`) does every mutation and query on the `owner.json` document and appends activity. `src/lib/family-store.js` reads and writes it as a claude.ai knowledge file in a "Claude Family" data Project, through the existing content-script relay. The claude.ai views read a cached copy from `chrome.storage.local` that the content script refreshes on load and every 60 s; the options console is the only writer.

**Tech Stack:** WXT 0.20, plain JS, Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-family-data-design.md` (schema: `docs/schema/`, look: `dev/options-preview.html`). Issue #2. Branch `feat/family-data` off `main` after PR #3 merges.

## Global Constraints

- File name `owner.json`; data Project name `Claude Family`, memory sharing off; only the Owner's options page writes it.
- Update = create new copy, then delete every older copy named `owner.json`; readers take the newest valid copy by `created_at`.
- Every document written must pass `validateFamily` (mirrors `docs/schema/owner.schema.json`): `schema: "claude-family/owner"`, `v: 1`, member ids `^m-[0-9a-f]{6,}$`, activity ids `^a-[0-9a-f]{8,}$`, statuses `active|deactivated` (family `active|ended`), activity capped at 500 (oldest dropped).
- Activity event shape `{ id, at, action, refs: { memberId?, projectId? }, note? }`, `action` matches `^[a-z]+\.[a-z]+$`.
- Delete is offered only on something `deactivated`; every deactivate/delete/leave goes through `askConfirm` (src/ui/confirm.js).
- A Member can open a Project only while member, Project and that access are all `active` and the family is `active`.
- Member browsers refresh `owner.json` on load and every 60 000 ms.
- All copy lives in `src/lib/copy.js`; app text says "the Owner" / "the Member"; names only where people must be told apart; member pronoun "they".
- No personal names, emails, account or Project IDs in the repo (tests use Alex / Sam / Jo / Riya).
- Button classes: `cf-primary` (clay, main action), `cf-good` (reactivate), `cf-warn` (deactivate), `cf-danger` (delete, leave), default grey.

## Review Focus

1. Two `owner.json` copies exist (a write interrupted between create and delete) → readers take the newest; the next write deletes both older copies. (Task 3)
2. A copy that isn't valid JSON or fails `validateFamily` (someone edited the file in claude.ai) → readers skip it and use the newest valid copy; a Member browser that never read a valid copy stays covered. (Tasks 3, 6)
3. A Member is on a chat in a Project whose access was just deactivated → the next refresh reloads them to the paused page or another allowed Project, never a redirect loop. (Task 6)
4. The data Project was deleted in claude.ai while the Owner's browser still has a cached document → the console says the family data is missing and offers "Restore from this browser", which recreates the Project and writes the cached copy. (Tasks 3, 7)
5. A v1 invite code whose Project is now shared with two members → the member is resolved by matching the invite's `memberName` (case- and space-insensitive) among members with access to that Project. (Task 6)

---

### Task 1: Knowledge-file API calls

**Files:**
- Modify: `src/lib/api.js`, `docs/api-notes.md`
- Test: `test/api.test.js`

**Interfaces:**
- Produces: `api.listDocs(orgId, projectId) → Promise<Array<{ uuid, file_name, content, created_at }>>`, `api.createDoc(orgId, projectId, { file_name, content }) → Promise<{ uuid }>`, `api.deleteDoc(orgId, projectId, docId) → Promise<void>`.

- [ ] **Step 1: Confirm the live response shape.** With the Owner's claude.ai signed in, open `https://claude.ai/api/organizations/<chat org>/projects/<any Project>/docs` (GET only). Record in `docs/api-notes.md` whether each item has `content` and `created_at`. If `content` is missing, also record the single-doc GET path and make `listDocs` fetch each doc's content.
- [ ] **Step 2: Write failing tests** `listDocs maps uuid, file_name, content, created_at`, `createDoc POSTs { file_name, content, origin: "typed_text" }`, `deleteDoc sends DELETE to /docs/{id}` using `fakeFetch` (assert method, path `/api/organizations/o/projects/p/docs[...]`, body).
- [ ] **Step 3: Run** `npx vitest run test/api.test.js` → the three new tests FAIL (not a function).
- [ ] **Step 4: Implement** the three methods in `createApi`.
- [ ] **Step 5: Run** `npx vitest run test/api.test.js` → PASS.
- [ ] **Step 6: Commit** `feat(api): knowledge-file list, create, delete` (Refs #2).

### Task 2: Family model and validator

**Files:**
- Create: `src/lib/family.js`, `test/family.test.js`
- Modify: `vitest.config.js` (add `src/lib/family.js` to coverage include)

**Interfaces:**
- Consumes: nothing.
- Produces (all pure; mutations return a new document and never mutate the input; `ctx = { now: string, newId: (prefix) => string }`):
  - `newFamily(ownerName, ctx) → doc` (logs `family.created`)
  - `addMember(doc, name, ctx) → { doc, memberId }` (`member.added`)
  - `setMemberStatus(doc, memberId, status, ctx)` (`member.deactivated` / `member.reactivated`)
  - `deleteMember(doc, memberId, ctx)` (throws unless deactivated; removes their access everywhere; `member.deleted`)
  - `shareProject(doc, { projectId, name }, ctx)` (`project.shared`; no-op if already shared)
  - `setProjectStatus`, `deleteProject` (same rules as members; `project.*`)
  - `grantAccess(doc, memberId, projectId, ctx)`, `setAccessStatus(doc, memberId, projectId, status, ctx)`, `deleteAccess(doc, memberId, projectId, ctx)` (`access.*`, refs carry both ids)
  - `endFamily(doc, ctx)` (`family.ended`, sets `endedAt`)
  - `memberState(doc, memberId) → 'active' | 'paused' | 'removed' | 'ended'`
  - `memberProjects(doc, memberId) → Array<{ projectId, name, open: boolean }>`
  - `allowedProjectIds(doc, memberId) → string[]`
  - `ownerTargets(doc) → Array<{ projectId, name }>` (Projects with ≥1 active access by an active member while the family is active; `name` = member names joined with `listNames`)
  - `activityFor(doc, { memberId?, projectId? }) → events newest first`
  - `validateFamily(doc) → string[]` (empty = valid)
  - `newId(prefix)` default: `prefix + '-' +` 8 hex chars from `crypto.getRandomValues`

- [ ] **Step 1: Write failing tests** (fixed `ctx` with counter ids):
  - `a new family validates and logs family.created`
  - `member lifecycle: add → deactivate → reactivate → deactivate → delete; delete before deactivate throws; delete removes their access`
  - `project and access lifecycle mirror the member rules; access events carry memberId and projectId`
  - `allowedProjectIds needs member, Project and access active and family active` (table of 5 cases)
  - `memberState: unknown id → removed; deactivated → paused; ended family → ended`
  - `ownerTargets joins member names and skips deactivated members and Projects`
  - `activityFor filters by memberId, by projectId, and returns all newest first`
  - `activity keeps only the newest 500`
  - `validateFamily reports a bad member id, a bad status and a wrong schema; every document the mutations produce validates`
  - `mutations never change their input document`
- [ ] **Step 2: Run** `npx vitest run test/family.test.js` → FAIL (module missing).
- [ ] **Step 3: Implement** `src/lib/family.js` with the signatures above; `validateFamily` hand-checks the fields, enums and patterns of `owner.schema.json` (no dependency).
- [ ] **Step 4: Run** `npx vitest run test/family.test.js` → PASS; `npm run test:coverage` meets floors.
- [ ] **Step 5: Commit** `feat(family): owner.json model, activity and validator` (Refs #2).

### Task 3: Family store and relay

**Files:**
- Create: `src/lib/family-store.js`, `test/family-store.test.js`
- Modify: `src/lib/relay.js`, `src/lib/copy.js`, `test/relay.test.js`
- Delete: `src/lib/space-status.js`, `test/space-status.test.js`

**Interfaces:**
- Consumes: Task 1 api methods; `validateFamily` (Task 2).
- Produces:
  - `FAMILY_PROJECT_NAME = 'Claude Family'`, `FAMILY_FILE = 'owner.json'`
  - `findFamilyProject(api, orgId) → Promise<string | null>` (Project id by exact name)
  - `createFamilyProject(api, orgId) → Promise<string>` (create, memory sharing off, instructions `familyDataInstructions()`)
  - `readFamily(api, orgId, familyId) → Promise<object | null>` (newest copy that parses and validates)
  - `writeFamily(api, orgId, familyId, doc) → Promise<void>` (throws on invalid doc; create, then delete every older `owner.json`)
  - Relay messages: `cf:findFamily → id|null`, `cf:createFamily → id`, `cf:readFamily { familyId } → doc|null`, `cf:writeFamily { familyId, doc } → null`. Remove `cf:markSpace` and `cf:spaceStatus`.
  - `copy.familyDataInstructions()` = `"[Claude Family] This Project holds Claude Family's settings. Don't chat here."`; `copy.spaceInstructions()` loses the member-name line (shared Projects can have several members).

- [ ] **Step 1: Write failing tests:** `readFamily takes the newest valid copy`, `readFamily skips invalid JSON and documents that fail validation`, `readFamily returns null when there is no copy`, `writeFamily creates then deletes every older copy (two existing → both deleted)`, `writeFamily refuses an invalid document and writes nothing`, `createFamilyProject turns memory sharing off and adds the data instructions`, relay `cf:readFamily / cf:writeFamily / cf:findFamily / cf:createFamily map to the store with the org id`.
- [ ] **Step 2: Run** `npx vitest run test/family-store.test.js test/relay.test.js` → FAIL.
- [ ] **Step 3: Implement**; delete `space-status.js` and its test; remove the two relay handlers and their tests.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(family): store owner.json in the Claude Family data Project` (Refs #2).

### Task 4: Config v2, invite v2 and migration

**Files:**
- Modify: `src/lib/storage.js`, `src/lib/invite.js`, `test/storage.test.js`, `test/invite.test.js`
- Create: `src/lib/migrate.js`, `test/migrate.test.js`

**Interfaces:**
- Consumes: Task 2 mutations.
- Produces:
  - Owner config `{ role:'owner', ownerName, familyId, browserId, agreedAt }`; legacy owner config (has `members[]`, no `familyId`) still loads and reports `config.legacyMembers`.
  - Member config `{ role:'member', ownerName, memberName, familyId, memberId, browserId, agreedAt }`; legacy member config `{ …, memberProjectId }` still loads (`familyId`/`memberId` absent).
  - `store.getFamily() → doc|null`, `store.setFamily(doc)` (key `family`), `store.setConfig(partial)` (merge into the saved config).
  - `encodeInvite({ familyId, memberId, ownerName, memberName })` → v2; `decodeInvite(code)` → `{ v: 2, familyId, memberId, ownerName, memberName }` or `{ v: 1, projectId, ownerName, memberName }`.
  - `migrateOwner(legacyMembers, ownerName, projectNames: Map, ctx) → doc` (one member + shared Project + access each).
- [ ] **Step 1: Write failing tests:** `owner v2 config round-trips`, `legacy owner config loads with legacyMembers`, `member v2 and legacy configs load`, `family cache round-trips`, `invite v2 round-trips Tamil names`, `invite v1 still decodes`, `migrateOwner builds a valid family with one access per member`.
- [ ] **Step 2: Run** `npx vitest run test/storage.test.js test/invite.test.js test/migrate.test.js` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(family): config and invite v2, migration from per-browser members` (Refs #2).

### Task 5: Content script refresh and Owner view on family data

**Files:**
- Modify: `src/content.js`, `src/page/owner.js` (only its input), `test/content.test.js` (create if missing), `test/owner.test.js`
- Create: `src/lib/family-sync.js`, `test/family-sync.test.js`

**Interfaces:**
- Consumes: `readFamily` (Task 3), `ownerTargets`, `allowedProjectIds`, `memberState` (Task 2), `store.getFamily/setFamily` (Task 4).
- Produces:
  - `syncFamily({ api, orgId, store, familyId }) → Promise<doc|null>` (read, cache when valid, return cached on failure)
  - `viewKey(doc, config) → string` (owner: JSON of `ownerTargets`; member: JSON of `[memberState, allowedProjectIds]`)
  - `content.main` starts a 60 000 ms `syncFamily` timer and reloads the page when `viewKey` changes; reload keys on storage drop to `role` only.
  - `startOwner` is called with `members: ownerTargets(doc)` (same `{ name, projectId }` shape it uses today) and keeps the `"Claude Family data — don't chat here"` label on the data Project via `copy.familyDataLabel()`.
- [ ] **Step 1: Write failing tests:** `syncFamily caches a valid read and falls back to the cache on error`, `viewKey changes when access is deactivated and not when only activity grows`, `content reloads once when the view key changes`, `owner view hides Projects from ownerTargets and labels the data Project`.
- [ ] **Step 2: Run** the four test files → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(family): content script reads owner.json every minute; owner view from it` (Refs #2).

### Task 6: Member view with several Projects and paused/ended states

**Files:**
- Modify: `src/page/member.js`, `src/page/rules.js` (`memberCss`), `src/lib/paths.js` (`memberDecision`), `src/page/dom.js`, `src/lib/copy.js`, tests `test/member.test.js`, `test/rules.test.js`, `test/paths.test.js`

**Interfaces:**
- Consumes: Task 2 queries, Task 4 config, Task 5 `syncFamily`.
- Produces:
  - `memberCss({ projectIds: string[], chatIds })`, `memberDecision(path, { projectIds, hasChat })`; home = `/project/<first allowed id>`.
  - `showBlocked(doc, text, action)` in `dom.js`: full-page cover with one button (id `cf-blocked`).
  - Copy: `pausedNotice()` = `"The Owner has paused your access. Ask the Owner."`, `endedNotice()` = `"The Owner ended Claude Family."`.
  - `resolveLegacyMember(doc, { projectId, memberName }) → memberId|null` in `src/lib/family.js` (Review Focus 5); member start-up saves `familyId`/`memberId` via `store.setConfig` once resolved.
- [ ] **Step 1: Write failing tests:** `two allowed Projects: both and their chats reachable, others redirect to the first`, `paused or removed member: every page shows the paused cover with Leave member mode`, `ended family shows the ended cover`, `never read a valid owner.json: page stays covered (fail closed)`, `on a chat whose access was just deactivated, a refresh lands on the remaining Project, and on the paused cover when none remain (no redirect loop)`, `legacy member resolves by Project and name and saves familyId and memberId`, `legacy name match ignores case and spaces when two members share the Project`.
- [ ] **Step 2: Run** `npx vitest run test/member.test.js test/rules.test.js test/paths.test.js` → FAIL.
- [ ] **Step 3: Implement**; remove the instructions-status banner code.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(member): several Projects, paused and ended states from owner.json` (Refs #2).

### Task 7: Options console — shell and Owner sections

**Files:**
- Create: `src/ui/console/shell.js`, `src/ui/console/owner.js`, `src/ui/console/family-service.js`, `src/ui/console/console.css`, `test/console-owner.test.js`, `test/family-service.test.js`
- Modify: `entrypoints/options/main.js`, `src/ui/add-member.js`, `src/ui/theme.css` (button classes), `src/lib/copy.js`
- Delete: `src/ui/settings.js`, `test/settings.test.js` (behaviour moves to the console tests)

**Interfaces:**
- Consumes: Tasks 2–4; `askConfirm`; `renderExplainer`; `renderAddMember`.
- Produces:
  - `createFamilyService({ callClaude, store, ctx }) → { familyId, doc(), apply(mutator) → Promise<doc>, restore() }` — `apply` re-reads, runs `mutator(doc, ctx)`, writes, caches, returns the new doc; `restore()` recreates the data Project from the cached doc (Review Focus 4).
  - `renderShell(box, { role, title, subtitle, sections: [{ id, label, render(el) }] })` (left nav, one section shown, remembers the last section in `location.hash`).
  - `renderOwnerConsole(box, deps)` with sections Overview (4 counts + 5 latest events), Members (table: name, status pill, Project chips with dimmed paused access, Invite code toggle Show/Hide, Deactivate/Reactivate/Delete), Shared projects (table, Share a project, Manage access per row: grant, deactivate, reactivate, delete), Activity (filters: all / member / Project), Settings (Replay explainer, Leave owner role → `endFamily`, clear config, "Log out of all devices" step with a button opening `https://claude.ai/settings/account`).
  - Share a project: pick from `cf:listProjects` (excluding the data Project and already-shared ones), then `cf:protectSpace` (memory off, generic instructions) before `shareProject`.
  - `renderAddMember` `onAdded({ name, projectId, projectName })` (the console does the family mutations and shows the v2 invite code).
  - On load: legacy owner config → `migrateOwner` + `createFamilyProject` + write, then `setConfig({ familyId })`; missing data Project with a cached doc → "Family data is missing" + "Restore from this browser".
- [ ] **Step 1: Write failing tests:** `family-service apply re-reads before writing`, `restore recreates the data Project and writes the cached doc`, `Overview shows counts and latest events`, `Members: Deactivate asks first, then shows Reactivate and Delete; Delete removes them`, `Invite code toggles to Hide code`, `Shared projects: Manage access grants and deactivates one member's access`, `Activity filters by member and by Project`, `Leave owner role: double check, family ended, setup cleared, logout step shown`, `legacy owner config migrates on first load`, `buttons carry cf-primary / cf-good / cf-warn / cf-danger by action`.
- [ ] **Step 2: Run** `npx vitest run test/console-owner.test.js test/family-service.test.js` → FAIL.
- [ ] **Step 3: Implement** (layout and classes per `dev/options-preview.html`).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(console): owner console on family data` (Refs #2).

### Task 8: Options console — Member sections

**Files:**
- Create: `src/ui/console/member.js`, `test/console-member.test.js`
- Modify: `src/lib/copy.js` (`memberEventText(event, names)`), `entrypoints/options/main.js`

**Interfaces:**
- Consumes: `renderShell`, `memberProjects`, `memberState`, `activityFor` (Task 2), cached doc (Task 4).
- Produces: `renderMemberConsole(box, deps)` with Your projects (open Projects with "Open in Claude", paused ones with a Paused pill), Activity (`activityFor({ memberId })` through `memberEventText`, e.g. `access.deactivated` → "The Owner paused your access to {Project}"), Settings (Replay explainer, Leave member mode → double check, verified sign-out, clear).
- [ ] **Step 1: Write failing tests:** `lists open and paused Projects`, `activity shows only their events in member wording`, `Leave member mode: double check, sign-out while configured, then cleared`.
- [ ] **Step 2: Run** `npx vitest run test/console-member.test.js` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(console): member console` (Refs #2).

### Task 9: Welcome flow on family data

**Files:**
- Modify: `entrypoints/welcome/main.js`, `src/lib/flow.js`, `test/flow.test.js`

**Interfaces:**
- Consumes: `createFamilyService`, `newFamily`, invite v2 (Task 4).
- Produces: Owner — at the members step the family Project and `owner.json` exist (`newFamily` on first entry); each added member goes through the same mutations as the console; Finish opens the options page. Member — v2 code saves `familyId`/`memberId`; v1 code saves the legacy config (resolved later by Task 6).
- [ ] **Step 1: Write failing tests** in `flow.test.js`: `owner flow creates the family once even if the members step is re-entered`, `member flow keeps familyId and memberId from a v2 code`.
- [ ] **Step 2: Run** `npx vitest run test/flow.test.js` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(onboarding): welcome flow creates the family data` (Refs #2).

### Task 10: E2E, docs and live check

**Files:**
- Modify: `e2e/smoke.spec.ts`, `ARCHITECTURE.md`, `PRIVACY.md`, `docs/api-notes.md`, `docs/schema/README.md` (if names drifted)

- [ ] **Step 1:** Extend `e2e/smoke.spec.ts`: `options page with a seeded owner config and cached family shows the Members table` (seed `chrome.storage.local` from the service worker).
- [ ] **Step 2: Run** `npm run test:e2e` → PASS.
- [ ] **Step 3:** Update ARCHITECTURE (family data flow, console), PRIVACY (the data Project and `owner.json`, what it holds).
- [ ] **Step 4: Live check in two Chrome profiles** (Owner, Member): deactivate the member → member sees the paused cover within a minute; reactivate → back; grant a second Project → it appears; leave owner role → ended cover. Record results in the PR.
- [ ] **Step 5: Run** `npm run test:all` → PASS; commit `docs: family data, console, privacy` (Refs #2); open the PR with `Closes #2` and labels `enhancement`, `area:family-data`, `area:owner`, `area:member`.
