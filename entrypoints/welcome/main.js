import '../../src/ui/theme.css';
import '../../src/ui/explainer.css';
import '../../src/ui/welcome.css';
// Welcome tab: runs onboarding for the owner and for members. Logic lives in src/lib/flow.js; this file renders it.
import { createStore } from '../../src/lib/storage.js';
import { initialState, next } from '../../src/lib/flow.js';
import { callClaude, reloadClaudeTabs } from '../../src/lib/relay.js';
import { decodeInvite } from '../../src/lib/invite.js';
import { requestSignOut } from '../../src/lib/signout.js';
import { renderExplainer } from '../../src/ui/explainer.js';
import { renderAddMember } from '../../src/ui/add-member.js';
import * as copy from '../../src/lib/copy.js';

const store = createStore(chrome.storage.local);
const box = document.getElementById('box');
const relay = (type, payload) => callClaude(chrome, type, payload);
let state;
let explainer;

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter((k) => k != null));
  return n;
};
const button = (text, onclick, primary = false) => el('button', { type: 'button', class: primary ? 'cf-btn cf-primary' : 'cf-btn', onclick }, text);
const backButton = () => button('Back', () => go({ type: 'back' }));

async function go(event) {
  state = next(state, event);
  if (state.step === 'done') await finish();
  else {
    await store.setFlow(state);
    // Start hiding a member's chats as soon as they're added, not only at "Finish setup".
    if (event.type === 'memberAdded') await saveOwner();
  }
  render();
}

async function saveOwner() {
  await store.save({
    role: 'owner', ownerName: state.ownerName, browserId: await store.getBrowserId(), agreedAt: state.agreedAt,
    members: state.members.map(({ name, projectId }) => ({ name, projectId })),
  });
  await reloadClaudeTabs(chrome); // tabs opened before install have no content script yet
}

async function finish() {
  if (state.role === 'owner') await saveOwner();
  await store.setFlow(null);
  if (state.role === 'owner') await openSettingsTab();
}

// Owner setup ends on the settings page, freshly loaded with the saved members; this tab closes.
async function openSettingsTab() {
  const url = chrome.runtime.getURL('options.html');
  const [open] = await chrome.tabs.query({ url });
  if (open) {
    await chrome.tabs.reload(open.id);
    await chrome.tabs.update(open.id, { active: true });
  } else {
    await chrome.tabs.create({ url, active: true });
  }
  window.close();
}

