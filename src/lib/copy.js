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
export const inviteMessage = () => 'Install Claude Family before opening Claude, then paste this code.';
export const signInHint = (o) => `${o} will type the sign-in code from their email.`;
export const startupFailed = () => "Claude Family couldn't load. Reload the page.";
export const signedOutRetry = () => 'Sign in to claude.ai in this browser, then press Retry.';

// Project instructions added to every member space. The marker lets us add them only once.
export const INSTRUCTIONS_MARKER = '[Claude Family]';
export const spaceInstructions = () => [
  `${INSTRUCTIONS_MARKER} This Project is a private space on a shared Claude account.`,
  "- Don't use or mention account-wide skills, connectors, memory, or profile details: they may belong to someone else on this account.",
  "- Don't say who else uses this account.",
].join('\n');
export const pausedNotice = () => 'The Owner has paused your access. Ask the Owner.';
export const endedNotice = () => 'The Owner ended Claude Family.';
export const familyDataLabel = () => "Claude Family data — don't chat here";
export const familyDataInstructions = () => `${INSTRUCTIONS_MARKER} This Project holds Claude Family's settings. Don't chat here.`;

export const memberSlot = (n) => `Member ${n}`;
export const otherMembers = () => 'Other members';

export const ownerAgreement = () => [
  "I won't open a member's chats without asking them first.",
  "I won't use the phone app, another browser, or turn the extension off to read them.",
  "I'll keep this account's sign-in email to myself.",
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

export const removeConfirm = (m) => ({
  title: `Remove ${m}?`,
  points: [
    `${m} will see a notice in their space that you removed them.`,
    `${m}'s chats will show in your view again.`,
    'Their browser stays in member mode until they leave it.',
  ],
  check: `I've told ${m}.`,
  action: 'Remove',
});

export const leaveOwnerConfirm = (names) => ({
  title: 'Leave owner role?',
  points: names.length
    ? [
      `${listNames(names)} will each see a notice in their space that you ended Claude Family.`,
      'Their chats will no longer be hidden from you.',
      "Then claude.ai Settings opens so you can log out of all devices. That signs out every browser on this account, including yours. Members need your sign-in code to come back.",
    ]
    : ['Claude Family stops on this browser.'],
  check: names.length ? `I've told ${listNames(names)}.` : 'I understand.',
  action: 'Leave owner role',
});

export const leaveMemberConfirm = (o) => ({
  title: 'Leave member mode?',
  points: [`${o} will see that you left.`, `This signs this browser out of Claude. Signing back in needs ${o}'s sign-in code.`],
  check: `I've told ${o}.`,
  action: 'Leave member mode',
});

export const endedNote = (o) => `${o} ended Claude Family. Chats here are no longer hidden from ${o}.`;
export const removedNote = (o, m) => `${o} removed ${m} from Claude Family. Chats here are no longer hidden from ${o}.`;
export const leftNote = (m) => `${m} left member mode.`;

export const leaveOwnerDone = () => ({
  title: 'Last step: log out of all devices',
  body: 'Your members have been told. On the claude.ai Settings tab that opened, click "Log out of all devices". That signs everyone out, including you.',
  open: 'Open claude.ai settings',
});

// Member view notices.
export const memberNotice = (status, o) => (status === 'removed'
  ? `${o} removed you from Claude Family. Your chats here are no longer hidden from ${o}.`
  : `${o} ended Claude Family. Your chats here are no longer hidden from ${o}.`);
export const signedOutNotice = (o) => `Signed out. Ask ${o} to type the sign-in code, or leave member mode.`;
export const openSettingsLabel = () => 'Leave member mode';
