<p align="center">
  <img src="public/icons/128.png" width="96" height="96" alt="">
</p>

<h1 align="center">Family Spaces for Claude</h1>

<p align="center">
  A space for everyone on one shared claude.ai account.<br>
  Members see only their Projects; the owner manages access.
</p>

<p align="center">
  <a href="https://akpmohan07.github.io/claude-family/">Website</a> ·
  <a href="https://github.com/akpmohan07/claude-family/releases/latest">Latest release</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="https://github.com/akpmohan07/claude-family/issues">Report an issue</a>
</p>

<p align="center">
  <a href="https://github.com/akpmohan07/claude-family/actions/workflows/ci.yml"><img src="https://github.com/akpmohan07/claude-family/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/akpmohan07/claude-family/releases/latest"><img src="https://img.shields.io/github/v/release/akpmohan07/claude-family" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/akpmohan07/claude-family" alt="License"></a>
</p>

<p align="center">
  <img src="docs/store-listings/screenshots/7-member-claude.jpg" width="720" alt="claude.ai in member mode: only the member's own Project">
</p>

## Why

When a family shares one plan, everyone's chats and Projects end up in one list. Family Spaces separates them:

- One plan for the household, with a personal space for each person
- Less clutter: members see only their own Projects and chats
- Everyday privacy: the owner is asked "Have you asked them?" before opening a member's chat
- You stay in control: share Projects, pause or remove access, and see every change in an activity log

## How it works

1. The owner installs Family Spaces and adds each member, choosing or creating a Project for them.
2. Each member installs it in their own browser and enters their invite code.
3. In the member's browser, claude.ai shows only their shared Projects. The owner manages everything from the extension's settings page.

Family settings live in your own claude.ai account (a Project named "Family Spaces"), so the owner and members can use different browsers.

## Install

| Browser | Status |
|---|---|
| Chrome (and Brave, Arc, Vivaldi, Opera) | Chrome Web Store, in review |
| Edge | Edge Add-ons, in review |
| Firefox 140+ | Firefox Add-ons, in review |

Until the stores approve it, download the zip for your browser from the [latest release](https://github.com/akpmohan07/claude-family/releases/latest) and load it unpacked (`chrome://extensions` → Developer mode → Load unpacked, or `about:debugging` in Firefox).

Works only in desktop Chrome, Edge and Firefox. The Claude desktop and mobile apps don't have it.

## Limits

- **A curtain, not a lock.** Anyone signed in can see every chat in the Claude app, another browser, or by turning the extension off.
- **Connectors and memory are account-wide.** Gmail, Google Drive, Calendar and account memory belong to the whole account; a member can reach them by asking Claude in their chat. Family Spaces asks Claude not to use them in shared Projects.
- **Anthropic's terms.** Sharing one login may conflict with Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms). For fully separate accounts, use individual plans or a Team plan.

## Privacy

No servers, no analytics, no ads. Settings stay in your browser and in your own claude.ai account. Details in [PRIVACY.md](PRIVACY.md).

## Development

Built with [WXT](https://wxt.dev) (plain JavaScript), Vitest and Playwright. Structure and decisions: [ARCHITECTURE.md](ARCHITECTURE.md).

```bash
npm install
npm run dev              # Chrome with hot reload
npm run build            # .output/chrome-mv3 (Chrome and Edge)
npm run build:firefox    # .output/firefox-mv3
npm test                 # unit tests
npm run test:e2e         # end-to-end tests (Playwright)
npm run check:permissions
```

| Folder | What's in it |
|---|---|
| `entrypoints/` | background, content scripts on claude.ai, welcome and settings pages |
| `src/lib/` | family data, sync, storage, invite codes, Project instructions |
| `src/page/` | what runs on claude.ai: owner and member views |
| `src/ui/` | settings console and shared UI |
| `site/` | the [website](https://akpmohan07.github.io/claude-family/) (GitHub Pages) |
| `docs/` | data schema, store listings, won't-build list |

### Releases

Commits follow [Conventional Commits](https://www.conventionalcommits.org). On `main`, release-please opens a release PR; merging it tags the version, and `release.yml` runs CI, attaches the Chrome and Firefox zips to the GitHub release and submits to each store whose credentials are set. Changes only to `site/`, `docs/` or `assets/` don't cut a release.

## License

[Apache 2.0](LICENSE). Not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.
