// claude.ai-like markup using only the landmarks in docs/api-notes.md.
export const members = [{ name: 'Sam', projectId: 'p1' }, { name: 'Jo', projectId: 'p2' }];
export const chatsByProject = { p1: ['m1'], p2: ['m2'] };

export const claudePage = `<!doctype html><html><head></head><body>
<aside aria-label="Sidebar"><div data-testid="sidebar"><nav aria-label="Navigation">
  <a href="/new">New chat</a>
  <section data-testid="sidebar-projects"><ul>
    <li id="sb-p1"><a href="/project/p1">Sam Professional Development</a></li>
    <li id="sb-p2"><a href="/project/p2">Jo stuff</a></li>
    <li id="sb-p9"><a href="/project/p9">panther</a></li>
  </ul></section>
  <section data-testid="sidebar-recents"><ul>
    <li id="sb-m1"><a href="/chat/m1">Sister's career development course</a></li>
    <li id="sb-m2"><a href="https://claude.ai/chat/m2">Jo homework</a></li>
    <li id="sb-o1"><a href="/chat/o1">Greeting</a></li>
  </ul></section>
  <button data-testid="user-menu-button">Alex</button>
</nav></div></aside>
<main role="main">
  <div id="grid">
    <div class="card" id="card-p1"><a href="/project/p1">Sam Professional Development</a></div>
    <div class="card" id="card-p2"><a href="/project/p2">Jo stuff</a></div>
    <div class="card" id="card-p9"><a href="/project/p9">panther</a></div>
  </div>
  <div role="dialog" id="search"><ul>
    <li id="sr-m1"><a href="/chat/m1">Sister's career development course</a></li>
    <li id="sr-o1"><a href="/chat/o1">Greeting</a></li>
  </ul></div>
  <div role="listbox" id="picker">
    <div role="option" id="opt-p1">Sam Professional Development</div>
    <div role="option" id="opt-p9">panther</div>
  </div>
</main></body></html>`;
