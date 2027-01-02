// Cotte d'armes (surcot) : corsage armorié et demi-jupes simulés par-dessus l'armure, ceinture de cuir à plaques dorées.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, MeshPhysicalNodeMaterial } from 'three/webgpu'
import type { Cote, Joute } from '../sim/joute'
import { BOUT, IO, OS, TETE } from '../sim/pose'
import type { Q, V3 } from '../sim/math'
import type { Look } from './apparence'
import { U } from './arene/etat'
import type { Cavalier } from './cavalier'
import { T } from './matieres'
import { geometrie } from './modeles'
import { coupeCotte, LANGUE_COTTE, type Cotte } from './tissu-cotte'
import { filMetal, fils, matiereHousse, pente, planche, repere } from './tissu-matiere'
import { brancheEtoffes, Etoffe } from './tissu-moteur'
import { cede } from '../cede'
const coupes = new Map<string, Cotte>(), CUISSES = (['cuisseD', 'cuisseG', 'tibiaD', 'tibiaG'] as const).map(n => { const i = IO[n]; return { i, r: n.startsWith('c') ? .118 : .092, d: [BOUT[i][0] - TETE[i][0], BOUT[i][1] - TETE[i][1], BOUT[i][2] - TETE[i][2]] as V3 } })
/** troussequin : bouts des boudins, par rapport au bassin du cavalier en selle */
const SELLE = [[-.145, .218, .200, .145, .218, .200], [.145, .215, .195, .275, .095, .115], [-.145, .215, .195, -.275, .095, .115]], A: V3 = [0, 0, 0], B: V3 = [0, 0, 0]
/** o = p + q·(x, y, z), sans rien allouer */
const tourne = (o: V3, p: V3, q: Q, a: number, b: number, c: number) => { const w = q[0], x = q[1], y = q[2], z = q[3], tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); o[0] = p[0] + a + w * tx + y * tz - z * ty; o[1] = p[1] + b + w * ty + z * tx - x * tz; o[2] = p[2] + c + w * tz + x * ty - y * tx }
export class Surcot {
  groupe = new Group(); etoffe!: Etoffe; private M: Matrix4[] = []; private m!: ReturnType<typeof matiereHousse>; private elan: V3 = [0, 0, 0]; private ceinture!: Mesh
  /** cavalier : son squelette (sk) ; look : armure portée et armoiries */
  static async cree(cav: Cavalier, l: Look) {
    const s = new Surcot(), g = await geometrie(l.armure, Object.fromEntries(OS.map((n, i) => [n, TETE[i]]))), [f, galon] = await Promise.all([fils(l), planche('galon')]); let c = coupes.get(l.armure); if (!c) { c = coupeCotte(g, { pas: .034, finesse: 3 }); coupes.set(l.armure, c) }
    await cede(); s.etoffe = new Etoffe(c.patron); Object.assign(s.etoffe.reglage, { air: .25, gonfle: .02, amorti: 2.2, pli: .0005 }); s.m = matiereHousse(l, f, { cotte: true, langue: LANGUE_COTTE }); s.m.boue.value = .10; const e = new Mesh(s.etoffe.geometrie, s.m.mat); e.frustumCulled = false; e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; e.onBeforeRender = r => brancheEtoffes(r as never); s.groupe.add(e)
    s.M = cav.sk.os.map(() => new Matrix4()); s.ceinture = cav.sk.maille(sangle(c.ceinture), cuir(l, galon)); s.groupe.add(s.ceinture); return s
  }
  maj(j: Joute, c: Cote, dt: number, cav: Cavalier) {
    const e = this.etoffe, os = cav.sk.os, inv = cav.sk.sk.boneInverses; for (let i = 0; i < os.length; i++) this.M[i].multiplyMatrices(os[i].matrixWorld, inv[i])
    for (const o of CUISSES) { const b = c.corps[o.i], p = j.P(b), q = j.O(b); tourne(A, p, q, 0, 0, 0); tourne(B, p, q, o.d[0], o.d[1], o.d[2]); e.cap(A[0], A[1], A[2], B[0], B[1], B[2], o.r, 1) }
    // le troussequin de la selle, sur lequel passe le dos de la jupe
    { const p = j.P(c.tronc), q = j.O(c.tronc), C = c.C, S = c.siege; for (const t of SELLE) { tourne(A, p, q, t[0] - C[0], S[1] + t[1] - C[1], S[2] + t[2] - C[2]); tourne(B, p, q, t[3] - C[0], S[1] + t[4] - C[1], S[2] + t[5] - C[2]); e.cap(A[0], A[1], A[2], B[0], B[1], B[2], .048, 1) } }
    const v = U.vent.value, k = U.force.value * 1.6, w = e.reglage.vent, b = c.corps[IO.bassin]; w[0] = v.x * k; w[2] = v.y * k; { const a = c.etat === 'selle' ? c.vit : 0; this.elan[0] = -Math.sin(c.cap) * a; this.elan[2] = -Math.cos(c.cap) * a } this.m.mouille.value = Math.max(0, U.sol.value.w) * .8; e.avance(this.M, j.P(b) as V3, dt, this.elan, j.O(b) as Q)
  }
  libere() { this.etoffe.libere(); this.m.mat.dispose() }
}
/** bande de cuir bombée de 4 cm, avec plaques et boucle */
function sangle(c: Cotte['ceinture']): BufferGeometry {
  const P: number[] = [], N: number[] = [], Uv: number[] = [], J: number[] = [], W: number[] = [], ix: number[] = [], prof = [[-.021, -.004], [-.021, .001], [-.017, .0032], [0, .004], [.017, .0032], [.021, .001], [.021, -.004]], n = c.p.length; let u = 0
  for (let i = 0; i < n; i++) { if (i) u += Math.hypot(c.p[i][0] - c.p[i - 1][0], c.p[i][2] - c.p[i - 1][2]); prof.forEach(([y, e], k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], ny = -(b[1] - a[1]), nr = b[0] - a[0], l = Math.hypot(ny, nr) || 1, q = c.n[i]; P.push(c.p[i][0] + q[0] * e, c.p[i][1] + y, c.p[i][2] + q[2] * e); N.push(q[0] * nr / l, ny / l, q[2] * nr / l); Uv.push(u, y); J.push(...c.os[i]); W.push(...c.po[i]); if (i && k) { const A = (i - 1) * prof.length + k - 1, B = i * prof.length + k - 1; ix.push(A, B, A + 1, B, B + 1, A + 1) } }) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(Uv), 2)); g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(J), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(W), 4)); g.setIndex(ix); return g
}
function cuir(l: Look, galon: import('three').Texture) {
  const { vec2, vec3, float, mix, smoothstep, abs, max, min, length, fract, texture, uv } = T, m = new MeshPhysicalNodeMaterial({ side: DoubleSide }), p = uv(), or = vec3(...filMetal(l)), PAS = .058, x = fract(p.x.div(PAS)).sub(.5).mul(PAS), y = p.y, los = abs(x).div(.017).add(abs(y).div(.0155)).sub(1), pl = smoothstep(.06, -.06, los), clou = smoothstep(.0032, .0026, length(vec2(abs(x).sub(PAS / 2), y))), cr = smoothstep(.0020, .0012, abs(abs(y).sub(.0168))), tr = texture(galon, p.div(.03)), h = max(pl.mul(smoothstep(1.2, .2, los.add(1))).mul(.6).add(pl.mul(.5)), clou), metal = max(pl, clou)
  const c = mix(vec3(.060, .030, .017).mul(tr.b.mul(.5).add(.7)), or.mul(cr.mul(0).add(1)), metal); m.colorNode = mix(c, vec3(.32, .22, .10), cr.mul(metal.oneMinus()).mul(.6)); m.metalnessNode = metal; m.roughnessNode = mix(float(.52), float(.27), metal); const R = repere(p, T.normalView), e = .0005, dh = vec2(T.dFdx(h), T.dFdy(h)); void e; const px = T.dFdx(T.positionView), py = T.dFdy(T.positionView), q = px.mul(dh.x).add(py.mul(dh.y)), ql = q.div(max(T.dot(px, px).add(T.dot(py, py)).mul(.5), 1e-12)).mul(.0022); m.normalNode = T.normalView.sub(T.clamp(ql, -.8, .8)).add(R.T.mul(pente(tr, .1).x)).normalize(); void min; return m
}
