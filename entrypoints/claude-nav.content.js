// claude.ai, page world: reports in-app navigation (pushState/replaceState) as a cf:navigate event.
import { patchHistory } from '../src/main-world.js';

export default defineContentScript({
  matches: ['https://claude.ai/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    patchHistory(window);
  },
});
