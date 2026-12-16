import { defineWorkspaceConfig, portalServer } from './workspace'

export default defineWorkspaceConfig({
  outputDir: 'test-results/admin',
  testMatch: ['admin-*.spec.ts'],
  use: { viewport: { width: 1366, height: 900 } },
  webServer: portalServer('admin', 5191, process.env.TEST_BUILT === '1'),
})
