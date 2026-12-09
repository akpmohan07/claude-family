# claude.ai API and DOM notes

Captured 2026-12-07 from a live claude.ai session (Pro account) with Claude in Chrome. Internal and undocumented: re-check before each release.

All calls: same-origin `fetch(url, { credentials: "include" })` from claude.ai. No extra headers were needed.

## Org ID

`GET /api/organizations` → array of 2 orgs on this account. Pick the one whose `capabilities` includes `"chat"` (the other is the API/Console org).

- chat org: `<org-uuid>`
- The page's own calls also carry it in the URL (`/api/organizations/{orgId}/...`).

Base below = `/api/organizations/{orgId}`.

## Endpoints

| Purpose | Method and path | Response | Status |
| --- | --- | --- | --- |
| List Projects | GET `/projects_v2?limit=30&offset=0&is_archived=false` | `{ data: [{ uuid, name, … }], pagination }` | Confirmed 200 (what the app uses) |
| List Projects (simple) | GET `/projects?limit=200` | `[{ uuid, name, … }]` | Confirmed 200 |
| One Project | GET `/projects/{projectId}` | `{ uuid, name, memory_general_enabled, … }` | Confirmed 200 |
| Chats in a Project | GET `/projects/{projectId}/conversations_v2?limit=30&offset=0` | `{ data: [{ uuid, project_uuid, name, … }], pagination: { has_more, limit, offset, total } }` | Confirmed 200 — **use this, loop while `has_more`** |
| Chats in a Project (simple) | GET `/projects/{projectId}/conversations` | `[{ uuid, project_uuid, … }]` | Confirmed 200 (pagination unknown) |
| One chat | GET `/chat_conversations/{chatId}` | `{ uuid, project_uuid, chat_messages, … }` | Confirmed 200; `project_uuid` = Project ID for a Project chat |
| Recent chats | GET `/chat_conversations_v2?limit=30&offset=0` | `{ data: [{ uuid, project: {uuid,name}|null, … }], has_more }` | Confirmed 200 |
| List knowledge files | GET `/projects/{projectId}/docs` | `[{ uuid, file_name, content, content_length, created_at, origin, project_uuid, … }]` | Confirmed 200 (2026-12-08): content and `created_at` are included |
| One knowledge file | GET `/projects/{projectId}/docs/{docId}` | same shape | Confirmed 200 |
| Create knowledge file | POST `/projects/{projectId}/docs` with `{ file_name, content, origin: "typed_text" }` | the new file | From the spec (confirmed there) |
| Delete knowledge file | DELETE `/projects/{projectId}/docs/{docId}` | 204 | From the spec (confirmed there) |

Notes:
- `GET /chat_conversations?project_uuid=…` does **not** filter; it returns all recent chats. Don't use it.
- `GET /chat_conversations/{chatId}` returns the full message history. The extension reads only `project_uuid` and discards the rest.

## Member Project

- Name: "Sam Professional Development"
- ID: `<project-uuid>`
- Chats at capture time: 1
- `memory_general_enabled: true` — likely means "Use account memory" is still **on** for this Project (spec setup step 2 says turn it off). Check in the Project's settings.

## DOM landmarks

Stable attributes only (`data-testid`, ARIA, `href`), no generated classes.

| Name | Selector | Notes |
| --- | --- | --- |
| `sidebar` | `aside[aria-label="Sidebar"]` | Contains `nav[aria-label="Navigation"]` and `[data-testid="sidebar"]` |
| sidebar sections | `[data-testid="sidebar-pinned"]`, `[data-testid="sidebar-projects"]`, `[data-testid="sidebar-recents"]` | Items are `li > a[href]` |
| `main` | `main[role="main"]` | Also `[data-testid="primary-pane"]` |
| `newChat` | `a[href="/new"], a[href^="/new?"]` | Plus buttons `[aria-label="New task"]`, `[aria-label="New from a template"]` in the sidebar |
| `settings` | `[data-testid="user-menu-button"]` | Settings and account links live in this menu (inside the sidebar) |
| composer | `[data-testid="chat-input"]` | `role="textbox"`, on the Project page too |

Link shapes seen: `/chat/{id}` (also `/chat/{id}?artifact=…`), `/project/{id}`, `/projects`, `/chats`, `/new`, `/new?incognito=true`, `/artifacts`, `/cowork/…`, `/code/project/…`.

Search is a button that opens a dialog; its result rows were not inspected. The owner-side rule (hide any `a[href]` pointing at a member chat or Project) is expected to cover them; check during the two-profile test.

## Sign-out (tested 2026-12-07)

- claude.ai's account menu "Log out" is a plain link: `a[href="/logout"]`.
- Opening `https://claude.ai/logout` does **not** sign out by itself: it shows an alert dialog "Log out of Claude?" with **Cancel** and **Log out** buttons (`[role="alertdialog"]`, buttons found by text).
- Clicking **Log out** signs out and lands on `/login?from=logout`. The sign-out request itself did not show in the captured network list.
- Signed-out check: `GET /api/organizations` → **403** with `error.details.error_code: "account_session_invalid"` (signed in: 200).

Consequences:
- Setup and leaving member mode: the extension opens `/logout`, its content script clicks **Log out** (only when the extension set a "sign-out pending" flag), then confirms the 403 above.
- Uninstall: `setUninstallURL('https://claude.ai/logout')` only opens the confirmation; the extension is gone, so nothing clicks it and the user can press Cancel. Uninstall sign-out is a prompt, not a guarantee.

## Project create, memory sharing, account name (captured 2026-12-08)

| Purpose | Call | Result |
| --- | --- | --- |
| Create Project | `POST /api/organizations/{orgId}/projects` with `{ "name", "description": "", "is_private": true }` | 201, body is the Project (`uuid`, `name`, …) |
| Delete Project | `DELETE /api/organizations/{orgId}/projects/{id}` | 200; a later GET is 404 |
| Memory sharing ("Use account memory") | `PUT /api/organizations/{orgId}/projects/{id}/settings` with `{ "memory_general_enabled": false }` | 200, echoes `{ memory_general_enabled }`; `GET /projects/{id}` follows it. A new Project starts with it **on**. |
| Account name | `GET /api/account` → `display_name` (also `full_name`) | 200 |

The toggle (captured from the UI, then confirmed by calling the API both ways on a throwaway "CF test" Project, which was deleted afterwards).

## More DOM landmarks

| Name | Selector | Notes |
| --- | --- | --- |
| `memoryToggle` | `[role="dialog"] [role="switch"]` whose accessible label (`aria-labelledby`) reads "Use account memory" | Base UI switch: `span[role="switch"][aria-checked]` plus a hidden `input[type="checkbox"]` sibling, inside `div[role="group"]`, inside the Memory dialog opened by the Project page's Memory "View" button |
| Project row on `/projects` | none stable | A row is plain `div`s; the only stable element is the name link `a[href="/project/{id}"]`. The label badge goes after that link. |
| Sidebar collapse | `button[aria-label="Hide sidebar"]` | |

## Project instructions (captured 2026-12-08)

- `PUT /api/organizations/{orgId}/projects/{id}` with `{ "prompt_template": "<text>" }` → 202. Other fields (name, description, privacy, memory setting) are kept. Read back via `GET /projects/{id}` → `prompt_template`.
- Project page Instructions row: `button[aria-label="Edit instructions"]` (or "Add instructions" when empty) plus a visible "Edit"/"Add" button in the same row.
