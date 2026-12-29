// Où partent les secondes de chargement ? node scripts/chargement.mjs [qualite] : étapes, attente réseau, calcul bloquant, première image.
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const V = '/tmp/brise-photo.verrou', vif = p => { try { process.kill(p, 0); return true } catch { return false } }
for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 700)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true }))
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
await p.addInitScript(() => {
  const M = window.__m = { etapes: [], longues: [], pipes: 0, tPipes: 0, shaders: 0, tShaders: 0 }
  new PerformanceObserver(l => { for (const e of l.getEntries()) M.longues.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ entryTypes: ['longtask'] })
  const mes = (P, n, c, t) => { const f = P?.prototype?.[n]; if (!f) return; P.prototype[n] = function (...a) { const d = performance.now(), r = f.apply(this, a); M[c]++; M[t] += performance.now() - d; return r } }
  mes(window.GPUDevice, 'createRenderPipeline', 'pipes', 'tPipes'); mes(window.GPUDevice, 'createShaderModule', 'shaders', 'tShaders')
  let av = ''; setInterval(() => { const v = document.querySelector('.voile'), t = v ? v.textContent.trim().slice(0, 60) : 'FINI'; if (t !== av) { av = t; M.etapes.push([Math.round(performance.now()), t]) } }, 15)
})
await p.goto(`http://localhost:3150/index.html?qualite=${process.argv[2] ?? 'cinema'}&graine=7`); await p.waitForFunction('window.jeu && window.essai && !document.querySelector(".voile")', null, { timeout: 90000 }); await p.waitForTimeout(400)
const R = await p.evaluate(() => { const N = performance.getEntriesByType('resource'), o = N.map(n => ({ f: n.name.replace(location.origin, '').slice(0, 60), a: Math.round(n.startTime), z: Math.round(n.responseEnd), k: Math.round(n.decodedBodySize / 1024) })); return { m: window.__m, n: o.length, code: o.filter(x => /\.(ts|js|mjs)(\?|$)/.test(x.f)).length, dernier: Math.max(...o.map(x => x.z)), lents: o.sort((x, y) => (y.z - y.a) - (x.z - x.a)).slice(0, 8), poids: Math.round(o.reduce((s, x) => s + x.k, 0) / 1024) } })
console.log('étapes', JSON.stringify(R.m.etapes)); console.log(`${R.n} fichiers dont ${R.code} de code, ${R.poids} Mo, dernier arrivé à ${R.dernier} ms`); console.log(`programmes graphiques : ${R.m.pipes} pipelines en ${Math.round(R.m.tPipes)} ms, ${R.m.shaders} modules en ${Math.round(R.m.tShaders)} ms`)
console.log('blocages > 150 ms', JSON.stringify(R.m.longues.filter(x => x[1] > 150)), 'total bloqué', R.m.longues.reduce((s, x) => s + x[1], 0), 'ms'); for (const l of R.lents) console.log(`  ${l.z - l.a} ms  ${l.f}  ${l.k} Ko (de ${l.a} à ${l.z})`); await b.close()
