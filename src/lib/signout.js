// Verified sign-out of a member browser (see docs/api-notes.md "Sign-out").
// Opening /logout only shows a confirmation; the content script clicks "Log out" when the extension asked for it,
// then confirms with the API that the browser is signed out.

export const LOGOUT_URL = 'https://claude.ai/logout';
const TIMEOUT_MESSAGE = "Couldn't sign out. Click Log out on the claude.ai tab, then try again.";

// Extension pages and the service worker (have chrome.tabs).
export async function requestSignOut(chromeApi, store, { timeoutMs = 20_000 } = {}) {
  await store.setSignOutPending(true);
  const finished = new Promise((resolve, reject) => {
    let settled = false;
    chromeApi.storage.onChanged.addListener((changes) => {
      if (!settled && changes.signOutPending && changes.signOutPending.newValue === false) {
        settled = true;
        clearTimeout(timer);
        resolve();
      }
    });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(TIMEOUT_MESSAGE));
      }
    }, timeoutMs);
    timer.unref?.(); // Node only: don't keep the test process alive; browsers have no unref.
  });
  await chromeApi.tabs.create({ url: LOGOUT_URL, active: true });
  return finished;
}

// Content script inside claude.ai (no chrome.tabs): go to /logout ourselves.
export async function signOutFromPage({ store, win, clearAfter = true }) {
  await store.setClearAfterSignOut(clearAfter);
  await store.setSignOutPending(true);
  win.location.assign('/logout');
}

// Content script, on every claude.ai page load. Returns true when it acted.
export async function runPendingSignOut({ doc, win, api, store, waitMs = 5000 }) {
  if (!(await store.isSignOutPending())) return false;
  if (win.location.pathname === '/logout') {
    const button = await findLogoutButton(doc, waitMs);
    if (!button) return false;
    button.click();
    return true;
  }
  if (await api.isSignedIn()) return false;
  const clear = await store.isClearAfterSignOut();
  if (clear) await store.clear();
  await store.markSignedOut();
  return true;
}

async function findLogoutButton(doc, waitMs) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const dialog = doc.querySelector('[role="alertdialog"]');
    const button = dialog && [...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Log out');
    if (button || Date.now() >= deadline) return button ?? null;
    await new Promise((r) => setTimeout(r, 100));
  }
}
