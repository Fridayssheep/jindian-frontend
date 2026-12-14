import { defineConfig } from 'astro/config'
import vue from '@astrojs/vue'
import { loadEnv } from 'vite'
import { entryMiddleware, external, internal, outputDir, portalEntries, portalKey, ports, proxies } from './config/portals.mjs'

const portal = portalKey(process.env.JINDIAN_PORTAL)
const env = loadEnv(process.env.NODE_ENV || 'development', process.cwd(), '')
const bidEnabled = env.VITE_BID_INTERNAL_API_ENABLED === 'true'
const appEntrypoint = !portal ? './src/entries/workspace.ts'
  : internal.includes(portal) ? `./src/portals/${portal}/install.ts` : undefined

export default defineConfig({
  output: 'static',
  // 独立构建从明确注册的入口开始，避免把其余五个门户的页面带入产物。
  srcDir: portal ? './src/entries/' : './src/',
  publicDir: portal ? `./public/${portal}/` : './public/',
  outDir: outputDir(portal),
  cacheDir: `./node_modules/.astro/${portal || 'site'}`,
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: ports[portal] || 4320 },
  build: {
    format: 'directory',
    ...(portal === external && { assets: 'entrustment-assets', assetsPrefix: '/external' }),
  },
  integrations: [portalEntries(portal, bidEnabled), vue({ appEntrypoint })],
  vite: {
    cacheDir: `./node_modules/.vite/${portal || 'site'}`,
    envPrefix: ['PUBLIC_', 'VITE_'],
    server: { strictPort: true, proxy: proxies(portal, env) },
    plugins: [{ name: 'jindian-entry-compatibility', configureServer(server) {
      server.middlewares.use(entryMiddleware(portal))
    } }],
    build: { chunkSizeWarningLimit: 1200 },
  },
})
