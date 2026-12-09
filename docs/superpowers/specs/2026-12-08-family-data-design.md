# Family data and the options app — design

Issue: #2. Builds on the WXT port (#1). Data model: [`docs/schema/`](../../schema/README.md).
Look of the options page: [`dev/options-preview.html`](../../../dev/options-preview.html).

## Why

Owner and Member browsers can't tell each other anything today: a Member never learns they were
removed or that the family ended. Each Member is tied to exactly one Project, and Remove / Leave
can't be undone. The Owner wants to manage members and shared Projects like an admin console, with
a record of what happened.

## Goals

- One shared source of truth, `owner.json`, that every browser reads.
- Many-to-many: a Member can open several Projects; a Project can be shared with several Members.
- Deactivate (undoable) and delete for members, shared Projects and access.
- One activity log, filtered by family, member or Project.
- An options page that works like a small SaaS console (Owner: Overview, Members, Shared projects,
  Activity, Settings; Member: Your projects, Activity, Settings).

## Non-goals (parked in `docs/wont-build.md`)

Member file / member writes, several browsers per member, usage tracking, access alerts.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Status line in each member Project's instructions | No new storage, but instructions are the wrong place and Claude reads them | Rejected (Owner) |
| Files in each member's own Project | No extra Project, but files enter every chat there and are visible to the Member | Rejected |
| **One `owner.json` in a separate "Claude Family" data Project, Owner-only writer** | One extra Project nobody chats in; simple, no write races | **Chosen** |

## Design

**Storage.** claude.ai knowledge files (`/projects/{id}/docs`: list, create, delete) in a Project
named "Claude Family" with memory sharing off. Update = create new copy, then delete older copies;
readers take the newest `created_at`. Every write is validated against `owner.schema.json` first.
The Owner's options page is the only writer and re-reads before each write.

**Local cache.** Each browser keeps the last `owner.json` it read in `chrome.storage.local`. The
Owner view and Member view start from the cache and refresh from claude.ai. A Member browser that
never read one stays closed.

**Identity.** Invite code v2 `{ v, familyId, memberId, ownerName, memberName }`. A v1 code
(`projectId` only) finds the data Project by name and the member whose access includes that
Project.

**Owner view (claude.ai).** Hides every shared Project that has at least one active access for an
active member, plus those Projects' chats, with the existing pause. The data Project is labelled
"Claude Family data — don't chat here".

**Member view (claude.ai).** Allowed Projects = active access × active Project, while the member
is active and the family is active. Sidebar lists them; other pages go to the first allowed
Project. Reads `owner.json` on page load, when the tab comes back into view and on window focus, through one
5-minute gate shared by all tabs, which also covers chat-list fetches (changed 2026-12-08 from a 60 s poll; Owner tabs watch the local copy instead):

| Found | Member sees |
|---|---|
| Member deactivated or missing | Every page → "The Owner has paused your access. Ask the Owner." + Leave member mode |
| Access/Project deactivated or deleted | That Project disappears; opening it redirects |
| Family ended | "The Owner ended Claude Family." + Leave member mode |

**Activity.** Every Owner action appends `{ id, at, action, refs, note? }` (newest 500 kept).
Owner views: all / by member / by Project. Member view: events whose `refs.memberId` is theirs,
worded for them.

**Options app.** One page, left nav, sections per the preview. Every destructive action uses the
existing double check; delete is offered only on something deactivated. Button colours: clay for
the main action, green reactivate, amber deactivate, red delete/leave, grey otherwise.

**Leave owner role.** Marks the family `ended` (members see it on their next read), clears the
Owner's setup, then shows a "Log out of all devices" step the Owner presses when ready.

**Migration.** An Owner set up before this change (local `members[]` with one Project each) gets a
data Project and an `owner.json` built from it on first load of the options page, one access per
member. The Project-instructions status line (`src/lib/space-status.js`, relay `cf:markSpace` /
`cf:spaceStatus`) is removed.

## Left to the builder

- Exact API shape of the docs endpoints (confirm `GET /docs` returns `content` and `created_at`;
  record in `docs/api-notes.md`). If list omits content, read each file by ID.
- JSON Schema validation without a heavy dependency (a small hand-written validator for this one
  schema is fine; tests check it against the schema's examples).
- Member-facing wording of activity events, following `src/lib/copy.js` rules ("the Owner").
