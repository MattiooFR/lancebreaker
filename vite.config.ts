import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
// Les sons ne sont pas dans le dépôt : leur licence l'interdit, chacun fait les siens.
if (!existsSync('public/son/manifeste.json')) console.log('\n  No sounds here, the game will be silent: make your own, see docs/SONS.md\n  Aucun son, le jeu sera muet : faites les vôtres, voir docs/SONS.md\n')
export default defineConfig({
  base: './',
  server: { port: 3150, strictPort: true, hmr: false, /* duel en ligne : le salon tourne à côté, npm run relais */ proxy: { '/ws': { target: 'ws://127.0.0.1:3152', ws: true } } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@mujoco/mujoco'], entries: ['*.html'] },
  build: { chunkSizeWarningLimit: 6000, target: 'es2022', assetsDir: 'code' },
})
