// claude.ai, isolated world: relay for extension pages, pending sign-out, then the Owner or Member view.
import '../src/page/page.css';
import { main } from '../src/content.js';

export default defineContentScript({
  matches: ['https://claude.ai/*'],
  runAt: 'document_start',
  main() {
    main();
  },
});
