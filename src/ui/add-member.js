// "Add a member" panel, used by the welcome page and the settings page.
// 1. name → 2. pick an existing Project or create "{name}'s space" → memory sharing off → invite code.
import { validateNewMember } from '../lib/members.js';
import { encodeLegacyInvite as encodeInvite } from '../lib/invite.js';
import { projectLabel, inviteMessage, signedOutRetry } from '../lib/copy.js';

export function renderAddMember(container, { callClaude, ownerName, existing, onAdded, excludeProjectIds = [], rules = undefined }) {
  const doc = container.ownerDocument;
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

  const root = el('div', 'cf-add-member');
  container.append(root);
  let name = '';

  function showError(message, retry) {
    const p = el('p', 'cf-error', message);
    root.append(p);
    root.append(row(...(retry ? [button('Retry', retry)] : []), button('Back', stepName)));
  }

  async function attempt(action, retry) {
    try {
      await action();
    } catch (e) {
      showError(e?.signedOut ? signedOutRetry() : e?.message ?? String(e), retry);
    }
  }

  function stepName() {
    root.replaceChildren();
    const label = el('label', null, "Member's name");
    const input = el('input', 'cf-input');
    input.autocomplete = 'off';
    input.maxLength = 40;
    input.value = name;
    root.append(el('h2', null, 'Add a member'), label, input,
      row(button('Next', () => {
        name = input.value.trim();
        const error = validateNewMember({ name }, existing);
        if (error) return showError(error);
        stepProject();
      }, true)));
  }

  function stepProject() {
    root.replaceChildren(el('h2', null, `Choose ${projectLabel(name)}`), el('p', 'cf-muted', 'Loading Projects…'));
    attempt(async () => {
      const taken = new Set([...existing.map((m) => m.projectId), ...excludeProjectIds]);
      const projects = (await callClaude('cf:listProjects')).filter((p) => !taken.has(p.uuid));
      root.replaceChildren(el('h2', null, `Choose ${projectLabel(name)}`));
      root.append(button(`Create a new space: ${projectLabel(name)}`, () => attempt(async () => {
        const created = await callClaude('cf:createProject', { name: projectLabel(name) });
        await useProject(created.uuid, created.name);
      }, stepProject), true));
      if (projects.length) {
        root.append(el('p', 'cf-muted', 'Or use one of your Projects:'));
        root.append(row(...projects.map((p) => button(p.name, () => attempt(() => useProject(p.uuid, p.name), stepProject)))));
      }
      root.append(row(button('Back', stepName)));
    }, stepProject);
  }

  async function useProject(projectId, projectName) {
    const error = validateNewMember({ name, projectId }, existing);
    if (error) throw new Error(error);
    await callClaude('cf:protectSpace', { projectId, ...(rules ? { rules } : {}) });
    // The caller records the member in the family data and returns their invite code.
    const inviteCode = (await onAdded({ name, projectId, projectName, member: { name, projectId } })) ?? encodeInvite({ ownerName, memberName: name, projectId });
    root.replaceChildren(
      el('h2', null, `${projectLabel(name)} is ready`),
      el('p', null, inviteMessage()),
      el('div', 'cf-code', inviteCode),
    );
  }

  stepName();
}
