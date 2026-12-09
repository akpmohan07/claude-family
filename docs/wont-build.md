# Won't build

Ideas dropped or parked, with why. Check here before proposing features.

- **Owner PIN to leave member mode** (dropped 2026-12-07) — anyone with the invite code could brute-force a 4–6 digit PIN in seconds; replaced by signing the member browser out of claude.ai on leave, uninstall and re-enable.

## Parked

- **Tell a Member when the Owner opens their chats** (parked 2026-12-07) — v1 keeps the pause on trust only ("Have you asked them?"); telling them needs a shared file between browsers (spec's nice-to-have #2, access alerts). Revisit after v1.
- **A member in several browsers** (parked 2026-12-08) — v1 allows one browser per member; several would need one file per browser so two browsers never write the same file. Revisit when someone asks.
- **Access alerts in the activity log** (`space.opened`, parked 2026-12-08) — the activity schema leaves room for it; not in this round.
- **Usage per Project with member consent** (parked 2026-12-08) — weekly counts (chats, messages, characters) written by the member's own extension after an opt-in; left out of the first family-data round.
- **Member file (`member-<id>.json`)** (parked 2026-12-08) — v1 uses `owner.json` only; member browsers just read it. Bring the member file back when a Member's app must tell the Owner something itself: left member mode, device list, several browsers, usage, access requests.
- **Polling owner.json every minute** (dropped 2026-12-08) — every open tab in every browser read it all day for data that changes a few times a week; replaced by checks on page load, tab back in view and window focus.
- **WebRTC or a push server for instant updates** (dropped 2026-12-08) — WebRTC still needs a signalling channel (we'd be polling to connect), both browsers online at once, and often a third-party relay (TURN); a push server breaks "no server, nothing leaves your account". Changes a few times a week don't need it.
- **Safari** (parked 2026-12-09) — needs a $99/yr Apple Developer account, an Xcode app wrapper and App Store review, and MAIN-world content scripts aren't confirmed there. Chrome, Edge and Firefox first; revisit when someone asks.
- **Analytics on the landing page** (dropped 2026-12-09) — would break the "no servers, no analytics" promise; store dashboards give install counts.
