# Chrome Web Store and Edge Add-ons listing — approved 2026-12-09

Edge Add-ons (Partner Center) takes the same zip (`*-chrome.zip`) and the same text. Edge differences: category "Productivity"; search terms (up to 7): family, shared account, profiles, spaces, projects, claude, household.

Source of truth for the dashboard: edit here, then paste. The Chrome long description is plain text
(no Markdown rendering).

## Name
Family Spaces for Claude

## Short description (manifest `description`, max 132 characters)
Give each person their own space on a shared claude.ai account. Members see only their Projects; the owner manages access.

## Category
Productivity

## Detailed description (plain text)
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

## Single purpose
Give each member of a household that shares one claude.ai account their own space, with an Owner who manages who can open which Projects.

## Permission justifications
- storage: saves this browser's role (Owner or Member), member names, and a copy of the family settings so pages can start without a network call.
- tabs: opens the welcome and settings pages, and finds the open claude.ai tab (chrome.tabs.query with url https://claude.ai/*) to send it requests from the settings page.
- Host https://claude.ai/*: the content script runs on claude.ai to show each person their own space, and calls claude.ai's own API with the user's existing sign-in.

## Data usage (Privacy practices)
- Collected: Website content (Project and chat lists on claude.ai, read to decide what to show); Personally identifiable information (display names the Owner types for members, stored in the user's browser and claude.ai account).
- Not collected: health, financial, authentication, personal communications, location, web history, user activity.
- Certify: not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending.

## Privacy policy URL
https://github.com/akpmohan07/claude-family/blob/main/PRIVACY.md

## Images
- Store icon: `store-icon-128.png` (96×96 artwork, 16 px transparent padding, per Chrome's image guidelines)
- Screenshots (1280×800): `screenshots/1-…6-….png` (`npm run screenshots`); `7-member-claude.jpg` is claude.ai in member mode (names replaced with the test name Sam)
- Small promo tile: `promo-small-440x280.jpg` (no alpha)
- Marquee promo tile: `promo-marquee-1400x560.jpg` (source `assets/promo-marquee.svg`)
- Promo video: not used

## Additional fields
- Homepage URL: https://akpmohan07.github.io/claude-family/
- Support URL: https://github.com/akpmohan07/claude-family/issues
- Official URL: none (no owned website)
- Mature content: No
