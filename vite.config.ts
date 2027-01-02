import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
// Les sons ne sont pas dans le dépôt : leur licence l'interdit, chacun fait les siens.
if (!existsSync('public/son/manifeste.json')) console.log('\n  No sounds here, the game will be silent: make your own, see docs/SONS.md\n  Aucun son, le jeu sera muet : faites les vôtres, voir docs/SONS.md\n')
/** Formes et listes de points, serrées dans dist sous le même nom (15 à 70 % de moins, sans perte) : l'hébergeur ne comprime pas ces types. src/formes.ts les déplie. */
const serre = (): Plugin => { let la = ''; return { name: 'serre-les-formes', apply: 'build', configResolved(c) { la = c.build.outDir }, closeBundle() { for (const d of ['modeles', 'pelage', 'decor']) for (const f of readdirSync(`${la}/${d}`)) if (/\.(glb|bin)$/.test(f)) { const n = `${la}/${d}/${f}`; writeFileSync(n, gzipSync(readFileSync(n), { level: 9 })) } } } }
export default defineConfig({
  base: './',
  plugins: [serre()],
  server: { port: 3150, strictPort: true, hmr: false, /* duel en ligne : le salon tourne à côté, npm run relais */ proxy: { '/ws': { target: 'ws://127.0.0.1:3152', ws: true } } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@mujoco/mujoco'], entries: ['*.html'] },
  build: { chunkSizeWarningLimit: 6000, target: 'es2022', assetsDir: 'code' },
})
