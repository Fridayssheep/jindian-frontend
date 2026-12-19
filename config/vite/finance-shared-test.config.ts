import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  root: resolve('tests/fixtures/finance-shared'),
  plugins: [vue()],
  cacheDir: 'node_modules/.vite/finance-shared-test',
  server: { fs: { allow: [resolve('.')] } },
})
