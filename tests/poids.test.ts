// Ce que le joueur télécharge avant le menu : sa tenue et la lice, rien d'autre. Les vrais chargements sont joués ici, sans carte graphique, et chaque fichier demandé est noté avec son poids.
// Un fichier de plus, ou plus lourd, fait échouer : si c'est voulu, refaire la liste par `npx vitest run tests/poids.test.ts -u` et la relire avant de la livrer.
import { readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { gzipSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { Scene } from 'three/webgpu'
/** Mo servis avant le menu : 46,1 le 01/01/2027, plus 2,6 de programme, de polices et de moteur physique. Le tout en faisait 62,2 avant. */
const PLAFOND = 46.5
const demandes = new Set<string>()
vi.mock('../src/fichiers', () => ({ prends: async (u: string) => { const f = posix.normalize(u).replace(/^\//, ''); demandes.add(f); return new Response(new Uint8Array(readFileSync('public/' + f))) }, lus: { annonces: 0, recus: 0 }, libre: async () => { }, surLigne: () => { }, Absent: Error }))
// le décodage des images ne change pas ce qui est demandé
vi.mock('../src/render/arene/equipe', () => ({ lis: async (w: any) => { const n = w.cote ?? 4, gris = { d: new Uint8Array(16), l: 4, h: 4 }; return 'ciel' in w ? { d: new Uint8Array(16), l: 4, h: 4 } : { d: new Uint8Array(n * n * 4 * w.couches.length), l: n, h: n, gris } } }))
const plume: any = new Proxy({}, { get: (_, k) => /ImageData$/.test(String(k)) ? (_x: number, _y: number, l = 4, h = 4) => ({ data: new Uint8ClampedArray(l * h * 4), width: l, height: h }) : () => plume, set: () => true }), toile = () => ({ width: 4, height: 4, style: {}, getContext: () => plume })
for (const [k, v] of Object.entries({ self: globalThis, location: { search: '' }, createImageBitmap: async () => ({ width: 4, height: 4, close() { } }), document: { createElement: toile, createElementNS: toile }, OffscreenCanvas: class { width = 4; height = 4; getContext() { return plume } }, Path2D: class { } })) vi.stubGlobal(k, v)
const { Cavalier } = await import('../src/render/cavalier'), { Monture } = await import('../src/render/monture'), { JOUEUR } = await import('../src/render/apparence'), { creerArene } = await import('../src/render/arene')
it('avant le menu : la tenue du joueur et la lice, pas un fichier de plus', async () => {
  await Promise.all([Cavalier.cree(JOUEUR), Monture.cree(JOUEUR), creerArene({ coordinateSystem: 2001, hasFeature: () => true } as any, new Scene(), 'aube', 'cinema')])
  const L = [...demandes].sort(), lit = (f: string) => readFileSync('public/' + f), /** comme vite.config.ts les range dans dist */ servi = (f: string) => /\.(glb|bin)$/.test(f) ? gzipSync(lit(f), { level: 9 }).length : lit(f).length
  await expect(L.map(f => `${String(Math.round(lit(f).length / 1e3)).padStart(5)} ko  ${f}`).join('\n') + '\n').toMatchFileSnapshot('avant-menu.txt')
  const mo = L.reduce((s, f) => s + servi(f), 0) / 1e6; expect(mo, `${mo.toFixed(2)} Mo avant le menu`).toBeLessThan(PLAFOND)
}, 60000)
