// Refuse une mise en ligne muette : les sons ne sont pas dans le dépôt, un clone neuf ne les a pas. node scripts/sons-complets.mjs [dossier]
import { existsSync, readFileSync } from 'node:fs'
const D = process.argv[2] ?? 'dist/son', f = Object.values(JSON.parse(readFileSync('public/son/manifeste.json', 'utf8'))).map(x => x.f), manque = f.filter(x => !existsSync(`${D}/${x}`))
if (manque.length) { console.error(`${manque.length} sons sur ${f.length} manquent dans ${D} : ${manque.slice(0, 5).join(', ')}… Mise en ligne arrêtée.`); process.exit(1) }
console.log(`${f.length} sons présents`)
