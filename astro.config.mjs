import { defineConfig } from 'astro/config'
import vue from '@astrojs/vue'

export default defineConfig({
  output: 'static',
  build: { format: 'directory' },
  integrations: [vue()],
  vite: {
    envPrefix: ['PUBLIC_', 'VITE_'],
    server: { host: '0.0.0.0', port: 4320, strictPort: true },
  },
})
