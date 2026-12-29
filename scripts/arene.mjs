// Captures du décor, par la file d'attente commune (photo.mjs) : node scripts/arene.mjs dossier vue[,vue…] [ambiance] [options=…&…] [suffixe] ; L=largeur H=hauteur DPR=1 MESURE=1
import { spawnSync } from 'node:child_process'
const [dossier, vues = 'joueur', ambiance = 'aube', opts = '', suffixe = ''] = process.argv.slice(2), a = [], L = process.env.L ?? '1600', H = process.env.H ?? '1000'
for (const v of vues.split(',')) { if (a.length) a.push('--'); a.push(`${dossier}/${v}-${ambiance}${suffixe}.jpg`, `arene.html?vue=${v}&ambiance=${ambiance}&${opts}`, L, H) }
process.exit(spawnSync('node', [new URL('photo.mjs', import.meta.url).pathname, ...a], { stdio: 'inherit' }).status ?? 1)
