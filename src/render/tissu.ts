// Caparaçon : une housse de tournoi coupée sur la bête, simulée sur la carte graphique (tissu-moteur), habillée par tissu-matiere.
import { Group, Matrix4, Mesh, type BufferGeometry } from 'three/webgpu'
import type { Cote, Joute } from '../sim/joute'
import { MONTURES } from '../sim/allure'
import type { Q, V3 } from '../sim/math'
import { IO, TETE, BOUT } from '../sim/pose'
import type { Look } from './apparence'
import { U } from './arene/etat'
import { fils, matiereHousse, PLEIN, PLEIN_COU } from './tissu-matiere'
import { brancheEtoffes, Etoffe } from './tissu-moteur'
import { coupeHousse, sansCaches } from './tissu-patron'
import { sousSelle } from './harnais'
import { priseRenes } from './cavalier'
import { cagoule } from './tissu-tete'
import type { Monture } from './monture'
import { cede } from '../cede'
export { brancheEtoffes } from './tissu-moteur'
const patrons = new Map<string, Awaited<ReturnType<typeof coupeHousse>>>()
/** range d'abord les triangles de pleine étoffe, puis ceux de l'ourlet découpé : les premiers se dessinent sans découpe, donc bien moins cher */
function separe(p: Awaited<ReturnType<typeof coupeHousse>>) { const h = p.attr.pat[1], z = p.attr.zone[1], I = p.index, a: number[] = [], b: number[] = []; for (let i = 0; i < I.length; i += 3) { let bord = false; for (let k = 0; k < 3; k++) { const v = I[i + k] * 4; if (h[v + 2] < (z[v + 2] > 1.5 ? PLEIN_COU : PLEIN)) bord = true } (bord ? b : a).push(I[i], I[i + 1], I[i + 2]) } return { patron: { ...p, index: new Uint32Array([...a, ...b]) }, plein: a.length } }
export class Caparacon {
  /** mailles d'affichage par maille simulée */ static finesse = 2
  groupe = new Group(); etoffe!: Etoffe; maille!: Mesh; private M: Matrix4[] = []; private m!: ReturnType<typeof matiereHousse>; private mp!: ReturnType<typeof matiereHousse>; private dos = 0; private pattes: { i: number; r: number; d: V3 }[] = []; private elan: V3 = [0, 0, 0]
  static async cree(mo: Monture, l: Look, g: BufferGeometry) {
    const c = new Caparacon(), D = MONTURES[mo.espece], cle = mo.espece + l.capar + Caparacon.finesse, f = await fils(l); let p = patrons.get(cle)
    if (!p) { p = await coupeHousse(g, { os: Object.fromEntries(D.os.map(b => [b.nom, b])), siege: D.siege, echelle: D.echelle }, { complet: l.capar === 'complet', pas: .040, finesse: Caparacon.finesse, ourlet: D.os.find(b => b.nom === 'avantbrasD')!.bout[1] * .74 }); patrons.set(cle, p) }
    await cede(); const { patron, plein } = separe(sansCaches(p, (y, z) => sousSelle(l, y, z))); c.etoffe = new Etoffe(patron); c.m = matiereHousse(l, f); c.mp = matiereHousse(l, f, { plein: true, avec: c.m }); const G = c.etoffe.geometrie; G.addGroup(0, plein, 0); G.addGroup(plein, patron.index.length - plein, 1); const e = c.maille = new Mesh(G, [c.mp.mat, c.m.mat]); e.frustumCulled = false; e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; e.onBeforeRender = r => brancheEtoffes(r as any); c.groupe.add(e); if (l.capar === 'complet' && !l.chanfrein) { const t = cagoule(mo, l, f, g); if (t) c.groupe.add(t) }
    c.dos = mo.noms.indexOf('dos'); c.M = mo.sk.os.map(() => new Matrix4()); for (const [n, k] of PATTES) for (const q of n === 'queue1' ? [''] : ['D', 'G']) { const i = mo.noms.indexOf(n + q); if (i < 0) continue; const b = D.os[i]; c.pattes.push({ i, r: (b.rayon * k + .014) * mo.s, d: [(b.bout[0] - b.tete[0]) * mo.s, (b.bout[1] - b.tete[1]) * mo.s, (b.bout[2] - b.tete[2]) * mo.s] }) } c.etoffe.reglage.echelle = mo.s; return c
  }
  /** j (facultatif) : donne aussi les jambes et le poing gauche du cavalier, qui plaquent le tissu */
  maj(mo: Monture, c: Cote, dt: number, j?: Joute) {
    const e = this.etoffe, os = mo.sk.os, inv = mo.sk.sk.boneInverses; for (let i = 0; i < os.length; i++) this.M[i].multiplyMatrices(os[i].matrixWorld, inv[i])
    for (const o of this.pattes) this.pose(mo.p[o.i], mo.q[o.i], o.d, o.r, 1)
    if (j && c.etat === 'selle') for (const o of JAMBES) { const b = c.corps[o.i]; this.pose(j.P(b), j.O(b), o.d, o.r, -1) }
    if (j && c.etat === 'selle') { const m = priseRenes(j, c); e.cap(m[0], m[1], m[2], m[0], m[1] + .001, m[2], .050, -1) } // le poing des rênes, au ras du garrot : la housse passe dessous
    const v = U.vent.value, k = U.force.value * 1.6, w = e.reglage.vent, L = this.elan; w[0] = v.x * k; w[2] = v.y * k; L[0] = -Math.sin(c.cap) * c.vit; L[2] = -Math.cos(c.cap) * c.vit; this.m.mouille.value = Math.max(0, U.sol.value.w) * .8; e.avance(this.M, mo.p[this.dos], dt, L, mo.q[this.dos])
  }
  /** cylindre attaché à un os : du point p au point p + q·d */
  private pose(p: V3, q: Q, d: V3, r: number, sens: number) { const w = q[0], x = q[1], y = q[2], z = q[3], tx = 2 * (y * d[2] - z * d[1]), ty = 2 * (z * d[0] - x * d[2]), tz = 2 * (x * d[1] - y * d[0]); this.etoffe.cap(p[0], p[1], p[2], p[0] + d[0] + w * tx + y * tz - z * ty, p[1] + d[1] + w * ty + z * tx - x * tz, p[2] + d[2] + w * tz + x * ty - y * tx, r, sens) }
  libere() { this.etoffe.libere(); this.m.mat.dispose(); this.mp.mat.dispose() }
}
const PATTES: [string, number][] = [['bras', 1.12], ['avantbras', 1.28], ['canon', 1.3], ['paturon', 1.3], ['femur', .95], ['tibia', 1.2], ['canonA', 1.25], ['paturonA', 1.3], ['queue1', .9]]
const JAMBES = ([['cuisse', .085], ['tibia', .068], ['pied', .055]] as const).flatMap(([n, r]) => ['D', 'G'].map(q => { const i = IO[n + q]; return { i, r, d: [BOUT[i][0] - TETE[i][0], BOUT[i][1] - TETE[i][1], BOUT[i][2] - TETE[i][2]] as V3 } }))
