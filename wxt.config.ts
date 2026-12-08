import { defineConfig } from 'wxt';

// Manifest is generated from this config + each entrypoint's own options (matches / runAt / world
// live in the entrypoint files). version comes from package.json.
export default defineConfig({
  zip: {
    excludeSources: ['coverage/**', 'test-results/**', 'playwright-report/**', 'e2e/.auth/**', 'test/.private-names.txt', '.superpowers/**'],
  },
  manifest: {
    name: 'Claude Family',
    description: 'Share one claude.ai account as a family: an Owner and Members, each with their own space.',
    // Every permission has a real call site: storage = settings and family role; tabs = open the
    // welcome/settings/logout pages and reach the claude.ai tab that relays API calls.
    permissions: ['storage', 'tabs'],
    host_permissions: ['https://claude.ai/*'],
  },
});
