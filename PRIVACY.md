# Privacy

Claude Family runs entirely in your browser. It has no server and sends nothing to its authors.

- **What it stores, in your browser** (`chrome.storage.local`): your role (Owner or Member), the
  Owner's and Members' display names, which claude.ai Projects belong to which Member, and a random
  browser ID. Never chat content, cookies or session keys.
- **What it reads on claude.ai:** your Projects and the list of chats in them, using your own
  claude.ai login, to decide what to show or hide. It doesn't read or copy what you wrote.
- **What it changes on claude.ai:** only when the Owner asks — creating a Project for a Member,
  turning off that Project's account-memory sharing, and adding privacy instructions to it.
- **Permissions:** `storage` (the settings above), `tabs` (open the welcome, settings and logout
  pages, and reach a claude.ai tab), and access to `https://claude.ai/*` only.
