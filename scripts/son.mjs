/* Contrôle du son, sans l'entendre. Un seul navigateur, fermé dès la mesure faite.
     node scripts/son.mjs fichiers                     lecture de chaque fichier par le navigateur : retard, attaque, couture des boucles
     node scripts/son.mjs scenarios <dossier> [filtre]  rendu hors ligne des scénarios de son.html en WAV, avec sonie, crête, saturation
     node scripts/son.mjs direct                       la page en vrai : démarrage, volume qui bouge, erreurs de console
   Le WebKit de Playwright ne sait pas lire le .m4a, le vrai Safari si : ne pas s'y fier pour ces fichiers. Le serveur de dev doit tourner sur 3150. */
import { chromium } from './navigateur.mjs'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [quoi = 'fichiers', dossier = '.', filtre = ''] = process.argv.slice(2)
const nav = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] })
const erreurs = []
try {
  const page = await nav.newPage()
  // Sans le fil de rechargement de Vite : un autre fichier enregistré pendant la mesure ne doit pas la couper.
  await page.addInitScript(() => { window.WebSocket = class { addEventListener() {} removeEventListener() {} send() {} close() {} } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erreurs.push(m.text()) })
  page.on('pageerror', e => erreurs.push('exception : ' + e.message))
  page.on('requestfailed', r => erreurs.push('fichier perdu : ' + r.url()))
  await page.goto('http://localhost:3150/son.html'); await page.waitForFunction(() => window.__scenarios)
  if (quoi === 'fichiers') {
    const r = await page.evaluate(() => window.__controler())
    let mauvais = 0
    for (const [n, x] of Object.entries(r)) {
      const franc = /^(choc|bris|epee-choc|masse-choc|marteau|fleau-choc|chute|sabot|tambour)/.test(n), tard = franc && x.ms?.some(t => t > 10), couture = x.saut > 3
      if (x === 'ILLISIBLE' || tard || couture) { mauvais++; console.log('À VOIR', n, JSON.stringify(x)) }
    }
    const d = Object.values(r).map(x => x.decal ?? 0)
    console.log(`${Object.keys(r).length} fichiers lus, ${mauvais} à voir, décalage du décodeur de ${Math.min(...d)} à ${Math.max(...d)} ms (rattrapé)`)
  } else if (quoi === 'scenarios') {
    mkdirSync(dossier, { recursive: true })
    for (const nom of await page.evaluate(() => window.__scenarios)) {
      if (!nom.toLowerCase().includes(filtre.toLowerCase())) continue
      let garde
      const t0 = Date.now(), r = await Promise.race([page.evaluate(n => window.__rendre(n), nom), new Promise((_, non) => { garde = setTimeout(() => non(Error('rendu bloqué : ' + nom)), 60000) })]).finally(() => clearTimeout(garde))
      const [g, d] = [r.g, r.d].map(s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) })
      const n = g.length, w = Buffer.alloc(44 + n * 8)
      w.write('RIFF', 0); w.writeUInt32LE(36 + n * 8, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(3, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(r.sr, 24); w.writeUInt32LE(r.sr * 8, 28); w.writeUInt16LE(8, 32); w.writeUInt16LE(32, 34); w.write('data', 36); w.writeUInt32LE(n * 8, 40)
      let pic = 0, faux = 0
      for (let i = 0; i < n; i++) { const a = g[i], b = d[i]; if (!(Math.abs(a) < 9 && Math.abs(b) < 9)) faux++; pic = Math.max(pic, Math.abs(a), Math.abs(b)); w.writeFloatLE(a, 44 + i * 8); w.writeFloatLE(b, 48 + i * 8) }
      const f = join(dossier, nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '') + '.wav'); writeFileSync(f, w)
      const e = spawnSync('nice', ['-n', '15', 'ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, lu = k => e.match(k)?.[1] ?? '?'
      const v = Math.max(...r.journal.map(j => j.voix))
      console.log(`${nom} : ${(n / r.sr).toFixed(0)} s, ${lu(/I:\s+(-?[\d.]+) LUFS/)} LUFS, crête vraie ${lu(/Peak:\s+(-?[\d.]+) dBFS/)} dB, crête ${(20 * Math.log10(pic)).toFixed(2)} dB, ${v} voix au plus, ${faux} échantillons faux, rendu en ${((Date.now() - t0) / 1000).toFixed(1)} s`)
    }
  } else {
    await page.getByRole('button', { name: 'Passe : lance brisée' }).click()
    await page.waitForFunction(() => /: [1-9]/.test(document.getElementById('etat').textContent), null, { timeout: 25000 })
    await page.waitForTimeout(12000)
    console.log('état :', await page.textContent('#etat'))
  }
} catch (e) { console.log('ÉCHEC', String(e.message).split('\n')[0]); process.exitCode = 1 } finally {
  await nav.close()
  console.log(erreurs.length ? 'CONSOLE :\n' + [...new Set(erreurs)].slice(0, 12).join('\n') : 'console propre')
}
