// Dessine un blason (partition + meuble) dans une image, pour l'écu, le caparaçon et la bannière.
import { prends } from '../fichiers'
import type { Look, Meuble, Partition } from './apparence'
const PLACE: Partial<Record<Meuble, [number, number]>> = { lion: [0, 0], aigle: [1, 0], lys: [2, 0], cerf: [3, 0], sanglier: [0, 1], tour: [1, 1], loup: [2, 1], griffon: [3, 1], licorne: [0, 2], croix: [1, 2], rose: [2, 2], corbeau: [3, 2] }
let planche: Promise<ImageBitmap> | null = null
export const chargePlanche = () => planche ??= prends('decor/heraldique.webp').then(r => r.blob()).then(b => createImageBitmap(b))
export function champ(g: CanvasRenderingContext2D, w: number, h: number, p: Partition, a: string, b: string) {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; const poly = (...q: number[]) => { g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo(q[i] * w, q[i + 1] * h); g.fill() }
  switch (p) {
    case 'parti': g.fillRect(w / 2, 0, w / 2, h); break; case 'coupe': g.fillRect(0, h / 2, w, h / 2); break; case 'ecartele': g.fillRect(w / 2, 0, w / 2, h / 2); g.fillRect(0, h / 2, w / 2, h / 2); break
    case 'tranche': poly(0, 0, 1, 1, 0, 1); break; case 'bande': poly(0, 0, .22, 0, 1, .78, 1, 1, .78, 1, 0, .22); break; case 'fasce': g.fillRect(0, h * .36, w, h * .28); break; case 'pal': g.fillRect(w * .36, 0, w * .28, h); break
    case 'chevron': poly(0, .86, .5, .36, 1, .86, 1, .60, .5, .10, 0, .60); break; case 'burele': for (let i = 1; i < 8; i += 2) g.fillRect(0, h * i / 8, w, h / 8); break
    case 'echiquete': for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) g.fillRect(i * w / 6, j * h / 6, w / 6 + 1, h / 6 + 1); break
    case 'losange': for (let i = -1; i < 7; i++) for (let j = -1; j < 7; j++) if ((i + j) % 2 === 0) poly(i / 5 + .1, j / 6 - .083, i / 5 + .3, j / 6 + .083, i / 5 + .1, j / 6 + .25, i / 5 - .1, j / 6 + .083); break
  }
}
/** meuble teinté, avec ses traits sombres */
export function meuble(g: CanvasRenderingContext2D, img: ImageBitmap, m: Meuble, x: number, y: number, t: number, coul: string, miroir = false) {
  const p = PLACE[m]; if (!p) return; const c = new OffscreenCanvas(512, 512), k = c.getContext('2d')!, e = img.width / 4; if (miroir) { k.translate(512, 0); k.scale(-1, 1) } k.drawImage(img, p[0] * e, p[1] * e, e, e, 0, 0, 512, 512)
  const d = k.getImageData(0, 0, 512, 512), D = d.data, r = parseInt(coul.slice(1, 3), 16), v = parseInt(coul.slice(3, 5), 16), b = parseInt(coul.slice(5, 7), 16)
  // forme pleine : tout ce que le fond n'atteint pas depuis le bord ; les traits intérieurs restent sombres
  const lum = new Uint8Array(512 * 512); for (let i = 0; i < lum.length; i++) lum[i] = D[i * 4]
  const dehors = new Uint8Array(512 * 512), pile = [0, 511, 512 * 511, 512 * 512 - 1]; while (pile.length) { const i = pile.pop()!; if (dehors[i] || lum[i] > 110) continue; dehors[i] = 1; const X = i % 512; if (X) pile.push(i - 1); if (X < 511) pile.push(i + 1); if (i >= 512) pile.push(i - 512); if (i < 512 * 511) pile.push(i + 512) }
  for (let i = 0; i < lum.length; i++) { const l = lum[i] / 255, q = .16 + .84 * l; D[i * 4] = r * q; D[i * 4 + 1] = v * q; D[i * 4 + 2] = b * q; D[i * 4 + 3] = dehors[i] ? Math.min(255, lum[i] * 1.6) : 255 }
  k.setTransform(1, 0, 0, 1, 0, 0); k.putImageData(d, 0, 0); g.drawImage(c, x - t / 2, y - t / 2, t, t)
}
/** dessin fin du meuble (distance au contour, distance aux traits, modelé), fait pour la broderie : net à toute taille */
const fins = new Map<Meuble, Promise<ImageBitmap | null>>()
const dessinFin = (m: Meuble) => { let p = fins.get(m); if (!p) fins.set(m, p = prends(`etoffes/meuble-${m}.webp`).then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).catch(() => null)); return p }
function peint(g: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, t: number, coul: string, miroir: boolean) {
  const n = Math.max(8, Math.round(t)), c = new OffscreenCanvas(n, n), k = c.getContext('2d', { willReadFrequently: true })!; k.imageSmoothingQuality = 'high'; if (miroir) { k.translate(n, 0); k.scale(-1, 1) } k.drawImage(img, 0, 0, n, n)
  const d = k.getImageData(0, 0, n, n), D = d.data, e = n / img.width, C = [1, 3, 5].map(i => parseInt(coul.slice(i, i + 2), 16)), borne = (v: number) => Math.min(1, Math.max(0, v)); for (let i = 0; i < D.length; i += 4) { const plein = borne((D[i] / 255 - .5) * 48 * e + .5 + 1.5 * e), trait = Math.max(1 - borne(((D[i + 1] / 255 - .5) * 24 - 1.5) * e + .5), 1 - borne(((D[i] / 255 - .5) * 48 - 3.2) * e + .5)), q = (1 - .84 * trait) * (.95 + .09 * D[i + 2] / 255); for (let a = 0; a < 3; a++) D[i + a] = C[a] * q; D[i + 3] = plein * 255 }
  k.setTransform(1, 0, 0, 1, 0, 0); k.putImageData(d, 0, 0); g.drawImage(c, Math.round(x - n / 2), Math.round(y - n / 2))
}
/** pose le meuble : dessin fin, ou l'ancienne planche s'il manque */
async function pinceau(l: Look): Promise<(g: CanvasRenderingContext2D, x: number, y: number, t: number, miroir: boolean) => void> { if (l.meuble === 'aucun') return () => { }; const f = await dessinFin(l.meuble); if (f) return (g, x, y, t, m) => peint(g, f, x, y, t, l.c3, m); const img = await chargePlanche(); return (g, x, y, t, m) => meuble(g, img, l.meuble, x, y, t, l.c3, m) }
export async function blason(l: Look, w = 1024, h = 1024): Promise<HTMLCanvasElement> {
  const pose = await pinceau(l), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; champ(g, w, h, l.partition, l.c1, l.c2); pose(g, w / 2, h * .47, w * .74, true); return c
}
/** écu d'un adversaire au menu, cerné de clair. Le jeu montre l'image toute faite public/etoffes/ecus.png : après une retouche ici, la refaire avec scripts/ecus.mjs */
export const ECUSSON = [112, 134] as const
export async function ecusson(l: Look): Promise<HTMLCanvasElement> {
  const [w, h] = ECUSSON, c = await blason(l.c2 === l.c3 ? { ...l, partition: 'plein' } /* sinon la figure se perd dans la deuxième couleur */ : l, w, h), o = document.createElement('canvas'), g = o.getContext('2d')!; o.width = w; o.height = h; const m = 4, x = w - m, y = h - m
  g.beginPath(); g.moveTo(m, m); g.quadraticCurveTo(w / 2, m + 9, x, m); g.lineTo(x, h * .46); g.quadraticCurveTo(x, h * .82, w / 2, y); g.quadraticCurveTo(m, h * .82, m, h * .46); g.closePath(); g.save(); g.clip(); g.drawImage(c, 0, 0); g.restore(); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#c9c3b8'; g.stroke(); return o
}
/** étoffe : champ répété et petits meubles semés */
export async function etoffe(l: Look, w = 2048, h = 1024): Promise<HTMLCanvasElement> {
  const pose = await pinceau(l), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, n = 4, e = w / n
  g.fillStyle = l.c1; g.fillRect(0, 0, w, h); if (l.partition === 'plein') void 0; else if (['echiquete', 'losange', 'burele'].includes(l.partition)) for (let i = 0; i < n; i++) for (let j = 0; j < h / e; j++) { g.save(); g.translate(i * e, j * e); champ(g, e, e, l.partition, l.c1, l.c2); g.restore() } else { g.fillStyle = l.c2; g.fillRect(w / 2, 0, w / 2, h) }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) pose(g, (i + .5) * e, (j + .5) * e, e * .62, i < n / 2)
  g.fillStyle = l.c3; g.fillRect(0, h * .955, w, h * .022); return c
}
