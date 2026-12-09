// Invite code: base64 of UTF-8 JSON { v: 1, ownerName, memberName, projectId }.

export class InviteError extends Error {}

const NOT_INVITE = "This isn't a Claude Family invite code.";
const NEWER = 'This invite needs a newer version of Claude Family.';

export function encodeInvite({ ownerName, memberName, projectId }) {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, ownerName, memberName, projectId }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeInvite(code) {
  let data;
  try {
    const bin = atob(String(code).replace(/\s+/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new InviteError(NOT_INVITE);
  }
  if (!data || typeof data !== 'object') throw new InviteError(NOT_INVITE);
  if (data.v !== 1) throw new InviteError(typeof data.v === 'number' && data.v > 1 ? NEWER : NOT_INVITE);
  const { ownerName, memberName, projectId } = data;
  for (const f of [ownerName, memberName, projectId]) {
    if (typeof f !== 'string' || !f.trim()) throw new InviteError(NOT_INVITE);
  }
  return { ownerName, memberName, projectId };
}
