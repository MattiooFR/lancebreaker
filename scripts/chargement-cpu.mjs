// Quelles fonctions bloquent le chargement ? node scripts/chargement-cpu.mjs [qualite] : temps propre et temps cumulé, par fonction du jeu.
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const V = '/tmp/brise-photo.verrou', vif = p => { try { process.kill(p, 0); return true } catch { return false } }
for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 700)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true }))
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }), c = await p.context().newCDPSession(p)
await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start')
await p.goto(`http://localhost:3150/index.html?qualite=${process.argv[2] ?? 'cinema'}&graine=7`); await p.waitForFunction('window.jeu && window.essai && !document.querySelector(".voile")', null, { timeout: 90000 })
const { profile: P } = await c.send('Profiler.stop'); await b.close()
const N = new Map(P.nodes.map(n => [n.id, n])), par = new Map(); for (const n of P.nodes) for (const k of n.children ?? []) par.set(k, n.id)
const propre = new Map(), cumul = new Map(), nom = n => `${n.callFrame.functionName || '(anonyme)'} ${n.callFrame.url.replace(/.*3150\//, '').replace(/\?.*/, '').replace('node_modules/.vite/deps/', '~')}:${n.callFrame.lineNumber + 1}`
P.samples.forEach((s, i) => { const d = P.timeDeltas[i] / 1000; let n = N.get(s); const a = nom(n); if (/^\((idle|program)/.test(a)) return; propre.set(a, (propre.get(a) ?? 0) + d); const vu = new Set(); for (let q = s; q; q = par.get(q)) { const m = nom(N.get(q)); if (!vu.has(m)) { vu.add(m); cumul.set(m, (cumul.get(m) ?? 0) + d) } } })
const top = (M, k, f = () => true) => [...M].filter(x => f(x[0])).sort((x, y) => y[1] - x[1]).slice(0, k).map(([a, t]) => `${Math.round(t).toString().padStart(6)} ms  ${a}`).join('\n')
console.log('TEMPS PROPRE\n' + top(propre, 22)); console.log('CUMULÉ, code du jeu\n' + top(cumul, 40, a => / src\//.test(a)))
