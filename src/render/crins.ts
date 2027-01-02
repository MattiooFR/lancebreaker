// Crinière, toupet et queue : des mèches guides simulées (poids, vent de la course, appui sur l'encolure), habillées de rubans de brins par la carte graphique.
import { BufferAttribute, BufferGeometry, Mesh, StorageBufferAttribute, Vector3, type SkinnedMesh } from 'three/webgpu'
import type { Cote } from '../sim/joute'
import { MONTURES } from '../sim/allure'
import { clamp, ID, qmul, rot, rx, rz, tirage, type Q, type V3 } from '../sim/math'
import type { Look } from './apparence'
import { T } from './matieres'
import type { Monture } from './monture'
import * as H from './harnais'
import { matiereCrin } from './pelage-crin'
import { fixes, type Racines } from './pelage-fixes'
import { cede } from '../cede'
/* eslint-disable @typescript-eslint/no-explicit-any */
/** partie de l'encolure couverte par la crinière d'acier : aucune mèche n'y est plantée */
/** sous la crinière d'acier, et entre elle et les oreilles : les crins y sont tressés sous les lames */
export const sousCrinet = (l: Look, z: number) => { const c = H.crinet(l); return !!c && z <= Math.max(c.z0, c.z1) + .015 }
const NP = 8, NS = 13
interface Guide { p: number[]; n: number[]; os: number[]; po: number[]; l: number; /** longueur relative de chaque segment */ s?: number[]; type: 0 | 1 | 2; z: number }
/** queue des chevaux : segments courts à l'attache pour épouser le tronçon, longs ensuite (moyenne 1) */
const SEG = [0, .30, .45, .80, 1.15, 1.35, 1.45, 1.50]
interface Ruban { a: number; b: number; m: number; lon: number; x: number; y: number; w: number; tw: number; bande: number; r: number; couche: number; onde: number }
export class Crins {
  maille!: Mesh; fixes: SkinnedMesh | null = null; g: Guide[] = []; private qQ: Q[] = [ID, ID, ID, ID]; private ang = [0, 0, 0, 0]; private av = [0, 0, 0, 0]; private lt = [0, 0, 0, 0]; private lv = [0, 0, 0, 0]; private qa = [0, 0, 0, 0]; private rep = [0, 0, 0, 0]; private bas = 0; private neuf = true; private rp: V3 = [0, 0, 0]; private rv: V3 = [0, 0, 0]
  private x!: Float32Array; private v!: Float32Array; private buf!: StorageBufferAttribute; private M!: Float32Array; private ech = T.uniform(1); private no!: number
  static async cree(mo: Monture, l: Look, g: BufferGeometry) { const c = new Crins(); await c.plante(mo, l, g); return c }
  /** coucher les mèches sur la peau est long : une douzaine à la fois */
  private async plante(mo: Monture, l: Look, g: BufferGeometry) {
    const e = mo.espece, D = MONTURES[e], os = Object.fromEntries(D.os.map(o => [o.nom, o])), r = tirage(11), ch = e === 'cheval' || e === 'poney', R = g.userData.racines as Racines, ordre = R.os.map(n => mo.noms.indexOf(n)), k = e === 'poney' ? .86 : 1, rub: Ruban[] = []; this.no = mo.noms.length; this.bas = mo.noms.indexOf('bassin'); for (let i = 0; i < 4; i++) { const o = os['queue' + (i + 1)]; this.rep[i] = Math.atan2(o.bout[2] - o.tete[2], o.tete[1] - o.bout[1]) }
    const G = this.g, lie = (q: number[]) => ({ os: [ordre[q[9]], ordre[q[10]], ordre[q[11]]], po: (() => { const w = [q[13], q[14], q[15]].map(v => v < .02 ? 0 : v), s = w[0] + w[1] + w[2]; return w.map(v => v / s) })() })
    if (ch) {
      // encolure : le guide part du sommet, passe à droite et suit la peau vers le bas
      const A = [...R.criniere].sort((a, b) => a[2] - b[2]), z1 = A[0][2], z0 = A[A.length - 1][2], N = 34, peau = this.peau(g, z1 - .10, z0 + .10, os.enc1.tete[1] - .25, -.05), deb = G.length
      for (let i = 0; i < N; i++) { if (i % 12 === 11) await cede(); const z = z1 + (z0 - z1) * i / (N - 1); let best = A[0], bd = 9; for (const q of A) { const d = Math.abs(q[2] - z) + Math.abs(q[0]) * .35 - q[1] * .10; if (d < bd) { bd = d; best = q } } const f = i / (N - 1), L = k * (.34 + .10 * Math.sin(Math.PI * Math.min(1, f * .9 + .12)) - .13 * Math.max(0, f - .78) / .22) * (.92 + .16 * r()); G.push({ ...this.drape([0, best[1] + .003, z], [.95, -.18, .16], [.06, -1, .13], L, peau, .010), ...lie(best), l: L / (NP - 1), type: 0, z }) }
      const pl = (z: number) => clamp((z - z1) / (z0 - z1) * (N - 1), 0, N - 1.001), n = 430
      for (let i = 0; i < n; i++) { const z = z1 + (z0 - z1) * r(), f = pl(z), a = deb + Math.floor(f); if (sousCrinet(l, z)) continue; const c = Math.pow(r(), .8), fin = r() < .22; rub.push({ a, b: a + 1, m: f % 1, lon: (.62 + .38 * Math.sqrt(r())) * (fin ? 1 : .97), x: (r() - .5) * .012, y: .001 + c * .020, w: fin ? .009 + .006 * r() : .017 + .013 * r(), tw: (r() - .5) * (.5 + c * .7), bande: fin ? 5 + Math.floor(r() * 3) : Math.floor(r() * 5), r: r(), couche: c, onde: .004 + .012 * r() }) }
      if (!l.chanfrein) { // toupet : entre les oreilles, couché sur le front
        await cede(); const te = os.tete.tete, haut = Math.max(...R.toupet.map(q => q[2])), B = R.toupet.filter(q => q[2] > haut - .05), front = this.peau(g, te[2] - .45 * k, te[2] + .12, te[1] - .30 * k, -.16), d0 = G.length, nt = 7; for (let i = 0; i < nt; i++) { const u = i / (nt - 1) * 2 - 1; let best = B[0], bd = 9; for (const q of B) { const d = Math.abs(q[0] - u * .032 * k) + (q[2] - te[2]) * .4; if (d < bd) { bd = d; best = q } } const L = k * (.27 - .05 * Math.abs(u)); G.push({ ...this.drape([u * .034 * k, best[1] + .003, best[2]], [u * .25, .05, -1], [u * .10 + .05, -1, -.35], L, front, .008), ...lie(best), l: L / (NP - 1), type: 1, z: 0 }) }
        for (let i = 0; i < 70; i++) { const f = r() * (nt - 1.001), a = d0 + Math.floor(f), c = r(), fin = r() < .3; rub.push({ a, b: a + 1, m: f % 1, lon: .6 + .4 * Math.sqrt(r()), x: (r() - .5) * .01, y: .001 + c * .014, w: fin ? .007 : .012 + .008 * r(), tw: (r() - .5) * .9, bande: fin ? 6 : Math.floor(r() * 5), r: r(), couche: c, onde: .003 + .008 * r() }) }
      }
    }
    { // queue : les crins partent tout autour du tronçon osseux et tombent
      const B = [...R.queue].sort((a, b) => b[1] - a[1]), d0 = G.length, nq = ch ? 26 : 14, bas = ch ? (e === 'poney' ? .20 : .34) : 0
      if (ch) { // les crins sortent du dos du tronçon, l'épousent, puis tombent en s'ouvrant : l'attache reste étroite et nette
        const q1 = os.queue1.tete, S = this.peau(g, q1[2] - .10, q1[2] + .20, q1[1] - .35, -.14)
        for (let i = 0; i < nq; i++) { if (i % 12 === 0) await cede(); const f = i / nq, q = B[Math.min(B.length - 1, Math.floor(f * .96 * B.length + r() * 2))], u = clamp(q[0] / (.030 * k), -1, 1) * .7 + (r() - .5) * .8, L = Math.max(.34, (q[1] - bas) * (.80 + .20 * r())), d = this.drape([q[0], q[1] + .002, q[2] + .002], [u * .9, -.55, .55], [u * .05, -1, .02], L, S, .008 + .010 * r(), SEG); for (let j = 1; j < NP; j++) { const t = j / (NP - 1), ev = .040 * k * Math.sin(Math.PI * Math.min(1, t * .85)); d.p[j * 3] += u * ev; d.p[j * 3 + 2] += (.35 + r() * .15 - Math.abs(u) * .3) * ev }
          G.push({ ...d, ...lie(q), l: L / (NP - 1), s: SEG, type: 2, z: q[1] }) }
      } else for (let i = 0; i < nq; i++) { const q = B[B.length - 1 - Math.floor(Math.pow(i / nq, 1.4) * .62 * B.length)], a = i * 2.4, L = .19 + .14 * r(), p: number[] = [], n: number[] = [], rx_ = Math.cos(a), rz_ = Math.sin(a) * .8 + .15
          for (let j = 0; j < NP; j++) { const t = j / (NP - 1), ev = .022 * Math.sin(Math.PI * Math.min(1, t * .85 + .15)); p.push((q[0] * (1 - t) + rx_ * ev), q[1] - L * t * .985, q[2] + rz_ * ev + .02 * t); const nn = Math.hypot(rx_, rz_); n.push(rx_ / nn, .05, rz_ / nn) }
          G.push({ p, n, ...lie(q), l: L / (NP - 1), type: 2, z: q[1] }) }
      const nr = ch ? 300 : 130; for (let i = 0; i < nr; i++) { const a = d0 + Math.floor(r() * nq), c = r(), fin = r() < .25; let b = d0 + Math.floor(r() * nq); if (Math.abs(G[a].z - G[b].z) > .22) b = a; rub.push({ a, b, m: r() * .5, lon: .58 + .42 * Math.sqrt(r()), x: (r() - .5) * .03, y: (c - .3) * .022, w: (fin ? .009 : .018 + .012 * r()) * (ch ? 1 : .7), tw: (r() - .5) * 1.4, bande: fin ? 5 + Math.floor(r() * 3) : Math.floor(r() * 5), r: r(), couche: c * .6 + .4, /* négatif : crin de queue, étroit et net à la racine */ onde: (ch ? -1 : 1) * (.006 + .016 * r()) }) }
    }
    // ordre mélangé : on peut n'en dessiner qu'une partie au loin sans trou
    for (let i = rub.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[rub[i], rub[j]] = [rub[j], rub[i]] }
    await cede(); const N = G.length, V = rub.length * NS * 3, a0 = new Float32Array(V * 3), a1 = new Float32Array(V * 4), a2 = new Float32Array(V * 4), a3 = new Float32Array(V * 4), ix: number[] = []; let o = 0; rub.forEach(u => { for (let s = 0; s < NS; s++) for (let c = 0; c < 3; c++) { a0.set([u.x, u.y, u.r * 6.283], o * 3); a1.set([u.a, u.b, u.m, u.lon], o * 4); a2.set([s / (NS - 1), c - 1, u.w * k, u.tw], o * 4); a3.set([u.bande, u.r, u.couche, u.onde], o * 4); if (s < NS - 1 && c < 2) ix.push(o, o + 1, o + 3, o + 3, o + 1, o + 4); o++ } })
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(a0, 3)); geo.setAttribute('c1', new BufferAttribute(a1, 4)); geo.setAttribute('c2', new BufferAttribute(a2, 4)); geo.setAttribute('c3', new BufferAttribute(a3, 4)); geo.setIndex(ix)
    this.x = new Float32Array(N * NP * 3); this.v = new Float32Array(N * NP * 3); this.M = new Float32Array(this.no * 12); this.buf = new StorageBufferAttribute(new Float32Array(N * NP * 3 * 4), 4)
    const { mix, float, vec3, sin, cos, cross, normalize, floor, max, min, int } = T, S = T.storage(this.buf, 'vec4', N * NP * 3).toReadOnly(), c1 = T.attribute('c1', 'vec4'), c2 = T.attribute('c2', 'vec4'), c3 = T.attribute('c3', 'vec4'), v0 = T.attribute('position', 'vec3'), vT = T.varyingProperty('vec3', 'vCrT'), vN = T.varyingProperty('vec3', 'vCrN'), vS = T.varyingProperty('vec3', 'vCrS')
    const at = (base: number, i: any, j: any) => S.element(int(base).add(int(i).mul(NP)).add(j)).xyz, lisse = (base: number, i: any, t: any) => { const x = t.mul(NP - 1).min(NP - 1.001).toVar(), j = int(floor(x)).toVar(), f = x.sub(floor(x)).toVar(), p0 = at(base, i, max(j.sub(1), 0)).toVar(), p1 = at(base, i, j).toVar(), p2 = at(base, i, j.add(1)).toVar(), p3 = at(base, i, min(j.add(2), NP - 1)).toVar(), A = p1.mul(2), B = p2.sub(p0), C = p0.mul(2).sub(p1.mul(5)).add(p2.mul(4)).sub(p3), E = p1.mul(3).sub(p0).sub(p2.mul(3)).add(p3); return { p: A.add(B.mul(f)).add(C.mul(f).mul(f)).add(E.mul(f).mul(f).mul(f)).mul(.5).toVar(), d: B.add(C.mul(f).mul(2)).add(E.mul(f).mul(f).mul(3)).toVar() } }
    const place = (avant: boolean) => { const t = c2.x.mul(c1.w).toVar(), b = avant ? N * NP : 0, A = lisse(b, c1.x, t), B = lisse(b, c1.y, t), d = normalize(mix(A.d, B.d, c1.z)).toVar(), j = int(floor(t.mul(NP - 1).add(.5))), E0 = mix(at(N * NP * 2, c1.x, j), at(N * NP * 2, c1.y, j), c1.z), Sd = normalize(cross(d, E0)).toVar(), E = cross(Sd, d).toVar(), k = this.ech, on = sin(t.mul(9).add(v0.z)).mul(.7).add(sin(t.mul(21).add(v0.z.mul(3))).mul(.3)).mul(c3.w).mul(t), tw = c2.w.mul(t.mul(.7).add(.3)), cs = cos(tw), sn = sin(tw), cote = Sd.mul(cs).add(E.mul(sn)), nn = E.mul(cs).sub(Sd.mul(sn)), fin = mix(1, T.smoothstep(-.01, .17, t).mul(.86).add(.14), T.step(c3.w, 0)), w = c2.z.mul(mix(1, .72, c2.x)).mul(fin), p = mix(A.p, B.p, c1.z).add(Sd.mul(v0.x.mul(fin).add(on)).add(E.mul(v0.y.mul(mix(.35, 1.25, sin(t.mul(3.0)))).add(cos(t.mul(7).add(v0.z)).mul(c3.w).mul(.35).mul(t)))).add(cote.mul(c2.y.mul(w))).mul(k)); return { p, d, cote, n: nn.add(cote.mul(c2.y.mul(.55))) } }
    const vue = (v: any) => T.cameraViewMatrix.mul(T.vec4(v, 0)).xyz; void float; void vec3
    const mat = matiereCrin(R.planche, l.crins, { bande: c3.x.toVarying('vCrB'), u: c2.y.mul(.5).add(.5).toVarying('vCrU'), v: c2.x.toVarying('vCrV'), alea: c3.y.toVarying('vCrR'), couche: c3.z.toVarying('vCrC'), sens: vue(normalize(vT)), racine: mix(.07, .035, T.step(c3.w, 0)).toVarying('vCrO'), cote: vue(normalize(vS)), nor: vue(normalize(vN)) })
    mat.positionNode = T.Fn(() => { const a = place(false); vT.assign(a.d); vN.assign(a.n); vS.assign(a.cote); T.positionPrevious.assign(place(true).p); return a.p })()
    const M = this.maille = new Mesh(geo, mat); M.frustumCulled = false; M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false
    const tot = ix.length, w = new Vector3(), par = (NS - 1) * 12; M.onBeforeRender = (_r, _s, cam) => { if (!(cam as any).isPerspectiveCamera) return; cam.getWorldPosition(w); const d = Math.hypot(w.x - this.x[0], w.y - this.x[1], w.z - this.x[2]), f = d < 6 ? 1 : d < 14 ? .7 : d < 30 ? .45 : .3; geo.setDrawRange(0, Math.floor(tot * f / par) * par) }
    this.fixes = fixes(mo, l, R); if (this.fixes) mo.groupe.add(this.fixes)
  }
  /** sommets de la peau dans une boîte, pour coucher les mèches dessus */
  private peau(g: BufferGeometry, z0: number, z1: number, y0: number, x0: number) { const P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array, o: number[] = []; for (let i = 0; i < P.length; i += 3) if (P[i + 2] > z0 && P[i + 2] < z1 && P[i + 1] > y0 && P[i] > x0) o.push(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]); return new Float32Array(o) }
  private drape(p0: V3, d0: V3, d1: V3, L: number, S: Float32Array, ep: number, sg?: number[]) {
    const p: number[] = [...p0], n: number[] = [], M = 4, d1s = L / (NP - 1) / M; let [x, y, z] = p0, nx = 0, ny = 1, nz = 0
    const pres = () => { let b = 9, k = 0; for (let i = 0; i < S.length; i += 6) { const a = S[i] - x, c = S[i + 1] - y, e = S[i + 2] - z, d = a * a + c * c + e * e; if (d < b) { b = d; k = i } } nx += (S[k + 3] - nx) * .5; ny += (S[k + 4] - ny) * .5; nz += (S[k + 5] - nz) * .5; const q = Math.hypot(nx, ny, nz) || 1; nx /= q; ny /= q; nz /= q; return (x - S[k]) * nx + (y - S[k + 1]) * ny + (z - S[k + 2]) * nz }
    pres(); n.push(nx, ny, nz)
    for (let j = 1; j < NP; j++) { for (let m = 0; m < M; m++) { const t = clamp(((j - 1) * M + m) / (M * 1.6), 0, 1); let a = d0[0] + (d1[0] - d0[0]) * t, b = d0[1] + (d1[1] - d0[1]) * t, c = d0[2] + (d1[2] - d0[2]) * t; const h = pres(), s = a * nx + b * ny + c * nz; if (s < 0 && h < ep * 1.5) { a -= nx * s; b -= ny * s; c -= nz * s } const q = Math.hypot(a, b, c) || 1; const ds = d1s * (sg ? sg[j] : 1); x += a / q * ds; y += b / q * ds; z += c / q * ds; const e = pres(), v = ep * Math.min(1, .35 + ((j - 1) * M + m) / 6); if (e < v) { x += nx * (v - e); y += ny * (v - e); z += nz * (v - e) } } p.push(x, y, z); n.push(nx, ny, nz) }
    return { p, n }
  }
  queue(i: number): Q { return this.qQ[i] }
  /** queue des bovins : une corde lourde. Sa base se relève un peu au galop, le reste retombe de son poids et suit les coups de reins avec retard.
   *  qa = angle de chaque vertèbre avec la verticale du monde, vers l'arrière ; la croupe qui se cabre n'emporte donc pas la queue. */
  private lourde(mo: Monture, c: Cote, dt: number) {
    const b = rot(mo.q[this.bas], [0, 0, 1]), p = Math.asin(clamp(b[1], -1, 1)), v = Math.min(c.vit, 10) / 10, A = this.qa, W = this.av, F = this.rep, pas = 3, h = dt / pas; if (this.neuf) for (let i = 0; i < 4; i++) A[i] = F[i] + p
    // le poids varie avec la foulée : la queue flotte quand la bête est en l'air, retombe à l'appui
    const g = 38 * (1 + .40 * v * Math.sin(c.phase * 6.283)), K = [0, 24, 15, 10]
    for (let n = 0; n < pas; n++) for (let i = 0; i < 4; i++) { const a = i ? K[i] * (A[i - 1] + F[i] - F[i - 1] - A[i]) - g * Math.sin(A[i] - .06 - .13 * v) : 170 * (F[0] + p * .8 + .24 * v - A[0]); W[i] += (a - W[i] * (i ? 4.2 : 16)) * h; A[i] = clamp(A[i] + W[i] * h, -.25, .75) }
    let av = 0; for (let i = 0; i < 4; i++) { const S = F[i] + p - A[i], bl = Math.sin(mo.t * (1.6 + i * .2) - i * .7) * .10 * (c.vit < 1 ? 1.6 : .8); this.lv[i] += ((bl - this.lt[i]) * 30 - this.lv[i] * 5) * dt; this.lt[i] += this.lv[i] * dt; this.qQ[i] = qmul(rx(S - av), rz(this.lt[i])); av = S }
  }
  maj(mo: Monture, c: Cote, dt: number) {
    dt = clamp(dt, 1e-4, .033); const t = mo.t
    // queue osseuse : portée par la vitesse, fouettée par le rythme
    if (mo.espece === 'vache' || mo.espece === 'taureau') this.lourde(mo, c, dt)
    else for (let i = 0; i < 4; i++) { const but = -(.05 + .034 * Math.min(c.vit, 10) * (i === 0 ? 1 : .22)) + Math.sin(c.phase * 6.283 - i * .8) * .09 * Math.min(1, c.vit / 5), bl = Math.sin(t * (1.6 + i * .2) - i * .7) * .10 * (c.vit < 1 ? 1.6 : .8); this.av[i] += ((but - this.ang[i]) * 60 - this.av[i] * 9) * dt; this.ang[i] += this.av[i] * dt; this.lv[i] += ((bl - this.lt[i]) * 30 - this.lv[i] * 5) * dt; this.lt[i] += this.lv[i] * dt; this.qQ[i] = qmul(rx(this.ang[i]), rz(this.lt[i])) }
    // repos vers monde, pour chaque os
    const s = mo.s, M = this.M; this.ech.value = s; for (let i = 0; i < this.no; i++) { const [w, x, y, z] = mo.q[i], h = mo.tetes[i], p = mo.p[i], o = i * 12; M[o] = (1 - 2 * (y * y + z * z)) * s; M[o + 1] = 2 * (x * y - w * z) * s; M[o + 2] = 2 * (x * z + w * y) * s; M[o + 4] = 2 * (x * y + w * z) * s; M[o + 5] = (1 - 2 * (x * x + z * z)) * s; M[o + 6] = 2 * (y * z - w * x) * s; M[o + 8] = 2 * (x * z - w * y) * s; M[o + 9] = 2 * (y * z + w * x) * s; M[o + 10] = (1 - 2 * (x * x + y * y)) * s; for (let a = 0; a < 3; a++) M[o + a * 4 + 3] = p[a] - M[o + a * 4] * h[0] - M[o + a * 4 + 1] * h[1] - M[o + a * 4 + 2] * h[2] }
    const G = this.g, N = G.length, X = this.x, V = this.v, B = this.buf.array as Float32Array, pas = 2, h = dt / pas, ecart = N * NP * 4, m = new Float32Array(12)
    // vitesse réelle de la bête, mesurée : au ralenti ou figée, les mèches suivent l'image et non le compteur
    const cr = mo.p[0]; if (this.neuf) { this.rp = [...cr]; this.rv = [-Math.sin(c.cap) * c.vit, 0, -Math.cos(c.cap) * c.vit] } const fige = !this.neuf && c.vit > 1 && cr[2] === this.rp[2] && cr[1] === this.rp[1], sa = Math.hypot(cr[0] - this.rp[0], cr[1] - this.rp[1], cr[2] - this.rp[2]) > .8; if (sa) this.neuf = true; else for (let a = 0; a < 3; a++) { this.rv[a] += (clamp((cr[a] - this.rp[a]) / dt, -14, 14) - this.rv[a]) * .5; this.rp[a] = cr[a] } const [wx, wy, vz] = this.rv, vm = 3.5, R3 = new Float32Array(NP * 3)
    if (this.neuf) this.neuf = false, B.fill(0), X.fill(NaN); B.copyWithin(ecart, 0, ecart); if (fige) { this.buf.needsUpdate = true; return } // image arrêtée : les mèches gardent leur pose
    for (let g = 0; g < N; g++) {
      const q = G[g], L = q.l * s; m.fill(0); for (let b = 0; b < 3; b++) { const w = q.po[b], o = q.os[b] * 12; if (w) for (let a = 0; a < 12; a++) m[a] += M[o + a] * w }
      for (let j = 0; j < NP; j++) { const a = j * 3; for (let b = 0; b < 3; b++) R3[a + b] = m[b * 4] * q.p[a] + m[b * 4 + 1] * q.p[a + 1] + m[b * 4 + 2] * q.p[a + 2] + m[b * 4 + 3] }
      const is = 1 / s, o0 = g * NP * 3, prem = X[o0] !== X[o0], bv = q.type === 2 && (mo.espece === 'vache' || mo.espece === 'taureau'), /* touffe courte et lourde : elle prolonge la queue */ tr = bv ? .45 : q.type === 2 ? 1.25 : q.type ? .6 : .62, ph = g * 1.7
      for (let it = 0; it < pas; it++) for (let j = 0; j < NP; j++) {
        const a = j * 3, o = o0 + a, tx = R3[a], ty = R3[a + 1], tz = R3[a + 2]
        if (prem && !it) { X[o] = tx; X[o + 1] = ty; X[o + 2] = tz; V[o] = wx; V[o + 1] = wy; V[o + 2] = vz; continue }
        if (!j) { const f = (it + 1) / pas; X[o] += (tx - X[o]) * (f === 1 ? 1 : .5); X[o + 1] += (ty - X[o + 1]) * (f === 1 ? 1 : .5); X[o + 2] += (tz - X[o + 2]) * (f === 1 ? 1 : .5); continue }
        const nx = (m[0] * q.n[a] + m[1] * q.n[a + 1] + m[2] * q.n[a + 2]) * is, ny = (m[4] * q.n[a] + m[5] * q.n[a + 1] + m[6] * q.n[a + 2]) * is, nz = (m[8] * q.n[a] + m[9] * q.n[a + 1] + m[10] * q.n[a + 2]) * is, u = j / (NP - 1), ks = (q.type === 2 ? 260 : 420) * Math.pow(1 - u, 3) + (bv ? 55 : q.type === 2 ? (j === 1 ? 900 : j === 2 ? 420 : j === 3 ? 60 : 1.5) : 14), am = 3.2 + 6 * (1 - u), ox = X[o], oy = X[o + 1], oz = X[o + 2], bri = Math.sin(t * 5.1 + ph + j * .6) * (.5 + c.vit * .22)
        // vitesses relatives à la bête : air, ressort de forme, poids ; le pli se redresse, la longueur est rendue sans créer d'élan
        let fx = 0, fy = 0, fz = 0; if (j > 1) { const d = o - 6, p = o - 3, kb = bv ? 90 : q.type === 2 ? 45 : 60; fx = (2 * X[p] - X[d] + tx - 2 * R3[a - 3] + R3[a - 6] - ox) * kb; fy = (2 * X[p + 1] - X[d + 1] + ty - 2 * R3[a - 2] + R3[a - 5] - oy) * kb; fz = (2 * X[p + 2] - X[d + 2] + tz - 2 * R3[a - 1] + R3[a - 4] - oz) * kb }
        let vx = V[o] - wx, vy = V[o + 1] - wy, vZ = V[o + 2] - vz; const fr = Math.exp(-am * h); vx = (vx + ((tx - ox) * ks - (vx + wx) * tr + bri + fx) * h) * fr; vy = (vy * (1 - Math.min(.5, 5 * h)) + ((ty - oy) * ks - 9.8 - (vy + wy) * tr * .6 + bri * .5 + fy) * h) * fr; vZ = (vZ + ((tz - oz) * ks - (vZ + vz) * tr + fz) * h) * fr
        let x = ox + (vx + wx) * h, y = oy + (vy + wy) * h, z = oz + (vZ + vz) * h; const p = o - 3; if (bv || q.type === 1) { const e = 1 - Math.exp(-h * (bv ? 46 : 26) * (1.28 - u)); x += (tx - x) * e; y += (ty - y) * e; z += (tz - z) * e } // la touffe de queue et le toupet suivent l'os, avec un léger retard à la pointe
        const px0 = x, py0 = y, pz0 = z
        for (let r = 0; r < 2; r++) { const dx = x - X[p], dy = y - X[p + 1], dz = z - X[p + 2], f = L * (q.s ? q.s[j] : 1) / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1); x = X[p] + dx * f; y = X[p + 1] + dy * f; z = X[p + 2] + dz * f; if (q.type < 2) { const e = (x - tx) * nx + (y - ty) * ny + (z - tz) * nz; if (e < 0) { x -= nx * e; y -= ny * e; z -= nz * e } else { const mx = (q.type ? .006 + .016 * u : .02 + .07 * u) * s; if (e > mx) { x -= nx * (e - mx); y -= ny * (e - mx); z -= nz * (e - mx) } } } }
        const lim = X[o0 + 1] + .03 * s; if (q.type < 2 && y > lim) y = lim
        if (j > 1) { const k = .85 / h; V[p] -= (x - px0) * k; V[p + 1] -= (y - py0) * k; V[p + 2] -= (z - pz0) * k; V[p] = wx + clamp(V[p] - wx, -vm, vm); V[p + 1] = wy + clamp(V[p + 1] - wy, -vm, vm); V[p + 2] = vz + clamp(V[p + 2] - vz, -vm, vm) }
        V[o] = wx + clamp((x - ox) / h - wx, -vm, vm); V[o + 1] = wy + clamp((y - oy) / h - wy, -vm, vm); V[o + 2] = vz + clamp((z - oz) / h - vz, -vm, vm); X[o] = x; X[o + 1] = y; X[o + 2] = z
        if (it === pas - 1) { const b = ecart * 2 + (g * NP + j) * 4; B[b] = nx; B[b + 1] = ny; B[b + 2] = nz; if (j === 1) { B[b - 4] = nx; B[b - 3] = ny; B[b - 2] = nz } }
      }
      for (let j = 0; j < NP; j++) { const b = (g * NP + j) * 4, o = o0 + j * 3; B[b] = X[o]; B[b + 1] = X[o + 1]; B[b + 2] = X[o + 2]; if (prem) { B[ecart + b] = B[b]; B[ecart + b + 1] = B[b + 1]; B[ecart + b + 2] = B[b + 2]; const q3 = j * 3; for (let a = 0; a < 3; a++) B[ecart * 2 + b + a] = (m[a * 4] * q.n[q3] + m[a * 4 + 1] * q.n[q3 + 1] + m[a * 4 + 2] * q.n[q3 + 2]) * is } }
    }
    this.buf.needsUpdate = true
  }
}
