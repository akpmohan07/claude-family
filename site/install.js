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

// Screenshot tabs in "How it works".
const SHOTS = [
  { src: 'assets/screenshots/6-member-your-projects.png', url: 'Family Spaces', alt: "A member's space" },
  { src: 'assets/screenshots/1-owner-overview.png', url: 'Family Spaces', alt: "The owner's settings" },
  { src: 'assets/screenshots/5-owner-before-you-share.png', url: 'Family Spaces', alt: 'Before you share your account' },
];
const shotImg = document.querySelector('[data-shot-img]');
const shotUrl = document.querySelector('[data-shot-url]');
for (const tab of document.querySelectorAll('[data-shot]')) {
  tab.addEventListener('click', () => {
    const shot = SHOTS[Number(tab.dataset.shot)];
    shotImg.src = shot.src;
    shotImg.alt = shot.alt;
    shotUrl.textContent = shot.url;
    for (const t of document.querySelectorAll('[data-shot]')) t.setAttribute('aria-selected', String(t === tab));
  });
}
