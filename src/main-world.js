// Runs in the page's own world. The isolated content script can't see claude.ai's
// history.pushState calls, so this reports them with a DOM event both worlds receive.
export function patchHistory(win) {
  for (const name of ['pushState', 'replaceState']) {
    const original = win.history[name];
    win.history[name] = function (...args) {
      const result = original.apply(this, args);
      win.dispatchEvent(new win.Event('cf:navigate'));
      return result;
    };
  }
}
