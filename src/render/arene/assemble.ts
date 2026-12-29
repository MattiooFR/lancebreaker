/** Lecture et assemblage des images du décor : décode, réduit, range un canal gris dans l'alpha, empile ; déplie les ciels. Sans three : tourne dans ouvrier.ts, ou sur place à défaut. */
export interface Plan8 { l: number; h: number; d: Uint8Array<ArrayBuffer> }
/** couches : [couleur, canal gris rangé dans l'alpha]. cote : côté imposé (les images sont ramenées de 2048 à cette taille). un : ne rend que le premier canal. gris : rend aussi le canal gris à part. */
export interface Images { couches: [Blob, Blob | null][]; reduction: number; cote?: number; un?: boolean; gris?: boolean }
export type Travail = Images | { ciel: Blob }
export interface Lot extends Plan8 { gris: Plan8 | null }

/** Pixels bruts d'une image (sans prémultiplication ni conversion de couleur), réduite si besoin. */
async function pixels(fichier: Blob, reduction: number): Promise<{ l: number; h: number; d: Uint8ClampedArray<ArrayBuffer> }> {
  const b = await createImageBitmap(fichier, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const l = Math.max(1, Math.round(b.width / reduction)), h = Math.max(1, Math.round(b.height / reduction))
  const c = new OffscreenCanvas(l, h).getContext('2d', { willReadFrequently: true })!
  c.imageSmoothingQuality = 'high'
  c.drawImage(b, 0, 0, l, h); b.close()
  return { l, h, d: c.getImageData(0, 0, l, h).data }
}

/** Le premier canal seul : un relief ou un masque chargé à part prend quatre fois moins de place. */
function canal(p: { l: number; h: number; d: Uint8ClampedArray }): Plan8 { const n = p.l * p.h, d = new Uint8Array(n); for (let i = 0; i < n; i++) d[i] = p.d[i * 4]; return { l: p.l, h: p.h, d } }

/** Un ciel : blocs de 16 octets rangés octet par octet (tous les premiers, puis tous les deuxièmes…), ce qui se comprime mieux, puis gzip. Un octet par pixel, 4096 pixels de large. */
async function deplie(f: Blob): Promise<Lot> {
  let s = new Uint8Array(await f.arrayBuffer())
  if (s[0] === 0x1f && s[1] === 0x8b) s = new Uint8Array(await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())   // sinon le serveur l'a déjà décompressé
  const n = s.length / 16, d = new Uint8Array(s.length)
  for (let k = 0; k < 16; k++) for (let i = 0, o = k * n, p = k; i < n; i++, p += 16) d[p] = s[o + i]
  return { l: 4096, h: s.length / 4096, d, gris: null }
}

export async function assemble(w: Travail): Promise<Lot> {
  if ('ciel' in w) return deplie(w.ciel)
  const n = w.couches.length
  let tout: Uint8Array<ArrayBuffer> | null = null, l = 0, h = 0, gris: Plan8 | null = null
  await Promise.all(w.couches.map(async ([couleur, relief], k) => {
    const [p, q] = await Promise.all([pixels(couleur, w.reduction), relief ? pixels(relief, w.reduction) : null])
    if (w.cote && p.l !== w.cote) throw new Error(`Décor : une image de sol fait ${p.l} px, attendu ${w.cote}`)
    if (q && (q.l !== p.l || q.h !== p.h)) throw new Error(`Décor : couleur ${p.l}x${p.h} et relief ${q.l}x${q.h} de tailles différentes`)
    if (q) for (let i = 3; i < p.d.length; i += 4) p.d[i] = q.d[i - 3]
    if (q && w.gris) gris = canal(q)
    l = p.l; h = p.h
    if (n === 1) tout = w.un ? canal(p).d : new Uint8Array(p.d.buffer)
    else (tout ??= new Uint8Array(l * h * 4 * n)).set(p.d, k * l * h * 4)
  }))
  return { l, h, d: tout!, gris }
}
