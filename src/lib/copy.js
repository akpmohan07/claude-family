// Every user-facing string. Copy about a member uses their name and "they/their", never a guessed pronoun.

export const pause = (m) => ({
  title: `These are ${m}'s chats.`,
  body: [`${m} trusts that this space is theirs.`, 'Opening it without asking could break that trust.'],
  question: `Have you asked ${m}?`,
  back: 'Go back',
  open: `I've asked ${m} — open`,
});

export const projectLabel = (m) => `${m}'s space`;
export const projectTooltip = (m) => `This is ${m}'s space. Ask ${m} before opening it.`;

export const sidebar = (m, o) => ({
  title: `${m}'s space`,
  privacy: `This is your space. ${o} has agreed not to open it without asking you.`,
  newChat: 'New chat',
  chats: 'Chats',
  leave: 'Leave member mode',
});

export const memoryNote = (o) => `Only ${o} can change this.`;
export const inviteIntro = (o) => `${o} invited you to your own space.`;
export const inviteMessage = () => 'Install Family Spaces before opening Claude, then paste this code.';
export const signInHint = (o) => `${o} will type the sign-in code from their email.`;
export const startupFailed = () => "Family Spaces couldn't load. Reload the page.";
export const signedOutRetry = () => 'Sign in to claude.ai in this browser, then press Retry.';

// Project instructions added to every member space. The marker lets us add them only once.
export const INSTRUCTIONS_MARKER = '[Claude Family]';
// The rules for Claude in every shared Project, kept between <claude-family-instruction> tags so the
// block is easy to find, replace and reword later (src/lib/instructions.js).
export const familyRules = () => [
  'This Project is shared by family members on one Claude account. Each chat belongs to the person who started it.',
  "- Never use the account's connectors (such as Gmail, Google Drive or Calendar), skills, memory or profile details, even if asked: they belong to the account holder, not to the person in this chat. Say you can't use them in this Project and offer another way, such as pasting the content.",
  "- Don't say who else uses this account.",
].join('\n');
// Raise when the rules change: the Owner console then rewrites every shared Project's block once.
export const FAMILY_RULES_VERSION = 2;
export const FAMILY_TAG = 'claude-family-instruction';
export const spaceInstructions = (rules = familyRules()) => `<${FAMILY_TAG}>\n${rules}\n</${FAMILY_TAG}>`;
export const rulesHelp = () => 'Added at the top of every shared Project, between <claude-family-instruction> tags. Members see it read-only and can add their own instructions below.';
export const rulesSaved = (n) => `Saved. Updated ${n} shared Project${n === 1 ? '' : 's'}.`;
export const syncLabels = () => ({ idle: 'Sync now', busy: 'Syncing…', done: 'Synced', failed: "Couldn't sync", upToDate: "You're up to date." });
export const instructionsLockLabel = () => "🔒 Added by Family Spaces · can't be edited";
export const pausedNotice = () => 'The Owner has paused your access. Ask the Owner.';
export const endedNotice = () => 'The Owner ended Family Spaces.';
export const familyDataLabel = () => "Family Spaces data — don't chat here";
export const familyDataInstructions = () => "This Project holds the Family Spaces settings (owner.json). Don't chat here.";

export const memberSlot = (n) => `Member ${n}`;
export const otherMembers = () => 'Other members';

// Anthropic's Consumer Terms: shown to the Owner before they agree (sharing one login may not be allowed).
export const CONSUMER_TERMS_URL = 'https://www.anthropic.com/legal/consumer-terms';
export const termsNotice = () => ({
  text: "Before you share this account: Anthropic's Consumer Terms may not allow sharing one Claude login with other people. Read them first. You're responsible for how this account is used.",
  linkText: "Read Anthropic's Consumer Terms",
  href: CONSUMER_TERMS_URL,
});

