import { defineWorkspaceConfig, portalServer } from './workspace'

const built = process.env.TEST_BUILT === '1'
const server = portalServer('brand', Number(process.env.BRAND_TEST_PORT || 5192), built)
const bidServer = portalServer('bid', Number(process.env.BID_TEST_PORT || 5190), built)

export default defineWorkspaceConfig({
  outputDir: 'test-results/brand',
  testMatch: ['brand-*.spec.ts'],
  testIgnore: ['brand-scope-cache.spec.ts'],
  grepInvert: built ? /任务来源新建草稿后取消回单上传/ : undefined,
  use: { baseURL: server.url },
  webServer: [server, bidServer],
})
