# Family Spaces for Claude

_Repository name: `claude-family`._

A browser extension that lets a family share one claude.ai account while each person keeps their
own space. The **Owner** manages the account and shares Projects with **Members**; each Member's
browser shows only the Projects shared with them, and the Owner's view keeps Members' chats behind
a "have you asked?" pause.

It is a curtain, not a lock: anyone with the login can still read everything from the Claude app
or another browser. Family Spaces sets expectations and makes respecting each other's space the
easy path.

Status: in development. Not affiliated with or endorsed by Anthropic. "Claude" is Anthropic's trademark.

## Limits

- **A curtain, not a lock.** Anyone signed in can see every chat in the Claude app, another browser, or by turning the extension off.
- **Connectors and memory are account-wide.** Gmail, Google Drive, Calendar and account memory belong to the whole account; a member can reach them by asking Claude in their chat. Family Spaces asks Claude not to use them in shared Projects.
- **Anthropic's terms.** Sharing one login may conflict with Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms).

## Development

See [ARCHITECTURE.md](ARCHITECTURE.md). Quick start: `npm install`, `npm run build`, then load
`.output/chrome-mv3` unpacked in `chrome://extensions`.
