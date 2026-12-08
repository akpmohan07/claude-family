// Owner console: Overview, Members, Shared projects, Activity, Settings — all on owner.json.
import * as F from '../../lib/family.js';
import * as copy from '../../lib/copy.js';
import { encodeInvite } from '../../lib/invite.js';
import { FAMILY_PROJECT_NAME } from '../../lib/family-store.js';
import { askConfirm } from '../confirm.js';
import { renderExplainer } from '../explainer.js';
import { renderAddMember } from '../add-member.js';
import { renderShell } from './shell.js';
import { h, day, when } from './dom.js';
import { liveCtx } from './family-service.js';

export function renderOwnerConsole(box, { config, service, store, callClaude, openLogoutAll, ctx = liveCtx, notice = null }) {
  const doc = box.ownerDocument;
  const { el, button, pill, chip } = h(doc);
  const ask = (c) => askConfirm(doc, c);
  const fam = () => service.doc();
  const memberName = (id) => fam().members.find((m) => m.id === id)?.name;
  const projectName = (id) => fam().projects.find((p) => p.projectId === id)?.name;
  const names = { member: memberName, project: projectName };
  const status = (s) => pill(s === 'active' ? 'Active' : 'Deactivated', s === 'active' ? 'good' : 'warn');
  const header = (title, sub, ...actions) => el('div', 'cf-bar', el('div', null, el('h1', null, title), el('p', 'cf-muted', sub)), ...actions);
  const errorLine = el('p', 'cf-error');
  let shell;

  // Run an Owner action on the family data, then redraw the current section.
  const act = async (mutator, again) => {
    errorLine.textContent = '';
    try {
      await service.apply(mutator);
    } catch (e) {
      errorLine.textContent = e.message;
    }
    again();
  };
  const confirmThen = async (confirmCopy, mutator, again) => {
    if (await ask(confirmCopy)) await act(mutator, again);
  };
  const log = (events) => el('ul', 'cf-log', events.map((e) => el('li', null, el('time', null, when(e.at)), el('span', null, copy.ownerEventText(e, names)))));

  // ---------- Overview ----------
  function overview(main) {
    const d = fam();
    const weekAgo = Date.parse(ctx().now) - 7 * 24 * 3600 * 1000;
    const stat = (n, label) => el('div', 'cf-stat', el('b', null, String(n)), el('span', null, label));
    main.append(
      header('Overview', 'Your family on this Claude account.'),
      el('div', 'cf-stats',
        stat(d.members.filter((m) => m.status === 'active').length, 'Active members'),
        stat(d.members.filter((m) => m.status !== 'active').length, 'Deactivated'),
        stat(d.projects.length, 'Shared projects'),
        stat(d.activity.filter((e) => Date.parse(e.at) >= weekAgo).length, 'Events this week')),
      el('h2', null, 'Recent activity'),
      log(F.activityFor(d).slice(0, 5)),
    );
  }

  // ---------- Members ----------
  function members(main) {
    const again = () => shell.show('members');
    const adder = el('div');
    const add = button('Add member', () => {
      adder.replaceChildren();
      renderAddMember(adder, {
        callClaude,
        ownerName: config.ownerName,
        existing: fam().members.map((m) => ({ name: m.name, projectId: null })),
        excludeProjectIds: [service.familyId],
        onAdded: async ({ name, projectId, projectName: pname }) => {
          let memberId;
          await service.apply((d, c) => {
            const r = F.addMember(d, name, c);
            memberId = r.memberId;
            return F.grantAccess(F.shareProject(r.doc, { projectId, name: pname ?? copy.projectLabel(name) }, c), memberId, projectId, c);
          });
          return encodeInvite({ familyId: service.familyId, memberId, ownerName: config.ownerName, memberName: name });
        },
      });
    }, 'primary');
    const table = el('table', 'cf-table', el('tr', null, ['Member', 'Status', 'Projects', 'Added', ''].map((t) => el('th', null, t))));
    for (const m of fam().members) {
      const projects = fam().projects.filter((p) => p.access.some((a) => a.memberId === m.id))
        .map((p) => chip(p.name, p.status !== 'active' || p.access.find((a) => a.memberId === m.id).status !== 'active'));
      const code = el('tr', 'cf-code-row');
      const pick = el('tr', 'cf-code-row');
      // Give this member a Project: one already shared, or one of the Owner's own (shared first).
      const addProject = button('Add project', async () => {
        if (pick.childElementCount) return pick.replaceChildren();
        const td = el('td', 'cf-add-project', el('p', 'cf-muted', 'Loading Projects…'));
        td.colSpan = 5;
        pick.replaceChildren(td);
        try {
          const shared = fam().projects.filter((p) => p.status === 'active' && !p.access.some((a) => a.memberId === m.id));
          const sharedIds = new Set(fam().projects.map((p) => p.projectId));
          const own = (await callClaude('cf:listProjects')).filter((p) => !sharedIds.has(p.uuid) && p.uuid !== service.familyId && p.name !== FAMILY_PROJECT_NAME);
          td.replaceChildren(
            ...(shared.length ? [el('p', 'cf-muted', 'Shared projects:'), el('div', 'cf-row', shared.map((p) => button(p.name, () => act((d, c) => F.grantAccess(d, m.id, p.projectId, c), again))))] : []),
            ...(own.length ? [el('p', 'cf-muted', 'Or share one of your Projects:'), el('div', 'cf-row', own.map((p) => button(p.name, async () => {
              await callClaude('cf:protectSpace', { projectId: p.uuid });
              await act((d, c) => F.grantAccess(F.shareProject(d, { projectId: p.uuid, name: p.name }, c), m.id, p.uuid, c), again);
            })))] : []),
            ...(shared.length || own.length ? [] : [el('p', 'cf-muted', 'No other Projects to add.')]),
          );
        } catch (e) {
          td.replaceChildren(el('p', 'cf-error', e.message));
        }
      });
      const actions = m.status === 'active'
        ? [button('Invite code', (e) => {
          const showing = code.childElementCount > 0;
          code.replaceChildren(...(showing ? [] : [el('td', null, el('div', 'cf-code', encodeInvite({ familyId: service.familyId, memberId: m.id, ownerName: config.ownerName, memberName: m.name })), el('p', 'cf-muted', copy.inviteMessage()))]));
          if (!showing) code.firstChild.colSpan = 5;
          e.currentTarget.textContent = showing ? 'Invite code' : 'Hide code';
        }), addProject, button('Deactivate', () => confirmThen(copy.memberDeactivateConfirm(m.name), (d, c) => F.setMemberStatus(d, m.id, 'deactivated', c), again), 'warn')]
        : [button('Reactivate', () => act((d, c) => F.setMemberStatus(d, m.id, 'active', c), again), 'good'),
          button('Delete', () => confirmThen(copy.memberDeleteConfirm(m.name), (d, c) => F.deleteMember(d, m.id, c), again), 'danger')];
      table.append(el('tr', null, el('td', null, m.name), el('td', null, status(m.status)), el('td', null, projects), el('td', null, day(m.addedAt)), el('td', 'cf-actions', actions)), code, pick);
    }
    main.append(header('Members', "Who's in the family and which Projects they can open.", add), errorLine, adder, table);
  }

  // ---------- Shared projects ----------
  function projects(main) {
    const again = () => shell.show('projects');
    const picker = el('div');
    const share = button('Share a project', async () => {
      picker.replaceChildren(el('p', 'cf-muted', 'Loading Projects…'));
      try {
        const shared = new Set(fam().projects.map((p) => p.projectId));
        const list = (await callClaude('cf:listProjects')).filter((p) => !shared.has(p.uuid) && p.uuid !== service.familyId && p.name !== FAMILY_PROJECT_NAME);
        picker.replaceChildren(el('h2', null, 'Pick a Project to share'), el('div', 'cf-row', list.map((p) => button(p.name, async () => {
          await callClaude('cf:protectSpace', { projectId: p.uuid });
          await act((d, c) => F.shareProject(d, { projectId: p.uuid, name: p.name }, c), again);
        }))), el('div', 'cf-row', button('Cancel', () => picker.replaceChildren())));
      } catch (e) {
        picker.replaceChildren(el('p', 'cf-error', e.message));
      }
    }, 'primary');
    const table = el('table', 'cf-table', el('tr', null, ['Project', 'Status', 'Members with access', ''].map((t) => el('th', null, t))));
    for (const p of fam().projects) {
      const panelRow = el('tr', 'cf-access-row');
      const manage = button('Manage access', () => {
        if (panelRow.childElementCount) return panelRow.replaceChildren();
        const items = fam().members.map((m) => {
          const a = p.access.find((x) => x.memberId === m.id);
          const ctl = !a ? [button('Give access', () => act((d, c) => F.grantAccess(d, m.id, p.projectId, c), again), 'primary')]
            : a.status === 'active' ? [button('Deactivate', () => confirmThen(copy.accessDeactivateConfirm(m.name, p.name), (d, c) => F.setAccessStatus(d, m.id, p.projectId, 'deactivated', c), again), 'warn')]
              : [button('Reactivate', () => act((d, c) => F.setAccessStatus(d, m.id, p.projectId, 'active', c), again), 'good'),
                button('Delete', () => confirmThen(copy.accessDeleteConfirm(m.name, p.name), (d, c) => F.deleteAccess(d, m.id, p.projectId, c), again), 'danger')];
          return el('li', null, el('span', null, m.name), a ? status(a.status) : el('span', 'cf-muted', 'No access'), el('span', 'cf-actions', ctl));
        });
        const td = el('td', null, el('ul', 'cf-access', items));
        td.colSpan = 4;
        panelRow.replaceChildren(td);
      });
      const chips = p.access.map((a) => chip(memberName(a.memberId) ?? '?', a.status !== 'active'));
      const actions = p.status === 'active'
        ? [manage, button('Deactivate', () => confirmThen(copy.projectDeactivateConfirm(p.name), (d, c) => F.setProjectStatus(d, p.projectId, 'deactivated', c), again), 'warn')]
        : [button('Reactivate', () => act((d, c) => F.setProjectStatus(d, p.projectId, 'active', c), again), 'good'),
          button('Delete', () => confirmThen(copy.projectDeleteConfirm(p.name), (d, c) => F.deleteProject(d, p.projectId, c), again), 'danger')];
      table.append(el('tr', null, el('td', null, p.name), el('td', null, status(p.status)), el('td', null, chips.length ? chips : '—'), el('td', 'cf-actions', actions)), panelRow);
    }
    main.append(header('Shared projects', "Only Projects shared with members. Your own Projects aren't listed.", share), errorLine, picker, table);
  }

  // ---------- Activity ----------
  function activity(main) {
    const select = (label, options) => {
      const s = el('select', 'cf-select', el('option', null, label), options.map(([v, t]) => {
        const o = el('option', null, t);
        o.value = v;
        return o;
      }));
      s.firstChild.value = '';
      return s;
    };
    const bySelect = select('All members', fam().members.map((m) => [m.id, m.name]));
    const byProject = select('All projects', fam().projects.map((p) => [p.projectId, p.name]));
    const list = el('div');
    const draw = () => list.replaceChildren(log(F.activityFor(fam(), { memberId: bySelect.value || undefined, projectId: byProject.value || undefined })));
    bySelect.addEventListener('change', draw);
    byProject.addEventListener('change', draw);
    draw();
    main.append(header('Activity', 'Everything that happened in the family.'), el('div', 'cf-row', bySelect, byProject), list);
  }

  // ---------- Settings ----------
  function settings(main) {
    const explainerBox = el('div');
    const card = (title, sub, action) => el('div', 'cf-card-row', el('div', null, el('b', null, title), el('p', 'cf-muted', sub)), action);
    main.append(
      header('Settings', 'Family-wide options.'),
      card('Replay the explainer', "How spaces work, and the Owner's agreement.", button('Replay', () => {
        explainerBox.replaceChildren();
        renderExplainer(explainerBox, {
          rooms: [{ label: config.ownerName, self: true }, ...fam().members.map((m) => ({ label: m.name }))],
          agreement: copy.ownerAgreement(),
          onAgree: () => explainerBox.replaceChildren(),
        });
      })),
      explainerBox,
      card('Leave owner role', 'Ends the family. Members see a notice; then you log out of all devices.', button('Leave owner role', async () => {
        const active = fam().members.filter((m) => m.status === 'active').map((m) => m.name);
        if (!(await ask(copy.leaveOwnerConfirm(active)))) return;
        try {
          await service.apply((d, c) => F.endFamily(d, c));
        } catch (e) {
          errorLine.textContent = e.message; // nobody is signed out until the family is marked ended
          return;
        }
        await store.clear();
        const done = copy.leaveOwnerDone();
        box.replaceChildren(el('div', 'cf-done', el('h1', null, done.title), el('p', null, done.body), el('div', 'cf-row', button(done.open, openLogoutAll, 'danger'))));
      }, 'danger')),
      errorLine,
    );
  }

  shell = renderShell(box, {
    title: 'Claude Family',
    subtitle: `Owner · ${config.ownerName}`,
    footer: 'Changes reach members within a minute.',
    notice,
    sections: [
      { id: 'overview', label: 'Overview', render: overview },
      { id: 'members', label: 'Members', render: members },
      { id: 'projects', label: 'Shared projects', render: projects },
      { id: 'activity', label: 'Activity', render: activity },
      { id: 'settings', label: 'Settings', render: settings },
    ],
  });
  return shell;
}
