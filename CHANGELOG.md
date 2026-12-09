# Changelog

All notable changes to Family Spaces for Claude (repo: claude-family). Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased] — 1.0.0

First public release (GitHub and Chrome Web Store).

### Added
- **Owner and Member spaces on one claude.ai login.** The Owner shares Projects with Members; a Member's
  browser shows only the Projects shared with them, and the Owner's view hides Members' chats behind a
  "have you asked them?" pause.
- **Family data** (`owner.json` in a "Family Spaces" Project): members, shared Projects, access
  (many-to-many), and an activity log. Deactivate, reactivate and delete for members, Projects and access.
- **Options console:** Owner — Overview, Members and Shared projects (list and detail pages with tabs),
  Activity, Settings (Project instructions, replay explainer, leave owner role). Member — Your projects,
  Activity, Settings.
- **Welcome flow** for Owners and Members with a curtain explainer and agreements; invite codes.
- **Project instructions** block (`<profile-instructions>`, worded neutrally), editable by the Owner, shown read-only
  to Members and restored if removed.
- **Member account menu:** Sync now, Settings, Leave member mode (verified sign-out).
- Busy buttons and toasts for every action.

### Privacy and limits
- No server: data stays in the browser and the user's own claude.ai account.
- One shared 5-minute gate for every claude.ai read.
- A curtain, not a lock: the Claude app, another browser or turning the extension off shows everything;
  memory and connectors are account-wide.

### Testing
- 251 unit tests (Vitest, coverage floors on the pure modules), Playwright smoke tests in CI.