// "Before you share your account": what can actually go wrong, so the Owner decides with the facts.
export const ownerRisks = () => [
  { title: 'Account sharing and Anthropic\'s terms', body: "Anthropic's Consumer Terms may restrict sharing a single Claude account. Doing so could lead to the account being limited or suspended.", linkText: 'Review the Consumer Terms', href: CONSUMER_TERMS_URL },
  { title: 'Privacy is not enforced', body: 'Family Spaces separates views in this browser only. Anyone signed in to the account can see all chats through the Claude apps, another browser, or by disabling the extension.',
    helps: "In browsers with Family Spaces, members see only their shared Projects, and the Owner's view hides members' chats and asks before opening one." },
  { title: 'Connected apps and memory are shared', body: "Connectors such as Gmail, Google Drive and Calendar, along with account memory and profile details, apply to the whole account and may be reachable from a member's chats.",
    helps: "Family Spaces turns off account memory for each shared Project and instructs Claude not to use connectors, memory or profile details there. This reduces the risk but is guidance to Claude, not a hard block." },
  { title: 'Members have full account access', body: 'Anyone signed in can view settings and billing, and can change or delete chats and Projects.',
    helps: "In a member's browser, Family Spaces keeps them within their shared Projects: settings, billing, other chats and Projects are not reachable, and creating, moving or pinning Projects and changing memory are disabled." },
];
export const risksIntro = () => ({
  title: 'Before you share your account',
  sub: 'Please review these points before continuing. For fully separate chats, memory and sign-ins, use individual Claude accounts or a Team plan.',
  check: 'I understand these risks.',
  next: 'Continue',
  back: 'Not for me',
  helpsLabel: 'How Family Spaces helps:',
});

export const ownerAgreement = () => [
  "I won't open a member's chats without asking them first.",
  "I won't use the phone app, another browser, or turn the extension off to read them.",
  "I'll keep this account's sign-in email to myself.",
  { text: "I've read Anthropic's Consumer Terms and accept the risk of sharing this account.", linkText: 'Consumer Terms', href: CONSUMER_TERMS_URL },
];

export const memberAgreement = () => [
  "I'll keep my chats in my space.",
  "I won't use the phone app or another browser with this account to look at anyone else's chats.",
  'I understand this is a curtain between us, not a lock.',
];

export const scenes = () => [
  { words: 'One Claude account, shared by the family.' },
  { words: 'Curtains give each person their own space.' },
  { words: "It's a curtain, not a lock. The Claude phone app, another browser, or turning this extension off shows everything." },
  { words: "Ask before you open anyone else's chats. Don't peek from the phone app." },
  { words: "Respect each other's space." },
];

// Critical actions: a double check before acting.
export const listNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export const leaveOwnerConfirm = (names) => ({
  title: 'Leave owner role?',
  points: names.length
    ? [
      `${listNames(names)} will each see a notice in their space that you ended Family Spaces.`,
      'Their chats will no longer be hidden from you.',
      "Then, when you're ready, log out of all devices. That signs out every browser on this account, including yours. Members need your sign-in code to come back.",
    ]
    : ['Family Spaces stops on this browser.'],
  check: names.length ? `I've told ${listNames(names)}.` : 'I understand.',
  action: 'Leave owner role',
});

export const leaveMemberConfirm = (o) => ({
  title: 'Leave member mode?',
  points: [`${o} will see that you left.`, `This signs this browser out of Claude. Signing back in needs ${o}'s sign-in code.`],
  check: `I've told ${o}.`,
  action: 'Leave member mode',
});

export const leaveOwnerDone = () => ({
  title: 'Last step: log out of all devices',
  body: 'Members see that the family ended the next time Claude loads for them. When you\'re ready, open claude.ai Settings and click "Log out of all devices". That signs everyone out, including you.',
  open: 'Open claude.ai settings',
});

// Member view notices.
export const signedOutNotice = (o) => `Signed out. Ask ${o} to type the sign-in code, or leave member mode.`;
export const openSettingsLabel = () => 'Leave member mode';

