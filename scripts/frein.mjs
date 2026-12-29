// Qu'est-ce qui limite la fluidité en vraie charge ? Même course, avec la scène calculée de plus en plus petite : si le temps ne baisse pas, ce n'est pas la carte graphique. node scripts/frein.mjs [1,.85,.7,.5] ; L=1512 H=982
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const V = '/tmp/brise-photo.verrou', Q = (process.argv[2] ?? '1,.85,.7,.5').split(',').map(Number)
const vif = p => { try { process.kill(p, 0); return true } catch { return false } }; for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 400)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true }))
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: +(process.env.L ?? 1512), height: +(process.env.H ?? 982) }, deviceScaleFactor: 2 })
p.on('pageerror', e => console.log('PAGE ' + (e.stack ?? e).slice(0, 300))); await p.goto('http://localhost:3150/index.html?qualite=cinema&graine=5'); await p.waitForFunction('window.jeu && window.essai && !document.querySelector(".voile")', null, { timeout: 60000 })
for (const e of Q) {
  await p.evaluate(e => { jeu.def.image = () => false; jeu.def.course = () => false; jeu.def.echelle = e; jeu.taille(); window.essai.nouvelle() }, e); await p.waitForTimeout(1200); await p.keyboard.press('Space'); await p.waitForFunction('jeu.phase === "course"', null, { timeout: 20000 }); await p.waitForTimeout(1800)
  const m = await p.evaluate(() => new Promise(f => { // temps total entre deux images, et part prise par notre code
    const J = jeu, L = [], C = [], D = [], im = J.image.bind(J), de = J.dessine.bind(J); let a = performance.now(); J.image = (...x) => { const t = performance.now(); im(...x); C.push(performance.now() - t) }; J.dessine = (...x) => { const t = performance.now(); de(...x); D.push(performance.now() - t) }
    const n = () => { const c = performance.now(); L.push(c - a); a = c; if (L.length < 130) requestAnimationFrame(n); else { delete J.image; delete J.dessine; const q = (T, k) => [...T].sort((x, y) => x - y)[Math.floor(T.length * k)] ?? 0; f({ med: q(L, .5), p90: q(L, .9), code: q(C, .5), code90: q(C, .9), dessin: q(D, .5), t: J.im.passe.renderTarget.width + 'x' + J.im.passe.renderTarget.height, ph: J.phase, ec: J.ecart() }) } }; requestAnimationFrame(n) }))
  console.log(`scène ${m.t} : image ${m.med.toFixed(1)} ms (pire dixième ${m.p90.toFixed(1)}), notre code ${m.code.toFixed(1)} (${m.code90.toFixed(1)}), dont dessin ${m.dessin.toFixed(1)} ; fin ${m.ph} à ${m.ec.toFixed(0)} m`)
}
await b.close()
