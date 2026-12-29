import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
// Les sons ne sont pas dans le dépôt (docs/SOURCES.md) : un son absent du disque vient du jeu en ligne.
const sons = {
  target: 'https://play.la-minute-ia.fr', changeOrigin: true, rewrite: (u: string) => '/brise-lance' + u,
  bypass: (q: { url?: string }) => existsSync('public' + (q.url ?? '').split('?')[0]) ? q.url : undefined,
}
export default defineConfig({
  base: './',
  server: { port: 3150, strictPort: true, hmr: false, /* duel en ligne : le salon tourne à côté, npm run relais */ proxy: { '^/son/.*\\.m4a$': sons, '/ws': { target: 'ws://127.0.0.1:3152', ws: true } } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@mujoco/mujoco'], entries: ['*.html'] },
  build: { chunkSizeWarningLimit: 6000, target: 'es2022', assetsDir: 'code' },
})
