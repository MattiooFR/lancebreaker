/** Petits outils partagés du décor : chargement des paquets de textures, hasard reproductible, accès TSL sans typage. */
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataArrayTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace,
  RedFormat, RepeatWrapping, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType,
} from 'three/webgpu'
import * as TSL from 'three/tsl'
import { lis } from './equipe'
import type { Plan8 } from './assemble'

/** Les types de TSL sont trop étroits pour des graphes écrits à la main : on y accède librement. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const t: any = TSL
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Noeud = any

export const chemin = (f: string): string => `${import.meta.env.BASE_URL}decor/${f}`

export function hasard(graine: number): () => number {
  let a = graine >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** Le téléchargement part d'ici (le navigateur le compte et le garde en cache) ; le décodage et l'assemblage se font dans un fil de travail. */
export async function fichier(f: string): Promise<Blob> {
  const r = await fetch(chemin(f)); if (!r.ok) throw new Error(`Décor : ${f} introuvable (${r.status})`)
  return r.blob()
}

const suivies = new Set<WeakRef<Texture>>()
/** Une fois l'image sur la carte graphique, ses pixels ne servent plus à rien dans la mémoire de l'ordinateur : on les lâche. */
export function allege<T extends Texture>(x: T): T {
  suivies.add(new WeakRef(x)); x.onUpdate = () => { (x.image as { data?: unknown }).data = null; for (const m of (x.mipmaps ?? []) as { data: unknown }[]) m.data = null; x.onUpdate = null }
  return x
}
/** Octets de pixels du décor encore gardés côté processeur (contrôle). */
export function pixelsGardes(): number { let n = 0; for (const w of suivies) { const x = w.deref() as { image?: { data?: { byteLength: number } | null }; mipmaps?: { data?: { byteLength: number } | null }[] } | undefined; for (const m of [x?.image, ...(x?.mipmaps ?? [])]) n += m?.data?.byteLength ?? 0 } return n }

function regle<T extends Texture>(x: T, o: { srgb?: boolean; repete?: boolean; aniso?: number }): T {
  x.colorSpace = o.srgb ? SRGBColorSpace : NoColorSpace
  x.wrapS = x.wrapT = o.repete === false ? ClampToEdgeWrapping : RepeatWrapping
  x.minFilter = LinearMipmapLinearFilter; x.magFilter = LinearFilter
  x.generateMipmaps = true; x.anisotropy = o.aniso ?? 8; x.flipY = false; x.needsUpdate = true
  return x
}

/** Un relief ou un masque chargé seul : un canal, quatre fois moins de place. */
export async function mono(f: string, o: { repete?: boolean; aniso?: number } = {}): Promise<DataTexture> {
  const p = await lis({ couches: [[await fichier(f), null]], reduction: 1, un: true }); return allege(regle(new DataTexture(p.d, p.l, p.h, RedFormat, UnsignedByteType), o))
}

interface Reglage { srgb?: boolean; repete?: boolean; aniso?: number; reduction?: number }
/** Couleur (RVB) + un canal gris dans l'alpha. */
export const paquet = async (rvb: string, gris: string | null, o: Reglage = {}): Promise<DataTexture> => (await paquetEtGris(rvb, gris, o, false))[0]
/** Le même, qui rend aussi le canal gris seul, pour le lire côté processeur. */
export async function paquetEtGris(rvb: string, gris: string | null, o: Reglage = {}, aPart = true): Promise<[DataTexture, Plan8 | null]> {
  const c = await Promise.all([fichier(rvb), gris ? fichier(gris) : null]), p = await lis({ couches: [c], reduction: o.reduction ?? 1, gris: aPart })
  return [allege(regle(new DataTexture(p.d, p.l, p.h, RGBAFormat, UnsignedByteType), o)), p.gris]
}

/** Empile des paquets de même taille dans une texture tableau : un seul emplacement de texture pour toutes les matières du sol. */
export async function pile(couches: [string, string | null][], cote: number, o: { srgb?: boolean; aniso?: number } = {}): Promise<DataArrayTexture> {
  const f = await Promise.all(couches.map(([c, g]) => Promise.all([fichier(c), g ? fichier(g) : null]))), p = await lis({ couches: f, reduction: 2048 / cote, cote })
  const x = new DataArrayTexture(p.d, cote, cote, couches.length)
  x.format = RGBAFormat; x.type = UnsignedByteType
  return allege(regle(x, o))
}

/** Texture de bruits lissés 256², répétable : R et V = nuages à grande échelle, B = grain fin, A = bruit blanc. */
export function textureBruit(): DataTexture {
  const n = 256, r = hasard(77), d = new Uint8Array(n * n * 4)
  const couche = (m: number, octaves: number): Float32Array => {
    const s = new Float32Array(n * n); let a = 1, tot = 0
    for (let o = 0; o < octaves; o++, m *= 2, a *= 0.55) {
      const g = new Float32Array(m * m).map(() => r()); tot += a
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x / n) * m, v = (y / n) * m, i = Math.floor(u), j = Math.floor(v)
        let fu = u - i, fv = v - j; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv)
        const p = (a_: number, b_: number) => g[((j + b_) % m) * m + ((i + a_) % m)]
        s[y * n + x] += a * ((p(0, 0) * (1 - fu) + p(1, 0) * fu) * (1 - fv) + (p(0, 1) * (1 - fu) + p(1, 1) * fu) * fv)
      }
    }
    let lo = 9, hi = -9
    for (const q of s) { lo = Math.min(lo, q); hi = Math.max(hi, q) }
    return s.map((q) => (q - lo) / (hi - lo))
  }
  const A = couche(4, 5), B = couche(5, 5), C = couche(24, 3)
  for (let i = 0; i < n * n; i++) { d[i * 4] = A[i] * 255; d[i * 4 + 1] = B[i] * 255; d[i * 4 + 2] = C[i] * 255; d[i * 4 + 3] = r() * 255 }
  return regle(new DataTexture(d, n, n, RGBAFormat, UnsignedByteType), { aniso: 1 })
}

/** Lecture côté processeur de la même texture de bruit que les shaders (filtrage bilinéaire, répétée). canal : 0 à 3. */
export function lecteur(x: DataTexture): (u: number, v: number, canal: number) => number {
  const { data, width: n } = x.image as { data: Uint8Array; width: number }
  return (u, v, c) => {
    const a = (u - Math.floor(u)) * n - 0.5, b = (v - Math.floor(v)) * n - 0.5, i = Math.floor(a), j = Math.floor(b), fu = a - i, fv = b - j, p = (di: number, dj: number) => data[(((j + dj + n) % n) * n + ((i + di + n) % n)) * 4 + c]
    return ((p(0, 0) * (1 - fu) + p(1, 0) * fu) * (1 - fv) + (p(0, 1) * (1 - fu) + p(1, 1) * fu) * fv) / 255
  }
}
export const lisse = (a: number, b: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

export function geometrie(o: { position: number[]; normal?: number[]; uv?: number[]; index: number[] }): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(o.position), 3))
  if (o.normal) g.setAttribute('normal', new BufferAttribute(new Float32Array(o.normal), 3))
  if (o.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(o.uv), 2))
  g.setIndex(o.index)
  return g
}
