// Outils de sellier : carte de la peau d'une monture (rayon autour d'un axe) et pièces de cuir, de tôle et de laiton posées dessus.
import { BufferAttribute, BufferGeometry } from 'three/webgpu'
import { add, clamp, cross, dot, len, lerp, mad, mix3, mul, norm, sub, type V3 } from '../sim/math'

/** poids d'os d'un sommet (quatre au plus) */
export interface Poids { i: number[]; w: number[] }
export const lie = (i: number): Poids => ({ i: [i, 0, 0, 0], w: [1, 0, 0, 0] })
export function melange(a: Poids, b: Poids, t: number): Poids {
  const m = new Map<number, number>(); a.i.forEach((x, k) => { if (a.w[k] > 0) m.set(x, (m.get(x) ?? 0) + a.w[k] * (1 - t)) }); b.i.forEach((x, k) => { if (b.w[k] > 0) m.set(x, (m.get(x) ?? 0) + b.w[k] * t) })
  const l = [...m].sort((p, q) => q[1] - p[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0) || 1; while (l.length < 4) l.push([0, 0]); return { i: l.map(x => x[0]), w: l.map(x => x[1] / s) }
}
/** repère cylindrique : [avancée le long de l'axe (m), angle (0 = côté dos ou front, + = droite), rayon (m)] */
export interface Repere { vers(p: V3): V3; depuis(a: number, t: number, r: number): V3 }
export const droit = (y0: number, z0: number, uy: number, uz: number): Repere => {
  const l = Math.hypot(uy, uz); uy /= l; uz /= l; const vy = -uz, vz = uy
  return { vers: p => { const y = p[1] - y0, z = p[2] - z0, v = y * vy + z * vz; return [y * uy + z * uz, Math.atan2(p[0], v), Math.hypot(p[0], v)] }, depuis: (a, t, r) => { const c = Math.cos(t) * r; return [Math.sin(t) * r, y0 + uy * a + vy * c, z0 + uz * a + vz * c] } }
}
/** axe en arc de cercle, pour l'encolure : l'avancée grandit vers la tête */
export const courbe = (yc: number, zc: number, R0: number): Repere => ({
  vers: p => { const y = p[1] - yc, z = zc - p[2], v = Math.hypot(y, z) - R0; return [Math.atan2(z, y) * R0, Math.atan2(p[0], v), Math.hypot(p[0], v)] },
  depuis: (a, t, r) => { const f = a / R0, q = R0 + Math.cos(t) * r; return [Math.sin(t) * r, yc + Math.cos(f) * q, zc - Math.sin(f) * q] },
})
const PI = Math.PI
/** relevé de la peau : pour chaque avancée et chaque angle, le rayon le plus extérieur */
export class Carte {
  R: Float32Array; private S: Int32Array
  constructor(readonly g: BufferGeometry, readonly re: Repere, readonly a0: number, readonly a1: number, readonly na: number, readonly nt: number, ok: ((i: number) => boolean) | null, lisse = 1) {
    const N = na * nt, R = this.R = new Float32Array(N), S = this.S = new Int32Array(N).fill(-1); if (!ok) return
    const P = g.attributes.position as BufferAttribute, n = P.count, X = g.index!, A = new Float32Array(n * 3), bon = new Uint8Array(n), da = (na - 1) / (a1 - a0), dt = nt / (2 * PI)
    for (let i = 0; i < n; i++) { if (!ok(i)) continue; const c = re.vers([P.getX(i), P.getY(i), P.getZ(i)]); bon[i] = 1; A[i * 3] = (c[0] - a0) * da; A[i * 3 + 1] = (c[1] + PI) * dt; A[i * 3 + 2] = c[2] }
    for (let f = 0; f < X.count; f += 3) {
      const a = X.getX(f), b = X.getX(f + 1), c = X.getX(f + 2); if (!bon[a] || !bon[b] || !bon[c]) continue
      const x0 = A[a * 3], x1 = A[b * 3], x2 = A[c * 3], lo = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .001)), hi = Math.min(na - 1, Math.floor(Math.max(x0, x1, x2) + .001)); if (lo > hi) continue
      const y0 = A[a * 3 + 1]; let y1 = A[b * 3 + 1], y2 = A[c * 3 + 1]; const h = nt / 2; if (y1 - y0 > h) y1 -= nt; else if (y1 - y0 < -h) y1 += nt; if (y2 - y0 > h) y2 -= nt; else if (y2 - y0 < -h) y2 += nt; const ya = Math.min(y0, y1, y2), yb = Math.max(y0, y1, y2); if (yb - ya > nt * .3) continue
      const D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(D) < 1e-9) continue
      for (let i = lo; i <= hi; i++) for (let j = Math.ceil(ya - .001); j <= yb + .001; j++) { const u = ((i - x0) * (y2 - y0) - (x2 - x0) * (j - y0)) / D, v = ((x1 - x0) * (j - y0) - (i - x0) * (y1 - y0)) / D, w = 1 - u - v; if (u < -.01 || v < -.01 || w < -.01) continue; const r = w * A[a * 3 + 2] + u * A[b * 3 + 2] + v * A[c * 3 + 2], k = i * nt + ((j % nt) + nt) % nt; if (r > R[k]) { R[k] = r; S[k] = w > u && w > v ? a : u > v ? b : c } }
    }
    // trous : de proche en proche
    for (let e = 0; e < 400; e++) { let reste = 0; const q: [number, number, number][] = []; for (let i = 0; i < na; i++) for (let j = 0; j < nt; j++) { const k = i * nt + j; if (S[k] >= 0) continue; let s = 0, m = 0, o = -1; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const I = i + x; if (I < 0 || I >= na) continue; const K = I * nt + (j + y + nt) % nt; if (S[K] >= 0) { s += R[K]; m++; o = S[K] } } if (m) q.push([k, s / m, o]); else reste++ } for (const [k, r, o] of q) { R[k] = r; S[k] = o } if (!reste && !q.length) break }
    for (let e = 0; e < lisse; e++) this.adoucit()
  }
  private adoucit() { const { na, nt } = this, o = this.R.slice(), g = (i: number, j: number) => o[clamp(i, 0, na - 1) * nt + (j + nt) % nt]; for (let i = 0; i < na; i++) for (let j = 0; j < nt; j++) this.R[i * nt + j] = (g(i, j) * 4 + (g(i - 1, j) + g(i + 1, j) + g(i, j - 1) + g(i, j + 1)) * 2 + g(i - 1, j - 1) + g(i + 1, j - 1) + g(i - 1, j + 1) + g(i + 1, j + 1)) / 16 }
  /** copie symétrique (la plus grande des deux moitiés), gonflée puis lissée : jamais sous la peau */
  enveloppe(gonfle: number, lisse: number, moyenne = false): Carte {
    const { na, nt } = this, c = new Carte(this.g, this.re, this.a0, this.a1, na, nt, null); c.S = this.S; const m = (j: number) => (nt - j) % nt; for (let i = 0; i < na; i++) for (let j = 0; j < nt; j++) { const x = this.R[i * nt + j], y = this.R[i * nt + m(j)]; c.R[i * nt + j] = moyenne ? (x + y) / 2 : Math.max(x, y) }
    for (let e = 0; e < gonfle; e++) { const o = c.R.slice(); for (let i = 0; i < na; i++) for (let j = 0; j < nt; j++) { let r = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) r = Math.max(r, o[clamp(i + x, 0, na - 1) * nt + (j + y + nt) % nt]); c.R[i * nt + j] = r } }
    for (let e = 0; e < lisse; e++) c.adoucit(); return c
  }
  rayon(a: number, t: number): number { const { na, nt, R } = this, x = clamp((a - this.a0) / (this.a1 - this.a0), 0, 1) * (na - 1), y = (t + PI) / (2 * PI) * nt, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, B = (f: number) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6], bu = B(u), bv = B(v); let s = 0; for (let p = 0; p < 4; p++) { const I = clamp(i + p - 1, 0, na - 1) * nt; for (let q = 0; q < 4; q++) s += bu[p] * bv[q] * R[I + (((j + q - 1) % nt) + nt) % nt] } return s }
  /** lecture rapide (quatre cases), pour les chocs à chaque image */
  vite(a: number, t: number): number { const { na, nt, R } = this, x = clamp((a - this.a0) / (this.a1 - this.a0), 0, .9999) * (na - 1), y = (t + PI) / (2 * PI) * nt, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, j0 = ((j % nt) + nt) % nt, j1 = (j0 + 1) % nt, k = i * nt, m = k + nt; return (R[k + j0] * (1 - v) + R[k + j1] * v) * (1 - u) + (R[m + j0] * (1 - v) + R[m + j1] * v) * u }
  p(a: number, t: number, off = 0): V3 { const p = this.re.depuis(a, t, this.rayon(a, t)); return off ? mad(p, this.n(a, t), off) : p }
  n(a: number, t: number, e = .007): V3 { const r = Math.max(.02, this.rayon(a, t)), k = e / r, u = sub(this.p(a + e, t), this.p(a - e, t)), v = sub(this.p(a, t + k), this.p(a, t - k)), n = norm(cross(v, u)), c = this.re.depuis(a, t, r), o = this.re.depuis(a, t, 0); return dot(n, sub(c, o)) < 0 ? mul(n, -1) : n }
  poids(a: number, t: number): Poids { const { na, nt } = this, i = clamp(Math.round((a - this.a0) / (this.a1 - this.a0) * (na - 1)), 0, na - 1), j = ((Math.round((t + PI) / (2 * PI) * nt) % nt) + nt) % nt, s = this.S[i * nt + j], J = this.g.attributes.skinIndex as BufferAttribute, W = this.g.attributes.skinWeight as BufferAttribute; return s < 0 ? lie(0) : { i: [0, 1, 2, 3].map(q => J.getComponent(s, q)), w: [0, 1, 2, 3].map(q => W.getComponent(s, q)) } }
  /** vu de côté : l'endroit de la peau, à droite (x > 0), qui a ces y et z */
  cote(y: number, z: number): [number, number] { const c = this.re.vers([0, y, z]), v = c[2] * Math.cos(c[1]), a = c[0]; let t = 0, d = this.rayon(a, 0) - v; for (let q = .01; q <= PI; q += .01) { const e = this.rayon(a, q) * Math.cos(q) - v; if (e <= 0 && d >= 0) return [a, t + .01 * d / (d - e || 1)]; t = q; d = e } return [a, d > 0 ? PI : 0] }
  /** vu de face : angle où la peau est à la distance x du milieu */
  large(a: number, x: number): number { let t = 0; for (; t < 1.57; t += .01) if (this.rayon(a, t) * Math.sin(t) >= x) break; return t }
}

