import { defineWorkspaceConfig, portalServer } from './workspace'

const built = process.env.TEST_BUILT === '1'
const server = portalServer('operations', Number(process.env.OPERATIONS_TEST_PORT || 14585), built)
export default defineWorkspaceConfig({
  outputDir: 'test-results/operations',
  testMatch: ['operations-api.spec.ts', 'operations-department-identity.spec.ts'],
  // 服务模块级用例需由开发服务器提供 TypeScript 模块。
  grepInvert: built ? /@source/ : undefined,
  use: { baseURL: server.url },
  webServer: server,
})