// Console: deactivate (undoable) and delete (not) for members, shared Projects and access.
export const memberDeactivateConfirm = (m) => ({
  title: `Deactivate ${m}?`,
  points: [`${m} can't open any Project until you reactivate them.`, `${m}'s chats show in your view again.`],
  check: `I've told ${m}.`,
  action: 'Deactivate',
});
export const memberDeleteConfirm = (m) => ({
  title: `Delete ${m}?`,
  points: [`${m} leaves the family and every Project's access.`, 'Their Projects and chats stay on claude.ai.', "This can't be undone. Adding them again needs a new invite code."],
  check: `I've told ${m}.`,
  action: 'Delete',
});
export const projectDeactivateConfirm = (p) => ({
  title: `Deactivate ${p}?`,
  points: ['No member can open it until you reactivate it.', 'Its chats show in your view again.'],
  check: "I've told the members who use it.",
  action: 'Deactivate',
});
export const projectDeleteConfirm = (p) => ({
  title: `Delete ${p} from Family Spaces?`,
  points: ['It stops being shared. The Project and its chats stay on claude.ai.', "This can't be undone."],
  check: 'I understand.',
  action: 'Delete',
});
export const accessDeactivateConfirm = (m, p) => ({
  title: `Pause ${m}'s access to ${p}?`,
  points: [`${m} can't open ${p} until you reactivate it.`],
  check: `I've told ${m}.`,
  action: 'Deactivate',
});
export const accessDeleteConfirm = (m, p) => ({
  title: `Remove ${m}'s access to ${p}?`,
  points: [`${m} loses ${p}. You can give access again later.`],
  check: `I've told ${m}.`,
  action: 'Delete',
});
export const familyMissing = () => ({
  title: 'Family data is missing',
  body: "The Family Spaces Project isn't on claude.ai any more. This browser still has a copy.",
  restore: 'Restore from this browser',
  note: 'Members find the new copy by themselves the next time Claude loads for them.',
  fileBody: 'The family settings file in the Family Spaces Project is missing or damaged. This browser still has a copy.',
});
export const familyExistsHint = () => 'Use it to manage its members and Projects from the settings page.';
export const familyUnreadable = () => "The family settings file is missing and this browser has no copy. Check the Family Spaces Project on claude.ai.";

// Activity, as the Owner reads it. names: { member(id), project(id) } with fallbacks to the event note.
export function ownerEventText(e, names) {
  const m = e.refs.memberId ? names.member(e.refs.memberId) ?? e.note ?? 'A member' : '';
  const p = e.refs.projectId ? names.project(e.refs.projectId) ?? e.note ?? 'a Project' : '';
  const text = {
    'family.created': 'Family created',
    'family.ended': 'Family ended',
    'member.added': `${m} added`,
    'member.deactivated': `${m} deactivated`,
    'member.reactivated': `${m} reactivated`,
    'member.deleted': `${m} deleted`,
    'project.shared': `${p} shared`,
    'project.deactivated': `${p} deactivated`,
    'project.reactivated': `${p} reactivated`,
    'project.deleted': `${p} removed from Family Spaces`,
    'access.granted': `${m} can open ${p}`,
    'access.deactivated': `${m}'s access to ${p} paused`,
    'access.reactivated': `${m}'s access to ${p} resumed`,
    'access.deleted': `${m}'s access to ${p} removed`,
    'rules.changed': 'Project instructions updated',
  }[e.action];
  return text ?? e.action;
}

// Activity, as a Member reads it (only events that name them).
export function memberEventText(e, names) {
  const p = e.refs.projectId ? names.project(e.refs.projectId) ?? e.note ?? 'a Project' : '';
  const text = {
    'member.added': 'You joined the family',
    'member.deactivated': 'The Owner paused your access',
    'member.reactivated': 'The Owner restored your access',
    'access.granted': `You were given ${p}`,
    'access.deactivated': `The Owner paused your access to ${p}`,
    'access.reactivated': `The Owner restored your access to ${p}`,
    'access.deleted': `You no longer have ${p}`,
  }[e.action];
  return text ?? ownerEventText(e, { member: () => 'You', project: names.project });
}
export const memberProjectsIntro = () => 'The Owner has agreed not to open these without asking you.';
export const offlineNotice = (signedOut) => `Showing this browser's copy: ${signedOut ? 'sign in to claude.ai in this browser' : "claude.ai couldn't be reached"}, then reload to make changes.`;
