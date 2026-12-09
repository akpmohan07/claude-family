import { defineConfig } from 'vitest/config';

// Functional core / imperative shell: coverage floors apply to the pure modules, where a file-level
// % means something. The DOM/chrome glue is exercised by its own jsdom tests and by E2E.
export default defineConfig({
  test: {
    environment: 'node', // tests build their own jsdom windows (test/helpers/dom.js)
    include: ['test/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: [
        'src/lib/cache.js',
        'src/lib/copy.js',
        'src/lib/family.js',
        'src/lib/family-sync.js',
        'src/lib/family-store.js',
        'src/lib/flow.js',
        'src/lib/gate.js',
        'src/lib/instructions.js',
        'src/lib/invite.js',
        'src/lib/members.js',
        'src/lib/paths.js',
        'src/lib/space-status.js',
        'src/lib/storage.js',
        'src/page/rules.js',
      ],
      // Merge gate (CI `unit`): set just under today's numbers; raise as coverage grows.
      thresholds: { statements: 98, branches: 91, functions: 97, lines: 98 },
    },
  },
});
