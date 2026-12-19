import { defineWorkspaceConfig } from './workspace'

export default defineWorkspaceConfig({
  outputDir: 'test-results/finance-shared',
  testMatch: ['brand-scope-cache.spec.ts'],
  use: { baseURL: 'http://127.0.0.1:5296' },
  webServer: {
    command: 'corepack pnpm exec vite --config config/vite/finance-shared-test.config.ts --host 127.0.0.1 --port 5296 --strictPort',
    url: 'http://127.0.0.1:5296/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
