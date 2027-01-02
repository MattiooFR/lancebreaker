// Une monture à l'écran : os posés depuis la physique (tronc, encolure, tête) et l'allure (pattes).
import { BufferAttribute, CylinderGeometry, Group, Matrix4, Mesh, MeshPhysicalNodeMaterial, Vector3, type SkinnedMesh } from 'three/webgpu'
import type { Joute, Cote } from '../sim/joute'
import { MONTURES, type Espece } from '../sim/allure'
import { add, conj, mul, qmul, rot, rx, ry, rz, slerp, sub, ID, type Q, type V3 } from '../sim/math'
import type { Robe } from './pelage'
import { Pelage } from './pelage-coques'
import { Harnais } from './harnais'
import { planches } from './harnais-matiere'
import { T } from './matieres'
import { geometrie, image, pose, Squelette } from './modeles'
import type { Look } from './apparence'
import { Crins } from './crins'
import { racines } from './pelage-fixes'
import { cede } from '../cede'
import { Caparacon } from './tissu'
import { fils } from './tissu-matiere'
const { smoothstep, vec3, mix } = T
export class Monture {
  groupe = new Group(); sk!: Squelette; maille!: SkinnedMesh; robe!: Robe; noms: string[]; tetes: V3[]; par: number[]; p: V3[] = []; q: Q[] = []; rac: { p: V3; q: Q } = { p: [0, 0, 0], q: ID }; crins: Crins | null = null; capar: Caparacon | null = null; t = 0; private oreille = [0, 0]; harnais!: Harnais; s: number
  constructor(readonly espece: Espece, readonly look: Look) { const o = MONTURES[espece].os; this.noms = o.map(b => b.nom); this.tetes = o.map(b => b.tete as V3); this.par = o.map(b => b.parent ? this.noms.indexOf(b.parent) : -1); this.s = look.taille }
  static async cree(l: Look) {
    /* demandés avec le reste : chacun attendait qu'on ait fini de coudre ce qui précède, et la ligne dormait. L'échec revient à celui qui s'en sert. */
    for (const q of [image('../pelage/' + l.espece + '-relief.webp', false), racines(l.espece), l.capar !== 'aucun' ? fils(l) : null]) q?.catch(() => { })
    const m = new Monture(l.espece, l), te = Object.fromEntries(m.noms.map((n, i) => [n, m.tetes[i]])), g = await geometrie('../pelage/' + l.espece, te); planches().catch(() => { }) /* avec le poil : la ligne ne s'arrête pas le temps de le planter */
    m.sk = new Squelette(m.noms, m.tetes, g.userData.os); m.poil = await Pelage.cree(m, l, g); m.robe = m.poil.robe; m.maille = m.poil.maille; m.groupe.add(m.poil.groupe); await cede(); m.harnais = await Harnais.cree(m, l, g); m.groupe.add(m.harnais.groupe); if (l.corne && (l.espece === 'cheval' || l.espece === 'poney')) m.licorne(); g.userData.racines ??= await racines(l.espece); await cede(); m.crins = await Crins.cree(m, l, g); m.groupe.add(m.crins.maille); await cede(); if (l.capar !== 'aucun') { m.capar = await Caparacon.cree(m, l, g); m.groupe.add(m.capar.groupe) } return m
  }
  corne: Mesh | null = null; poil: Pelage | null = null
  private licorne() { const g = new CylinderGeometry(.002, .021, .42, 20, 40), P = g.attributes.position as BufferAttribute; for (let i = 0; i < P.count; i++) { const y = P.getY(i), a = Math.atan2(P.getX(i), P.getZ(i)), k = 1 + .16 * Math.sin(a * 2 + y * 60); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k) } g.translate(0, .19, 0); g.rotateX(-.75); g.computeVertexNormals(); const m = new MeshPhysicalNodeMaterial({ roughness: .3, clearcoat: .5 }); m.colorNode = mix(vec3(.72, .60, .42), vec3(.92, .88, .80), smoothstep(-.1, .3, T.positionLocal.y)); const e = this.corne = new Mesh(g, m); e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; this.groupe.add(e) }
  /** monde d'un point donné en pose de repos, attaché à un os */
  point(os: string, r: V3): V3 { const i = this.noms.indexOf(os); return add(this.p[i], rot(this.q[i], mul(sub(r, this.tetes[i]), this.s))) }
  maj(j: Joute, c: Cote, dt: number, main: V3, pieds: [V3, V3]) {
    this.t += dt; const R = j.os(c), s = this.s, A = c.pattes.angles, qt = R.q, Ec = qmul(conj(qt), j.O(c.cou)), Et = qmul(conj(j.O(c.cou)), j.O(c.crane)); this.rac = R; const f = [.42, .33, .25]
    for (let i = 0; i < 2; i++) this.oreille[i] += ((Math.sin(this.t * (1.3 + i * .37) + i * 2) > .82 ? -.5 : 0) - (c.vit > 5 ? .28 : 0) - this.oreille[i]) * Math.min(1, dt * 9)
    this.noms.forEach((n, i) => { const a = this.par[i], h = this.tetes[i]; let l: Q = ID, d: V3 = [0, 0, 0]
      if (n.startsWith('enc')) l = slerp(ID, Ec, f[+n[3] - 1]); else if (n === 'tete') l = Et; else if (n === 'machoire') l = rx(-(.05 + .05 * Math.sin(this.t * 5) + c.peur * .25) * (c.vit > 3 ? 1 : .2)); else if (n.startsWith('oreille')) l = qmul(rx(this.oreille[n.endsWith('D') ? 0 : 1]), ry(0)); else if (n.startsWith('queue')) l = this.crins?.queue(+n[5] - 1) ?? ID; else { const w = A.get(n); if (w) l = rx(w); const z = c.pattes.ecart.get(n); if (z) l = qmul(rz(z), l); const g = c.pattes.glisse.get(n); if (g) d = g }
      if (a < 0) { this.p[i] = add(R.p, rot(R.q, mul(h, s))); this.q[i] = R.q } else { this.q[i] = qmul(this.q[a], l); this.p[i] = add(this.p[a], rot(this.q[a], mul(add(sub(h, this.tetes[a]), d), s))) } const b = this.sk.idx[n]; if (b !== undefined) pose(this.sk.os[b].matrixWorld, this.p[i], this.q[i], this.ech) })
    if (this.corne) { const o = MONTURES[this.espece].os.find(o => o.nom === 'tete')!, A = o.tete, B = o.bout, i = this.noms.indexOf('tete'), L = Math.hypot(B[1] - A[1], B[2] - A[2]), d = [(B[1] - A[1]) / L, (B[2] - A[2]) / L]; pose(this.corne.matrix, this.point('tete', [0, A[1] + d[0] * L * .16 - d[1] * L * .20, A[2] + d[1] * L * .16 + d[0] * L * .20]), this.q[i], this.ech); this.corne.matrixWorldNeedsUpdate = true }
    this.harnais.maj(this, c, main, pieds, j)
    this.poil?.maj(this, c, dt); this.crins?.maj(this, c, dt); this.capar?.maj(this, c, dt, j)
  }
  ech = new Vector3(1, 1, 1)
  regle() { this.ech.set(this.s, this.s, this.s) }
  matriceOs(n: string) { return this.sk.os[this.sk.idx[n]].matrixWorld as Matrix4 }
}
