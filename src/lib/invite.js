// Invite code: base64 of UTF-8 JSON.
//   v2 { v: 2, familyId, memberId, ownerName, memberName }  (names only greet the Member before sign-in)
//   v1 { v: 1, ownerName, memberName, projectId }           (older codes; resolved via the family data)

export class InviteError extends Error {}

const NOT_INVITE = "This isn't a Claude Family invite code.";
const NEWER = 'This invite needs a newer version of Claude Family.';
const FIELDS = { 1: ['ownerName', 'memberName', 'projectId'], 2: ['familyId', 'memberId', 'ownerName', 'memberName'] };

export function encodeInvite({ familyId, memberId, ownerName, memberName }) {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 2, familyId, memberId, ownerName, memberName }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

// v1 codes, still made by the pre-family-data screens until they move to the console (plan Task 7).
export function encodeLegacyInvite({ ownerName, memberName, projectId }) {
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
  const fields = FIELDS[data.v];
  if (!fields) throw new InviteError(typeof data.v === 'number' && data.v > 2 ? NEWER : NOT_INVITE);
  for (const f of fields) {
    if (typeof data[f] !== 'string' || !data[f].trim()) throw new InviteError(NOT_INVITE);
  }
  return Object.fromEntries([['v', data.v], ...fields.map((f) => [f, data[f]])]);
}
