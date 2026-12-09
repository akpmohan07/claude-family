# Firefox Add-ons (AMO) listing

Text matches the approved Chrome listing (`chrome-edge.md`). AMO-only fields below.

## Name
Family Spaces for Claude

## Summary (250 character limit)
Give each person their own space on a shared claude.ai account. Members see only their Projects; the owner manages access.

## Description
```
Family Spaces gives each person in your household their own space on a shared claude.ai account.

When a family shares one plan, everyone's chats and Projects end up in one list. Family Spaces separates them: each member sees only the Projects shared with them, and the account owner keeps members' chats out of view.

WHY INSTALL IT
- One plan for the household, with a personal space for each person
- Less clutter: members see only their own Projects and chats
- Everyday privacy: the owner is asked "Have you asked them?" before opening a member's chat
- You stay in control: share Projects, pause or remove access, and see every change in an activity log

HOW IT WORKS
1. The owner installs Family Spaces and adds each member, choosing or creating a Project for them.
2. Each member installs it in their own browser and enters their invite code.
3. In the member's browser, claude.ai shows only their shared Projects. The owner manages everything from the extension's settings page.

WHAT TO KNOW BEFORE INSTALLING
- Works only in desktop Chrome, Edge and Firefox. The Claude desktop and mobile apps don't have it.
- It's a curtain, not a lock. Anyone signed in to the account can still see all chats in the Claude app, another browser, or by turning the extension off.
- Connectors (such as Gmail or Google Drive), memory and profile details belong to the whole account.
- Sharing one login may conflict with Anthropic's Consumer Terms: https://www.anthropic.com/legal/consumer-terms
- For fully separate accounts, use individual plans or a Team plan.

PRIVACY
No servers, no analytics, no ads. Settings stay in your browser and in your own claude.ai account. The code is open source: https://github.com/akpmohan07/claude-family

Not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.
```

## Categories (up to 2; AMO has no Productivity category)
Social & Communication, Privacy & Security

## Tags
claude, family, shared account, profiles, privacy

## License
Apache License 2.0 (matches LICENSE)

## Support website
https://github.com/akpmohan07/claude-family/issues

## Homepage
https://akpmohan07.github.io/claude-family/

## Privacy Policy
Has a privacy policy: yes. URL: https://github.com/akpmohan07/claude-family/blob/main/PRIVACY.md

## Data collection (manifest `data_collection_permissions`)
`none`: nothing is sent to the developer or any third party. Settings stay in the browser and in the user's own claude.ai account, which the extension calls with the user's existing sign-in.

## Compatibility
Firefox 140 or later (ESR; reads data_collection_permissions, runs the MAIN-world content script). Firefox for Android: no (untested; claude.ai's mobile layout differs).

## "Do you use code generators, minifiers, bundlers...?"
Yes: WXT builds with Vite, so a sources zip is required.

## Notes to Reviewer
Built with WXT (wxt.dev) from https://github.com/akpmohan07/claude-family (tag v<VERSION>). To reproduce from the attached sources zip: `npm ci`, then `npm run build:firefox`. Output in `.output/firefox-mv3/` matches the submitted package. Only public npm packages; Vitest and Playwright are dev-only.
To test: sign in to claude.ai, open the add-on's settings page, choose "Owner" and follow the setup. The extension only runs on https://claude.ai/* and makes requests only to claude.ai.

## Files to upload
- `.output/claude-family-<version>-firefox.zip`
- `.output/claude-family-<version>-sources.zip`
- Both from `npm run zip:firefox` (also attached to each GitHub release).
