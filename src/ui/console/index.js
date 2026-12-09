// Options page entry: no setup → link to welcome; Owner → owner console; Member → member console.
import * as copy from '../../lib/copy.js';
import { migrateOwner } from '../../lib/migrate.js';
import { familyRulesOf } from '../../lib/family.js';
import { createFamilyService, liveCtx } from './family-service.js';
import { renderOwnerConsole } from './owner.js';
import { renderMemberConsole } from './member.js';
import { h } from './dom.js';

// When the Claude Family rules change, rewrite the block in every active shared Project once.
async function upgradeInstructions(doc, { store, callClaude }) {
  if ((await store.getInstructionsVersion()) >= copy.FAMILY_RULES_VERSION) return;
  for (const p of doc.projects.filter((x) => x.status === 'active')) await callClaude('cf:protectSpace', { projectId: p.projectId, rules: familyRulesOf(doc) });
  await store.setInstructionsVersion(copy.FAMILY_RULES_VERSION);
}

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
  let notice = null;
  try {
    if (!config.familyId) {
      // Set up before family data: build owner.json from this browser's member list.
      const names = new Map((await callClaude('cf:listProjects')).map((p) => [p.uuid, p.name]));
      await service.create(migrateOwner(config.members ?? [], config.ownerName, names, ctx()));
      await store.save({ ...config, familyId: service.familyId, members: undefined });
    } else {
      let loaded = null;
      let failure = null;
      try {
        loaded = await service.load();
      } catch (e) {
        failure = e;
      }
      if (!loaded) {
        const cached = await store.getFamily();
        // Is the data Project still on claude.ai? A docs read on a deleted Project fails with 404.
        let projectThere = null;
        try {
          projectThere = (await callClaude('cf:listProjects')).some((p) => p.uuid === config.familyId);
        } catch (e) {
          failure = failure ?? e;
        }
        const missing = projectThere === false || (projectThere === true && !failure);
        if (!missing && cached) {
          service.useCached(cached); // claude.ai unreachable: show this browser's copy
          notice = copy.offlineNotice(failure?.signedOut);
        } else if (!cached) {
          return message("Couldn't read the family data", failure?.signedOut ? copy.signedOutRetry() : copy.familyUnreadable(), button('Retry', () => renderConsole(box, deps), 'primary'));
        } else {
          const m = copy.familyMissing();
          // Same Project if it still exists (members keep working); a new one only if it was deleted.
          return message(m.title, projectThere ? m.fileBody : `${m.body} ${m.note}`, button(m.restore, async () => {
            await (projectThere ? service.restoreInto(config.familyId) : service.restore());
            await renderConsole(box, deps);
          }, 'primary'));
        }
      }
    }
  } catch (e) {
    return message("Couldn't reach claude.ai", e.signedOut ? copy.signedOutRetry() : e.message, button('Retry', () => renderConsole(box, deps), 'primary'));
  }
  if (!notice) upgradeInstructions(service.doc(), { store, callClaude }).catch((e) => console.warn('[Claude Family] instructions upgrade failed', e));
  return renderOwnerConsole(box, { ...deps, ctx, config: await store.load(), service, notice });
}
