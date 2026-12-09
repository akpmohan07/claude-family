// Member console: Your projects, Activity (theirs), Settings (replay, leave member mode).
import * as F from '../../lib/family.js';
import * as copy from '../../lib/copy.js';
import { askConfirm } from '../confirm.js';
import { renderExplainer } from '../explainer.js';
import { renderShell } from './shell.js';
import { h, day, when } from './dom.js';

export async function renderMemberConsole(box, deps) {
  const { config, store, callClaude, requestSignOut, openClaude = () => {} } = deps;
  const doc = box.ownerDocument;
  const { el, button, pill } = h(doc);
  let fam = null;
  if (config.familyId) {
    try {
      fam = await callClaude('cf:readFamily', { familyId: config.familyId });
    } catch {
      // offline or signed out: use this browser's copy
    }
    fam = fam ?? (await store.getFamily());
  }
  const projectName = (id) => fam?.projects.find((p) => p.projectId === id)?.name;
  const header = (title, sub) => el('div', 'cf-bar', el('div', null, el('h1', null, title), sub ? el('p', 'cf-muted', sub) : null));
  const card = (title, sub, action) => el('div', 'cf-card-row', el('div', null, el('b', null, title), sub ? el('p', 'cf-muted', sub) : null), action);
  const status = el('p', 'cf-error');

  function projects(main) {
    main.append(header('Your projects', copy.memberProjectsIntro()));
    if (!fam) {
      // Joined with an older invite and not matched to the family data yet: their one Project.
      if (config.memberProjectId) main.append(card(copy.projectLabel(config.memberName), null, button('Open in Claude', () => openClaude(`/project/${config.memberProjectId}`), 'primary')));
      return;
    }
    const state = F.memberState(fam, config.memberId);
    if (state !== 'active') main.append(el('p', 'cf-note', state === 'ended' ? copy.endedNotice() : copy.pausedNotice()));
    for (const p of F.memberProjects(fam, config.memberId)) {
      const shared = fam.projects.find((x) => x.projectId === p.projectId);
      main.append(card(p.name, `Shared ${day(shared.sharedAt)}`, p.open
        ? button('Open in Claude', () => openClaude(`/project/${p.projectId}`), 'primary')
        : pill('Paused', 'warn')));
    }
  }

  function activity(main) {
    const events = fam ? F.activityFor(fam, { memberId: config.memberId }) : [];
    main.append(header('Activity', 'Changes that involve you.'),
      el('ul', 'cf-log', events.map((e) => el('li', null, el('time', null, when(e.at)), el('span', null, copy.memberEventText(e, { project: projectName }))))));
  }

  function settings(main) {
    const explainerBox = el('div');
    main.append(
      header('Settings'),
      card('Replay the explainer', null, button('Replay', () => {
        explainerBox.replaceChildren();
        renderExplainer(explainerBox, {
          rooms: [{ label: config.ownerName }, { label: config.memberName, self: true }, { label: copy.otherMembers(), others: true }],
          agreement: copy.memberAgreement(),
          onAgree: () => explainerBox.replaceChildren(),
        });
      })),
      explainerBox,
      card('Leave member mode', 'Signs this browser out. Tell the Owner first.', button('Leave member mode', async () => {
        if (!(await askConfirm(doc, copy.leaveMemberConfirm(config.ownerName)))) return;
        try {
          await requestSignOut();
          await store.clear();
          const { renderConsole } = await import('./index.js');
          await renderConsole(box, deps);
        } catch (e) {
          status.textContent = e.message;
        }
      }, 'danger')),
      status,
    );
  }

  return renderShell(box, {
    title: 'Claude Family',
    subtitle: `Member · ${config.memberName}`,
    footer: `Owner: ${config.ownerName}`,
    sections: [
      { id: 'projects', label: 'Your projects', render: projects },
      { id: 'activity', label: 'Activity', render: activity },
      { id: 'settings', label: 'Settings', render: settings },
    ],
  });
}
