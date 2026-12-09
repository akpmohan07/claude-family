// Store links live here only. Set `url` once a store approves the listing; until then the badge
// shows greyed out with "Coming soon". The visitor's own browser is listed first and larger.
const STORES = [
  { id: 'chrome', name: 'Chrome', url: null, badge: 'assets/badges/chrome-webstore-colored.png', alt: 'Available in the Chrome Web Store' },
  { id: 'edge', name: 'Edge', url: null, badge: 'assets/badges/edge-addons.png', alt: 'Get it from Microsoft Edge Add-ons' },
  { id: 'firefox', name: 'Firefox', url: null, badge: 'assets/badges/firefox-amo.svg', alt: 'Get the Add-on for Firefox' },
];

function detectBrowser(ua) {
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  return 'chrome';
}

function badge(store, primary) {
  const img = document.createElement('img');
  img.src = store.badge;
  img.alt = store.alt;
  img.className = 'store-badge';
  const el = document.createElement(store.url ? 'a' : 'span');
  el.className = 'store' + (primary ? ' primary' : '') + (store.url ? '' : ' soon');
  if (store.url) {
    el.href = store.url;
    el.target = '_blank';
    el.rel = 'noopener';
  } else {
    el.setAttribute('aria-disabled', 'true');
    el.title = store.name + ': coming soon';
  }
  el.append(img);
  if (!store.url) {
    const note = document.createElement('small');
    note.textContent = 'Coming soon';
    el.append(note);
  }
  return el;
}

const mine = detectBrowser(navigator.userAgent);
const ordered = [...STORES].sort((a, b) => (b.id === mine) - (a.id === mine));
for (const slot of document.querySelectorAll('[data-install]')) {
  ordered.forEach((store, i) => slot.append(badge(store, i === 0)));
}
