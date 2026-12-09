import { defineConfig } from 'wxt';

// Manifest is generated from this config + each entrypoint's own options (matches / runAt / world
// live in the entrypoint files). version comes from package.json.
export default defineConfig({
  zip: {
    excludeSources: ['docs/**', 'dev/**', 'e2e/**', 'site/**', 'test/**', 'assets/**', '.github/**', '.claude/**', 'coverage/**', 'test-results/**', 'playwright-report/**', 'e2e/.auth/**', 'test/.private-names.txt', '.superpowers/**'],
  },
  manifest: {
    name: 'Family Spaces for Claude',
    description: 'Give each person their own space on a shared claude.ai account. Members see only their Projects; the owner manages access.',
    // Every permission has a real call site: storage = settings and family role; tabs = open the
    // welcome/settings/logout pages and reach the claude.ai tab that relays API calls.
    permissions: ['storage', 'tabs'],
    host_permissions: ['https://claude.ai/*'],
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    // Firefox only (other browsers ignore it). A fixed id keeps storage stable across temporary
    // loads; 140 (ESR) is the first Firefox that reads data_collection_permissions, and is past 128,
    // the first with MAIN-world content scripts (claude-nav.content.js).
    // data_collection_permissions is required for new AMO listings: nothing is sent to us or to
    // any third party; data stays in the browser and the user's own claude.ai account.
    browser_specific_settings: {
      gecko: {
        id: 'family-spaces@claude-family',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      gecko_android: { strict_min_version: '142.0' },
    },
  },
});
