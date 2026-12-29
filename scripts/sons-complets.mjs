// Refuse une mise en ligne à moitié muette : les sons ne sont pas dans le dépôt, un clone neuf ne les a pas. node scripts/sons-complets.mjs [dossier]
import { existsSync, readFileSync } from 'node:fs'
import { attendus } from './sons-liste.mjs'
const D = process.argv[2] ?? 'dist/son', M = `${D}/manifeste.json`, fiches = existsSync(M) ? JSON.parse(readFileSync(M, 'utf8')) : {}, L = [...new Set([...attendus().keys(), ...Object.keys(fiches)])], manque = L.filter(k => !fiches[k] || !existsSync(`${D}/${fiches[k].f}`))
if (manque.length) { console.error(`${manque.length} sons sur ${L.length} manquent dans ${D} : ${manque.slice(0, 5).join(', ')}… Mise en ligne arrêtée.`); process.exit(1) }
console.log(`${L.length} sons présents`)
