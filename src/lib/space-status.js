// A member space's status, kept as one line at the top of its Project instructions.
// Both browsers can read the Project, so this is how the owner and a member tell each other
// "ended", "removed" or "left" without a server.

const STATUSES = ['ended', 'removed', 'left'];
const LINE = /^\[Claude Family (ended|removed|left)\][^\n]*\n*/;

export function spaceStatus(instructions = '') {
  const m = (instructions ?? '').match(LINE);
  return m ? m[1] : 'active';
}

export function withStatus(instructions = '', status, note = '') {
  const rest = (instructions ?? '').replace(LINE, '');
  if (!STATUSES.includes(status)) return rest;
  return `[Claude Family ${status}] ${note}`.trim() + (rest ? `\n\n${rest}` : '');
}
