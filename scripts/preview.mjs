import { parseArgs } from 'node:util'
import { loadEnv, preview } from 'vite'
import { entryMiddleware, outputDir, portalKey, ports, proxies } from '../config/portals.mjs'

const { values } = parseArgs({ options: { portal: { type: 'string' }, port: { type: 'string' }, host: { type: 'string' } } })
const portal = portalKey(values.portal || process.env.JINDIAN_PORTAL)
const server = await preview({
  configFile: false,
  appType: 'mpa',
  publicDir: false,
  build: { outDir: outputDir(portal) },
  preview: {
    host: values.host || '127.0.0.1',
    port: Number(values.port || ports[portal] || 4320),
    strictPort: true,
    proxy: proxies(portal, loadEnv('production', process.cwd(), '')),
  },
  plugins: [{ name: 'jindian-preview', configurePreviewServer(server) {
    server.middlewares.use(entryMiddleware(portal, true))
  } }],
})
server.printUrls()
