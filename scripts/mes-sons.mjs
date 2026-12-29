// Branche vos propres sons : lit public/son et écrit manifeste.json. Les noms attendus sont dans docs/SONS.md. node scripts/mes-sons.mjs [dossier]
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { attendus } from './sons-liste.mjs'
const D = process.argv[2] ?? 'public/son', M = `${D}/manifeste.json`; if (!existsSync(D)) { console.error(`Le dossier ${D} n'existe pas : créez-le et mettez-y vos sons, avec les noms de docs/SONS.md.`); process.exit(1) }
// Une fiche déjà là et découpée à la main reste telle quelle : seules les fiches écrites par ce script (« perso ») sont refaites.
const avant = existsSync(M) ? JSON.parse(readFileSync(M, 'utf8')) : {}, fiches = Object.fromEntries(Object.entries(avant).filter(([, f]) => !f.perso)), L = attendus(), inconnus = []; let n = 0
for (const f of readdirSync(D).filter(f => /\.(mp3|m4a|wav|ogg)$/i.test(f)).sort()) {
  const nom = f.replace(/\.\w+$/, ''); if (!L.has(nom)) { inconnus.push(f); continue } if (fiches[nom] && !fiches[nom].perso) continue
  const d = +(+execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${D}/${f}`], { encoding: 'utf8' })).toFixed(4)
  fiches[nom] = { f, v: [[0, d]], ...L.get(nom).boucle && { b: [0, d] }, perso: true }; n++
}
writeFileSync(M, JSON.stringify(fiches)); const reste = [...L.keys()].filter(k => !fiches[k])
console.log(`${n} sons branchés, ${reste.length} encore muets sur ${L.size}.`); if (inconnus.length) console.log(`Noms inconnus, laissés de côté : ${inconnus.join(', ')}`)
