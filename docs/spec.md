# Claude Family — Spec v1

> Copied from the Claude Docs original, 2026-12-07: https://claude.ai/artifact/7eUZRD76geiqKBFszSyvHV
> The doc is the source of truth; update this copy when the doc changes.

## Overview

> **Motto:** Share the resource, not the personal space. Claude Family is basic etiquette in software: it stops anyone from looking into someone else's chats without meaning to. It does not stop someone who decides to look.

Claude Family is a Chrome extension that splits one claude.ai login into an owner view and a locked-down member view, so two trusted people never see each other's chats in normal use. Version 1 is a demo for two people: Alex (owner) and Sam (member).

**Problem.** Two people sharing one claude.ai account see every chat in the shared sidebar, Projects list and search. Account memory also mixes their context.

**Goal.** Each person sees only their own chats on the web, with no server and no change to how Claude works.

**Trust model.** This is a privacy curtain between trusted people, not security. Anyone with the login can still open claude.ai in another browser or the mobile app and see everything. The extension stops accidental viewing, not deliberate access.

**Non-goals for v1**

- Encryption of chats (Claude must read messages in plain text to answer them)
- Coverage of the Claude mobile or desktop apps (they take no extensions)
- Tamper detection, access alerts or audit logs
- More than one member

**Compliance note.** Claude consumer plans are meant for one person, and account sharing may conflict with Anthropic's Consumer Terms. This spec covers the technical build only; check the terms before real use. The name uses Anthropic's "Claude" trademark; a public Chrome Web Store listing may need a form like "Family Share for Claude".

## Roles and user flows

There are two roles, owner and member, and each browser holds exactly one of them.

| Role | Who | Sees on claude.ai | Can change role? |
| --- | --- | --- | --- |
| Owner | Alex | Everything except the member's Project and its chats | Yes |
| Member | Sam | Only her assigned Project and its chats (kiosk mode) | Only by signing out of claude.ai |

**Owner setup**

1. Install the extension and choose "I'm the owner".
2. Pick the member's Project from a list of the account's Projects, and type her name.
3. The extension shows an invite code to copy.

**Invite and member setup**

1. The owner sends the invite code over WhatsApp.
2. The member logs into claude.ai in her own Chrome.
3. She installs the extension, chooses "I'm a member" and pastes the code.
4. The extension saves member mode and switches to kiosk view immediately.

**Leaving member mode.** Leaving member mode on the options page signs the browser out of claude.ai, and uninstalling the extension opens claude.ai's logout page. Signing back in needs the code sent to the account's email, so this holds only while that inbox is the owner's. Disabling the extension can't be detected while it is off; when it is turned back on (Chrome 155+), it signs the browser out.

**Owner opening a member chat.** If the owner lands on one of her chats (for example from an old link), the extension blocks the page with a warning: "These are Sam's chats. Go back?" A "Continue anyway" button lets the owner proceed deliberately.

## Architecture

Everything runs in a content script on claude.ai in each person's Chrome; there is no server and no stored session key.

_Diagram (in the doc): one claude.ai account, two browsers. Owner Chrome and member Chrome each run the extension against the same account; each extension filters the page by role._

Both browsers talk to the same account; each extension filters the page by role, and only the member's Project is treated differently.

**Components**

- **Content script** (`https://claude.ai/*`): calls the API, filters the sidebar, blocks URLs, renders the warning and kiosk UI.
- **chrome.storage.local**: holds the role and IDs (see Data model).
- **Options page**: owner setup, member join, leaving a role.
- **Background service worker**: in member mode, sets the uninstall page to claude.ai's logout URL and signs the browser out when the extension is re-enabled.

**API access.** Calls are same-origin `fetch(url, { credentials: "include" })` from the content script, so the browser sends the login cookie itself. The extension never reads, copies or stores cookies. If a call is rejected, add the `anthropic-client-version` and `anthropic-client-sha` headers from a captured request.

**Internal endpoints** (undocumented; base = `https://claude.ai/api/organizations/{orgId}`)

| Purpose | Method and path | Status |
| --- | --- | --- |
| One chat's details, incl. `project_uuid` | GET `/chat_conversations/{chatId}` | Response confirmed (field present for Project chats, absent otherwise); path to confirm |
| Chats inside a Project | GET `/projects/{projectId}/conversations` (expected) | To capture from the Project page |
| List Projects | GET `/projects` (expected) | To capture |
| List knowledge files | GET `/projects/{projectId}/docs` | Confirmed, 200 |
| Create knowledge file | POST `/projects/{projectId}/docs` with `{file_name, content, origin: "typed_text"}` | Confirmed |
| Delete knowledge file | DELETE `/projects/{projectId}/docs/{uuid}` | Confirmed, 204 |

The knowledge-file endpoints are not needed in v1; they are the storage layer for v2 shared state.

**orgId** comes from the page (the `lastActiveOrg` value or an API URL), so it is read at runtime, not stored.

## Data model

V1 stores a handful of values per browser in `chrome.storage.local` and nothing shared.

**Owner browser**

| Key | Example | Purpose |
| --- | --- | --- |
| `role` | `"owner"` | Selects owner behaviour |
| `memberName` | `"Sam"` | Shown in the warning |
| `memberProjectId` | `"0b9e2c41-…"` | What to hide and guard |
| `browserId` | `crypto.randomUUID()` on install | Stable ID for this browser |

**Member browser**

| Key | Example | Purpose |
| --- | --- | --- |
| `role` | `"member"` | Selects kiosk mode |
| `memberName` | `"Sam"` | Greeting in kiosk header |
| `memberProjectId` | `"0b9e2c41-…"` | The only Project allowed |
| `browserId` | `crypto.randomUUID()` on install | Stable ID for this browser |

