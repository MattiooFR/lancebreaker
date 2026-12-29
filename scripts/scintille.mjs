// Images successives en plein galop, à pleine définition, pour juger le scintillement : le temps avance d'une image à la fois, chaque image est gardée.
// node scripts/scintille.mjs dossier jeu [distance] [météo] ['{"look":"du joueur"}']   ou   node scripts/scintille.mjs dossier "banc.html?…" [instant]     N=8 images, L=1280 H=800 (doublés)
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const [D, Q, X, M, K] = process.argv.slice(2), N = +(process.env.N ?? 8), V = '/tmp/brise-photo.verrou', vif = p => { try { process.kill(p, 0); return true } catch { return false } }; mkdirSync(D, { recursive: true })
for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 400)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true })); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1))
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: +(process.env.L ?? 1280), height: +(process.env.H ?? 800) }, deviceScaleFactor: 2 }), E = new Set(); p.on('pageerror', e => E.add('PAGE ' + (e.stack ?? e).slice(0, 400)))
const jeu_ = Q === 'jeu'
if (jeu_) {
  await p.goto('http://localhost:3150/index.html?graine=7&qualite=cinema'); await p.waitForFunction('window.essai && !document.querySelector(".voile")', null, { timeout: 60000 }); if (M) await p.evaluate(m => jeu.temps(m), M)
  await p.evaluate(async ([d, k]) => { const J = jeu; J.r.setAnimationLoop(null); document.getElementById('ui').style.display = 'none'; if (k) await J.equipe({ ...J.camps[0].look, ...k }, J.camps[1].look); J.auto = true; J.surFin = () => { }; J.surPhase = () => { }; J.r.setPixelRatio(2); J.r.setSize(innerWidth, innerHeight); J.course({ adresse: .85, nerfs: .9, cible: [0, 2, 1], fougue: 1, garde: 0 }, 11); J.depart(); for (let i = 0; i < 2000 && !(J.phase === 'course' && J.ecart() > d); i++) { J.r._nodes.nodeFrame.update(); J.pasDeJeu(1 / 60); await new Promise(z => requestAnimationFrame(z)) } }, [+(X ?? -14), K ? JSON.parse(K) : null])
} else {
  await p.goto('http://localhost:3150/' + Q.replaceAll('#', '%23') + '&libre=1&dpr=2'); await p.waitForFunction('window.pret', null, { timeout: 60000 })
  await p.evaluate(() => { const f = r.getAnimationLoop(); r.setAnimationLoop(null); window.pas_ = () => { r._nodes.nodeFrame.update(); f() } })
}
for (let i = 0; i < N; i++) { const e = await p.evaluate(async j => { if (j) { jeu.r._nodes.nodeFrame.update(); jeu.pasDeJeu(1 / 60) } else pas_(); await new Promise(z => requestAnimationFrame(z)); return j ? jeu.phase + ' ' + jeu.ecart().toFixed(2) + ' m ' + jeu.r.domElement.width + 'x' + jeu.r.domElement.height : window.j.t.toFixed(3) + ' s ' + r.domElement.width + 'x' + r.domElement.height }, jeu_); await p.screenshot({ path: `${D}/i${i}.png` }); console.log(i, e) }
console.log([...E].join('\n') || 'console propre'); await b.close()
