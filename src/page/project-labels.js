// Owner view, /projects: mark each member Project with whose space it is.
import { LANDMARKS } from './landmarks.js';
import { projectLabel, projectTooltip } from '../lib/copy.js';
import { parsePath } from '../lib/paths.js';

export function labelMemberProjects(root, members) {
  let count = 0;
  const byProject = new Map(members.map((m) => [m.projectId, m]));
  for (const a of root.querySelectorAll('a[href*="/project/"]')) {
    const target = parsePath(new URL(a.getAttribute('href'), 'https://claude.ai').pathname);
    const m = target.kind === 'project' && byProject.get(target.id);
    if (!m || a.closest(LANDMARKS.sidebar)) continue;
    const card = (LANDMARKS.projectCard && a.closest(LANDMARKS.projectCard)) || a;
    card.title = m.tooltip ?? projectTooltip(m.name);
    if (!card.querySelector('.cf-badge')) {
      const badge = card.ownerDocument.createElement('span');
      badge.className = 'cf-badge';
      badge.textContent = m.label ?? projectLabel(m.name);
      card.append(badge);
    }
    count++;
  }
  return count;
}
