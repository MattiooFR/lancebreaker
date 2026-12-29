/** Charpentier : assemble poutres, planches et rondins dans quelques gros maillages, chaque pièce avec ses arêtes abattues, sa teinte et son fil de bois. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu'
import { hasard } from './outils'

const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _p = new Vector3(), _n = new Vector3()

interface Morceau { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }

export interface OptPiece { roulis?: number; teinte?: number; ao?: number; ecorce?: boolean; aoBas?: number; /** 0..1 : arêtes mangées, éclats, bords ondulés (plus de facettes) */ usure?: number }

export class Charpente {
  private readonly morceaux = new Map<string, Morceau>()
  readonly r = hasard(1429)
  /** Silhouette en boîtes simples, d'un seul bloc : c'est elle que voit le grand cadre d'ombre, qui ne distingue rien sous 2 cm. */
  private readonly boites: { p: number[]; i: number[] } = { p: [], i: [] }

  /** Boîte de a vers b selon les axes _x et _y déjà posés ; k = rétrécissement du bout b. */
  private boite(A: Vector3, B: Vector3, l: number, h: number, k = 1): void {
    const { p, i } = this.boites, b = p.length / 3
    for (const [P, e] of [[A, 1], [B, k]] as const) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(P.x + (_x.x * x * l + _y.x * y * h) * 0.5 * e, P.y + (_x.y * x * l + _y.y * y * h) * 0.5 * e, P.z + (_x.z * x * l + _y.z * y * h) * 0.5 * e)
    for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; i.push(b + q, b + n, b + q + 4, b + n, b + n + 4, b + q + 4) }
    i.push(b, b + 2, b + 1, b, b + 3, b + 2, b + 4, b + 5, b + 6, b + 4, b + 6, b + 7)
  }

  private pour(x: number, z: number): Morceau {
    const k = `${x < -3 ? 'g' : x > 3 ? 'd' : 'c'}${Math.floor((z + 12) / 24)}`
    let m = this.morceaux.get(k)
    if (!m) this.morceaux.set(k, (m = { p: [], n: [], u: [], c: [], i: [] }))
    return m
  }

  /** Pièce de bois équarrie de a vers b ; l = largeur, h = épaisseur (dans le plan vertical si la pièce est couchée). */
  piece(a: Vector3 | [number, number, number], b: Vector3 | [number, number, number], l: number, h: number, o: OptPiece = {}): void {
    const A = Array.isArray(a) ? new Vector3(...a) : a, B = Array.isArray(b) ? new Vector3(...b) : b, r = this.r
    _z.copy(B).sub(A); const long = _z.length(); if (long < 1e-4) return; _z.divideScalar(long)
    _x.set(0, 1, 0).cross(_z); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.copy(_z).cross(_x)
    const ro = o.roulis ?? 0
    if (ro) { const cx = _x.clone(), cy = _y.clone(); _x.copy(cx).multiplyScalar(Math.cos(ro)).addScaledVector(cy, Math.sin(ro)); _y.copy(cy).multiplyScalar(Math.cos(ro)).addScaledVector(cx, -Math.sin(ro)) }
    this.boite(A, B, l * 0.97, h * 0.97)
    if (o.usure) { this.usee(A, B, long, l, h, o); return }
    const m = this.pour((A.x + B.x) / 2, (A.z + B.z) / 2)
    const ch = Math.min(l, h) * 0.14
    // contour octogonal : quatre faces et quatre arêtes abattues
    const X = l / 2, Y = h / 2
    const cont: [number, number][] = [[-X + ch, -Y], [X - ch, -Y], [X, -Y + ch], [X, Y - ch], [X - ch, Y], [-X + ch, Y], [-X, Y - ch], [-X, -Y + ch]]
    const te = (o.teinte ?? 1) * (0.78 + r() * 0.44), ao = o.ao ?? 1, chaud = 0.93 + r() * 0.14
    const u0 = r() * 7, v0 = r() * 7, ech = 1 / 1.35
    // légère flèche et vrillage : aucune poutre n'est droite
    const fl = long * 0.0035 * (r() - 0.5) * 2, fl2 = long * 0.0035 * (r() - 0.5) * 2, vr = (r() - 0.5) * 0.02
    const seg = long > 2.2 ? 3 : 1
    let per = 0
    for (let k = 0; k < 8; k++) {
      const [x0, y0] = cont[k], [x1, y1] = cont[(k + 1) % 8], w = Math.hypot(x1 - x0, y1 - y0)
      const nx = (y1 - y0) / w, ny = -(x1 - x0) / w, base = m.p.length / 3
      for (let s = 0; s <= seg; s++) {
        const f = s / seg, arc = 4 * f * (1 - f), an = vr * (f - 0.5) * 2, ca = Math.cos(an), sa = Math.sin(an)
        for (const [px, py, du] of [[x0, y0, 0], [x1, y1, w]] as const) {
          const qx = (px * ca - py * sa) * (0.985 + 0.03 * Math.sin(u0 * 5 + f * 9)) + fl * arc, qy = (px * sa + py * ca) + fl2 * arc
          _p.copy(A).addScaledVector(_z, long * f).addScaledVector(_x, qx).addScaledVector(_y, qy)
          _n.set(0, 0, 0).addScaledVector(_x, nx).addScaledVector(_y, ny)
          m.p.push(_p.x, _p.y, _p.z); m.n.push(_n.x, _n.y, _n.z); m.u.push(u0 + (per + du) * ech, v0 + long * f * ech)
          const bas = o.aoBas !== undefined ? o.aoBas + (1 - o.aoBas) * Math.min(1, Math.max(0, _p.y / 0.5)) : 1
          m.c.push(te * chaud, te, ao * bas)
        }
      }
      for (let s = 0; s < seg; s++) { const q = base + s * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
      per += w
    }
    for (const [f, sg] of [[0, -1], [1, 1]] as const) {
      const base = m.p.length / 3
      for (const [px, py] of cont) {
        _p.copy(A).addScaledVector(_z, long * f).addScaledVector(_x, px).addScaledVector(_y, py)
        m.p.push(_p.x, _p.y, _p.z); m.n.push(_z.x * sg, _z.y * sg, _z.z * sg); m.u.push(u0 + px * ech, v0 + py * ech * 0.25); m.c.push(te * 0.8 * chaud, te * 0.8, ao)
      }
      for (let k = 1; k < 7; k++) if (sg > 0) m.i.push(base, base + k, base + k + 1); else m.i.push(base, base + k + 1, base + k)
    }
  }

  /** Même pièce, vieillie : rives ondulées comme au sortir de la scie de long, arêtes ébréchées, bouts fendus. Utilise le repère _x, _y, _z déjà posé. */
  private usee(A: Vector3, B: Vector3, long: number, l: number, h: number, o: OptPiece): void {
    const r = this.r, us = o.usure!, m = this.pour((A.x + B.x) / 2, (A.z + B.z) / 2), X = l / 2, Y = h / 2, fin = Math.min(X, Y), ax = _x.clone(), ay = _y.clone(), az = _z.clone()
    // contour à 16 points ; côté large subdivisé pour que la planche tuile un peu
    const c0: [number, number, number][] = [], q = fin * 0.30, L = X > Y ? 3 : 1, K = X > Y ? 1 : 3
    const cote = (x0: number, y0: number, x1: number, y1: number, n: number) => { for (let i = 0; i <= n; i++) c0.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, i === 0 || i === n ? 1 : 0]) }
    cote(-X + q, -Y, X - q, -Y, L); cote(X, -Y + q, X, Y - q, K); cote(X - q, Y, -X + q, Y, L); cote(-X, Y - q, -X, -Y + q, K)
    const N = c0.length, S = Math.max(3, Math.min(26, Math.round(long / 0.13))), ph = Array.from({ length: 12 }, () => r() * 6.283), te = (o.teinte ?? 1) * (0.80 + r() * 0.40), ao = o.ao ?? 1, chaud = 0.93 + r() * 0.14, u0 = r() * 7, v0 = r() * 7, ech = 1 / 1.35
    const fl = long * 0.004 * (r() - 0.5) * 2, fl2 = long * 0.005 * (r() - 0.5) * 2, tuile = (r() - 0.5) * fin * 0.35, bouts = [r() * 0.035, r() * 0.035]
    // éclats arrachés sur les arêtes
    const eclats = Array.from({ length: Math.round(long * us * 2.2) }, () => ({ f: r(), k: Math.floor(r() * N), l: 0.02 + r() * 0.06, p: fin * (0.25 + r() * 0.9) }))
    const P: Vector3[][] = []
    for (let s = 0; s <= S; s++) {
      const f = s / S, d = f * long, arc = 4 * f * (1 - f), rang: Vector3[] = [], rive = (k: number) => Math.min(0.014, l * 0.06) * us * (Math.sin(d * 2.3 + ph[k]) + 0.6 * Math.sin(d * 6.1 + ph[k + 1]) + 0.35 * Math.sin(d * 14 + ph[k + 2]))
      const h1 = rive(0), h2 = rive(3)
      for (let k = 0; k < N; k++) {
        let [x, y, ar] = c0[k]
        if (X > Y) { x += x > 0 ? h1 : h2; y += tuile * (x / X) ** 2 } else { y += y > 0 ? h1 : h2; x += tuile * (y / Y) ** 2 }
        if (ar) { const n = us * fin * 0.16 * (Math.sin(d * 21 + ph[6] + k * 1.7) + Math.sin(d * 47 + ph[7] + k * 2.9)) - q * 0.15; x -= Math.sign(x) * Math.abs(n) * 0.6; y -= Math.sign(y) * Math.abs(n) * 0.6 }
        for (const e of eclats) { const dk = Math.min(Math.abs(e.k - k), N - Math.abs(e.k - k)), g = Math.exp(-(((f - e.f) * long / e.l) ** 2)) * (dk === 0 ? 1 : dk === 1 ? 0.6 : 0); if (g > 0.02) { x -= Math.sign(x) * e.p * g * (X > Y ? 0.8 : 0.4); y -= Math.sign(y) * e.p * g * (X > Y ? 0.4 : 0.8) } }
        const bout = s === 0 ? bouts[0] * (0.5 + 0.5 * Math.sin(k * 1.9 + ph[8])) : s === S ? -bouts[1] * (0.5 + 0.5 * Math.sin(k * 2.3 + ph[9])) : 0
        rang.push(A.clone().addScaledVector(az, d + bout).addScaledVector(ax, x + fl * arc).addScaledVector(ay, y + fl2 * arc))
      }
      P.push(rang)
    }
    const du = new Vector3(), dv = new Vector3(), bas = (y: number) => (o.aoBas !== undefined ? o.aoBas + (1 - o.aoBas) * Math.min(1, Math.max(0, y / 0.5)) : 1)
    let per = 0
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N, w = Math.hypot(c0[k1][0] - c0[k][0], c0[k1][1] - c0[k][1]), base = m.p.length / 3
      for (let s = 0; s <= S; s++) {
        du.copy(P[s][k1]).sub(P[s][k]); dv.copy(P[Math.min(S, s + 1)][k]).sub(P[Math.max(0, s - 1)][k]); _n.copy(du).cross(dv).normalize()
        for (const [kk, e] of [[k, 0], [k1, w]] as const) { const p = P[s][kk]; m.p.push(p.x, p.y, p.z); m.n.push(_n.x, _n.y, _n.z); m.u.push(u0 + (per + e) * ech, v0 + (s / S) * long * ech); const cl = c0[k][2] && c0[k1][2] ? 1.12 : 1; m.c.push(te * chaud * cl, te * cl, ao * bas(p.y)) }
      }
      for (let s = 0; s < S; s++) { const z = base + s * 2; m.i.push(z, z + 1, z + 2, z + 1, z + 3, z + 2) }
      per += w
    }
    for (const [s, sg] of [[0, -1], [S, 1]] as const) {
      const base = m.p.length / 3
      for (let k = 0; k < N; k++) { const p = P[s][k]; m.p.push(p.x, p.y, p.z); m.n.push(az.x * sg, az.y * sg, az.z * sg); m.u.push(u0 + c0[k][0] * ech, v0 + c0[k][1] * ech * 0.25); m.c.push(te * 0.86 * chaud, te * 0.82, ao * bas(p.y)) }
      for (let k = 1; k < N - 1; k++) if (sg > 0) m.i.push(base, base + k, base + k + 1); else m.i.push(base, base + k + 1, base + k)
    }
  }

  /** Cordage de chanvre : tube à trois torons suivant une ligne brisée de points. */
  corde(pts: [number, number, number][], ra: number, teinte = 1.9): void {
    const N = 9, m = this.pour(pts[0][0], pts[0][2]), base = m.p.length / 3, u0 = this.r() * 5, v0 = this.r() * 5, T = new Vector3(), X = new Vector3(0, 1, 0), Y = new Vector3(), Q = pts.map((p) => new Vector3(...p)); let d = 0
    Q.forEach((p, i) => {
      T.copy(Q[Math.min(Q.length - 1, i + 1)]).sub(Q[Math.max(0, i - 1)]).normalize(); X.addScaledVector(T, -X.dot(T)); if (X.lengthSq() < 1e-6) X.set(T.y, T.z, T.x).addScaledVector(T, -T.x * T.y - T.y * T.z - T.z * T.x); X.normalize(); Y.copy(T).cross(X); if (i) d += p.distanceTo(Q[i - 1])
      for (let k = 0; k <= N; k++) { const an = (k / N) * Math.PI * 2, tor = Math.abs(Math.sin(1.5 * (an - d / (ra * 2.6)))), R = ra * (0.78 + 0.30 * tor), c = Math.cos(an), s = Math.sin(an); _n.copy(X).multiplyScalar(c).addScaledVector(Y, s); m.p.push(p.x + _n.x * R, p.y + _n.y * R, p.z + _n.z * R); m.n.push(_n.x, _n.y, _n.z); m.u.push(u0 + (k / N) * 0.05, v0 + d * 0.6); const t = teinte * (0.55 + 0.5 * tor); m.c.push(t * 1.06, t * 0.96, 0.6 + 0.4 * tor) }
    })
    for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < N; k++) { const q = base + i * (N + 1) + k, w = q + N + 1; m.i.push(q, q + 1, w, q + 1, w + 1, w) }
  }

  /** Ligature : plusieurs tours de corde autour d'une section rectangulaire (demi-largeurs a selon x, b selon z), axe vertical, avec un bout qui pend. */
  ligature(x: number, y: number, z: number, a: number, b: number, tours: number, ra = 0.0085): void {
    const r = this.r, p: [number, number, number][] = [], n = 14 * tours, e = r() * 6.283, h = ra * 1.75
    for (let i = 0; i <= n; i++) { const an = e + (i / 14) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), k = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.72; p.push([x + c * k * (a + ra), y + (i / 14 - tours / 2) * h + Math.sin(an * 2 + e) * 0.004, z + s * k * (b + ra)]) }
    const f = p[p.length - 1], l = 0.10 + r() * 0.16; for (let i = 1; i <= 5; i++) p.push([f[0] + Math.sign(f[0] - x) * 0.012 * i ** 0.5, f[1] - (l * i) / 5, f[2] + Math.sin(i * 0.9 + e) * 0.012]); this.corde(p, ra)
  }

  /** Tête de clou forgé, posée sur une face de normale (nx, 0, nz). */
  clou(x: number, y: number, z: number, nx: number, nz: number, ra = 0.011): void {
    const m = this.pour(x, z), base = m.p.length / 3, N = 6, tx = -nz, tz = nx, e = this.r() * 6
    m.p.push(x + nx * ra * 0.75, y, z + nz * ra * 0.75); m.n.push(nx, 0, nz); m.u.push(0, 0); m.c.push(0.16, 0.13, 1)
    for (let k = 0; k <= N; k++) { const a = e + (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); m.p.push(x + tx * c * ra + nx * 0.001, y + s * ra, z + tz * c * ra + nz * 0.001); m.n.push(nx * 0.6 + tx * c * 0.8, s * 0.8, nz * 0.6 + tz * c * 0.8); m.u.push(c * 0.01, s * 0.01); m.c.push(0.17, 0.12, 0.7) }
    for (let k = 0; k < N; k++) m.i.push(base, base + 1 + k, base + 2 + k)
  }

  /** Rondin : section irrégulière, légèrement conique. */
  rondin(a: [number, number, number], b: [number, number, number], r0: number, r1: number, o: OptPiece = {}): void {
    const A = new Vector3(...a), B = new Vector3(...b), r = this.r, N = r0 > 0.05 ? 10 : 7
    _z.copy(B).sub(A); const long = _z.length(); _z.divideScalar(long)
    _x.set(0, 1, 0).cross(_z); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.copy(_z).cross(_x)
    this.boite(A, B, r0 * 1.77, r0 * 1.77, r1 / r0)
    const m = this.pour((A.x + B.x) / 2, (A.z + B.z) / 2), base = m.p.length / 3, seg = Math.max(1, Math.min(6, Math.round(long / 0.8)))
    const te = (o.teinte ?? 1) * (0.8 + r() * 0.4), ao = o.ao ?? 1, u0 = r() * 5, v0 = r() * 5, bos = Array.from({ length: N }, () => 0.93 + r() * 0.14), f1 = (r() - 0.5) * long * 0.02, f2 = (r() - 0.5) * long * 0.02
    for (let s = 0; s <= seg; s++) {
      const f = s / seg, ra = r0 + (r1 - r0) * f, arc = 4 * f * (1 - f)
      for (let k = 0; k <= N; k++) {
        const an = (k / N) * Math.PI * 2, c = Math.cos(an), q = Math.sin(an), R = ra * bos[k % N]
        _p.copy(A).addScaledVector(_z, long * f).addScaledVector(_x, c * R + f1 * arc).addScaledVector(_y, q * R + f2 * arc)
        _n.set(0, 0, 0).addScaledVector(_x, c).addScaledVector(_y, q)
        const bas = o.aoBas !== undefined ? o.aoBas + (1 - o.aoBas) * Math.min(1, Math.max(0, _p.y / 0.5)) : 1
        m.p.push(_p.x, _p.y, _p.z); m.n.push(_n.x, _n.y, _n.z); m.u.push(u0 + (k / N) * Math.max(0.35, 2 * Math.PI * r0 / 1.35), v0 + (long * f) / 1.35); m.c.push(te * 1.02, te, ao * bas)
      }
    }
    for (let s = 0; s < seg; s++) for (let k = 0; k < N; k++) { const q = base + s * (N + 1) + k, w = q + N + 1; m.i.push(q, q + 1, w, q + 1, w + 1, w) }
    for (const [f, sg, R] of [[0, -1, r0], [1, 1, r1]] as const) {
      const bb = m.p.length / 3
      for (let k = 0; k < N; k++) {
        const an = (k / N) * Math.PI * 2
        _p.copy(A).addScaledVector(_z, long * f).addScaledVector(_x, Math.cos(an) * R * bos[k]).addScaledVector(_y, Math.sin(an) * R * bos[k])
        m.p.push(_p.x, _p.y, _p.z); m.n.push(_z.x * sg, _z.y * sg, _z.z * sg); m.u.push(u0 + Math.cos(an) * R, v0 + Math.sin(an) * R * 0.3); m.c.push(te * 0.9, te * 0.86, ao)
      }
      for (let k = 1; k < N - 1; k++) if (sg > 0) m.i.push(bb, bb + k, bb + k + 1); else m.i.push(bb, bb + k + 1, bb + k)
    }
  }

  /** Brin d'osier qui passe alternativement devant et derrière les piquets (pas d, origine o). */
  osier(x: number, za: number, zb: number, y: number, d: number, o: number, amp: number, ra: number, teinte: number, ao: number): void {
    const r = this.r, m = this.pour(x, (za + zb) / 2), n = Math.max(4, Math.round((zb - za) / (d / 2))), N = 4, base = m.p.length / 3, te = teinte * (0.85 + r() * 0.3), u0 = r() * 7, v0 = r() * 7, p1 = r() * 6
    _x.set(1, 0, 0); _y.set(0, 1, 0); this.boite(new Vector3(x, y, za), new Vector3(x, y, zb), ra * 1.8, ra * 1.8, 0.8)
    for (let s = 0; s <= n; s++) {
      const z = za + ((zb - za) * s) / n, cx = x + Math.cos(((z - o) / d) * Math.PI) * amp, cy = y + Math.sin(z * 2.1 + p1) * 0.008, R = ra * (1 - 0.35 * (s / n))
      for (let k = 0; k <= N; k++) { const an = (k / N) * Math.PI * 2, c = Math.cos(an), q = Math.sin(an); m.p.push(cx + c * R, cy + q * R, z); m.n.push(c, q, 0); m.u.push(u0 + (k / N) * 0.16, v0 + (z - za) * 0.7); m.c.push(te * 1.06, te * 0.94, ao * (0.78 + 0.22 * q)) }
    }
    for (let s = 0; s < n; s++) for (let k = 0; k < N; k++) { const q = base + s * (N + 1) + k, w = q + N + 1; m.i.push(q, q + 1, w, q + 1, w + 1, w) }
  }

  /** Lit de planches jointives entre deux rives : de (a) à (b), n planches réparties sur le vecteur (cote). */
  plancher(a: [number, number, number], b: [number, number, number], cote: [number, number, number], n: number, ep: number, o: OptPiece & { jour?: number; alea?: number } = {}): void {
    const l = Math.hypot(...cote) / n, c = new Vector3(...cote).divideScalar(n), A = new Vector3(...a), B = new Vector3(...b), dir = B.clone().sub(A).normalize()
    const nor = dir.clone().cross(c).normalize()
    // orientation de la planche : on cherche le roulis qui met sa largeur le long du vecteur « cote »
    const x = new Vector3(0, 1, 0).cross(dir); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = dir.clone().cross(x), cu = c.clone().normalize()
    const ro = Math.atan2(cu.dot(y), cu.dot(x)), al = o.alea ?? 0.03
    for (let k = 0; k < n; k++) {
      const e = this.r, d0 = (e() - 0.5) * al * 2, d1 = (e() - 0.5) * al * 2, s = (e() - 0.5) * ep * 0.35
      const p = A.clone().addScaledVector(c, k + 0.5).addScaledVector(dir, d0).addScaledVector(nor, s), q = B.clone().addScaledVector(c, k + 0.5).addScaledVector(dir, d1).addScaledVector(nor, s)
      this.piece(p, q, l * (1 - (o.jour ?? 0.035)), ep, { ...o, roulis: ro + (e() - 0.5) * 0.012 })
    }
  }

  silhouette(): BufferGeometry {
    const g = new BufferGeometry(), { p, i } = this.boites; g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(new BufferAttribute(new Uint32Array(i), 1)); g.computeBoundingSphere(); return g
  }

  geometries(): BufferGeometry[] {
    return [...this.morceaux.values()].map((m) => {
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(m.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(m.n), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(m.u), 2)); g.setAttribute('teinte', new BufferAttribute(new Float32Array(m.c), 3))
      g.setIndex(m.i); g.computeBoundingSphere(); g.computeBoundingBox()
      return g
    })
  }
}
