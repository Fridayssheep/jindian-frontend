import { defineConfig } from 'astro/config'
import vue from '@astrojs/vue'

export default defineConfig({
  output: 'static',
  build: { format: 'directory' },
  integrations: [vue()],
  vite: { server: { host: '0.0.0.0', port: 4320, strictPort: true } },
})
