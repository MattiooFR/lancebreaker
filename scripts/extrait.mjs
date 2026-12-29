// Filme 24 s de combat à partir de la fin d'une charge, pour la carte du site des jeux : node scripts/extrait.mjs sortie.webm [g=11]
import { chromium } from './navigateur.mjs'; import { writeFileSync } from 'node:fs'
const [S = '/tmp/extrait.webm', Q = 'g=11'] = process.argv.slice(2), G = +new URLSearchParams(Q).get('g')
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log(String(e)))
await p.goto('http://localhost:3150/index.html?' + Q); await p.waitForFunction('window.essai && !document.querySelector(".voile")', null, { timeout: 40000 })
const r = await p.evaluate(async G => {
  const J = jeu; document.getElementById('ui').style.display = 'none'; J.auto = true; J.surFin = () => { }; J.surPhase = () => { }; J.r.setAnimationLoop(null); const im = J.im.rend; J.im.rend = () => { }
  J.course({ adresse: .85, nerfs: .9, cible: [0, 2, 1], fougue: 1, garde: 0 }, G); J.depart(); for (let i = 0; i < 2600 && J.ecart() < -34; i++) J.pasDeJeu(1 / 60); J.im.rend = im
  J.der = 0; J.r.setAnimationLoop(() => J.image()); await new Promise(z => setTimeout(z, 250)); const t0 = performance.now(), T = []
  const rec = new MediaRecorder(J.r.domElement.captureStream(60), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 30e6 }), L = []; rec.ondataavailable = e => L.push(e.data); const fin = new Promise(z => rec.onstop = z); rec.start()
  let avant = J.phase; while (performance.now() - t0 < 24000) { await new Promise(z => setTimeout(z, 50)); if (J.phase !== avant) { T.push([((performance.now() - t0) / 1000).toFixed(2), J.phase]); avant = J.phase; if (J.phase === 'bilan') { if (T.some(x => x[1] === 'rejeu')) break; J.lanceRejeu() } } }
  rec.stop(); await fin; const u = new Uint8Array(await new Blob(L).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { T, s: btoa(s), ms: J.ms, bilan: J.bilan }
}, G); writeFileSync(S, Buffer.from(r.s, 'base64')); console.log(JSON.stringify(r.T), r.ms.toFixed(1) + ' ms', JSON.stringify(r.bilan).slice(0, 300)); await b.close()
