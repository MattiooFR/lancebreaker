// Change d'équipement en boucle et suit la mémoire de la carte graphique et les pièces que three garde : node scripts/memoire.mjs [tours]
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const N = +(process.argv[2] ?? 6), V = '/tmp/brise-photo.verrou'
const vif = p => { try { process.kill(p, 0); return true } catch { return false } }; for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 400)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true })); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await b.newPage({ viewport: { width: 1000, height: 640 } }), E = new Set(); p.on('console', m => { if (/error|warning/.test(m.type()) && !/powerPreference|404/.test(m.text())) E.add(m.text().slice(0, 300)) }); p.on('pageerror', e => E.add('PAGE ' + (e.stack ?? e).slice(0, 500)))
await p.goto('http://localhost:3150/index.html'); await p.waitForFunction('window.essai && !document.querySelector(".voile")', null, { timeout: 25000 }).catch(() => { console.log('PAS CHARGÉ', [...E].join('\n')); process.exit(1) })
const mes = []; for (let i = 0; i <= N; i++) {
  const m = await p.evaluate(async i => {
    const P = window.jeu, L = P.camps[0].look, attend = ms => new Promise(z => setTimeout(z, ms))
    // un tour = deux tenues, puis retour au même point : la mémoire doit revenir au même niveau
    for (const d of [{ capar: 'complet', surcot: true, espece: 'taureau' }, { capar: 'complet', surcot: true, espece: 'cheval' }]) { await P.equipe({ ...structuredClone(L), ...d }, null); await attend(500) }
    const I = P.r.info.memory; return { geo: I.geometries, tex: I.textures, Mo: Math.round((I.total ?? 0) / 1048576), gardes: P.r._objects._renderObjects.size, objets: (() => { let n = 0; P.scene.traverse(() => n++); return n })() }
  }, i); mes.push(m); console.log('tour', i, JSON.stringify(m))
}
const a = mes[1], z = mes.at(-1), par = k => ((z[k] - a[k]) / Math.max(1, N - 1)).toFixed(1); console.log('par tour après le premier : géométries', par('geo'), ' textures', par('tex'), ' Mo', par('Mo'), ' pièces gardées', par('gardes'), ' objets', par('objets')); console.log([...E].slice(0, 5).join('\n') || 'console propre'); await b.close()
