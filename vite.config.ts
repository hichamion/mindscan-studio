import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { pwa } from './scripts/pwa-plugin'

export default defineConfig({
  plugins: [react(), pwa(readFileSync(new URL('./src/sw/sw.template.js', import.meta.url), 'utf8'))],
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
  optimizeDeps: {
    esbuildOptions: { target: 'es2022' },
  },
})
