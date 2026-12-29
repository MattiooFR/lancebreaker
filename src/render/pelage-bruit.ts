// Bruits rangés dans une image en volume qui se répète : une lecture remplace des dizaines d'opérations par point d'image.
import { Data3DTexture, LinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { tirage } from '../sim/math'
import { T } from './matieres'
/* eslint-disable @typescript-eslint/no-explicit-any */
const K = 64
let vol: Data3DTexture | null = null
function volume() {
  if (vol) return vol; const r = tirage(41), n3 = K * K * K, d = new Uint8Array(n3 * 4), t = new Float32Array(K), f = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
  /** bruit de Perlin à c cases par côté, qui se répète */
  const perlin = (c: number) => { const G = new Float32Array(c * c * c * 3); for (let i = 0; i < G.length; i += 3) { const z = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - z * z); G[i] = Math.cos(a) * s; G[i + 1] = Math.sin(a) * s; G[i + 2] = z } const o = new Float32Array(n3), p = K / c; for (let i = 0; i < K; i++) t[i] = f((i % p) / p); let m = 0; for (let z = 0; z < K; z++) { const Z = Math.floor(z / p), fz = (z % p) / p, Z1 = (Z + 1) % c; for (let y = 0; y < K; y++) { const Y = Math.floor(y / p), fy = (y % p) / p, Y1 = (Y + 1) % c; for (let x = 0; x < K; x++) { const X = Math.floor(x / p), fx = (x % p) / p, X1 = (X + 1) % c, q = (a: number, b: number, e: number, u: number, v: number, w: number) => { const i = ((e * c + b) * c + a) * 3; return G[i] * u + G[i + 1] * v + G[i + 2] * w }, l = (a: number, b: number, k: number) => a + (b - a) * k, tx = t[x], ty = t[y], tz = t[z]; o[m++] = l(l(l(q(X, Y, Z, fx, fy, fz), q(X1, Y, Z, fx - 1, fy, fz), tx), l(q(X, Y1, Z, fx, fy - 1, fz), q(X1, Y1, Z, fx - 1, fy - 1, fz), tx), ty), l(l(q(X, Y, Z1, fx, fy, fz - 1), q(X1, Y, Z1, fx - 1, fy, fz - 1), tx), l(q(X, Y1, Z1, fx, fy - 1, fz - 1), q(X1, Y1, Z1, fx - 1, fy - 1, fz - 1), tx), ty), tz) } } } return o }
  const a = perlin(8), b1 = perlin(4), b2 = perlin(8), b3 = perlin(16), c = perlin(16), W = 8, C = new Float32Array(W * W * W * 3).map(() => r()), o = (x: number) => Math.max(0, Math.min(255, Math.round((x * .5 + .5) * 255)))
  let m = 0; for (let z = 0; z < K; z++) for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const X = x / 8, Y = y / 8, Z = z / 8, i = X | 0, j = Y | 0, k = Z | 0; let D = 9; for (let e = -1; e < 2; e++) for (let g = -1; g < 2; g++) for (let h = -1; h < 2; h++) { const q = ((((k + e + W) % W) * W + ((j + g + W) % W)) * W + ((i + h + W) % W)) * 3, u = i + h + C[q] - X, v = j + g + C[q + 1] - Y, w = k + e + C[q + 2] - Z, s = u * u + v * v + w * w; if (s < D) D = s } d[m * 4] = o(a[m] * .98); d[m * 4 + 1] = o(b1[m] + b2[m] * .5 + b3[m] * .25); d[m * 4 + 2] = o(c[m] * .98); d[m * 4 + 3] = Math.min(255, Math.sqrt(D) * 200); m++ }
  vol = new Data3DTexture(d, K, K, K); vol.format = RGBAFormat; vol.type = UnsignedByteType; vol.colorSpace = NoColorSpace; vol.wrapS = vol.wrapT = vol.wrapR = RepeatWrapping; vol.minFilter = vol.magFilter = LinearFilter; vol.generateMipmaps = false; vol.unpackAlignment = 1; vol.needsUpdate = true; return vol
}
const lis = (p: any, e: number) => T.texture3D(volume(), p.div(e)).level(0)
/** bruit doux, -1 à 1 */
export const bruit = (p: any) => lis(p, 8).r.mul(2).sub(1)
/** trois échelles superposées, environ -1 à 1 */
export const nuage = (p: any) => lis(p, 4).g.mul(2).sub(1)
/** distance au grain le plus proche, 0 à 1,27 */
export const grains = (p: any) => lis(p, 8).a.mul(255 / 200)
