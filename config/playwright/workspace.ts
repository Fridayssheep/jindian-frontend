import { defineConfig, type PlaywrightTestConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url))

export function defineWorkspaceConfig(config: PlaywrightTestConfig) {
  const servers = config.webServer
  return defineConfig({
    workers: 1,
    expect: { timeout: 15_000 },
    reporter: 'list',
    ...config,
    use: { headless: true, viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure', ...config.use },
    testDir: resolve(repositoryRoot, config.testDir || 'tests'),
    outputDir: resolve(repositoryRoot, config.outputDir || 'test-results'),
    webServer: Array.isArray(servers)
      ? servers.map(server => ({ cwd: repositoryRoot, ...server }))
      : servers ? { cwd: repositoryRoot, ...servers } : undefined,
  })
}

export function portalServer(portal: string, port: number, built = false) {
  return {
    command: built ? `node scripts/preview.mjs --portal ${portal} --port ${port}` : `node scripts/portal.mjs dev ${portal} --port ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  }
}