const steps = {
  role: () => [
    el('h1', {}, 'Welcome to Claude Family'),
    el('p', { class: 'cf-muted' }, 'Your own space on a shared Claude account. Which are you?'),
    el('div', { class: 'cf-choices' },
      el('button', { type: 'button', class: 'cf-choice', onclick: () => go({ type: 'chooseOwner' }) },
        el('strong', {}, "I'm the Owner"), 'I manage the account and set up spaces for family members.'),
      el('button', { type: 'button', class: 'cf-choice', onclick: () => go({ type: 'chooseMember' }) },
        el('strong', {}, "I'm a Member"), 'I have an invite code from the owner.')),
  ],

  ownerName: () => {
    const input = el('input', { class: 'cf-input', id: 'name', autocomplete: 'off', value: state.ownerName ?? '' });
    if (!state.ownerName) relay('cf:accountName').then((n) => { if (n && !input.value) input.value = n; }).catch(() => {});
    const error = el('p', { class: 'cf-error' });
    return [
      el('h1', {}, 'Your name'),
      el('label', { for: 'name' }, 'Shown to members'), input, error,
      el('div', { class: 'cf-row' }, backButton(), button('Next', () => {
        if (!input.value.trim()) return (error.textContent = 'Type your name.');
        go({ type: 'setName', name: input.value });
      }, true)),
    ];
  },

  explain: () => {
    const owner = state.role === 'owner';
    const rooms = owner
      ? [{ label: state.ownerName, self: true }, { label: copy.memberSlot(1) }, { label: copy.memberSlot(2) }]
      : [{ label: state.invite.ownerName }, { label: state.invite.memberName, self: true }, { label: copy.otherMembers(), others: true }];
    const holder = el('div');
    explainer?.destroy();
    explainer = renderExplainer(holder, {
      rooms,
      agreement: owner ? copy.ownerAgreement() : copy.memberAgreement(),
      onAgree: () => onAgree(),
    });
    return [el('h1', {}, 'How your spaces work'), holder, el('div', { class: 'cf-row' }, backButton())];
  },

  members: () => {
    const list = el('ul', { class: 'cf-member-list' },
      ...state.members.map((m) => el('li', {},
        el('strong', {}, copy.projectLabel(m.name)),
        el('p', { class: 'cf-muted' }, copy.inviteMessage()),
        el('div', { class: 'cf-code' }, m.inviteCode),
        el('div', { class: 'cf-row' }, button('Copy code', () => navigator.clipboard.writeText(m.inviteCode))))));
    // The name form shows for the first member; after that it waits behind "Add another member".
    const adder = el('div');
    const showAdder = () => renderAddMember(adder, {
      callClaude: relay,
      ownerName: state.ownerName,
      existing: state.members,
      onAdded: ({ member, inviteCode }) => go({ type: 'memberAdded', member, inviteCode }),
    });
    if (state.members.length) {
      adder.append(button('Add another member', () => { adder.replaceChildren(); showAdder(); }));
    } else {
      showAdder();
    }
    const finishBtn = button('Finish setup', () => go({ type: 'finish' }), true);
    if (!state.members.length) finishBtn.disabled = true;
    return [
      el('h1', {}, 'Family members'),
      el('p', { class: 'cf-muted' }, 'Give each member their own space. Send each one their invite code.'),
      list, adder,
      el('div', { class: 'cf-row' }, backButton(), finishBtn),
    ];
  },

  invite: () => {
    const input = el('textarea', { class: 'cf-input', id: 'code', spellcheck: 'false' });
    const error = el('p', { class: 'cf-error' });
    return [
      el('h1', {}, 'Paste your invite code'),
      el('p', { class: 'cf-muted' }, 'The owner sent you a code. Paste it here.'),
      el('label', { for: 'code' }, 'Invite code'), input, error,
      el('div', { class: 'cf-row' }, backButton(), button('Continue', () => {
        try {
          go({ type: 'inviteOk', invite: decodeInvite(input.value) });
        } catch (e) {
          error.textContent = e.message;
        }
      }, true)),
    ];
  },

  signingOut: () => {
    const status = el('p', {}, 'Signing this browser out of Claude, so your first sign-in opens your own space…');
    const retry = button('Try again', () => render(), true);
    retry.hidden = true;
    requestSignOut(chrome, store)
      .then(() => go({ type: 'signedOut' }))
      .catch((e) => { status.textContent = e.message; status.className = 'cf-error'; retry.hidden = false; });
    return [el('h1', {}, 'Getting your space ready'), status, el('div', { class: 'cf-row' }, retry)];
  },

  signIn: () => [
    el('h1', {}, copy.inviteIntro(state.invite.ownerName)),
    el('p', {}, copy.signInHint(state.invite.ownerName)),
    el('div', { class: 'cf-row' }, button('Sign in to Claude', async () => {
      await chrome.tabs.create({ url: 'https://claude.ai/login' });
      go({ type: 'openedSignIn' });
    }, true)),
  ],

  done: () => (state.role === 'owner'
    ? [
      el('h1', {}, "You're set up"),
      el('p', {}, `${state.members.map((m) => m.name).join(', ')} ${state.members.length === 1 ? 'has' : 'have'} a space. Send each their invite code if you haven't yet.`),
      el('p', { class: 'cf-muted' }, 'Add or remove members any time from the extension settings.'),
      el('div', { class: 'cf-row' }, button('Open Claude', () => chrome.tabs.create({ url: 'https://claude.ai/' }), true)),
    ]
    : [
      el('h1', {}, 'Your space is ready'),
      el('p', {}, copy.signInHint(state.invite.ownerName)),
    ]),
};

async function onAgree() {
  const at = new Date().toISOString();
  if (state.role === 'member') {
    // Save member mode before signing out, so the first page after sign-in is already their space.
    await store.save({
      role: 'member', ownerName: state.invite.ownerName, memberName: state.invite.memberName,
      memberProjectId: state.invite.projectId, browserId: await store.getBrowserId(), agreedAt: at,
    });
    await reloadClaudeTabs(chrome); // any claude.ai tab opened before install switches to the member view
  }
  go({ type: 'agree', at });
}

function render() {
  if (state.step !== 'explain') { explainer?.destroy(); explainer = null; }
  box.replaceChildren(...steps[state.step]());
}

async function start() {
  const [flow, config] = await Promise.all([store.getFlow(), store.load()]);
  if (!flow && config) {
    box.replaceChildren(
      el('h1', {}, 'Claude Family is set up'),
      el('p', {}, config.role === 'owner' ? 'You are the Owner on this browser.' : copy.sidebar(config.memberName, config.ownerName).title),
      el('div', { class: 'cf-row' }, button('Open settings', () => chrome.runtime.openOptionsPage(), true)));
    return;
  }
  state = flow ?? initialState();
  render();
}

start();
