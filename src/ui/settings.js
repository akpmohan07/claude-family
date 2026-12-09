// Settings (extension options page). renderSettings takes its dependencies so it can be tested in jsdom.
import { encodeInvite } from '../lib/invite.js';
import * as copy from '../lib/copy.js';
import { renderExplainer } from './explainer.js';
import { renderAddMember } from './add-member.js';
import { askConfirm } from './confirm.js';

export async function renderSettings(box, deps) {
  const { store, callClaude, requestSignOut, openWelcome, openLogoutAll } = deps;
  const doc = box.ownerDocument;
  const ask = (c) => askConfirm(doc, c);
  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (text, onClick, primary = false) => {
    const b = el('button', primary ? 'cf-btn cf-primary' : 'cf-btn', text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const row = (...kids) => {
    const r = el('div', 'cf-row');
    r.append(...kids);
    return r;
  };
  const rerender = () => renderSettings(box, deps);

  const config = await store.load();
  box.replaceChildren();

  if (!config) {
    box.append(el('h1', null, 'Claude Family'), el('p', 'cf-muted', 'Not set up on this browser yet.'),
      row(button('Start setup', openWelcome, true)));
    return;
  }

  const explainerBox = el('div');
  const replay = (rooms, agreement) => button('Replay explainer', () => {
    explainerBox.replaceChildren();
    renderExplainer(explainerBox, { rooms, agreement, onAgree: () => explainerBox.replaceChildren() });
  });

  if (config.role === 'member') {
    const status = el('p', 'cf-error');
    box.append(
      el('h1', null, copy.sidebar(config.memberName, config.ownerName).title),
      el('p', null, `Owner: ${config.ownerName}`),
      el('p', 'cf-muted', copy.sidebar(config.memberName, config.ownerName).privacy),
      row(replay([{ label: config.ownerName }, { label: config.memberName, self: true }, { label: null }], copy.memberAgreement()),
        button('Leave member mode', async () => {
          if (!(await ask(copy.leaveMemberConfirm(config.ownerName)))) return;
          try {
            try {
              await callClaude('cf:markSpace', { projectId: config.memberProjectId, status: 'left', note: copy.leftNote(config.memberName) });
            } catch (e) {
              if (!e.signedOut) throw e; // already signed out: the owner can't be told, but leaving must still work
            }
            await requestSignOut();
            await store.clear();
            rerender();
          } catch (e) {
            status.textContent = e.message;
          }
        })),
      status, explainerBox,
    );
    return;
  }

  // Owner
  const names = new Map();
  const statuses = new Map();
  try {
    for (const p of await callClaude('cf:listProjects')) names.set(p.uuid, p.name);
    for (const m of config.members) statuses.set(m.projectId, await callClaude('cf:spaceStatus', { projectId: m.projectId }));
  } catch {
    // Names and statuses are a nicety; show IDs if claude.ai isn't reachable.
  }
  const status = el('p', 'cf-error');
  const list = el('div', 'cf-member-list');
  for (const m of config.members) {
    const r = el('div', 'cf-member-row');
    const codeBox = el('div');
    const title = el('strong', null, m.name);
    const left = statuses.get(m.projectId) === 'left';
    const toggle = button('Show invite code', () => {
      const showing = codeBox.childElementCount > 0;
      if (showing) codeBox.replaceChildren();
      else {
        codeBox.replaceChildren(el('div', 'cf-code', encodeInvite({ ownerName: config.ownerName, memberName: m.name, projectId: m.projectId })),
          el('p', 'cf-muted', copy.inviteMessage()));
      }
      toggle.textContent = showing ? 'Show invite code' : 'Hide code';
    });
    r.append(
      title,
      ...(left ? [el('span', 'cf-tag', `${m.name} left member mode`)] : []),
      el('p', 'cf-muted', `Project: ${names.get(m.projectId) ?? m.projectId}`),
      row(
        toggle,
        button('Remove', async () => {
          if (!(await ask(copy.removeConfirm(m.name)))) return;
          try {
            await callClaude('cf:markSpace', { projectId: m.projectId, status: 'removed', note: copy.removedNote(config.ownerName, m.name) });
          } catch (e) {
            status.textContent = e.message;
            return;
          }
          await store.removeMember(m.projectId);
          rerender();
        }),
      ),
      codeBox,
    );
    list.append(r);
  }

  const adder = el('div');
  renderAddMember(adder, {
    callClaude,
    ownerName: config.ownerName,
    existing: config.members,
    onAdded: async ({ member }) => {
      await store.addMember(member);
    },
  });

  box.append(
    el('h1', null, 'Claude Family'),
    el('p', null, `You are the Owner (${config.ownerName}).`),
    el('h2', null, 'Members'), list,
    adder,
    row(replay([{ label: config.ownerName, self: true }, ...config.members.map((m) => ({ label: m.name }))], copy.ownerAgreement()),
      button('Leave owner role', async () => {
        if (!(await ask(copy.leaveOwnerConfirm(config.members.map((m) => m.name))))) return;
        try {
          for (const m of config.members) {
            await callClaude('cf:markSpace', { projectId: m.projectId, status: 'ended', note: copy.endedNote(config.ownerName) });
          }
        } catch (e) {
          status.textContent = e.message; // nobody is signed out until every member has been told
          return;
        }
        await store.clear();
        if (!config.members.length) return rerender();
        openLogoutAll();
        const done = copy.leaveOwnerDone();
        box.replaceChildren(el('h1', null, done.title), el('p', null, done.body), row(button(done.open, openLogoutAll, true)));
      })),
    status, explainerBox,
  );
}
