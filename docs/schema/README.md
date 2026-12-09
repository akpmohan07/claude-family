# Family data

Claude Family keeps its shared state in one JSON knowledge file, `owner.json`, in a
**"Claude Family"** data Project that nobody chats in (knowledge files enter every chat in
their Project). The Owner's extension is the only writer; Member browsers only read it. The JSON
Schema files here are the contract; tests check every file the extension writes against them.

| File | Written by | Read by | Schema |
|---|---|---|---|
| `owner.json` | Owner's extension only | Owner and every Member browser | [owner.schema.json](owner.schema.json) |
| activity events (inside `owner.json`) | Owner's extension | Owner | [activity.schema.json](activity.schema.json) |

## Entities

```mermaid
erDiagram
  FAMILY ||--o{ MEMBER : "has"
  FAMILY ||--o{ SHARED_PROJECT : "shares"
  MEMBER ||--o{ ACCESS : "is granted"
  SHARED_PROJECT ||--o{ ACCESS : "grants"
  FAMILY ||--o{ ACTIVITY : "logs"
  MEMBER |o..o{ ACTIVITY : "referenced by"
  SHARED_PROJECT |o..o{ ACTIVITY : "referenced by"

  FAMILY {
    string ownerName
    string rules "Project instructions; null = built-in"
    enum status "active | ended"
    datetime createdAt
    datetime endedAt
  }
  MEMBER {
    string id PK "m-xxxxxx"
    string name
    enum status "active | deactivated"
    datetime addedAt
    datetime deactivatedAt
  }
  SHARED_PROJECT {
    uuid projectId PK "claude.ai Project"
    string name
    enum status "active | deactivated"
    datetime sharedAt
    datetime deactivatedAt
  }
  ACCESS {
    string memberId FK
    uuid projectId FK
    enum status "active | deactivated"
    datetime grantedAt
    datetime deactivatedAt
  }
  ACTIVITY {
    string id PK "a-xxxxxxxx"
    datetime at
    string action "entity.verb"
    string refs_memberId "optional"
    uuid refs_projectId "optional"
    string note "optional"
  }
```

## Entities in the file

Each box is a JSON path → the entity it stores. Dotted lines are ID references.

```mermaid
flowchart LR
  subgraph HP["Claude Family family (Project)"]
    subgraph OJ["owner.json · written by the Owner, read by everyone"]
      direction TB
      H["family<br/>→ FAMILY"]
      M["members[]<br/>→ MEMBER"]
      P["projects[]<br/>→ SHARED_PROJECT"]
      A["projects[].access[]<br/>→ ACCESS"]
      L["activity[]<br/>→ ACTIVITY"]
      P --> A
    end
  end
  L -. refs .-> M
  L -. refs .-> P
  A -. memberId .-> M
  P -. projectId .-> CP[("claude.ai Project")]
```

Access is stored once, inside each Shared Project. A member can open a Project only while the
member, the Project and that access are all `active`. The **Shared Projects** view reads
`projects[]`; the **Members** view lists, per member, the Projects whose `access` includes them.

## How each side learns of a change

The Owner's extension rewrites `owner.json` on every Owner action. Each Member browser reads it
when claude.ai loads, when the tab comes back into view and on window focus (all through one 5-minute gate shared by
every tab),
and finds itself by `memberId` (from its invite code).

| Owner changes | Member's browser, on its next read |
|---|---|
| Member deactivated or deleted (not found) | Every page goes to "The Owner has paused your access. Ask the Owner." with Leave member mode |
| Access or Project deactivated or deleted | That Project leaves the sidebar and redirects away |
| Access granted | The Project appears in the sidebar |
| Family ended | "The Owner ended Claude Family." with Leave member mode |

If `owner.json` can't be read, the Member view keeps the last copy it read, and stays closed if it
never read one. A Member leaving tells the Owner in person ("I've told the Owner" in the double
check); the Owner then deactivates or deletes them.

## Deactivate and delete

Every Owner-managed thing has both. Deactivate is undoable; delete is not.

| | Deactivate (undo: reactivate) | Delete |
|---|---|---|
| **Member** | Can't open any Project; their chats show to the Owner again; stays listed | Removed from `members[]` and every `access[]` |
| **Shared Project** | Nobody can open it in member mode; stays listed | Removed from `projects[]`; the claude.ai Project and its chats stay, unless the Owner also ticks "delete the Project" (deletes its chats for good) |
| **Access** (member × Project) | That member can't open that Project; stays listed | Entry removed |

Delete is offered only on something already deactivated, behind the double check.
**Family:** `active` → `ended` when the Owner leaves the role.

## Activity

One log for the whole family, detached from the entities. Every action emits an event with the
IDs it touched; views filter the same log.

```json
{ "id": "a-3f9c1d2e", "at": "2026-12-08T14:20:00Z", "action": "access.deactivated",
  "refs": { "memberId": "m-7f3a9c", "projectId": "0b9e2c41-…" }, "note": "Family trip" }
```

| View | Shows events where |
|---|---|
| Whole activity | all |
| A member's page | `refs.memberId` is that member |
| A Project's page | `refs.projectId` is that Project |

An access event carries both IDs, so it shows on the member's page and the Project's page.
`action` is `<entity>.<verb>`, chosen by the code that emits it (`family.created`,
`member.deactivated`, `project.shared`, `access.granted`, …); the schema checks the shape, not a
fixed list, so new actions need no schema change. The log keeps the newest 500 events.

## Rules

1. **One writer.** Only the Owner's extension writes `owner.json`.
2. **Update = create, then delete.** Create the new copy, then delete older copies with the same
   name. Readers take the copy with the newest `created_at`.
3. **Ignore what you don't know.** Readers skip a file with an unknown `schema` or a higher `v`.
4. **Write on Owner actions only.** Nothing on page load.
5. **No secrets.** No chat content, cookies or session keys.
6. **Names only where needed.** App text says "the Owner" / "the Member"; names appear in lists
   where people must be told apart.

## Invite code

Base64 of `{ "v": 2, "familyId", "memberId", "ownerName", "memberName" }`. The names only greet
the Member before sign-in; their Projects come from `owner.json`.
