// Les six écus du menu en une seule image, dessinés par le jeu lui-même : node scripts/ecus.mjs [adresse du serveur de développement]
// À relancer quand les armes d'un adversaire, une de leurs figures ou le dessin de l'écu changent. tests/ecus.test.ts compare tests/ecus.json aux armes et aux fichiers du jour.
import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs'; import { chromium } from './navigateur.mjs'
const A = process.argv[2] ?? 'http://localhost:3150/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage()
// une page vide du même serveur suffit : pas besoin d'ouvrir le jeu
await p.route('**/ecus-vide', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })); await p.goto(new URL('ecus-vide', A).href)
const { url, faux, armes, meubles } = await p.evaluate(async () => {
  const { TOURNOI } = await import('/src/jeu/adversaires.ts'), { ECUSSON: [w, h], ecusson } = await import('/src/render/blason.ts'), n = TOURNOI.length, toile = () => { const c = new OffscreenCanvas(w * n, h); return [c, c.getContext('2d')] }, [c, g] = toile(), [, q] = toile(), meubles = TOURNOI.map(a => a.look.meuble).filter(m => m !== 'aucun')
  for (const m of meubles) if (!/image/.test((await fetch(`etoffes/meuble-${m}.webp`)).headers.get('content-type'))) throw new Error('figure absente : ' + m) // sinon l'écu serait peint avec l'ancienne planche
  for (const [i, a] of TOURNOI.entries()) g.drawImage(await ecusson(a.look), i * w, 0)
  const f = await c.convertToBlob() /* PNG : au point près. En WebP sans perte, 19 Ko de moins, mais Chrome relit les bords transparents un cran à côté */; q.drawImage(await createImageBitmap(f), 0, 0); const x = g.getImageData(0, 0, w * n, h).data, y = q.getImageData(0, 0, w * n, h).data
  return { url: await new Promise(r => { const l = new FileReader(); l.onload = () => r(l.result); l.readAsDataURL(f) }), faux: x.reduce((s, v, i) => s + (v !== y[i]), 0), armes: TOURNOI.map(({ look: l }) => [l.partition, l.meuble, l.c1, l.c2, l.c3].join(' ')), meubles }
}); await b.close(); if (faux) { console.log('RATÉ : relue,', faux, 'valeurs changent'); process.exit(1) }
const F = 'public/etoffes/', o = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(F + 'ecus.png', o)
writeFileSync('tests/ecus.json', JSON.stringify({ armes, fichiers: Object.fromEntries(['ecus.png', ...meubles.map(m => `meuble-${m}.webp`)].map(f => [f, createHash('sha256').update(readFileSync(F + f)).digest('hex')])) }, null, 2) + '\n'); console.log(`${F}ecus.png`, o.length, 'octets,', armes.length, 'écus, relus à l’identique')