**Runtime cache (memory only, not stored)**

- `memberChatIds`: a Set of chat IDs in the member Project, fetched on page load and refreshed every 60 seconds or on navigation.
- `orgId`: read from the page each load.

**Invite code.** Base64 of a small JSON object, for example:

```json
{ "v": 1, "name": "Sam", "projectId": "0b9e2c41-..." }
```

The code is not secret and grants no access; it only tells the member extension which Project is hers.

**Never stored:** chat content, cookies, the session key.

## Features

V1 has four features: owner hiding, owner warning, member kiosk mode and a new-chat guard, all driven by `memberChatIds` and `memberProjectId`.

**F1. Owner: hide the member's work**

- Remove sidebar items whose link is `/chat/{id}` with `id` in `memberChatIds`.
- Remove the member's Project from the Projects list and any Project picker (match links containing `/project/{memberProjectId}`).
- Remove matching results from search.
- Acceptance: with the owner role, none of her chats or her Project appear anywhere in the UI after a refresh, a navigation, or 60 seconds of idling.

**F2. Owner: warning before opening**

- On every URL change, if the path is `/project/{memberProjectId}` or `/chat/{id}` with `id` in `memberChatIds`, cover the page with an overlay.
- Overlay text: "These are {memberName}'s chats." Buttons: "Go back" (default) and "Continue anyway".
- Unknown chat IDs (not yet in the cache) are checked by fetching the chat's details and reading `project_uuid` before the overlay decision.
- Acceptance: pasting one of her chat links into the owner's address bar shows the overlay before any message is visible.

**F3. Member: kiosk mode**

- Hide recents, starred, the Projects list, search, and any links to settings that could change memory or the account.
- Show a slim header: "{memberName}'s space" plus a link to her Project.
- Allowed paths: `/project/{memberProjectId}` and `/chat/{id}` where `id` is in `memberChatIds` or was just created from her Project. Anything else redirects to her Project page.
- Acceptance: typing `claude.ai/new` or any of the owner's chat URLs lands on her Project page.

**F4. Member: new-chat guard**

- "New chat" buttons are hidden; she starts chats from the Project page's composer only, so every chat is created inside her Project.
- After a new chat is created, add its ID to `memberChatIds` immediately so F3 allows it.
- Acceptance: every chat she starts shows `project_uuid` equal to `memberProjectId`.

**Implementation notes**

- claude.ai is a single-page app: detect navigation by wrapping `history.pushState` / `replaceState` and listening to `popstate`, plus a 500 ms URL poll as a fallback.
- Use a `MutationObserver` on `document.body` to re-apply hiding whenever the app re-renders.
- Match elements by stable attributes (`href` paths, ARIA roles, visible text), never by generated class names.
- Add a CSS class to the `<html>` element as soon as the role is known (`document_start`), and hide the sidebar by default until filtering finishes, so nothing flashes on load.

## Manual setup prerequisites

The owner does these steps once in claude.ai before installing the extension.

1. **Create the member's Project** on claude.ai, for example "Sam".
2. **Separate its memory:** on the Project's page, under Memory, turn off "Use account memory". Her chats then use only the Project's own memory and never feed the owner's.
3. **Leave the Project's knowledge empty** unless she adds files herself; anything there enters every chat in it.
4. **Copy the Project ID** from its URL (`/project/{id}`) to check it matches what the extension picks.
5. **Sign in on her browser** with the shared login, then install the extension there.

Open question: whether the account-level memory still picks up details from her Project chats with the setting off. Test by asking in an owner chat about something said only in her Project.

## Implementation plan (from the spec)

Build it as a Manifest V3 Chrome extension in plain JavaScript, in five steps, each testable on its own.

1. **API layer + smoke test.** Capture the Project chat-list and Projects-list calls, then write `api.js` and `api-smoke.js`. Done when every endpoint in the Architecture table returns 200 from the console.
2. **Options page.** Role choice, owner Project picker, invite code, member paste. Done when both roles save correctly and leaving member mode signs the browser out.
3. **Owner mode (F1, F2).** Done when her chats never appear for the owner and her links show the overlay.
4. **Member mode (F3, F4).** Done when only her Project is reachable and new chats land in it.
5. **Two-browser test.** Owner in Chrome profile A, member in profile B on the same machine. Run every acceptance check in Features.

## Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Internal API or page markup changes | Hiding or blocking stops working | Run `api-smoke.js` before each release; match by `href` and ARIA, not classes |
| Page flashes before filtering | Her chat titles show briefly | Hide sidebar by CSS at `document_start`, reveal after filtering |
| Another browser or the mobile app | Everything is visible there | Accepted under the trust model; documented to both users |
| New chat created outside her Project | Uses owner memory, shows in owner sidebar | F4 hides new-chat entry points in member mode |
| Account-sharing terms | Possible conflict with Consumer Terms | Owner checks terms before real use |
| Member disables the extension | Everything is visible while it is off | Accepted under the trust model; turning it back on signs her out (Chrome 155+) |
| Member can read the account's email | She signs back in alone after a logout | Keep the account on the owner's email |

## Open items

- [ ] **Final name.** "Claude Family" is the working name for the demo. Discuss before any public release: it uses Anthropic's trademark and may read as an official plan. Options raised so far: Family Share for Claude, SeatShare, Private Seats, Thirai.

Nice-to-have features (shared household file, access alerts, multiple members, signed invites, …) are in the doc's second tab and out of scope for v1.