export interface Noeud { p: V3; n: V3; k: Poids }
/** sommets et faces d'une même matière. info = [genre, distance au bord (m), longueur le long du bord (m), usure ou creux] */
export class Piece {
  P: number[] = []; N: number[] = []; U: number[] = []; I: number[] = []; J: number[] = []; W: number[] = []; X: number[] = []; private s0 = 0; private x0 = 0
  debut() { this.s0 = this.P.length / 3; this.x0 = this.X.length }
  s(p: V3, u: number, v: number, g: number, d: number, l: number, w: number, k: Poids) { this.P.push(p[0], p[1], p[2]); this.N.push(0, 0, 0); this.U.push(u, v); this.I.push(g, d, l, w); this.J.push(...k.i); this.W.push(...k.w); return this.P.length / 3 - 1 }
  t(a: number, b: number, c: number) { this.X.push(a, b, c) }
  q(a: number, b: number, c: number, d: number) { this.X.push(a, b, c, a, c, d) }
  /** normales de la pièce qu'on vient de finir ; les sommets confondus partagent la leur */
  fin(soude = true) {
    const { P, N, X } = this, n0 = this.s0, n1 = P.length / 3; for (let f = this.x0; f < X.length; f += 3) { const a = X[f] * 3, b = X[f + 1] * 3, c = X[f + 2] * 3, u0 = P[b] - P[a], u1 = P[b + 1] - P[a + 1], u2 = P[b + 2] - P[a + 2], v0 = P[c] - P[a], v1 = P[c + 1] - P[a + 1], v2 = P[c + 2] - P[a + 2], x = u1 * v2 - u2 * v1, y = u2 * v0 - u0 * v2, z = u0 * v1 - u1 * v0; for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z } }
    if (soude) { const m = new Map<string, number[]>(); for (let i = n0; i < n1; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`, l = m.get(k); if (l) l.push(i); else m.set(k, [i]) } for (const l of m.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += N[i * 3]; y += N[i * 3 + 1]; z += N[i * 3 + 2] } for (const i of l) { N[i * 3] = x; N[i * 3 + 1] = y; N[i * 3 + 2] = z } } }
    for (let i = n0; i < n1; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l }
  }
  get faces() { return this.X.length / 3 }
  geometrie() { const g = new BufferGeometry(), at = (n: string, a: number[], k: number) => g.setAttribute(n, new BufferAttribute(new Float32Array(a), k)); at('position', this.P, 3); at('normal', this.N, 3); at('uv', this.U, 2); at('info', this.I, 4); at('skinWeight', this.W, 4); g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.J), 4)); g.setIndex(this.X); return g }
}
let graine = 1; const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647 }

/** colle un point sur la peau (sommets donnés), à la hauteur off ; dehors = ne fait que l'en sortir */
export function colleur(g: BufferGeometry, pq: ArrayLike<number>) {
  const P = g.attributes.position as BufferAttribute, N = g.attributes.normal as BufferAttribute, J = g.attributes.skinIndex as BufferAttribute, W = g.attributes.skinWeight as BufferAttribute
  return (p: V3, off: number, dehors = false): Noeud => {
    const m: [number, number][] = []; for (let j = 0; j < pq.length; j++) { const i = pq[j], d = (P.getX(i) - p[0]) ** 2 + (P.getY(i) - p[1]) ** 2 + (P.getZ(i) - p[2]) ** 2; if (m.length < 6 || d < m[5][0]) { m.push([d, i]); m.sort((a, b) => a[0] - b[0]); if (m.length > 6) m.pop() } }
    let n: V3 = [0, 0, 0], c: V3 = [0, 0, 0], w = 0, k: Poids | null = null; for (const [d, i] of m) { const f = 1 / (d + 4e-5); w += f; n = mad(n, [N.getX(i), N.getY(i), N.getZ(i)], f); c = mad(c, [P.getX(i), P.getY(i), P.getZ(i)], f); const ki: Poids = { i: [0, 1, 2, 3].map(x => J.getComponent(i, x)), w: [0, 1, 2, 3].map(x => W.getComponent(i, x)) }; k = k ? melange(k, ki, f / w) : ki }
    n = norm(n); const h = off - dot(sub(p, mul(c, 1 / w)), n); return { p: dehors && h < 0 ? p : mad(p, n, h), n, k: k! }
  }
}
/** remonte un tracé au-dessus de toute la peau voisine (plis entre deux os compris), puis le retend */
export function ressort(g: BufferGeometry, r: Noeud[], off: number, tours = 10): Noeud[] {
  const P = g.attributes.position as BufferAttribute, pq: number[] = []; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (const n of r) if ((n.p[0] - x) ** 2 + (n.p[1] - y) ** 2 + (n.p[2] - z) ** 2 < .0030) { pq.push(i); break } }
  const co = colleur(g, pq), M = r.length, v = <T,>(l: T[], i: number) => l[clamp(i, 0, M - 1)]; let l = r.map(n => n.p)
  for (let e = 0; e < tours; e++) { l = l.map(p => co(p, off, true).p); l = l.map((p, i) => i && i < M - 1 ? mix3(p, mix3(v(l, i - 1), v(l, i + 1), .5), .5) : p) }
  let o = l.map(p => co(p, off, true)); for (let e = 0; e < 4; e++) o = o.map((x, i) => ({ p: x.p, n: norm(add(x.n, mul(add(v(o, i - 1).n, v(o, i + 1).n), .5))), k: melange(x.k, melange(v(o, i - 1).k, v(o, i + 1).k, .5), .5) })); return o
}
/** ligne posée sur une carte, par points [avancée, angle] ; tendue au-dessus des creux comme une vraie courroie */
export function chemin(c: Carte, pts: [number, number][], pas = .012, off = 0, o: { ferme?: boolean; tendu?: number } = {}): Noeud[] {
  const n = pts.length, P = (i: number) => o.ferme ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)], C = (a: number, b: number, d: number, e: number, f: number) => .5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3), tour = o.ferme ? 2 * PI * Math.sign(pts[1][1] - pts[0][1] || 1) : 0, q: [number, number][] = [], T = (i: number, k: number) => P(i)[k] + (k && o.ferme ? tour * Math.floor(i / n) : 0)
  for (let i = 0; i < (o.ferme ? n : n - 1); i++) for (let s = 0; s < 24; s++) { const f = s / 24; q.push([C(T(i - 1, 0), T(i, 0), T(i + 1, 0), T(i + 2, 0), f), C(T(i - 1, 1), T(i, 1), T(i + 1, 1), T(i + 2, 1), f)]) } if (o.ferme) q.push([q[0][0], q[0][1] + tour]); else q.push([...pts[n - 1]])
  const X = q.map(([a, t]) => c.p(a, t)), L = [0]; for (let i = 1; i < X.length; i++) L.push(L[i - 1] + len(sub(X[i], X[i - 1]))); const tot = L[L.length - 1], m = Math.max(3, Math.round(tot / pas)), r: Noeud[] = []; let j = 0; for (let i = 0; i <= (o.ferme ? m - 1 : m); i++) { const s = tot * i / m; while (j < L.length - 2 && L[j + 1] < s) j++; const f = clamp((s - L[j]) / (L[j + 1] - L[j] || 1), 0, 1), a = lerp(q[j][0], q[j + 1][0], f), t = lerp(q[j][1], q[j + 1][1], f), nn = c.n(a, t); r.push({ p: mad(c.p(a, t), nn, off), n: nn, k: c.poids(a, t) }) }
  const M = r.length, v = (i: number) => o.ferme ? r[(i + M) % M] : r[clamp(i, 0, M - 1)]; for (let e = 0; e < (o.tendu ?? 14); e++) { const d = r.map((x, i) => o.ferme || i && i < M - 1 ? Math.max(0, dot(sub(mix3(v(i - 1).p, v(i + 1).p, .5), x.p), x.n)) * .5 : 0); r.forEach((x, i) => { x.p = mad(x.p, x.n, d[i]) }) }
  for (let e = 0; e < 4; e++) { const d = r.map((_, i) => norm(add(v(i).n, mul(add(v(i - 1).n, v(i + 1).n), .5)))); r.forEach((x, i) => { x.n = d[i] }) } for (let e = 0; e < 5; e++) { const d = r.map((x, i) => melange(x.k, melange(v(i - 1).k, v(i + 1).k, .5), .6)); r.forEach((x, i) => { x.k = d[i] }) } return r
}
const repere = (c: Noeud[], i: number, ferme = false): [V3, V3, V3] => { const n = c.length, a = ferme ? c[(i - 1 + n) % n] : c[Math.max(0, i - 1)], b = ferme ? c[(i + 1) % n] : c[Math.min(n - 1, i + 1)], t = norm(sub(b.p, a.p)), s = norm(cross(t, c[i].n)); return [t, s, cross(s, t)] }
export interface OptRuban { l: number | ((s: number, L: number) => number); e: number; g: number; w?: number; ferme?: boolean; dos?: boolean; bombe?: number; pointe?: boolean; decal?: number }
/** lanière : tranche arrondie, dessus légèrement bombé */
export function ruban(q: Piece, c: Noeud[], o: OptRuban) {
  q.debut(); const n = c.length, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + len(sub(c[i].p, c[i - 1].p))); const fin = L[n - 1] + (o.ferme ? len(sub(c[0].p, c[n - 1].p)) : 0), w = o.w ?? .5, b = o.bombe ?? .0006, u0 = hasard() * 3, v0 = hasard() * 3, M = o.ferme ? n + 1 : n, base = q.P.length / 3, K = o.dos ? 8 : 7
  for (let j = 0; j < M; j++) { const i = j % n, s = j === n ? fin : L[i]; let l = (typeof o.l === 'number' ? o.l : o.l(s, fin)) / 2; if (o.pointe) { const r = fin - s; if (r < l * 1.6) l *= Math.max(.12, Math.sqrt(Math.max(0, 1 - (1 - r / (l * 1.6)) ** 2))) } const [, S, N] = repere(c, i, o.ferme), be = Math.min(.0016, l * .3), D = o.decal ?? 0
    const pt = (x: number, h: number, d: number) => q.s(mad(mad(c[i].p, S, x + D), N, h), (s + u0), x + v0, o.g, d, s, w, c[i].k); pt(-l, 0, 0); pt(-l, o.e * .68, 0); pt(-l + be, o.e, be); pt(0, o.e + b, l); pt(l - be, o.e, be); pt(l, o.e * .68, 0); pt(l, 0, 0); if (o.dos) pt(0, -b * .3, l) }
  for (let j = 0; j + 1 < M; j++) for (let k = 0; k < (o.dos ? K : K - 1); k++) { const a = base + j * K + k, b2 = base + j * K + (k + 1) % K; q.q(a, b2, b2 + K, a + K) }
  if (!o.ferme) for (const j of [0, M - 1]) for (let k = 1; k < 6; k++) q.t(base + j * K, base + j * K + k, base + j * K + k + 1); q.fin(); return fin
}
/** tube : anneaux, branches, bords roulés */
export function tube(q: Piece, p: V3[], r: number | ((s: number) => number), m: number, g: number, k: Poids | ((i: number) => Poids), o: { ferme?: boolean; w?: number; plat?: number; haut?: V3; d?: number } = {}) {
  q.debut(); const n = p.length, P = (i: number) => o.ferme ? p[(i + n) % n] : p[clamp(i, 0, n - 1)], base = q.P.length / 3, M = o.ferme ? n + 1 : n, w = o.w ?? .4; let s = 0, S: V3 = o.haut ?? [.3, .8, .5]; const t0 = norm(sub(P(1), P(o.ferme ? -1 : 0))); S = norm(cross(t0, Math.abs(dot(norm(S), t0)) > .95 ? [1, 0, .2] : S)); const S0 = S
  for (let j = 0; j < M; j++) { const i = j % n, t = norm(sub(P(i + 1), P(i - 1))); S = norm(mad(S, t, -dot(S, t))); if (o.ferme && j === n) S = S0; const N = cross(S, t), R = typeof r === 'number' ? r : r(j / (M - 1)); if (j) s += len(sub(P(j), P(j - 1))); for (let a = 0; a <= m; a++) { const f = a / m * 2 * PI, x = Math.cos(f) * R, y = Math.sin(f) * R * (o.plat ?? 1); q.s(mad(mad(p[i], S, x), N, y), s, a / m * 2 * PI * R, g, o.d ?? .02, s, w, typeof k === 'function' ? k(i) : k) } }
  for (let j = 0; j + 1 < M; j++) for (let a = 0; a < m; a++) { const x = base + j * (m + 1) + a; q.q(x, x + 1, x + m + 2, x + m + 1) }
  if (!o.ferme) for (const j of [0, M - 1]) for (let a = 1; a < m - 1; a++) q.t(base + j * (m + 1), base + j * (m + 1) + a, base + j * (m + 1) + a + 1); q.fin()
}
/** pièce tournée autour de n : clou, bossette, grelot, rondelle. prof = [rayon, hauteur]… ; petales = [nombre, relief] */
export function tour(q: Piece, p: V3, n: V3, prof: [number, number][], m: number, g: number, k: Poids, o: { w?: number; petales?: [number, number]; uv?: number; haut?: V3; d?: number } = {}) {
  q.debut(); n = norm(n); let S = o.haut ? norm(mad(o.haut, n, -dot(o.haut, n))) : norm(cross(Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0], n)); if (o.haut) S = cross(S, n); const Q = cross(n, S), base = q.P.length / 3, w = o.w ?? .45, rm = Math.max(...prof.map(x => x[0]))
  prof.forEach(([r, h], i) => { for (let a = 0; a <= m; a++) { const f = a / m * 2 * PI, pe = o.petales ? 1 + Math.cos(f * o.petales[0]) * o.petales[1] * Math.sin(PI * clamp(r / rm, 0, 1)) : 1, x = Math.cos(f) * r, y = Math.sin(f) * r; q.s(mad(mad(mad(p, S, x), Q, y), n, h * pe), o.uv ? .5 + x / o.uv : x, o.uv ? .5 - y / o.uv : y, g, o.d ?? Math.min(.02, Math.abs(rm - r)), f * rm, i && i < prof.length - 1 && prof[i][1] < prof[i - 1][1] && prof[i][1] < prof[i + 1][1] ? 0 : w, k) } })
  for (let i = 0; i + 1 < prof.length; i++) for (let a = 0; a < m; a++) { const x = base + i * (m + 1) + a; if (prof[i][0] > 1e-5) q.t(x, x + m + 2, x + 1); if (prof[i + 1][0] > 1e-5) q.t(x, x + m + 1, x + m + 2) } q.fin()
}
export const clou = (q: Piece, p: V3, n: V3, r: number, g: number, k: Poids, m = 6) => tour(q, p, n, m > 7 ? [[r, -.0005], [r * .90, r * .42], [r * .48, r * .76], [0, r * .84]] : [[r, -.0003], [r * .76, r * .56], [0, r * .80]], m, g, k, { w: .6 })
/** boucle à ardillon posée à plat : p centre, t sens de la courroie, n vers l'extérieur */
export function boucle(q: Piece, cuir: Piece, p: V3, t: V3, n: V3, l: number, g: number, gc: number, k: Poids, e = .004) {
  n = norm(n); t = norm(mad(t, n, -dot(t, n))); const s = cross(t, n), h = l * .5 + .0045, v = l * .42, c = mad(p, n, e + .0012), pts: V3[] = []; for (let i = 0; i < 20; i++) { const f = (i + .5) / 20 * 2 * PI, x = Math.cos(f), y = Math.sin(f), S = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), .42); pts.push(mad(mad(mad(c, s, S(x) * h), t, S(y) * v), n, .0012 * Math.abs(y))) }
  tube(q, pts, x => .0021 + .0007 * Math.abs(Math.cos(x * 2 * PI)), 5, g, k, { ferme: true, w: .55 }); tube(q, [mad(c, t, -v), mad(mad(c, t, -v * .2), n, .0032), mad(mad(c, t, v * 1.05), n, .0018)], x => .0019 - x * .0007, 4, g, k, { w: .5 })
  for (const d of [v + .012]) { const m = mad(p, t, d), w = l / 2 + .0012, N: Noeud[] = [[-w, -.0005, -1, .2], [-w, e * .8, -.8, .6], [-w + .002, e + .0007, -.2, 1], [0, e + .0010, 0, 1], [w - .002, e + .0007, .2, 1], [w, e * .8, .8, .6], [w, -.0005, 1, .2]].map(([x, y, a, b]) => ({ p: mad(mad(m, s, x), n, y), n: norm(add(mul(s, a), mul(n, b))), k })); ruban(cuir, N, { l: .009, e: .0018, g: gc, w: .4 }) }
}
export interface Bord { p: V3; n: V3; k: Poids; d: V3 }
/** tôle ou grande pièce de cuir : deux faces, tranche ; rend son contour pour y poser rivets et bord roulé. f(u,v) va de 0 à 1 */
export function tole(q: Piece, nu: number, nv: number, f: (u: number, v: number) => V3, o: { e: number; g: number; w?: number | ((u: number, v: number) => number); k: Poids | ((u: number, v: number) => Poids); dehors: V3 | ((p: V3) => V3); serre?: [number, number]; dos?: boolean; uv?: (u: number, v: number) => [number, number]; gd?: number }): Bord[] {
  const re = (x: number, s: number) => lerp(x, .5 - .5 * Math.cos(PI * x), s), [su, sv] = o.serre ?? [.75, .75], G: V3[][] = [], F: V3[][] = [], ku = (i: number) => re(i / nu, su), kv = (j: number) => re(j / nv, sv)
  for (let i = 0; i <= nu; i++) { G.push([]); for (let j = 0; j <= nv; j++) G[i].push(f(ku(i), kv(j))) }
  const g = (i: number, j: number) => G[clamp(i, 0, nu)][clamp(j, 0, nv)]; for (let i = 0; i <= nu; i++) { F.push([]); for (let j = 0; j <= nv; j++) { let n = cross(sub(g(i + 1, j), g(i - 1, j)), sub(g(i, j + 1), g(i, j - 1))); if (len(n) < 1e-10) n = cross(sub(g(i + 1, j + 1), g(i - 1, j - 1)), sub(g(i - 1, j + 1), g(i + 1, j - 1))); n = norm(n); const d = typeof o.dehors === 'function' ? o.dehors(G[i][j]) : o.dehors; F[i].push(dot(n, d) < 0 ? mul(n, -1) : n) } }
  // contour
  const T: [number, number][] = []; for (let j = 0; j < nv; j++) T.push([0, j]); for (let i = 0; i < nu; i++) T.push([i, nv]); for (let j = nv; j > 0; j--) T.push([nu, j]); for (let i = nu; i > 0; i--) T.push([i, 0]); const C = T.map(([i, j]) => G[i][j]), m = C.length, L = [0]; for (let i = 0; i < m; i++) L.push(L[i] + len(sub(C[(i + 1) % m], C[i])))
  const K = (u: number, v: number) => typeof o.k === 'function' ? o.k(u, v) : o.k, W = (u: number, v: number) => typeof o.w === 'function' ? o.w(u, v) : o.w ?? .5
  const pres = (p: V3): [number, number] => { let d = 9, l = 0; for (let i = 0; i < m; i++) { const a = C[i], b = C[(i + 1) % m], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], s = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (x * x + y * y + z * z + 1e-12), 0, 1), e = Math.hypot(p[0] - a[0] - x * s, p[1] - a[1] - y * s, p[2] - a[2] - z * s); if (e < d) { d = e; l = L[i] + (L[i + 1] - L[i]) * s } } return [d, l] }
  const DL = G.map((r, i) => r.map((p, j) => i && j && i < nu && j < nv ? pres(p) : [0, L[Math.max(0, T.findIndex(x => x[0] === i && x[1] === j))]] as [number, number])), u0 = hasard() * 2, v0 = hasard() * 2, su2 = G.map(r => { let s = 0; return r.map((p, j) => { if (j) s += len(sub(p, r[j - 1])); return s }) }), mi = G.map((_, i) => i ? len(sub(G[i][nv >> 1], G[i - 1][nv >> 1])) : 0); for (let i = 1; i <= nu; i++) mi[i] += mi[i - 1]
  for (const face of o.dos === false ? [0] : [0, 1]) { q.debut(); const b = q.P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = ku(i), v = kv(j), U = o.uv ? o.uv(u, v) : [mi[i] + u0, su2[i][j] - su2[i][nv] / 2 + v0]; q.s(face ? mad(G[i][j], F[i][j], -o.e) : G[i][j], U[0], U[1], face ? o.gd ?? o.g : o.g, face ? .03 : DL[i][j][0], DL[i][j][1], face ? .02 : W(u, v), K(u, v)) } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const x = b + i * (nv + 1) + j; q.q(x, x + nv + 1, x + nv + 2, x + 1) } q.fin() }
  q.debut(); const b = q.P.length / 3; for (let i = 0; i <= m; i++) { const [x, y] = T[i % m], u = ku(x), v = kv(y); for (const s of [0, 1]) q.s(s ? mad(G[x][y], F[x][y], -o.e) : G[x][y], L[i], s * o.e, o.g, 0, L[i], W(u, v), K(u, v)) } for (let i = 0; i < m; i++) q.q(b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2); q.fin()
  return T.map(([i, j], a) => { const n = F[i][j], t = norm(sub(C[(a + 1) % m], C[(a - 1 + m) % m])); let d = norm(cross(n, t)); const mid = G[clamp(i, 2, nu - 2)][clamp(j, 2, nv - 2)]; if (dot(d, sub(mid, G[i][j])) < 0) d = mul(d, -1); return { p: G[i][j], n, k: K(ku(i), kv(j)), d } })
}
/** pose quelque chose tous les `pas` mètres le long d'un contour */
export function semis(c: { p: V3 }[], pas: number, f: (i: number, t: number) => void, ferme = true, marge = 0) { const n = c.length, L = [0]; for (let i = 0; i < (ferme ? n : n - 1); i++) L.push(L[i] + len(sub(c[(i + 1) % n].p, c[i].p))); const T = L[L.length - 1] - 2 * marge, m = Math.max(1, Math.round(T / pas)); let j = 0; for (let i = 0; i < (ferme ? m : m + 1); i++) { const s = marge + T * i / m; while (j < L.length - 2 && L[j + 1] < s) j++; f(j, clamp((s - L[j]) / (L[j + 1] - L[j] || 1), 0, 1)) } }
export const surBord = (b: Bord[], i: number, t: number, dedans: number): { p: V3; n: V3; k: Poids; t: V3 } => { const a = b[i], c = b[(i + 1) % b.length]; return { p: mad(mix3(a.p, c.p, t), norm(mix3(a.d, c.d, t)), dedans), n: norm(mix3(a.n, c.n, t)), k: a.k, t: norm(sub(c.p, a.p)) } }
