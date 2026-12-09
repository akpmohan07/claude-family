// The Family Spaces block at the top of a shared Project's instructions. Members write their own
// instructions; the block is put back (and upgraded) whenever it's missing, changed or moved.
import { INSTRUCTIONS_MARKER, FAMILY_TAG, LEGACY_FAMILY_TAGS, spaceInstructions } from './copy.js';

const TAGS = [FAMILY_TAG, ...LEGACY_FAMILY_TAGS].join('|');
const TAGGED = new RegExp(`<(${TAGS})>[\\s\\S]*?</\\1>`, 'g');
const STRAY_TAG = new RegExp(`</?(${TAGS})>`, 'g');

// The member's own text: every Family Spaces block removed (tagged, or the older "[Claude Family]" lines
// that ran to the first blank line).
export function withoutFamilyBlock(text = '') {
  let rest = String(text ?? '').replace(TAGGED, '').replace(STRAY_TAG, '');
  const at = rest.indexOf(INSTRUCTIONS_MARKER);
  if (at !== -1) {
    const end = rest.indexOf('\n\n', at);
    rest = rest.slice(0, at) + (end === -1 ? '' : rest.slice(end));
  }
  return rest.trim();
}

// rules: the Owner's text from owner.json, or the built-in rules when they haven't changed them.
export function withFamilyBlock(text = '', rules = undefined) {
  const rest = withoutFamilyBlock(text);
  const block = spaceInstructions(rules ?? undefined);
  return rest ? `${block}\n\n${rest}` : block;
}
