/** Images de ciel : HDR compressé en BC6H (assets-src/decor/bc6h.py), envoyé tel quel à la carte graphique. 4,4 Mo par ciel au lieu de 35. */
import { ClampToEdgeWrapping, CompressedTexture, DataTexture, HalfFloatType, LinearFilter, RepeatWrapping, RGB_BPTC_UNSIGNED_Format, RGBAFormat, type Texture, type WebGPURenderer } from 'three/webgpu'
import { allege, fichier } from './outils'
import { lis } from './equipe'

const POIDS = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64]

/** Lecture sur le processeur, pour les rares cartes graphiques qui ne connaissent pas ce format : les quatre modes que l'outil écrit, rien d'autre. */
export function decode(d: Uint8Array, l: number, h: number): Uint16Array<ArrayBuffer> {
  const r = new Uint16Array(l * h * 4), a = [0, 0, 0], b = [0, 0, 0]
  let o = 0, p = 0
  const bits = (n: number): number => { let v = 0; for (let i = 0; i < n; i++, p++) v |= ((d[o + (p >> 3)] >> (p & 7)) & 1) << i; return v }
  const plein = (q: number, n: number): number => (n >= 15 ? q : q === 0 ? 0 : q === (1 << n) - 1 ? 65535 : ((q << 16) + 32768) >>> n)
  for (let y = 0; y < h; y += 4) for (let x = 0; x < l; x += 4, o += 16) {
    p = 0; const code = bits(5), [n, e] = code === 3 ? [10, 10] : code === 7 ? [11, 9] : code === 11 ? [12, 8] : [16, 4]
    for (let c = 0; c < 3; c++) a[c] = bits(10)
    for (let c = 0; c < 3; c++) {
      let v = bits(e); for (let k = n - 1; k > 9; k--) a[c] |= bits(1) << k
      if (e < n) { if (v >> (e - 1)) v -= 1 << e; v = (a[c] + v) & ((1 << n) - 1) }
      a[c] = plein(a[c], n); b[c] = plein(v, n)
    }
    for (let t = 0; t < 16; t++) {
      const w = POIDS[bits(t ? 4 : 3)], q = ((y + (t >> 2)) * l + x + (t & 3)) * 4
      for (let c = 0; c < 3; c++) r[q + c] = (((a[c] * (64 - w) + b[c] * w + 32) >> 6) * 31) >> 6
      r[q + 3] = 0x3c00
    }
  }
  return r
}

/** Première ligne = zénith, dernière = 5° sous l'horizon. */
export async function litCiel(nom: string, renderer: WebGPURenderer): Promise<Texture> {
  const { d, l: L, h } = await lis({ ciel: await fichier(`ciel-${nom}.bc6`) })
  const x: Texture = renderer.hasFeature('texture-compression-bc') ? new CompressedTexture([{ data: d, width: L, height: h } as never], L, h, RGB_BPTC_UNSIGNED_Format, HalfFloatType) : new DataTexture(decode(d, L, h), L, h, RGBAFormat, HalfFloatType)
  x.minFilter = x.magFilter = LinearFilter; x.generateMipmaps = false; x.wrapS = RepeatWrapping; x.wrapT = ClampToEdgeWrapping; x.needsUpdate = true
  return allege(x)
}
