// Console layout: left nav, one section at a time. The open section is kept in location.hash.
import { h } from './dom.js';

export function renderShell(box, { title, subtitle, footer, sections, notice = null }) {
  const doc = box.ownerDocument;
  const { el } = h(doc);
  const nav = el('nav', 'cf-nav', el('div', 'cf-nav-brand', title, el('small', null, subtitle)));
  const main = el('div', 'cf-main');
  const links = new Map();
  // path: "<section>" or "<section>/<item id>" (a detail page inside the section).
  const show = (path = '') => {
    const [id, ...rest] = path.split('/');
    const sub = rest.join('/') || null;
    const s = sections.find((x) => x.id === id) ?? sections[0];
    for (const [sid, a] of links) a.classList.toggle('cf-on', sid === s.id);
    main.replaceChildren(...(notice ? [el('p', 'cf-note', notice)] : []));
    s.render(main, sub);
    try {
      doc.defaultView.history.replaceState(null, '', `#${sub ? `${s.id}/${sub}` : s.id}`);
    } catch {
      // not available in every test window
    }
  };
  for (const s of sections) {
    const a = el('a', null, s.label);
    a.href = `#${s.id}`;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      show(s.id);
    });
    links.set(s.id, a);
    nav.append(a);
  }
  if (footer) nav.append(el('div', 'cf-nav-foot', footer));
  box.replaceChildren(el('div', 'cf-app', nav, main));
  show(doc.defaultView.location.hash.slice(1));
  return { show };
}
