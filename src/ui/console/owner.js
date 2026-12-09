// Owner console: Overview, Members, Shared projects, Activity, Settings — all on owner.json.
import * as F from '../../lib/family.js';
import * as copy from '../../lib/copy.js';
import { encodeInvite } from '../../lib/invite.js';
import { FAMILY_PROJECT_NAMES } from '../../lib/family-store.js';
import { askConfirm } from '../confirm.js';
import { renderExplainer } from '../explainer.js';
import { renderAddMember } from '../add-member.js';
import { renderShell } from './shell.js';
import { h, day, when } from './dom.js';
import { toast } from '../busy.js';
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
  // A toast says what happened, worded from the activity event the action just logged.
  const act = async (mutator, again) => {
    errorLine.textContent = '';
    try {
      const next = await service.apply(mutator);
      toast(doc, copy.ownerEventText(next.activity.at(-1), names));
    } catch (e) {
      errorLine.textContent = e.message;
      toast(doc, e.message, { kind: 'error' });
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

  // ---------- shared pieces for detail pages ----------
  const link = (text, path) => {
    const a = el('a', 'cf-link', text);
    a.href = `#${path}`;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      shell.show(path);
    });
    return a;
  };
  // Tabs inside a detail page; the open tab is remembered while the page redraws after an action.
  const openTabs = new Map();
  const tabs = (key, list) => {
    const bar = el('div', 'cf-tabs');
    const body = el('div', 'cf-tab-body');
    const select = (t) => {
      openTabs.set(key, t.id);
      for (const b of bar.children) b.classList.toggle('cf-on', b.dataset.tab === t.id);
      body.replaceChildren();
      t.render(body);
    };
    for (const t of list) {
      const b = button(t.label, () => select(t));
      b.dataset.tab = t.id;
      bar.append(b);
    }
    select(list.find((t) => t.id === openTabs.get(key)) ?? list[0]);
    return [bar, body];
  };
  const card = (title, sub, ...actions) => el('div', 'cf-card-row', el('div', null, el('b', null, title), sub ? el('p', 'cf-muted', sub) : null), el('div', 'cf-actions', actions));
  // One member's access to one Project: pause, resume or remove it.
  const accessControls = (m, p, a, again) => (a.status === 'active'
    ? [button('Deactivate', () => confirmThen(copy.accessDeactivateConfirm(m.name, p.name), (d, c) => F.setAccessStatus(d, m.id, p.projectId, 'deactivated', c), again), 'warn')]
    : [button('Reactivate', () => act((d, c) => F.setAccessStatus(d, m.id, p.projectId, 'active', c), again), 'good'),
      button('Delete', () => confirmThen(copy.accessDeleteConfirm(m.name, p.name), (d, c) => F.deleteAccess(d, m.id, p.projectId, c), again), 'danger')]);

  // ---------- Members ----------
  function members(main, memberId) {
    if (memberId) return memberPage(main, memberId);
    const adder = el('div');
    const add = button('Add member', () => {
      adder.replaceChildren();
      renderAddMember(adder, {
        callClaude,
        ownerName: config.ownerName,
        existing: fam().members.map((m) => ({ name: m.name, projectId: null })),
        excludeProjectIds: [service.familyId],
        rules: F.familyRulesOf(fam()),
        onAdded: async ({ name, projectId, projectName: pname }) => {
          let id;
          await service.apply((d, c) => {
            const r = F.addMember(d, name, c);
            id = r.memberId;
            return F.grantAccess(F.shareProject(r.doc, { projectId, name: pname ?? copy.projectLabel(name) }, c), id, projectId, c);
          });
          toast(doc, copy.ownerEventText({ action: 'member.added', refs: { memberId: id } }, names));
          return encodeInvite({ familyId: service.familyId, memberId: id, ownerName: config.ownerName, memberName: name });
        },
      });
    }, 'primary');
    const table = el('table', 'cf-table', el('tr', null, ['Member', 'Status', 'Projects', 'Added'].map((t) => el('th', null, t))));
    for (const m of fam().members) {
      const projects = fam().projects.filter((p) => p.access.some((a) => a.memberId === m.id))
        .map((p) => chip(p.name, p.status !== 'active' || p.access.find((a) => a.memberId === m.id).status !== 'active'));
      const r = el('tr', 'cf-click', el('td', null, link(m.name, `members/${m.id}`)), el('td', null, status(m.status)), el('td', null, projects), el('td', null, day(m.addedAt)));
      r.addEventListener('click', (e) => e.target.closest('a') || shell.show(`members/${m.id}`));
      table.append(r);
    }
    main.append(header('Members', "Who's in the family and which Projects they can open.", add), errorLine, adder, table);
  }

  function memberPage(main, memberId) {
    const m = fam().members.find((x) => x.id === memberId);
    if (!m) return shell.show('members');
    const again = () => shell.show(`members/${memberId}`);
    const manage = (body) => {
      const code = el('div');
      const invite = button('Invite code', () => {
        const showing = code.childElementCount > 0;
        code.replaceChildren(...(showing ? [] : [el('div', 'cf-code', encodeInvite({ familyId: service.familyId, memberId: m.id, ownerName: config.ownerName, memberName: m.name })), el('p', 'cf-muted', copy.inviteMessage())]));
        invite.textContent = showing ? 'Invite code' : 'Hide code';
      });
      body.append(
        ...(m.status === 'active' ? [card('Invite code', 'Send this to the member to join from their browser.', invite), code] : []),
        m.status === 'active'
          ? card('Deactivate', `${m.name} can't open any Project until you reactivate them.`, button('Deactivate', () => confirmThen(copy.memberDeactivateConfirm(m.name), (d, c) => F.setMemberStatus(d, m.id, 'deactivated', c), again), 'warn'))
          : card('Deactivated', `Since ${day(m.deactivatedAt)}.`,
            button('Reactivate', () => act((d, c) => F.setMemberStatus(d, m.id, 'active', c), again), 'good'),
            button('Delete', () => confirmThen(copy.memberDeleteConfirm(m.name), (d, c) => F.deleteMember(d, m.id, c), () => shell.show('members')), 'danger')),
      );
    };
    const projectsTab = (body) => {
      const pick = el('div', 'cf-add-project');
      const addProject = button('Add project', async () => {
        if (pick.childElementCount) return pick.replaceChildren();
        pick.replaceChildren(el('p', 'cf-muted', 'Loading Projects…'));
        try {
          const shared = fam().projects.filter((p) => p.status === 'active' && !p.access.some((a) => a.memberId === m.id));
          const sharedIds = new Set(fam().projects.map((p) => p.projectId));
          const own = (await callClaude('cf:listProjects')).filter((p) => !sharedIds.has(p.uuid) && p.uuid !== service.familyId && !FAMILY_PROJECT_NAMES.includes(p.name));
          pick.replaceChildren(
            ...(shared.length ? [el('p', 'cf-muted', 'Shared projects:'), el('div', 'cf-row', shared.map((p) => button(p.name, () => act((d, c) => F.grantAccess(d, m.id, p.projectId, c), again))))] : []),
            ...(own.length ? [el('p', 'cf-muted', 'Or share one of your Projects:'), el('div', 'cf-row', own.map((p) => button(p.name, async () => {
              await callClaude('cf:protectSpace', { projectId: p.uuid, rules: F.familyRulesOf(fam()) });
              await act((d, c) => F.grantAccess(F.shareProject(d, { projectId: p.uuid, name: p.name }, c), m.id, p.uuid, c), again);
            })))] : []),
            ...(shared.length || own.length ? [] : [el('p', 'cf-muted', 'No other Projects to add.')]),
          );
        } catch (e) {
          pick.replaceChildren(el('p', 'cf-error', e.message));
        }
      }, 'primary');
      const items = fam().projects.filter((p) => p.access.some((a) => a.memberId === m.id)).map((p) => {
        const a = p.access.find((x) => x.memberId === m.id);
        return el('li', null, link(p.name, `projects/${p.projectId}`), status(p.status === 'active' ? a.status : 'deactivated'), el('span', 'cf-actions', accessControls(m, p, a, again)));
      });
      body.append(el('div', 'cf-bar', el('p', 'cf-muted', 'Projects this member can open.'), addProject), pick, items.length ? el('ul', 'cf-access', items) : el('p', 'cf-muted', 'No Projects yet.'));
    };
    main.append(
      link('← Members', 'members'),
      el('div', 'cf-bar', el('h1', null, m.name, ' ', status(m.status))),
      errorLine,
      ...tabs(`member:${memberId}`, [
        { id: 'manage', label: 'Manage', render: manage },
        { id: 'projects', label: 'Projects', render: projectsTab },
        { id: 'activity', label: 'Activity', render: (body) => body.append(log(F.activityFor(fam(), { memberId }))) },
      ]),
    );
  }

  // ---------- Shared projects ----------
  function projects(main, projectId) {
    if (projectId) return projectPage(main, projectId);
    const again = () => shell.show('projects');
    const picker = el('div');
    const share = button('Share a project', async () => {
      picker.replaceChildren(el('p', 'cf-muted', 'Loading Projects…'));
      try {
        const shared = new Set(fam().projects.map((p) => p.projectId));
        const list = (await callClaude('cf:listProjects')).filter((p) => !shared.has(p.uuid) && p.uuid !== service.familyId && !FAMILY_PROJECT_NAMES.includes(p.name));
        picker.replaceChildren(el('h2', null, 'Pick a Project to share'), el('div', 'cf-row', list.map((p) => button(p.name, async () => {
          await callClaude('cf:protectSpace', { projectId: p.uuid, rules: F.familyRulesOf(fam()) });
          await act((d, c) => F.shareProject(d, { projectId: p.uuid, name: p.name }, c), again);
        }))), el('div', 'cf-row', button('Cancel', () => picker.replaceChildren())));
      } catch (e) {
        picker.replaceChildren(el('p', 'cf-error', e.message));
      }
    }, 'primary');
    const table = el('table', 'cf-table', el('tr', null, ['Project', 'Status', 'Members with access', 'Shared'].map((t) => el('th', null, t))));
    for (const p of fam().projects) {
      const chips = p.access.map((a) => chip(memberName(a.memberId) ?? '?', a.status !== 'active'));
      const r = el('tr', 'cf-click', el('td', null, link(p.name, `projects/${p.projectId}`)), el('td', null, status(p.status)), el('td', null, chips.length ? chips : '—'), el('td', null, day(p.sharedAt)));
      r.addEventListener('click', (e) => e.target.closest('a') || shell.show(`projects/${p.projectId}`));
      table.append(r);
    }
    main.append(header('Shared projects', "Only Projects shared with members. Your own Projects aren't listed.", share), errorLine, picker, table);
  }

  function projectPage(main, projectId) {
    const p = fam().projects.find((x) => x.projectId === projectId);
    if (!p) return shell.show('projects');
    const again = () => shell.show(`projects/${projectId}`);
    const manage = (body) => body.append(p.status === 'active'
      ? card('Deactivate', 'No member can open it until you reactivate it.', button('Deactivate', () => confirmThen(copy.projectDeactivateConfirm(p.name), (d, c) => F.setProjectStatus(d, p.projectId, 'deactivated', c), again), 'warn'))
      : card('Deactivated', `Since ${day(p.deactivatedAt)}.`,
        button('Reactivate', () => act((d, c) => F.setProjectStatus(d, p.projectId, 'active', c), again), 'good'),
        button('Delete', () => confirmThen(copy.projectDeleteConfirm(p.name), (d, c) => F.deleteProject(d, p.projectId, c), () => shell.show('projects')), 'danger')));
    const membersTab = (body) => {
      const items = fam().members.map((m) => {
        const a = p.access.find((x) => x.memberId === m.id);
        const ctl = a ? accessControls(m, p, a, again) : [button('Give access', () => act((d, c) => F.grantAccess(d, m.id, p.projectId, c), again), 'primary')];
        return el('li', null, link(m.name, `members/${m.id}`), a ? status(a.status) : el('span', 'cf-muted', 'No access'), el('span', 'cf-actions', ctl));
      });
      body.append(el('p', 'cf-muted', 'Who can open this Project.'), el('ul', 'cf-access', items));
    };
    main.append(
      link('← Shared projects', 'projects'),
      el('div', 'cf-bar', el('h1', null, p.name, ' ', status(p.status))),
      errorLine,
      ...tabs(`project:${projectId}`, [
        { id: 'manage', label: 'Manage', render: manage },
        { id: 'members', label: 'Members', render: membersTab },
        { id: 'activity', label: 'Activity', render: (body) => body.append(log(F.activityFor(fam(), { projectId }))) },
      ]),
    );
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
  // Project instructions: the text inside <claude-family-instruction> in every shared Project.
  function rulesCard() {
    const box = el('textarea', 'cf-input cf-rules');
    box.rows = 7;
    box.maxLength = 4000;
    box.value = F.familyRulesOf(fam());
    const status = el('p', 'cf-muted');
    const rewriteAll = async () => {
      const rules = F.familyRulesOf(fam());
      const active = fam().projects.filter((p) => p.status === 'active');
      for (const p of active) await callClaude('cf:protectSpace', { projectId: p.projectId, rules });
      status.textContent = copy.rulesSaved(active.length);
    };
    const save = async (text) => {
      errorLine.textContent = '';
      try {
        await service.apply((d, c) => F.setFamilyRules(d, text, c));
        box.value = F.familyRulesOf(fam());
        await rewriteAll();
        toast(doc, status.textContent);
      } catch (e) {
        errorLine.textContent = e.message;
        toast(doc, e.message, { kind: 'error' });
      }
    };
    return el('div', 'cf-card-row cf-rules-card',
      el('div', null, el('b', null, 'Project instructions'), el('p', 'cf-muted', copy.rulesHelp()), box, status),
      el('div', 'cf-actions', button('Save instructions', () => save(box.value), 'primary'), button('Reset to default', () => save(null))));
  }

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
          notice: copy.termsNotice(),
          onAgree: () => explainerBox.replaceChildren(),
        });
      })),
      explainerBox,
      rulesCard(),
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
    title: 'Family Spaces',
    subtitle: `Owner · ${config.ownerName}`,
    footer: 'Members see changes the next time they open or return to Claude.',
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
