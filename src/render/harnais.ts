// Harnachement : bride, mors, rênes, chanfrein, crinière d'acier, selle de joute, étriers, breloques.
// Toute la sellerie d'une monture tient en trois objets (cuir, métal, laine) portés par le squelette de la bête, prolongé de quelques os pour ce qui pend.
import { Bone, type BufferGeometry, Group, Matrix4, Skeleton, SkinnedMesh } from 'three/webgpu'
import type { Cote } from '../sim/joute'
import { MONTURES } from '../sim/allure'
import { jambe } from '../sim/flancs'
import { clamp, sub, type Q, type V3 } from '../sim/math'
import { IO, TETE } from '../sim/pose'
import type { Look } from './apparence'
import { U } from './arene/etat'
import { Brin, cadre } from './harnais-brins'
import { boucle, Carte, droit, lie, Piece, ruban, type Noeud, type Poids } from './harnais-forme'
import { COUSU, CUIR, METAL, matieres, type Matieres } from './harnais-matiere'
import { breloque, CACHE, creuxDe, HE, selle, type Etrier } from './harnais-selle'
import { T } from './matieres'
import { bride, chanfrein, CRINET, crinet as lames, type Atelier } from './harnais-tete'
import type { Monture } from './monture'
import { cede } from '../cede'
/** partie de l'encolure couverte par la crinière d'acier (z au repos), ou null */
export const crinet = (l: Look): { z0: number; z1: number } | null => { const c = l.chanfrein ? CRINET[l.espece] : undefined; return c ? { z0: c[0], z1: c[1] } : null }
/** endroit de la monture (au repos, en mètres) entièrement caché sous le cuir de la selle : la peau, le poil et la housse y sont inutiles et gêneraient la jambe */
export const sousSelle = (l: Look, y: number, z: number) => { const c = creuxDe(l), u = (z - c.z) / c.rz, v = (y - c.y) / c.ry; return u * u + v * v < CACHE }
/** le même test pour un nuanceur ; p = position de repos. Vaut 1 sous la selle, 0 ailleurs */
export const masqueSelle = (l: Look, p: any = T.attribute('repos', 'vec3')) => { const c = creuxDe(l), u = p.z.sub(c.z).div(c.rz), v = p.y.sub(c.y).div(c.ry); return T.step(u.mul(u).add(v.mul(v)), CACHE).mul(T.step(.10, T.abs(p.x))) }
const NR = 9, N = NR * 2 - 1
interface Pend { b: number; p: V3; n: V3; k: Poids; l: number }
interface Ouvrage { cuir: BufferGeometry; metal: BufferGeometry; etoffe: BufferGeometry; sup: V3[]; pend: Pend[]; mors: [V3, V3]; etriers: [Etrier, Etrier]; rene: number; lr: number; tronc: Carte; cou: Carte; seuils: number[]; faces: number }
const faits = new Map<string, Ouvrage>()
/** toute la géométrie d'un harnais, gardée tant que le choix ne change pas */
async function ouvrage(mo: Monture, l: Look, g: BufferGeometry): Promise<Ouvrage> {
  const cle = [l.espece, l.taille, l.capar, l.chanfrein, l.armure, l.corne, l.meuble === 'aucun', g.uuid].join(), v = faits.get(cle); if (v) { faits.delete(cle); faits.set(cle, v); return v }
  const D = MONTURES[l.espece], n0 = mo.sk.os.length, sup: V3[] = [], pend: Pend[] = [], cuir = new Piece(), metal = new Piece(), etoffe = new Piece(), k = 1 / l.taille
  const A: Atelier = { e: l.espece, l, g, k, cuir, metal, etoffe, os: n => mo.sk.idx[n], neuf: p => { sup.push(p); return n0 + sup.length - 1 }, breloque: (p, n, w, t) => { const b = n0 + sup.length; sup.push(p); pend.push({ b, p, n, k: w, l: .062 * t }); breloque(A, p, n, t, b) } }
  const mors = bride(A); if (l.chanfrein) { chanfrein(A); lames(A) } await cede(); const { etriers, tronc } = selle(A); await cede()
  // rênes : une seule lanière plate, du mors droit au mors gauche en passant par la main
  const S = D.siege, main: V3 = [-.10 * k, S[1] + .24 * k, S[2] - .345 * k], lr = Math.hypot(...sub(main, mors[0])) * 1.075, l0 = lr / (NR - 1), rene = n0 + sup.length; for (let i = 0; i < N; i++) sup.push([0, 1.5, -i * l0])
  const tour = (b: number, q: number): Noeud[] => [[-.060, -.0044, -1], [-.030, -.0046, -1], [-.004, -.0050, -1], [.0035, -.0022, -.3], [.0040, .0010, .5]].map(([z, y, n]) => ({ p: [0, 1.5 + y, b === rene ? z : -(N - 1) * l0 - z * q] as V3, n: [0, n, b === rene ? Math.sign(z) * (1 - Math.abs(n)) : -Math.sign(z) * (1 - Math.abs(n))] as V3, k: lie(b) })), R: Noeud[] = [], m = (N - 1) * 6; for (let i = 0; i <= m; i++) { const f = i / 6, j = Math.min(N - 2, Math.floor(f)), t = f - j; R.push({ p: [0, 1.5, -f * l0], n: [0, 1, 0], k: { i: [rene + j, rene + j + 1, 0, 0], w: [1 - t, t, 0, 0] } }) } ruban(cuir, R, { l: .0195, e: .0034, g: CUIR.bride + COUSU, dos: true, bombe: .0004 }); for (const i of [2, m - 2]) boucle(metal, cuir, R[i].p, [0, 0, i > 2 ? 1 : -1], [0, 1, 0], .0195, METAL.laiton, CUIR.bride, R[i].k, .0034)
  // encolure et garrot, pour que les rênes glissent dessus sans les traverser
  for (const b of [rene, rene + N - 1]) ruban(cuir, tour(b, 1), { l: .0195, e: .0030, g: CUIR.bride + COUSU, dos: true, bombe: .0002 })
  const os = Object.fromEntries(D.os.map(o => [o.nom, o])), a = os.enc1.tete, b = os.tete.tete, dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dy, dz), noms: string[] = g.userData.os, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ok = noms.map(n => /^(enc|garrot|omoplate|dos)/.test(n)), cou = new Carte(g, droit(a[1], a[2], dy, dz), -.34, L + .02, 44, 56, i => { let s = 0; for (let q = 0; q < 4; q++) if (ok[J.getComponent(i, q)]) s += W.getComponent(i, q); return s > .6 }, 1)
  const o: Ouvrage = { cuir: cuir.geometrie(), metal: metal.geometrie(), etoffe: etoffe.geometrie(), sup, pend, mors, etriers, rene, lr, tronc, cou, seuils: ['enc1', 'enc2', 'enc3'].map(n => ((os[n].tete[1] - a[1]) * dy + (os[n].tete[2] - a[2]) * dz) / L), faces: cuir.faces + metal.faces + etoffe.faces }
  faits.set(cle, o); if (faits.size > 10) { const [c, x] = faits.entries().next().value!; faits.delete(c); void x } return o
}
const OSCOU = ['garrot', 'enc1', 'enc2', 'enc3']
export class Harnais {
  groupe = new Group(); chanfrein: SkinnedMesh | null = null; selle!: Group; faces = 0; private o!: Ouvrage; private m!: Matieres; private os: Bone[] = []; private rene = new Brin(N, .1, () => 1, 2.2, .10); private etr = [0, 1].map(() => new Brin(4, .1, i => i === 3 ? .15 : 1, .9, .05)); private pend!: Float64Array; private neufs = 0; private tt = 0; private avx = 0; private avy = 0; private avz = 0; private passe = false; private ip = [IO.piedD, IO.piedG]
  private iDos = 0; private iTete = 0; private iCou: number[] = []; private rc = new Float64Array(4 * 12); private rd = new Float64Array(12); private dx = 0; private dy = 0; private dz = 0; private s = 1; private marge = .012; private margeT = .02; private prise = new Float64Array(3); private sel = [0, 0, 0]; /** place des chevilles dans les étriers (repos), et pieds chaussés ou non */ private pose: V3[] = []; private dans = [true, true]; private tenue = false; private loc: Float64Array[] = []
  static async cree(m: Monture, l: Look, g: BufferGeometry) {
    const h = new Harnais(); h.m = await matieres(l); const o = h.o = await ouvrage(m, l, g); h.faces = o.faces; const sup = o.sup.map(() => { const b = new Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b }), sk = new Skeleton([...m.sk.os, ...sup], [...m.sk.sk.boneInverses, ...o.sup.map(p => new Matrix4().makeTranslation(-p[0], -p[1], -p[2]))]); h.os = sk.bones
    for (const [ge, ma] of [[o.cuir, h.m.cuir], [o.metal, h.m.metal], [o.etoffe, h.m.etoffe]] as const) { const e = new SkinnedMesh(ge, ma); e.bind(sk, new Matrix4()); e.frustumCulled = false; e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; h.groupe.add(e); if (ge === o.metal) h.chanfrein = e } h.selle = h.groupe
    h.pend = new Float64Array(o.pend.length * 12); h.iDos = m.noms.indexOf('dos'); h.iTete = m.noms.indexOf('tete'); h.iCou = OSCOU.map(n => m.noms.indexOf(n)); h.marge = l.capar === 'complet' ? .072 : .016; h.margeT = l.capar === 'complet' ? .070 : .02
    const jb = jambe(l.espece, l.taille).cheville, S0 = MONTURES[l.espece].siege; h.pose = [1, -1].map(q => [q * jb[0] / l.taille, S0[1] + jb[1] / l.taille, S0[2] + jb[2] / l.taille] as V3)
    // point d'attache des breloques dans chacun de leurs os
    h.loc = o.pend.map(p => { const a = new Float64Array(16); for (let i = 0; i < 4; i++) { const b = m.sk.sk.boneInverses[p.k.i[i]].elements; a[i * 4] = p.p[0] + b[12]; a[i * 4 + 1] = p.p[1] + b[13]; a[i * 4 + 2] = p.p[2] + b[14]; a[i * 4 + 3] = p.k.w[i] } return a }); return h
  }
  libere() { this.m.libere() }
  /** repère d'un os rangé pour les chocs : rotation, tête au repos, place au monde */
  private range(mo: Monture, i: number, t: Float64Array, o: number) { const [w, x, y, z] = mo.q[i], p = mo.p[i], h = mo.tetes[i]; t[o] = 1 - 2 * (y * y + z * z); t[o + 1] = 2 * (x * y + w * z); t[o + 2] = 2 * (x * z - w * y); t[o + 3] = 2 * (x * y - w * z); t[o + 4] = 1 - 2 * (x * x + z * z); t[o + 5] = 2 * (y * z + w * x); t[o + 6] = 2 * (x * z + w * y); t[o + 7] = 2 * (y * z - w * x); t[o + 8] = 1 - 2 * (x * x + y * y); t[o + 9] = p[0] - this.s * (t[o] * h[0] + t[o + 3] * h[1] + t[o + 6] * h[2]); t[o + 10] = p[1] - this.s * (t[o + 1] * h[0] + t[o + 4] * h[1] + t[o + 7] * h[2]); t[o + 11] = p[2] - this.s * (t[o + 2] * h[0] + t[o + 5] * h[1] + t[o + 8] * h[2]) }
  /** écarte un point de la peau relevée par une carte, dans le repère d'un os */
  private ecarte(x: Float64Array, o: number, g: number, t: Float64Array, k: number, c: Carte, re: { y0: number; z0: number; uy: number; uz: number }, marge: number, amin: number, amax: number): boolean {
    const s = this.s, X = x[o] + this.dx * g - t[k + 9], Y = x[o + 1] + this.dy * g - t[k + 10], Z = x[o + 2] + this.dz * g - t[k + 11], rx = (X * t[k] + Y * t[k + 1] + Z * t[k + 2]) / s, ry = (X * t[k + 3] + Y * t[k + 4] + Z * t[k + 5]) / s - re.y0, rz = (X * t[k + 6] + Y * t[k + 7] + Z * t[k + 8]) / s - re.z0, a = ry * re.uy + rz * re.uz; if (a < amin || a > amax) return false
    const v = -ry * re.uz + rz * re.uy, r = Math.sqrt(rx * rx + v * v); if (r > .8) return true; const R = c.vite(a, Math.atan2(rx, v)) + marge; if (r >= R || r < 1e-4) return true; const e = (R - r) / r * s, ex = rx * e, ev = v * e, ey = -ev * re.uz, ez = ev * re.uy; x[o] += t[k] * ex + t[k + 3] * ey + t[k + 6] * ez; x[o + 1] += t[k + 1] * ex + t[k + 4] * ey + t[k + 7] * ez; x[o + 2] += t[k + 2] * ex + t[k + 5] * ey + t[k + 8] * ez; return true
  }
  private reC = { y0: 0, z0: 0, uy: 0, uz: 0 }; private reT = { y0: 0, z0: 0, uy: 0, uz: -1 }
  private chocRene = (x: Float64Array, o: number, f: number, i: number) => {
    const g = 1 - f; if (!this.tenue && i === NR - 1) { const a = x[o] - this.sel[0] + this.dx * g, b = x[o + 1] - this.sel[1] + this.dy * g, c = x[o + 2] - this.sel[2] + this.dz * g, l = Math.sqrt(a * a + b * b + c * c); if (l > .22) { const e = (l - .22) / l; x[o] -= a * e; x[o + 1] -= b * e; x[o + 2] -= c * e /* la boucle des rênes reste accrochée au garrot */ } }
    // os de l'encolure le plus proche, d'après l'avancée dans le repère du suivant
    const q = this.o.seuils, t = this.rc; for (let j = 3; j >= 0; j--) if (this.ecarte(x, o, g, t, j * 12, this.o.cou, this.reC, this.marge, j ? q[j - 1] : -.34, j < 3 ? q[j] + .03 : 9)) break
    this.ecarte(x, o, g, this.rd, 0, this.o.tronc, this.reT, this.margeT, -.8, this.o.tronc.a1 - .04)
  }
  private chocEtrier = (x: Float64Array, o: number, f: number) => { this.ecarte(x, o, 1 - f, this.rd, 0, this.o.tronc, this.reT, .035, -.9, .7) }
  /** main = main gauche du cavalier (monde), pieds = ses chevilles droite et gauche. Hors de selle, les rênes glissent de la main et les étriers pendent. */
  maj(mo: Monture, c: Cote, main: V3, pieds: [V3, V3], j?: { O(b: number): Q }) {
    const o = this.o, s = this.s = mo.s, D = MONTURES[mo.espece], dt = clamp(mo.t - this.tt, 0, .034), P = mo.p[this.iDos], vz = -Math.cos(c.cap) * c.vit; this.tt = mo.t; this.dx = this.passe ? P[0] - this.avx : 0; this.dy = this.passe ? P[1] - this.avy : 0; this.dz = this.passe ? P[2] - this.avz : 0; this.passe = true; this.avx = P[0]; this.avy = P[1]; this.avz = P[2]; const saut = Math.abs(this.dx) + Math.abs(this.dy) + Math.abs(this.dz) > .9; if (saut) this.dx = this.dy = this.dz = 0
    this.m.boue.value = mo.robe.boue.value; this.m.mouille.value = Math.max(0, U.sol.value.w) * .8
    this.range(mo, this.iDos, this.rd, 0); for (let i = 0; i < 4; i++) this.range(mo, this.iCou[i], this.rc, i * 12); const a = D.os.find(q => q.nom === 'enc1')!.tete, b = mo.tetes[this.iTete], L = Math.hypot(b[1] - a[1], b[2] - a[2]), rc = this.reC, rt = this.reT, rd = this.rd; rc.y0 = a[1]; rc.z0 = a[2]; rc.uy = (b[1] - a[1]) / L; rc.uz = (b[2] - a[2]) / L; rt.y0 = mo.tetes[this.iDos][1] + .02; rt.z0 = D.siege[2]
    const lx = rd[0], ly = rd[1], lz = rd[2], fx = -rd[6], fy = -rd[7], fz = -rd[8], en = c.etat === 'selle'
    this.rene.porte = this.etr[0].porte = this.etr[1].porte = vz
    // rênes
    const A = mo.point('tete', o.mors[0]), B = mo.point('tete', o.mors[1]), sel = mo.point('dos', [0, D.siege[1] + .10, D.siege[2] - .36]), r = this.rene, Lr = o.lr * s; this.sel = sel; const lA = Math.hypot(...sub(A, main)), lB = Math.hypot(...sub(B, main)); this.tenue = en && Math.max(lA, lB) < Lr * 1.25; const m0 = this.tenue ? main : sel
    if (r.neuf || saut && r.ecart(NR - 1, m0[0], m0[1], m0[2]) > 1.6) { /* chaque branche part de son côté de l'encolure : tout droit, elle la traverserait et ressortirait sous la gorge, du mauvais côté */ const M = (NR - 1) / 2, d = .34 * s
      for (let q = 1; q > -2; q -= 2) { const E = q > 0 ? A : B, x = (E[0] + m0[0]) / 2 + lx * d * q, y = (E[1] + m0[1]) / 2 + ly * d * q, z = (E[2] + m0[2]) / 2 + lz * d * q; if (q > 0) { r.pose(E[0], E[1], E[2], x, y, z, 0, vz, 0, M); r.pose(x, y, z, m0[0], m0[1], m0[2], 0, vz, M, NR - 1) } else { r.pose(m0[0], m0[1], m0[2], x, y, z, 0, vz, NR - 1, NR - 1 + M); r.pose(x, y, z, E[0], E[1], E[2], 0, vz, NR - 1 + M, N - 1) } } }
    r.tient(0, A[0], A[1], A[2]); r.tient(N - 1, B[0], B[1], B[2]); if (this.tenue) { /* la prise ne s'enfonce ni dans le garrot ni sous la housse */ const p = this.prise; p[0] = main[0]; p[1] = main[1]; p[2] = main[2]; this.ecarte(p, 0, 0, rd, 0, o.tronc, rt, this.margeT, -.8, o.tronc.a1 - .04); r.tient(NR - 1, p[0], p[1], p[2]) } else r.lache(NR - 1); for (let i = 0; i < N - 1; i++) r.l[i] = Math.max(Lr, this.tenue ? (i < NR - 1 ? lA : lB) * 1.002 : 0) / (NR - 1); r.pas(dt, this.chocRene, 3, 8)
    for (let i = 0; i < N; i++) { const p = i * 3, q = Math.max(0, i - 1) * 3, w = Math.min(N - 1, i + 1) * 3, x = r.x; cadre(this.os[o.rene + i].matrixWorld.elements, x[p], x[p + 1], x[p + 2], x[w] - x[q], x[w + 1] - x[q + 1], x[w + 2] - x[q + 2], fx * .3, fy * .3 + 1, fz * .3, s) }
    // étrivières et étriers
    for (let i = 0; i < 2; i++) {
      const e = o.etriers[i], q = i ? -1 : 1, O = mo.point('dos', e.haut), O1 = mo.point('dos', e.sortie), R = this.etr[i], x = R.x, fe = this.os[e.fer].matrixWorld.elements, repos = mo.point('dos', this.pose[i]), pl = Math.hypot(pieds[i][0] - repos[0], pieds[i][1] - repos[1], pieds[i][2] - repos[2]), dans = this.dans[i] = en ? pl < (this.dans[i] ? .26 : .14) : c.traine === i && pl < .8; if (dans) {
        const pd = pieds[i], T = TETE[this.ip[i]]; let Q: Q; if (j) Q = j.O(c.corps[this.ip[i]]); else Q = mo.q[this.iDos]; const [w, X, Y, Z] = Q, a0 = 1 - 2 * (Y * Y + Z * Z), a1 = 2 * (X * Y + w * Z), a2 = 2 * (X * Z - w * Y), b0 = 2 * (X * Y - w * Z), b1 = 1 - 2 * (X * X + Z * Z), b2 = 2 * (Y * Z + w * X), c0 = 2 * (X * Z + w * Y), c1 = 2 * (Y * Z - w * X), c2 = 1 - 2 * (X * X + Y * Y), u = q * .026, v = -T[1] - SEMELLE, t = -.112
        const ox = pd[0] + a0 * u + b0 * v + c0 * t, oy = pd[1] + a1 * u + b1 * v + c1 * t, oz = pd[2] + a2 * u + b2 * v + c2 * t; fe[0] = a0; fe[1] = a1; fe[2] = a2; fe[3] = 0; fe[4] = b0; fe[5] = b1; fe[6] = b2; fe[7] = 0; fe[8] = c0; fe[9] = c1; fe[10] = c2; fe[11] = 0; fe[12] = ox; fe[13] = oy; fe[14] = oz; fe[15] = 1; const ex = ox + b0 * (HE + .010), ey = oy + b1 * (HE + .010), ez = oz + b2 * (HE + .010)
        if (R.neuf || saut && R.ecart(0, O[0], O[1], O[2]) > 1.6) R.pose(O[0], O[1], O[2], ex, ey, ez, 0, vz); R.tient(3, ex, ey, ez); R.l.fill(Math.hypot(O1[0] - ex, O1[1] - ey, O1[2] - ez) * 1.012 / 2)
      } else { R.lache(3); if (R.neuf || saut && R.ecart(0, O[0], O[1], O[2]) > 1.6) R.pose(O[0], O[1], O[2], O[0], O[1] - e.l, O[2], 0, vz); const v = e.l / 2; for (let k = 0; k < 3; k++) R.l[k] += (v - R.l[k]) * Math.min(1, dt * 5) }
      R.tient(0, O[0], O[1], O[2]); R.tient(1, O1[0], O1[1], O1[2]); R.pas(dt, dans ? null : this.chocEtrier, 4, 8)
      for (let k = 0; k < 4; k++) { const p = k * 3, a = Math.max(0, k - 1) * 3, b = Math.min(3, k + 1) * 3, f = k / 3; let wx = fx, wy = fy, wz = fz; if (dans) { wx = fx * (1 - f) + fe[0] * q * f * -1; wy = fy * (1 - f) + fe[1] * q * f * -1; wz = fz * (1 - f) + fe[2] * q * f * -1 } else { wx = fx * (1 - f * .8) - lx * q * f; wy = fy * (1 - f * .8) - ly * q * f; wz = fz * (1 - f * .8) - lz * q * f } cadre(this.os[e.brins[k]].matrixWorld.elements, x[p], x[p + 1], x[p + 2], x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2], wx, wy, wz, 1) }
      if (!dans) { let ux = x[6] - x[9], uy = x[7] - x[10], uz = x[8] - x[11], l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l; const d = lx * ux + ly * uy + lz * uz; let ax = lx - ux * d, ay = ly - uy * d, az = lz - uz * d; l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= l; ay /= l; az /= l; fe[0] = ax; fe[1] = ay; fe[2] = az; fe[3] = 0; fe[4] = ux; fe[5] = uy; fe[6] = uz; fe[7] = 0; fe[8] = ay * uz - az * uy; fe[9] = az * ux - ax * uz; fe[10] = ax * uy - ay * ux; fe[11] = 0; fe[12] = x[9] - ux * (HE + .010); fe[13] = x[10] - uy * (HE + .010); fe[14] = x[11] - uz * (HE + .010); fe[15] = 1 }
    }
    // breloques : pendules dans le repère de leur attache, qui battent contre le poil
    const h = Math.max(dt, 1e-4), am = Math.exp(-h * 2.6), neuf = this.neufs < 2 || saut; for (let i = 0; i < o.pend.length; i++) {
      const p = o.pend[i], a = this.loc[i], n = p.n, r = this.pend, k = i * 12; let X = 0, Y = 0, Z = 0, nx = 0, ny = 0, nz = 0; for (let q = 0; q < 4; q++) { const w = a[q * 4 + 3]; if (w < 1e-4) continue; const e = this.os[p.k.i[q]].matrixWorld.elements, x = a[q * 4], y = a[q * 4 + 1], z = a[q * 4 + 2]; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); nx += w * (e[0] * n[0] + e[4] * n[1] + e[8] * n[2]); ny += w * (e[1] * n[0] + e[5] * n[1] + e[9] * n[2]); nz += w * (e[2] * n[0] + e[6] * n[1] + e[10] * n[2]) }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; const Lo = p.l * s, vx = neuf ? 0 : (X - r[k + 6]) / h, vy = neuf ? 0 : (Y - r[k + 7]) / h, vq = neuf ? vz : (Z - r[k + 8]) / h, x0 = r[k], y0 = r[k + 1], z0 = r[k + 2]; let x = x0, y = y0, z = z0
      if (neuf) { x = 0; y = -Lo; z = 0; r[k + 3] = r[k + 4] = r[k + 5] = 0 } else if (dt > 1e-5) { r[k + 3] = (r[k + 3] - clamp(vx - r[k + 9], -.7, .7)) * am; r[k + 4] = (r[k + 4] - clamp(vy - r[k + 10], -.7, .7)) * am - 9.81 * h; r[k + 5] = (r[k + 5] - clamp(vq - r[k + 11], -.7, .7)) * am - vz * .3 * h; x += r[k + 3] * h; y += r[k + 4] * h; z += r[k + 5] * h }
      let touche = 1; for (let t = 0; t < 2; t++) { const d = x * nx + y * ny + z * nz; if (d < .003) { touche = .82; x -= nx * (d - .003); y -= ny * (d - .003); z -= nz * (d - .003); const f = Math.sqrt(x * x + y * y + z * z); if (f < Lo * .5) { const g = (Lo * .5 - f) * 1.5; x += nx * ny * g; y += (ny * ny - 1) * g; z += nz * ny * g + (Math.abs(ny) > .97 ? .01 : 0) } } const f = Lo / (Math.sqrt(x * x + y * y + z * z) || 1e-6); x *= f; y *= f; z *= f }
      if (dt > 1e-5 && !neuf) { r[k + 3] = clamp((x - x0) / h, -3.5, 3.5) * touche; r[k + 4] = clamp((y - y0) / h, -3.5, 3.5) * touche; r[k + 5] = clamp((z - z0) / h, -3.5, 3.5) * touche } if (dt > 1e-5 || neuf) { r[k + 6] = X; r[k + 7] = Y; r[k + 8] = Z; r[k + 9] = vx; r[k + 10] = vy; r[k + 11] = vq } r[k] = x; r[k + 1] = y; r[k + 2] = z; cadre(this.os[p.b].matrixWorld.elements, X, Y, Z, x, y, z, y * nz - z * ny, z * nx - x * nz, x * ny - y * nx, s)
    } this.neufs++
  }
}
/** du dessous de la semelle au milieu du plancher d'étrier */
const SEMELLE = .0155
