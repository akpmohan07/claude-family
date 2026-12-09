// Which claude.ai pages each role may see.

const AUTH = ['/login', '/logout', '/magic-link', '/verify', '/signup', '/oauth'];

export function parsePath(pathname) {
  const m = /^\/(chat|project)\/([^/?#]+)/.exec(pathname);
  return m ? { kind: m[1], id: m[2] } : { kind: 'other' };
}

export function isAuthPath(pathname) {
  return AUTH.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

// memberOfChat(id): member object, null (known non-member chat) or undefined (unknown).
export function ownerDecision(pathname, { members, memberOfChat, allowedOnce }) {
  const p = parsePath(pathname);
  if (p.kind === 'other' || allowedOnce.has(p.id)) return { action: 'allow' };
  if (p.kind === 'project') {
    const member = members.find((m) => m.projectId === p.id);
    return member ? { action: 'pause', member } : { action: 'allow' };
  }
  const member = memberOfChat(p.id);
  if (member === undefined) return { action: 'check' };
  return member ? { action: 'pause', member } : { action: 'allow' };
}

export function memberDecision(pathname, { projectIds, hasChat }) {
  if (isAuthPath(pathname)) return 'allow';
  const p = parsePath(pathname);
  if (pathname === '/projects') return 'allow'; // claude.ai's Projects list; other members' Projects are hidden there
  if (p.kind === 'project') return projectIds.includes(p.id) ? 'allow' : 'redirect';
  if (p.kind === 'chat') return hasChat(p.id) ? 'allow' : 'check';
  return 'redirect';
}
