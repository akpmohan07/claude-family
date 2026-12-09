// Calls onChange(pathname) once at start and once per real path change.
// Sources: 'cf:navigate' (from src/main-world.js), popstate, and a poll as a fallback.

export function watchNavigation(win, onChange, { pollMs = 500 } = {}) {
  let last = win.location.pathname;
  const check = () => {
    const now = win.location.pathname;
    if (now === last) return;
    last = now;
    onChange(now);
  };
  win.addEventListener('cf:navigate', check);
  win.addEventListener('popstate', check);
  const timer = win.setInterval(check, pollMs);
  onChange(last);
  return () => {
    win.removeEventListener('cf:navigate', check);
    win.removeEventListener('popstate', check);
    win.clearInterval(timer);
  };
}
