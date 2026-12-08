// Options page entry: no setup → link to welcome; Owner → owner console; Member → member console.
import * as copy from '../../lib/copy.js';
import { migrateOwner } from '../../lib/migrate.js';
import { createFamilyService, liveCtx } from './family-service.js';
import { renderOwnerConsole } from './owner.js';
import { renderMemberConsole } from './member.js';
import { h } from './dom.js';

export async function renderConsole(box, deps) {
  const { store, callClaude, openWelcome, ctx = liveCtx } = deps;
  const { el, button } = h(box.ownerDocument);
  const config = await store.load();
  if (!config) {
    box.replaceChildren(el('div', 'cf-done', el('h1', null, 'Claude Family'), el('p', 'cf-muted', 'Not set up on this browser yet.'), el('div', 'cf-row', button('Start setup', openWelcome, 'primary'))));
    return;
  }
  if (config.role === 'member') return renderMemberConsole(box, { ...deps, config });

  const service = createFamilyService({ callClaude, store, familyId: config.familyId, ctx });
  const message = (title, body, ...actions) => box.replaceChildren(el('div', 'cf-done', el('h1', null, title), el('p', null, body), el('div', 'cf-row', actions)));
  try {
    if (!config.familyId) {
      // Set up before family data: build owner.json from this browser's member list.
      const names = new Map((await callClaude('cf:listProjects')).map((p) => [p.uuid, p.name]));
      await service.create(migrateOwner(config.members ?? [], config.ownerName, names, ctx()));
      await store.save({ ...config, familyId: service.familyId, members: undefined });
    } else if (!(await service.load())) {
      const cached = await store.getFamily();
      if (!cached) return message("Couldn't read the family data", copy.signedOutRetry(), button('Retry', () => renderConsole(box, deps), 'primary'));
      const m = copy.familyMissing();
      return message(m.title, `${m.body} ${m.note}`, button(m.restore, async () => {
        await service.restore();
        await renderConsole(box, deps);
      }, 'primary'));
    }
  } catch (e) {
    return message("Couldn't reach claude.ai", e.signedOut ? copy.signedOutRetry() : e.message, button('Retry', () => renderConsole(box, deps), 'primary'));
  }
  return renderOwnerConsole(box, { ...deps, config: await store.load(), service });
}
