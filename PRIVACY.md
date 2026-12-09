# Privacy

Family Spaces for Claude runs entirely in your browser. It has no server and sends nothing to its authors.

- **What it stores, in your browser** (`chrome.storage.local`): your role (Owner or Member), the
  Owner's and Members' display names, which claude.ai Projects belong to which Member, and a random
  browser ID. Never chat content, cookies or session keys.
- **What it reads on claude.ai:** your Projects and the list of chats in them, using your own
  claude.ai login, to decide what to show or hide. It doesn't read or copy what you wrote.
- **Family data on claude.ai:** a Project named "Family Spaces" (older setups: "Claude Family") holds one file, `owner.json`, with
  the Owner's and Members' display names, which Projects are shared with whom, and a log of the
  Owner's changes (who was added, paused or removed, and when). It sits in your own claude.ai
  account, is written only by the Owner's extension, and never holds chat content.
- **What it changes on claude.ai:** only when the Owner asks — creating the "Family Spaces" Project
  and Projects for Members, turning off those Projects' account-memory sharing, adding privacy
  instructions to them, and updating `owner.json`.
- **Permissions:** `storage` (the settings above), `tabs` (open the welcome, settings and logout
  pages, and reach a claude.ai tab), and access to `https://claude.ai/*` only.
