// Combat à outrance : ce que fait une lame. Plaies sur l'acier, membres détachés, moignons, sang qui gicle, tombe et tache la lice.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Vector3, Vector4, type Material } from 'three/webgpu'
import type { Cote, Joute } from '../sim/joute'
import { LISTE, MORCEAUX, type Morceau } from '../sim/modele'
import { IO, PARENT, TETE } from '../sim/pose'
import { add, arc, mad, mul, norm, rot, sub, tirage, type Q, type V3 } from '../sim/math'
import { HANCHE } from '../sim/duel'
import { balaie, finit, soude } from './acier-forme'
import { cuir } from './acier-lances'
import { penche } from './acier-peinture'
import { T } from './matieres'
const { float, vec3, mix, smoothstep, attribute, uniform } = T
const M = new Matrix4(), QQ = new Quaternion(), AX = new Vector3(), Z = new Vector3(0, 0, 1), V1 = new Vector3(), UN = new Vector3(1, 1, 1)
export const ROUGE = vec3(.150, .0040, .0030), SEC = vec3(.050, .0050, .0035)
// ---------------------------------------------------------------- plaies sur l'armure
export const NPLAIES = 8
export interface Plaies { liste: { array: Vector4[] }; actif: { value: number }; suivante: number }
export const plaies = (): Plaies & { noeud: any; actif: any } => { const n = T.uniformArray(Array.from({ length: NPLAIES }, () => new Vector4(0, -9, 0, 0)), 'vec4'); return { liste: n as any, noeud: n, actif: uniform(0) as any, suivante: 0 } }
export const lave = (p: Plaies) => { p.liste.array.forEach(v => v.set(0, -9, 0, 0)); p.actif.value = 0; p.suivante = 0 }
/** une plaie à l'endroit `p` (corps au repos), rayon `r` : elle s'étend et coule vers le bas */
export const blesse = (P: Plaies, p: V3, r: number) => { P.liste.array[P.suivante++ % NPLAIES].set(p[0], p[1], p[2], r); P.actif.value = 1 }
/** part de sang en un point de l'armure ; ne coûte rien tant que personne ne saigne */
export const sang = (P: ReturnType<typeof plaies>, p: any, creux: any) => T.Fn(() => {
  const m = float(0).toVar(), q = vec3(p).toVar(), c0 = float(creux).toVar(); T.If(P.actif.greaterThan(.5), () => { const n = T.mx_noise_float(q.mul(vec3(46, 15, 46))).mul(.42).add(T.mx_noise_float(q.mul(130)).mul(.16)).toVar(), fil = smoothstep(.10, .34, T.mx_noise_float(q.mul(vec3(62, 2.2, 62)))).toVar(); for (let i = 0; i < NPLAIES; i++) { const c = P.noeud.element(i), d = q.sub(c.xyz), r = c.w.add(1e-4), bas = T.max(d.y.negate(), 0), l = T.length(vec3(d.x, T.max(d.y, 0).add(bas.mul(mix(.75, .26, fil))), d.z)).div(r); m.assign(T.max(m, smoothstep(1.02, .50, l.add(n.mul(1.45))).mul(smoothstep(0, .02, r)))) } m.assign(T.clamp(m.add(m.mul(c0).mul(.5)), 0, 1)) }); return m
})()
// ---------------------------------------------------------------- membres détachés
/** masque des triangles qui relieraient le corps au membre parti : `bits` = os détachés */
export function decoupe() { const bits = uniform(0, 'uint'); return { bits: bits as { value: number }, noeud: () => { const i = attribute('skinIndex', 'uvec4'), w = attribute('skinWeight', 'vec4'), b = (k: string) => float((bits as any).shiftRight(i[k]).bitAnd(T.uint(1))).mul(w[k]), m = T.varying(b('x').add(b('y')).add(b('z')).add(b('w'))); return m.lessThan(.02).or(m.greaterThan(.98)) } } }
export const bitsDe = (coupe: number, ordre: readonly string[]) => { let b = 0; LISTE.forEach((m, k) => { if (coupe & 1 << k) for (const o of MORCEAUX[m]) { const i = ordre.indexOf(o); if (i >= 0) b |= 1 << i } }); return b >>> 0 }
let chair: MeshPhysicalNodeMaterial | null = null
/** chair à vif : peau, graisse, muscle, os au milieu */
function matiereChair() {
  if (chair) return chair; const m = chair = new MeshPhysicalNodeMaterial({ side: DoubleSide }), u = attribute('uv', 'vec2'), p = T.positionGeometry, n = T.mx_noise_float(p.mul(150)), n2 = T.mx_noise_float(p.mul(420)), r = u.x.add(n.mul(.07)), os = smoothstep(.27, .22, r), moelle = smoothstep(.12, .08, r), gras = smoothstep(.80, .88, r).mul(smoothstep(1.0, .94, r)), dehors = smoothstep(.98, 1.03, u.y)
  let c: any = mix(vec3(.20, .010, .008), vec3(.42, .040, .030), smoothstep(-.4, .5, n2.add(n.mul(.5)))); c = mix(c, vec3(.34, .10, .045), gras.mul(.6)); c = mix(c, vec3(.62, .52, .40), os); c = mix(c, vec3(.20, .02, .015), moelle); c = mix(c, ROUGE.mul(.8), smoothstep(.15, .55, n)); c = mix(c, vec3(.10, .012, .010), dehors); m.colorNode = c; m.roughnessNode = mix(float(.16), .42, os); m.metalnessNode = float(0); m.clearcoat = .45; m.clearcoatRoughness = .22; m.normalNode = T.normalize(T.normalView.add(T.vec3(n2.mul(.28), T.mx_noise_float(p.mul(390).add(7)).mul(.28), 0))); return m
}
function moignon(r: number, graine: number, long = .085) { const N = 40, K = 9, R = tirage(graine), a0 = R() * 6, P: number[] = [], U: number[] = [], I: number[] = [], bord = (a: number) => 1 + .05 * Math.sin(a * 3 + a0) + .035 * Math.sin(a * 7 + a0 * 2)
  for (let k = 0; k <= K + 2; k++) for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, f = Math.min(1, k / K), e = k > K ? -(k - K) * long / 2 : (.010 * Math.cos(f * 1.5) + .006 * Math.sin(a * 5 + f * 9 + a0) * f + (f < .24 ? .011 : 0) - .012 * f * f + .005 * Math.sin(a * 11 + a0) * f), q = r * f * (k > K ? 1.0 : bord(a)); P.push(Math.cos(a) * q, Math.sin(a) * q, e); U.push(f, k > K ? 1.1 : .5); if (k && i) { const b = k * (N + 1) + i, c = b - N - 1; I.push(c - 1, b - 1, c, c, b - 1, b) } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals(); return g }
