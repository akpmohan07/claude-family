# Chrome Web Store listing — approved 2026-12-09

Source of truth for the dashboard: edit here, then paste. The Chrome long description is plain text
(no Markdown rendering).

## Name
Family Spaces for Claude

## Short description (manifest `description`, max 132 characters)
Share one claude.ai account as a family: an Owner and Members, each with their own space.

## Category
Productivity

## Detailed description (plain text)
Family Spaces gives each person in a household their own space on one shared claude.ai account.

★ How it works
• The Owner shares Projects with each Member.
• A Member's browser shows only the Projects shared with them.
• The Owner's view hides Members' chats and asks before opening one.
• Pause, remove or give access any time; every change is in an activity log.

★ Before you install — please read
• It's a curtain, not a lock: anyone signed in can still see every chat in the Claude app, another browser, or by turning the extension off.
• Connectors (Gmail, Drive…), memory and profile details are account-wide.
• Sharing one login may conflict with Anthropic's Consumer Terms: https://www.anthropic.com/legal/consumer-terms
• For fully separate accounts, use individual Claude plans or Claude Team.

★ Privacy
No server, no analytics. Settings stay in your browser and your own claude.ai account. Open source: https://github.com/akpmohan07/claude-family

Not affiliated with or endorsed by Anthropic. "Claude" is a trademark of Anthropic.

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
- Screenshots (1280×800): `screenshots/1-…6-….png` (`npm run screenshots`); claude.ai views taken by hand
- Small promo tile: `promo-small-440x280.jpg` (no alpha)
- Marquee tile, promo video: not used

## Additional fields
- Homepage URL: https://github.com/akpmohan07/claude-family
- Support URL: https://github.com/akpmohan07/claude-family/issues
- Official URL: none (no owned website)
- Mature content: No
