// The Claude Family lines at the top of a shared Project's instructions. Members may write their own
// instructions below; the block itself is put back (and upgraded) whenever it's missing or changed.
import { INSTRUCTIONS_MARKER, spaceInstructions } from './copy.js';

export function withFamilyBlock(text = '') {
  const block = spaceInstructions();
  let rest = String(text ?? '');
  const at = rest.indexOf(INSTRUCTIONS_MARKER);
  if (at !== -1) {
    // The old block runs from the marker to the first blank line.
    const end = rest.indexOf('\n\n', at);
    rest = rest.slice(0, at) + (end === -1 ? '' : rest.slice(end));
  }
  rest = rest.trim();
  return rest ? `${block}\n\n${rest}` : block;
}
