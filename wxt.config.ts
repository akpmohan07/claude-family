import { defineConfig } from 'wxt';

// Manifest is generated from this config + each entrypoint's own options (matches / runAt / world
// live in the entrypoint files). version comes from package.json.
export default defineConfig({
  zip: {
    excludeSources: ['coverage/**', 'test-results/**', 'playwright-report/**', 'e2e/.auth/**', 'test/.private-names.txt', '.superpowers/**'],
  },
  manifest: {
    name: 'Family Spaces for Claude',
    description: 'Give each person their own space on a shared claude.ai account. Members see only their Projects; the owner manages access.',
    // Every permission has a real call site: storage = settings and family role; tabs = open the
    // welcome/settings/logout pages and reach the claude.ai tab that relays API calls.
    permissions: ['storage', 'tabs'],
    host_permissions: ['https://claude.ai/*'],
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  },
});
