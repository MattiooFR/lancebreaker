// Un chevalier à l'écran : armure pilotée os par os par le corps physique, casque, cimier, écu, lance.
import { Surcot } from './surcot'
import { type BufferGeometry, Color, Group, LOD, Matrix4, Mesh, Object3D, SkinnedMesh, Sphere, Vector3 } from 'three/webgpu'
import type { Cote, Joute } from '../sim/joute'
import { BOUT, TETE, IO } from '../sim/pose'
import { cede } from '../cede'
import { add, arc, axe, clamp, cross, dot, irot, len, mix3, mul, norm, qlog, qmul, rot, slerp, smooth, sub, type Q, type V3 } from '../sim/math'
import { acier, type Acier } from './acier'
import { dessous, encolure, etoffeDessous, tete } from './acier-corps'
import { NOMS, PAR_NOM, poseArmure, TETES } from './acier-os'
import { Silhouette, silhouette } from './acier-ombre'
import { ombreFine } from './arene/soleil'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { faitCimier } from './cimier'
import { geometrie, pose, Squelette } from './modeles'
import { garniture } from './acier-lances'
import { EcuVue, LanceVue } from './armes'
import type { Look } from './apparence'
import { EPEE } from '../sim/modele'
import { bitsDe, blesse, decoupe, fourreau, lave, Moignons, poseFourreau } from './sang'
/** poing refermé sur la hampe ou sur les rênes : le gantelet s'aligne sur ce qu'il tient (72° au plus), sans que la prise se déplace */
export function poing(j: Joute, c: Cote, nom: string): { p: V3; q: Q } | null {
  const i = IO[nom], b = c.corps[i], q = j.O(b), d = nom === 'mainD', ep = d && c.duel.lame === 'main'; if (d ? !c.tient && !ep : c.etat !== 'selle') return null; if (ep) return poingEpee(j, c); const bras = sub(BOUT[i], TETE[i]), tenu = c.lance, g = d ? j.P(tenu) : add(j.P(b), rot(q, bras)), vers = d ? rot(j.O(tenu), [0, 0, -1]) : norm(sub(add(j.P(c.crane), [0, -.10, 0]), g)), r = qlog(arc(rot(q, [0, 0, -1]), vers)), l = len(r), Q2 = l < 1e-5 ? q : qmul(axe(mul(r, 1 / l), Math.min(l, d ? 1.25 : .7)), q); return { p: sub(g, rot(Q2, bras)), q: Q2 }
}
/** main d'épée : la manchette suit l'avant-bras et la fusée traverse la paume en biais, comme une vraie prise */
function poingEpee(j: Joute, c: Cote): { p: V3; q: Q } {
  const i = IO.mainD, a = IO.avantD, bras = sub(BOUT[i], TETE[i]), g = j.P(c.epee), z = rot(j.O(c.epee), [0, 0, 1]), y = norm(rot(j.O(c.corps[a]), sub(TETE[a], BOUT[a]))), plat = (v: V3) => sub(v, mul(y, dot(v, y))), z0 = norm(add(plat(z), mul(plat(rot(j.O(c.corps[i]), [0, 0, 1])), .2)))
  const al = clamp(Math.atan2(dot(z, y), dot(z, z0)), -.7, .7), y1 = add(mul(y, Math.cos(al)), mul(z0, -Math.sin(al))), z1 = add(mul(z0, Math.cos(al)), mul(y, Math.sin(al))), q1 = arc(norm(mul(bras, -1)), y1), r = rot(q1, [0, 0, 1]), q = qmul(axe(y1, Math.atan2(dot(cross(r, z1), y1), dot(r, z1))), q1); return { p: sub(g, rot(q, bras)), q }
}
/** point du monde où les rênes passent dans le poing gauche */
export const priseRenes = (j: Joute, c: Cote): V3 => { const i = IO.mainG, m = poing(j, c, 'mainG'); return m ? add(m.p, rot(m.q, sub(BOUT[i], TETE[i]))) : add(j.P(c.corps[i]), rot(j.O(c.corps[i]), sub(BOUT[i], TETE[i]))) }
export class Cavalier {
  surcot: Surcot | null = null
  private sil!: Silhouette
  /** place du corps, tenue à jour chaque image : hors champ, ni l'image ni les ombres ne le redessinent */
  private boule = new Sphere(new Vector3(), 1.35)
  groupe = new Group(); sk!: Squelette; private sd!: Squelette; ar!: Acier; ca!: Acier; casque = new Group(); /** col de mailles : caché en vue casque */ col!: { visible: boolean }; lance!: LanceVue; ecu!: EcuVue; cimier: Group | null = null; private vp: V3 = [0, 0, 0]; private pl = [0, 0, 0, 0]; boue = 0
  constructor(readonly look: Look) { }
  static async cree(l: Look) {
    const c = new Cavalier(l), [g, a, gc, ac, ecu, sa, sc] = await Promise.all([geometrie(l.armure, PAR_NOM), acier(l.armure), geometrie(l.casque), acier(l.casque), EcuVue.cree(l), silhouette(l.armure), silhouette(l.casque)]); c.ar = a; c.ca = ac; a.regle(l); ac.regle(l)
    c.sk = new Squelette(NOMS, TETES, g.userData.os); { const p = c.sk.maille(g, a.mat); p.castShadow = false; c.groupe.add(p) } c.casque.matrixAutoUpdate = false; const mc = new Mesh(gc, ac.mat); mc.receiveShadow = true; const loin = new LOD(); loin.addLevel(tete(l.casque), 0).addLevel(new Object3D(), 25) /* au-delà de 25 m, le regard au fond de la fente ne se voit plus */; c.casque.add(mc, loin); c.groupe.add(c.casque)
    await cede() // dessous : gambison et mailles, col de mailles
    const os = g.userData.os as string[], un = NOMS.every(n => os.includes(n)); c.sd = un ? c.sk : new Squelette(NOMS, TETES); const ord = un ? os : NOMS, et = etoffeDessous(); const cou = encolure(l.armure, l.casque, ord), corps = l.armure === 'mailles' ? null : dessous(l.armure, ord), nc = corps?.index!.count ?? 0, md = c.sd.maille(corps ? enfile(corps, cou) : cou, et); md.castShadow = false /* sous les plaques : l'ombre est déjà la leur */; c.groupe.add(md)
    // une seule pièce ; le col est à la fin de la liste, on l'arrête avant en vue casque
    c.col = { get visible() { return md.geometry.drawRange.count === Infinity }, set visible(v) { md.geometry.setDrawRange(0, v ? Infinity : nc) } }; for (const o of c.groupe.children) if (o instanceof SkinnedMesh) { o.boundingSphere = c.boule; o.frustumCulled = true }
    const ro = new Color(l.capar === 'complet' ? l.c1 : l.robe).multiplyScalar(.6); for (const x of [a, ac]) x.voisin.couleur.value.copy(ro)
    await cede(); c.lance = new LanceVue(l); c.groupe.add(c.lance.groupe); c.ecu = ecu; c.groupe.add(ecu.groupe); await cede(); c.sil = new Silhouette(c.sd, ord, [g, sa], [gc, sc], ecu.silhouette, c.lance.fer?.geometry ?? null, c.lance.casse ? c.lance.long * .6 : 1e3); c.groupe.add(c.sil.maille); await cede(); c.cimier = faitCimier(l); if (c.cimier) { c.casque.add(c.cimier); await c.cimier.userData.pret; const L: Mesh[] = []; c.cimier.traverse(o => { if ((o as Mesh).isMesh && o.castShadow && !(o as any).isInstancedMesh) L.push(o as Mesh) }); for (const m of L) m.parent!.add(ombreFine(m)) /* de loin, l'ombre des plumes ne se voit pas */ } if (l.surcot) { c.surcot = await Surcot.cree(c, l); c.groupe.add(c.surcot.groupe) } return c
  }
  // --- à outrance : l'épée, son fourreau, les plaies et les membres qu'on peut perdre
  private arme: { epee: LanceVue; gaine: Group; moignons: Moignons; os: ReturnType<typeof decoupe>[]; corps: { m: any; k: number }[] } | null = null
  /** prépare (ou retire) ce que le combat à outrance ajoute au chevalier ; à faire pendant un écran noir */
  outrance(on: boolean) {
    if (on === !!this.arme) { if (on) this.propre(); return }
    if (!on) { const a = this.arme!; this.groupe.remove(a.epee.groupe, a.gaine, a.moignons.groupe); for (const c of a.corps) { c.m.maskNode = null; c.m.needsUpdate = true } this.arme = null; return }
    const epee = new LanceVue({ ...this.look, lance: 'epee' }, { avant: EPEE.pointe, arriere: EPEE.pommeau }), gaine = fourreau(garniture(this.look)), moignons = new Moignons(), os = [decoupe(), decoupe()], corps: { m: any; k: number }[] = []
    for (const o of [...this.groupe.children]) if (o instanceof SkinnedMesh) { const k = o.skeleton === this.sk.sk ? 0 : 1; corps.push({ m: o.material, k }) } epee.fer!.castShadow = true
    for (const c of corps) { c.m.maskNode = os[c.k].noeud(); c.m.needsUpdate = true } this.groupe.add(epee.groupe, gaine, moignons.groupe); this.arme = { epee, gaine, moignons, os, corps }; this.propre()
  }
  /** efface le sang et rend ses membres au chevalier */
  propre() { lave(this.ar.plaies); lave(this.ca.plaies); if (this.arme) this.arme.epee.sang.value = 0 }
  /** marque une plaie : `p` point du monde, `os` numéro d'os, `r` rayon en mètres */
  plaie(j: Joute, c: Cote, p: V3, os: number, r: number) { const b = c.corps[os], l = add(irot(j.O(b), sub(p, j.P(b))), TETE[os]); blesse(os === IO.tete ? this.ca.plaies : this.ar.plaies, l, r); if (os === IO.cou || os === IO.torse && l[1] > 1.42) blesse(this.ca.plaies, l, r) }
  /** le sang de l'autre reste sur la lame */
  rougit(k: number) { if (this.arme) this.arme.epee.sang.value = Math.min(1, this.arme.epee.sang.value + k) }
  private majArme(j: Joute, c: Cote) {
    const a = this.arme!, D = c.duel; pose(a.epee.groupe.matrix, j.P(c.epee), j.O(c.epee)); a.epee.groupe.matrixWorldNeedsUpdate = true; const [p, q] = poseFourreau(j, c); pose(a.gaine.matrix, p, q); a.gaine.matrixWorldNeedsUpdate = true; a.moignons.maj(j, c)
    a.os[0].bits.value = D.coupe ? bitsDe(D.coupe, this.sk.sk.bones.map(b => b.name)) : 0; a.os[1].bits.value = D.coupe ? bitsDe(D.coupe, this.sd.sk.bones.map(b => b.name)) : 0
  }
  maj(j: Joute, c: Cote, dt: number) {
    const pg: Record<string, { p: V3; q: Q } | null> = { mainD: poing(j, c, 'mainD'), mainG: poing(j, c, 'mainG') }; const main = (n: string) => pg[n] ?? null; poseArmure(this.sk, j, c, main); if (this.sd !== this.sk) poseArmure(this.sd, j, c, main); const ct = j.P(c.corps[IO.ventre]); this.boule.center.set(ct[0], ct[1], ct[2])
    // la monture cache une partie de l'arène dans les reflets
    const tp = j.P(c.tronc), ta = rot(j.O(c.tronc), [0, 0, -1]); for (const x of [this.ar, this.ca]) { x.voisin.centre.value.set(...tp); x.voisin.axe.value.set(...ta); x.voisin.rayon.value = .37 * this.look.taille }
    const M = (m: Matrix4, b: number, r: V3) => { const q = j.O(b); pose(m, sub(j.P(b), rot(q, r)), q) }; M(this.casque.matrix, c.corps[IO.tete], TETE[IO.tete]); this.casque.matrixWorldNeedsUpdate = true
    // l'écu passe de l'épaule au bras gauche quand on se bat à pied, et disparaît quand il est brisé
    const D = c.duel, sb = smooth(.15, .95, D.ecuBras), pe = sb > 0 ? mix3(j.P(c.ecu), j.P(c.ecuB), sb) : j.P(c.ecu), qe = sb > 0 ? slerp(j.O(c.ecu), j.O(c.ecuB), sb) : j.O(c.ecu); this.ecu.groupe.visible = D.ecuPv > 0; if (this.arme && c.epee) this.majArme(j, c)
    pose(this.ecu.groupe.matrix, pe, qe); this.ecu.groupe.matrixWorldNeedsUpdate = true; pose(this.lance.groupe.matrix, j.P(c.lance), j.O(c.lance)); this.lance.groupe.matrixWorldNeedsUpdate = true; this.lance.coupeA(c.brisee ? c.longueur : 99); this.lance.bouge(dt); this.sil.maj(D.ecuPv > 0 ? [pe, qe] : [[0, -9, 0], qe], [j.P(c.lance), j.O(c.lance)], !c.brisee, this.lance.flexion.value)
    // les plumes traînent derrière les mouvements de la tête
    if (this.cimier) { const p = j.P(c.corps[IO.tete]), q = j.O(c.corps[IO.tete]), v: V3 = [(p[0] - this.vp[0]) / dt, (p[1] - this.vp[1]) / dt, (p[2] - this.vp[2]) / dt], l = irotV(q, v); if (Math.hypot(...v) < 60) { for (let a = 0; a < 2; a++) { const but = a ? -l[0] * .05 : l[2] * -.045 + l[1] * .05; this.pl[a + 2] += ((but - this.pl[a]) * 140 - this.pl[a + 2] * 9) * Math.min(dt, .03); this.pl[a] += this.pl[a + 2] * Math.min(dt, .03) } const k = this.look.cimier === 'plumes' || this.look.cimier === 'panache' ? .55 : .05; this.cimier.rotation.set(this.pl[0] * k, 0, this.pl[1] * k) } this.vp = p }
    this.ar.boue.value = this.ca.boue.value = this.ecu.boue.value = this.boue; this.surcot?.maj(j, c, dt, this)
  }
  /** œil du cavalier */
  oeil(j: Joute, c: Cote): { p: V3; q: Q } { const b = c.corps[IO.tete], q = j.O(b); return { p: add(j.P(b), rot(q, sub([0, 1.692, -.068], TETE[IO.tete]))), q } }
}
/** met deux géométries bout à bout, dans l'ordre */
const enfile = (a: BufferGeometry, b: BufferGeometry) => { const g = mergeGeometries([a, b])!; g.computeBoundingSphere(); return g }
const irotV = (q: Q, v: V3) => rot([q[0], -q[1], -q[2], -q[3]], v)
