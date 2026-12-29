// Lanières et breloques qui pendent : points reliés, gravité, air, obstacles. Aucune allocation pendant le jeu, tout tient dans des tableaux fixes.
import { clamp } from '../sim/math'
/** repousse le point rangé à x[o..o+2] ; f = avancée dans l'image, de 0 à 1 */
export type Obstacle = (x: Float64Array, o: number, f: number, i: number) => void
export class Brin {
  readonly x: Float64Array; private v: Float64Array; private x0: Float64Array; private c: Float64Array; private c0: Float64Array; private fix: Uint8Array; private eu: Uint8Array; neuf = true; l: Float64Array; /** vitesse de la monture le long de la lice : l'amortissement et les limites se comptent par rapport à elle */ porte = 0; private im: Float64Array
  /** l = longueur d'un segment ; lourd(i) = inverse de masse (0,2 = point lourd) */
  constructor(readonly n: number, l: number, lourd: (i: number) => number = () => 1, readonly air = 1.1, readonly raide = 0) { const q = () => new Float64Array(n * 3); this.x = q(); this.v = q(); this.x0 = q(); this.c = q(); this.c0 = q(); this.fix = new Uint8Array(n); this.eu = new Uint8Array(n); this.l = new Float64Array(n - 1).fill(l); this.im = Float64Array.from({ length: n }, (_, i) => lourd(i)) }
  /** repart d'une courbe pendante a → b (par m si donné, au point milieu), à la vitesse vz */
  pose(ax: number, ay: number, az: number, bx: number, by: number, bz: number, bas: number, vz: number, i0 = 0, i1 = this.n - 1) { for (let i = i0; i <= i1; i++) { const f = (i - i0) / (i1 - i0), o = i * 3; this.x[o] = ax + (bx - ax) * f; this.x[o + 1] = ay + (by - ay) * f - Math.sin(Math.PI * f) * bas; this.x[o + 2] = az + (bz - az) * f; this.v[o] = this.v[o + 1] = 0; this.v[o + 2] = vz; this.eu[i] = 0 } this.neuf = false }
  /** impose la place du point i */
  tient(i: number, x: number, y: number, z: number) { const o = i * 3; this.c[o] = x; this.c[o + 1] = y; this.c[o + 2] = z; this.fix[i] = 1 }
  lache(i: number) { this.fix[i] = 0 }
  ecart(i: number, x: number, y: number, z: number) { const o = i * 3; return Math.hypot(this.x[o] - x, this.x[o + 1] - y, this.x[o + 2] - z) }
  pas(dt: number, obstacle: Obstacle | null = null, sous = 4, tours = 9, sol = .02) {
    const { x, v, x0, c, c0, fix, eu, l, im, n } = this; if (dt < 1e-5) { for (let i = 0; i < n; i++) if (fix[i]) for (let a = i * 3; a < i * 3 + 3; a++) x[a] = c[a]; return }
    const h = dt / sous, av = Math.exp(-h * this.air), vent = this.porte * .85, V = this.porte; for (let i = 0; i < n; i++) if (fix[i] && !eu[i]) for (let a = i * 3; a < i * 3 + 3; a++) c0[a] = x[a]
    for (let s = 1; s <= sous; s++) {
      const f = s / sous; x0.set(x)
      for (let i = 0; i < n; i++) { const o = i * 3; if (fix[i]) { for (let a = o; a < o + 3; a++) x[a] = c0[a] + (c[a] - c0[a]) * f; continue } v[o] *= av; v[o + 1] = v[o + 1] * av - 9.81 * h; v[o + 2] = vent + (v[o + 2] - vent) * av; x[o] += v[o] * h; x[o + 1] += v[o + 1] * h; x[o + 2] += v[o + 2] * h }
      if (this.raide) for (let i = 1; i < n - 1; i++) if (!fix[i]) for (let a = i * 3; a < i * 3 + 3; a++) x[a] += ((x[a - 3] + x[a + 3]) * .5 - x[a]) * this.raide
      for (let k = 0; k < tours; k++) {
        for (let q = 0; q < n - 1; q++) { const i = k & 1 ? n - 2 - q : q, a = i * 3, b = a + 3, wa = fix[i] ? 0 : im[i], wb = fix[i + 1] ? 0 : im[i + 1], w = wa + wb; if (!w) continue; const d0 = x[b] - x[a], d1 = x[b + 1] - x[a + 1], d2 = x[b + 2] - x[a + 2], D = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2) || 1e-6, L = l[i]; if (D < L && D > L * .82) continue; const e = (D - (D > L ? L : L * .82)) / D / w, ea = e * wa, eb = e * wb; x[a] += d0 * ea; x[a + 1] += d1 * ea; x[a + 2] += d2 * ea; x[b] -= d0 * eb; x[b + 1] -= d1 * eb; x[b + 2] -= d2 * eb }
        if (obstacle && k % 3 === 2) for (let i = 0; i < n; i++) if (!fix[i]) obstacle(x, i * 3, f, i)
      }
      for (let i = 0; i < n; i++) { const o = i * 3; if (x[o + 1] < sol && !fix[i]) { x[o + 1] = sol; x[o] += (x0[o] - x[o]) * .35; x[o + 2] += (x0[o + 2] - x[o + 2]) * .35 } v[o] = clamp((x[o] - x0[o]) / h, -7, 7); v[o + 1] = clamp((x[o + 1] - x0[o + 1]) / h, -7, 7); v[o + 2] = clamp((x[o + 2] - x0[o + 2]) / h, V - 7, V + 7) }
    }
    for (let i = 0; i < n; i++) { eu[i] = fix[i]; if (fix[i]) for (let a = i * 3; a < i * 3 + 3; a++) c0[a] = c[a] }
  }
}
/** pose un os : origine p, −Z le long de t, X vers le large w (redressé), échelle s */
export function cadre(e: ArrayLike<number> & { [i: number]: number }, px: number, py: number, pz: number, tx: number, ty: number, tz: number, wx: number, wy: number, wz: number, s: number) {
  let l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; const d = wx * tx + wy * ty + wz * tz; wx -= tx * d; wy -= ty * d; wz -= tz * d; l = Math.sqrt(wx * wx + wy * wy + wz * wz); if (l < 1e-4) { wx = ty; wy = -tx; wz = 0; l = Math.sqrt(wx * wx + wy * wy) || 1; if (l < 1e-4) wx = 1 } wx /= l; wy /= l; wz /= l
  // Z = −t, Y = Z × X
  const zx = -tx, zy = -ty, zz = -tz, yx = zy * wz - zz * wy, yy = zz * wx - zx * wz, yz = zx * wy - zy * wx; e[0] = wx * s; e[1] = wy * s; e[2] = wz * s; e[3] = 0; e[4] = yx * s; e[5] = yy * s; e[6] = yz * s; e[7] = 0; e[8] = zx * s; e[9] = zy * s; e[10] = zz * s; e[11] = 0; e[12] = px; e[13] = py; e[14] = pz; e[15] = 1
}