const RAYON: Record<Morceau, number> = { tete: .061, brasD: .050, brasG: .050, jambeD: .062, jambeG: .062 }
/** les dix faces à vif possibles d'un chevalier : côté corps et côté membre */
export class Moignons {
  groupe = new Group(); private L: { m: Morceau; k: number; corps: Mesh; bout: Mesh; axe: V3; joint: V3; haut: number; bas: number }[] = []
  constructor() { LISTE.forEach((m, k) => { const bas = IO[MORCEAUX[m][0]], haut = PARENT[bas], joint = TETE[bas], axe = norm(sub(joint, TETE[haut])), f = (g: number) => { const x = new Mesh(moignon(RAYON[m], g), matiereChair()); x.matrixAutoUpdate = false; x.visible = false; x.castShadow = false; x.receiveShadow = true; x.frustumCulled = false; this.groupe.add(x); return x }; this.L.push({ m, k, corps: f(k * 7 + 3), bout: f(k * 7 + 5), axe, joint, haut, bas }) }) }
  /** premières images, sous l'écran noir : tout est dessiné sous terre une fois, pour que la première blessure ne fasse pas d'à-coup */
  chauffe = 5
  maj(j: Joute, c: Cote) { const cp = c.duel.coupe; if (this.chauffe > 0) this.chauffe--; for (const x of this.L) { const on = !!(cp & 1 << x.k); x.corps.visible = x.bout.visible = on || this.chauffe > 0; if (!on) { if (this.chauffe > 0) for (const o of [x.corps, x.bout]) { o.matrix.makeTranslation(0, -6, 0); o.matrixWorldNeedsUpdate = true } continue } const f = (o: Mesh, b: number, os: number, dir: V3, d: number) => { const q = j.O(b), a = rot(q, dir), p = add(j.P(b), rot(q, sub(x.joint, TETE[os]))), r = arc([0, 0, 1], a); o.matrix.compose(V1.set(...mad(p, a, d)), QQ.set(r[1], r[2], r[3], r[0]), UN); o.matrixWorldNeedsUpdate = true }; f(x.corps, c.tige[x.haut], x.haut, x.axe, x.m === 'tete' ? -.012 : -.016); f(x.bout, c.corps[x.bas], x.bas, mul(x.axe, -1), x.m === 'tete' ? .004 : -.018) } }
  /** d'où jaillit le sang : point et direction, dans le monde */
  static source(j: Joute, c: Cote, m: Morceau): { p: V3; d: V3 } { const bas = IO[MORCEAUX[m][0]], haut = PARENT[bas], b = c.tige[haut], q = j.O(b), d = rot(q, norm(sub(TETE[bas], TETE[haut]))); return { p: add(j.P(b), rot(q, sub(TETE[bas], TETE[haut]))), d } }
}
// ---------------------------------------------------------------- fourreau
/** fourreau de bois gainé de cuir au côté gauche : couture au dos, filets repoussés, chape et bouterolle d'acier, ceinture enroulée en croix */
export function fourreau(fer: Material): Group {
  const g = new Group(), A = .995, W = (d: number) => .0292 - .0142 * Math.max(0, (d - .07) / .93) ** 1.15, H = (d: number) => .0090 - .0028 * d
  // section en amande : les deux pans suivent la lame
  const amande = (S: [number, number, number][], genre: number, angle = .5) => { const pos: number[] = [], uv: number[] = [], ix: number[] = [], N = 28; S.forEach(([d, w, h], k) => { for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c) * Math.abs(c) ** 1.12 * h, Math.sign(s) * Math.abs(s) ** .92 * w, -d); uv.push(i / N, d); if (k && i) { const b = k * (N + 1) + i, q = b - N - 1; ix.push(q - 1, b - 1, q, q, b - 1, b) } } }); const o = new BufferGeometry(); o.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); o.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); o.setIndex(ix); return finit(o, genre, angle) }
  const tube = (d0: number, d1: number, e: number, n = 30): [number, number, number][] => Array.from({ length: n + 1 }, (_, k) => { const d = d0 + (d1 - d0) * k / n; return [d, W(d) + e, H(d) + e] })
  const bourrelet = (d: number, l: number, e: number, h: number): [number, number, number][] => [[d, W(d) + e * .3, H(d) + e * .3], [d + l * .12, W(d) + e, H(d) + e], [d + l * .24, W(d) + e + h, H(d) + e + h], [d + l * .36, W(d) + e, H(d) + e], [d + l * .64, W(d) + e, H(d) + e], [d + l * .76, W(d) + e + h, H(d) + e + h], [d + l * .88, W(d) + e, H(d) + e], [d + l, W(d) + e * .3, H(d) + e * .3]]
  // la ceinture : trois tours en biais, puis une croix entre les deux attaches
  const lien = (d: number, inc: number, l = .0085): BufferGeometry => { const pts: V3[] = Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2, D = d + Math.sin(a) * inc; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 1.05 * (H(D) + .0022), Math.sin(a) * (W(D) + .0022), -D] }); return finit(balaie(pts, () => [.0016, l], 8, 54, [0, 0, 1], true, 4), 2, .7) }
  const cuirs = [amande([[.079, .012, .002], ...tube(.080, A - .02, 0)], 1), lien(.170, .012), lien(.190, .012), lien(.226, -.030), lien(.262, .030), lien(.300, .012), lien(.320, .012)]
  const chape = [...bourrelet(.076, .062, .0014, .0024)], bout = amande([[.860, W(.86) + .0004, H(.86) + .0004], [.864, W(.864) + .0020, H(.864) + .0020], [.872, W(.872) + .0032, H(.872) + .0032], [.880, W(.88) + .0018, H(.88) + .0018], [.960, W(.96) + .0016, H(.96) + .0016], [.984, .0118, .0066], [.994, .0070, .0052], [1.000, .0044, .0044], [1.004, .0062, .0062], [1.010, .0074, .0074], [1.016, .0060, .0060], [1.0195, .0004, .0004]], 0, .4)
  const attache = (d: number) => finit(balaie([[0, W(d) + .001, -d + .006], [0, W(d) + .013, -d + .006], [0, W(d) + .016, -d], [0, W(d) + .013, -d - .006], [0, W(d) + .001, -d - .006]], () => [.0020, .0020], 8, 20, [1, 0, 0]), 0, .8)
  const p = attribute('position', 'vec3'), n = T.normalize(T.varying(attribute('normal', 'vec3'))), M = attribute('marque', 'vec4'), u = attribute('uv', 'vec2'), m = new MeshPhysicalNodeMaterial({ side: DoubleSide }), sang = T.step(1.5, M.z), c1 = cuir(p, n, vec3(.052, .021, .013), M), c2 = cuir(p, n, vec3(.120, .062, .030), M), d = p.z.negate()
  // repoussé : deux filets le long du fourreau, des chevrons entre eux ; frotté au genou et sali vers le bout
  const l = T.abs(p.y).div(T.max(.012, float(.0292).sub(d.mul(.0142)))), filet = T.max(smoothstep(.055, .0, T.abs(l.sub(.62))), smoothstep(.035, .0, T.abs(l.sub(.76)))), chev = smoothstep(.16, .02, T.abs(T.fract(d.mul(26).add(l.mul(.9))).sub(.5))).mul(smoothstep(.56, .50, l)).mul(smoothstep(.36, .40, d)), creux = T.max(filet, chev.mul(.8)).mul(sang.oneMinus()).toVar(), use = smoothstep(.1, .8, T.mx_noise_float(p.mul(vec3(60, 60, 11))).add(M.y.mul(.6))), boue = smoothstep(.45, 1.05, d.add(T.mx_noise_float(p.mul(vec3(50, 50, 16))).mul(.35))).mul(.55)
  m.colorNode = mix(mix(mix(c1.coul, c2.coul, sang).mul(creux.mul(-.55).add(1)), vec3(.20, .115, .062), use.mul(.30)), vec3(.115, .078, .048), boue); m.roughnessNode = mix(mix(c1.rug, c2.rug, sang).sub(use.mul(.12)), .88, boue); m.normalNode = penche(n, c1.g.add(vec3(0, T.sign(p.y).mul(filet).mul(.35), chev.mul(.22)))); m.aoNode = mix(c1.ao, c2.ao, sang).mul(creux.mul(-.4).add(1)); void u
  for (const [ge, ma] of [[soude(cuirs), m], [soude([amande(chape, 0, .5), bout, attache(.180), attache(.310)]), fer]] as const) { const x = new Mesh(ge, ma); x.castShadow = x.receiveShadow = true; g.add(x) } g.matrixAutoUpdate = false; return g
}
/** pose du fourreau : celle de l'épée rengainée, sur la hanche */
export function poseFourreau(j: Joute, c: Cote): [V3, Q] { const b = c.corps[0], q = j.O(b), d = rot(q, HANCHE.d), y = rot(q, [0, .4, 1]); return [add(j.P(b), rot(q, sub(HANCHE.p, TETE[0]))), cadre(d, y)] }
const cadre = (d: V3, y: V3): Q => { V1.set(...d).negate().normalize(); AX.set(...y); const X = new Vector3().crossVectors(AX, V1).normalize(), Y = new Vector3().crossVectors(V1, X); QQ.setFromRotationMatrix(M.makeBasis(X, Y, V1)); return [QQ.w, QQ.x, QQ.y, QQ.z] }
// ---------------------------------------------------------------- gouttes et taches
interface Goutte { p: Vector3; v: Vector3; r: number; vie: number; vivante: boolean }
export class Sang {
  groupe = new Group(); private m: InstancedMesh; private b: Goutte[] = []; private n = 0; private t: InstancedMesh; private nt = 0; private at: InstancedBufferAttribute; private r = tirage(3); private vide0 = new Matrix4().makeScale(0, 0, 0)
  constructor(private sol: (x: number, z: number) => number, readonly max = 1400, readonly mt = 260) {
    const mg = new MeshPhysicalNodeMaterial(); mg.colorNode = ROUGE.mul(.8); mg.roughness = .34; mg.specularIntensity = .6; this.m = new InstancedMesh(new IcosahedronGeometry(1, 1), mg, max); this.m.castShadow = false; this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(DynamicDrawUsage)
    const g = new PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); this.at = new InstancedBufferAttribute(new Float32Array(mt), 1); g.setAttribute('graine', this.at); const ms = new MeshStandardNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), u = T.uv().sub(.5).mul(2), s = attribute('graine', 'float'), d = T.length(u), a = T.atan(u.y, u.x), n = T.mx_noise_float(vec3(u.mul(2.1), s)).mul(.34).add(T.mx_noise_float(vec3(u.mul(7), s.add(3))).mul(.16)), bras = T.sin(a.mul(7).add(s.mul(9))).mul(.10), e = d.add(n).add(bras.mul(d)); ms.maskNode = e.lessThan(.62); ms.colorNode = mix(ROUGE.mul(.72), SEC, smoothstep(.36, .62, e)); ms.roughnessNode = mix(float(.46), .92, smoothstep(.30, .58, e)); this.t = new InstancedMesh(g, ms, mt); this.t.receiveShadow = true; this.t.castShadow = false; this.t.frustumCulled = false; this.t.instanceMatrix.setUsage(DynamicDrawUsage); this.groupe.add(this.m, this.t); this.vide()
  }
  /** à outrance, les gouttes restent prêtes à servir même quand il n'y en a pas */ pret = false
  graine(n: number) { this.r = tirage(n + 5) }
  vide() { this.b = []; this.n = this.nt = 0; for (let i = 0; i < this.max; i++) this.m.setMatrixAt(i, this.vide0); for (let i = 0; i < this.mt; i++) this.t.setMatrixAt(i, this.vide0); this.m.instanceMatrix.needsUpdate = this.t.instanceMatrix.needsUpdate = true; this.groupe.visible = this.pret }
  private goutte(p: V3, v: V3, r: number) { this.groupe.visible = true; this.b[this.n++ % this.max] = { p: new Vector3(...p), v: new Vector3(...v), r, vie: 0, vivante: true } }
  /** gerbe : la lame ouvre et emporte le sang dans son sens */
  gerbe(p: V3, dir: V3, n: V3, k: number) { const r = this.r, N = Math.round(12 + 95 * k); for (let i = 0; i < N; i++) { const f = r() ** .6 * (2 + 4.2 * k), a = .55; this.goutte(p, [dir[0] * f + n[0] * f * .35 + (r() - .5) * f * a, dir[1] * f * .7 + (r() - .2) * f * .6, dir[2] * f + n[2] * f * .35 + (r() - .5) * f * a], .0018 + r() ** 3 * .0062) }
    // les filets : un ruban qui se déchire dans le plan du coup, assez gros pour se voir à trois mètres
    for (let j = 0, F = Math.round(2 + 6 * k); j < F; j++) { const f = 1.6 + 3.6 * k * (.4 + .6 * r()), x = (r() - .5) * .7, y = (r() - .15) * .55, z = (r() - .5) * .7, L = 5 + Math.floor(r() * 6); for (let i = 0; i < L; i++) { const u = i / L, g = f * (1 - .45 * u); this.goutte(mad(p, dir, -.05 * u), [(dir[0] + n[0] * .3 + x) * g, (dir[1] * .7 + y) * g, (dir[2] + n[2] * .3 + z) * g], (.0050 + .0065 * k * r()) * (1 - .55 * u)) } } }
  /** jet d'artère : `k` = pression, 0 à 1. Deux filets serrés dont la direction erre, quelques gouttes autour */
  private tj = 0
  jet(p: V3, d: V3, k: number, dt: number) { const r = this.r; this.tj += dt; const N = 760 * (.25 + .75 * k) * dt, m = Math.floor(N) + (r() < N % 1 ? 1 : 0), t = this.tj; for (let i = 0; i < m; i++) { const c = i & 1 ? 1 : -1, libre = r() < .22, e = libre ? .60 : .20, f = 3.3 * k * (libre ? .4 + .7 * r() : .78 + .30 * r()), wx = c * .16 + .20 * Math.sin(t * 7.3 + c) + .10 * Math.sin(t * 19 + c * 2), wz = .22 * Math.sin(t * 5.9 + c * 1.7) + .10 * Math.sin(t * 23), u = r() * dt; this.goutte([p[0] + d[0] * (.02 + f * u) + c * .016, p[1] + d[1] * (.02 + f * u), p[2] + d[2] * (.02 + f * u)], [(d[0] + wx) * f + (r() - .5) * e, (d[1] - .04) * f + (r() - .4) * e, (d[2] + wz) * f + (r() - .5) * e], libre ? .0020 + r() ** 2 * .0050 : .0026 + r() ** 2 * .0072) } }
  tache(x: number, z: number, r: number) { const i = this.nt++ % this.mt; this.groupe.visible = true; QQ.setFromAxisAngle(AX.set(0, 1, 0), this.r() * 6.28); M.compose(V1.set(x, this.sol(x, z) + .010 + (i % 7) * .0006, z), QQ, new Vector3(r, 1, r * (.7 + .3 * this.r()))); this.t.setMatrixAt(i, M); this.at.setX(i, this.r() * 40); this.at.needsUpdate = this.t.instanceMatrix.needsUpdate = true }
  maj(dt: number) { if (!this.b.length) return; let actif = false; for (let i = 0; i < this.b.length; i++) { const b = this.b[i]; if (!b?.vivante) continue; actif = true; b.vie += dt; b.v.y -= 9.81 * dt; b.v.multiplyScalar(Math.exp(-dt * (.35 + .0016 / b.r))); b.p.addScaledVector(b.v, dt); const s = this.sol(b.p.x, b.p.z); if (b.p.y < s + .004 || b.vie > 3) { b.vivante = false; this.m.setMatrixAt(i, this.vide0); if (b.p.y < s + .05 && this.r() < .16 + b.r * 34) this.tache(b.p.x, b.p.z, b.r * (8 + 9 * this.r())); continue } const l = b.v.length(), e = Math.min(6, 1 + l * .55); QQ.setFromUnitVectors(Z, AX.copy(b.v).divideScalar(Math.max(l, .01))); M.compose(b.p, QQ, V1.set(b.r / Math.sqrt(e), b.r / Math.sqrt(e), b.r * e)); this.m.setMatrixAt(i, M) } if (actif) this.m.instanceMatrix.needsUpdate = true }
}

