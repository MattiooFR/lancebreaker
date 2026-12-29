/** Toiles : auvents, tentures, bannières, oriflammes, pavillons. Peinture héraldique procédurale + vraies ondes de vent (avec vitesse correcte). */
import { BufferAttribute, BufferGeometry, DoubleSide, MeshStandardNodeMaterial, Vector3, type DataTexture } from 'three/webgpu'
import { t, type Noeud } from './outils'
import { U } from './etat'

const { Fn, attribute, float, vec2, vec3, vec4, texture, positionLocal, positionPrevious, normalLocal, uv, mix, smoothstep, step, abs, sin, cos, fract, floor, max, min, dot, varying, cameraViewMatrix, positionWorld, cameraPosition, uniformArray, int, mod, fwidth, transformNormalToView, faceDirection } = t

/** Motifs : 0 uni, 1 rayures verticales, 2 fascé, 3 bandé, 4 écartelé, 5 chevronné, 6 losangé, 7 parti, 8 bordure seule, 9 tapisserie/autre */
export interface Pose { maison: number; motif: number; meuble: number; souple: number; phase?: number; usure?: number; ao?: number }

/** Maisons invitées (couleurs passées, teintures naturelles) après les deux jouteurs (0 et 1) */
export const INVITES: [number[], number[]][] = [
  [[0.235, 0.026, 0.024], [0.52, 0.36, 0.13]], [[0.030, 0.050, 0.115], [0.50, 0.37, 0.16]], [[0.29, 0.165, 0.035], [0.055, 0.042, 0.040]],
  [[0.050, 0.095, 0.050], [0.50, 0.43, 0.29]], [[0.47, 0.41, 0.32], [0.215, 0.032, 0.030]], [[0.085, 0.036, 0.060], [0.47, 0.36, 0.19]], [[0.48, 0.43, 0.35], [0.40, 0.35, 0.27]],
]

interface Tas { p: number[]; n: number[]; u: number[]; a: number[]; b: number[]; i: number[] }

export class Tisserand {
  private readonly tas = new Map<string, Tas>()
  /** nappe : fonction (u,v) -> position ; pose(u,v) donne la souplesse locale */
  nappe(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], o: Pose, dims: [number, number], souple: (u: number, v: number) => number = () => 1, cle?: string): void {
    const c = f(0.5, 0.5), k = cle ?? `${c[0] < -3 ? 'g' : c[0] > 3 ? 'd' : 'c'}${Math.floor((c[2] + 20) / 40)}`
    let m = this.tas.get(k); if (!m) this.tas.set(k, (m = { p: [], n: [], u: [], a: [], b: [], i: [] }))
    const base = m.p.length / 3, e = 1e-3, A = new Vector3(), B = new Vector3(), ph = o.phase ?? (c[0] * 3.1 + c[2] * 1.7)
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, q = f(u, v), du = f(Math.min(1, u + e), v), du0 = f(Math.max(0, u - e), v), dv = f(u, Math.min(1, v + e)), dv0 = f(u, Math.max(0, v - e))
      A.set(du[0] - du0[0], du[1] - du0[1], du[2] - du0[2]); B.set(dv[0] - dv0[0], dv[1] - dv0[1], dv[2] - dv0[2]); A.cross(B).normalize()
      m.p.push(...q); m.n.push(A.x, A.y, A.z); m.u.push(u, v)
      m.a.push(o.maison, o.motif, o.meuble, o.souple * souple(u, v)); m.b.push(ph, dims[0], dims[1], o.ao ?? 1)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i, w = q + nu + 1; m.i.push(q, q + 1, w, q + 1, w + 1, w) }
  }

  geometries(): BufferGeometry[] {
    return [...this.tas.values()].map((m) => {
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(m.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(m.n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(m.u), 2))
      g.setAttribute('pose', new BufferAttribute(new Float32Array(m.a), 4)); g.setAttribute('cote', new BufferAttribute(new Float32Array(m.b), 4)); g.setIndex(m.i)
      g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere!.radius += 0.6; return g
    })
  }
}

const INV = uniformArray(INVITES.flatMap(([a, b]) => [new Vector3(...a as [number, number, number]), new Vector3(...b as [number, number, number])]))

/** Couleur peinte d'une toile. q = position en mètres sur la toile, d = dimensions, w = (maison, motif, meuble). */
export function peinture(uvn: Noeud, d: Noeud, w: Noeud, herald: DataTexture, bruit: DataTexture): { teinte: Noeud; meuble: Noeud } {
  // teintures végétales passées : aucune couleur d'imprimerie, même si le joueur en choisit une
  const passe = (c: Noeud): Noeud => { const l = dot(c, vec3(0.3, 0.6, 0.1)); return min(mix(vec3(l.mul(1.08), l, l.mul(0.86)), c, 0.80).mul(0.86).add(0.006), vec3(0.58, 0.54, 0.46)) }
  const m = w.x.add(0.5).floor(), mo = w.y.add(0.5).floor(), me = w.z.add(0.5).floor()
  const inv = max(m.sub(2), 0).mul(2), estInv = m.greaterThan(1.5)
  const c1 = passe(estInv.select(INV.element(int(inv)), U.maisons.element(int(m.mul(2))))), c2 = passe(estInv.select(INV.element(int(inv.add(1))), U.maisons.element(int(m.mul(2).add(1)))))
  const q = uvn.mul(d), B = texture(bruit)
  // main levée : les limites peintes ondulent un peu
  const tr = B.sample(q.mul(0.55)).rg.sub(0.5).mul(0.035), p = q.add(tr)
  const bande = (x: Noeud, pas: Noeud): Noeud => { const s = x.div(pas), f = abs(fract(s).sub(0.5)), l = max(fwidth(s), 0.004); return smoothstep(float(0.25).sub(l), float(0.25).add(l), f) }
  const rv = bande(p.x, 0.62), rf = bande(p.y, 0.56), rb = bande(p.x.add(p.y).mul(0.7071), 0.6)
  const ec = step(0.5, uvn.x.add(tr.x)), ef = step(0.5, uvn.y.add(tr.y)), quart = abs(ec.sub(ef))
  const ch = bande(p.y.add(abs(p.x.sub(d.x.mul(0.5))).mul(0.8)), 0.75)
  const lo = bande(p.x.add(p.y.mul(0.62)), 0.72), lo2 = bande(p.x.sub(p.y.mul(0.62)), 0.72), los = abs(lo.sub(lo2))
  const bor = max(step(min(uvn.x, uvn.x.oneMinus()).mul(d.x), 0.11), step(min(uvn.y, uvn.y.oneMinus()).mul(d.y), 0.11))
  const choix = (k: number, v: Noeud): Noeud => mo.equal(k).select(v, 0)
  const s = choix(1, rv).add(choix(2, rf)).add(choix(3, rb)).add(choix(4, quart)).add(choix(5, ch)).add(choix(6, los)).add(choix(7, ec)).add(choix(8, bor))
  // meuble (lion, aigle, lys…) centré, tiré de la planche héraldique 4 x 3
  const cote = min(min(d.x, d.y).mul(0.78), 1.35), l = q.sub(d.mul(0.5)).div(cote).add(0.5)
  const dedans = step(0.02, l.x).mul(step(l.x, 0.98)).mul(step(0.02, l.y)).mul(step(l.y, 0.98)), a = max(me, 0)
  const H = texture(herald).sample(vec2(mod(a, 4).add(l.x.clamp(0.02, 0.98)).div(4), floor(a.div(4)).add(l.y.clamp(0.02, 0.98)).div(3))).r
  const meuble = smoothstep(0.35, 0.65, H).mul(dedans).mul(step(-0.5, me))
  const fond = mix(c1, c2, s)
  // sur un fond mêlé, le meuble prend la couleur opposée
  const cm = mix(c2, c1, mix(s, float(0), step(0.5, abs(mo.sub(7)).mul(abs(mo.sub(4))).clamp(0, 1))))
  return { teinte: mix(fond, cm, meuble), meuble }
}

/** Ondes du vent sur une toile tenue : déplacement le long de la normale, au temps donné. */
const onde = (q: Noeud, ph: Noeud, tps: Noeud): Noeud => {
  const T = tps.mul(U.force)
  return sin(q.x.mul(2.1).add(ph).sub(T.mul(2.3))).mul(0.5).add(sin(q.y.mul(3.3).add(q.x.mul(1.1)).add(ph.mul(1.7)).sub(T.mul(3.4))).mul(0.3)).add(sin(q.x.mul(6.3).sub(q.y.mul(2.2)).add(ph.mul(2.3)).sub(T.mul(6.1))).mul(0.12))
    .mul(sin(T.mul(0.37).add(ph)).mul(0.3).add(0.8))
}

export interface JeuTissu { herald: DataTexture; bruit: DataTexture; toileN: DataTexture }

/** Finitions communes : trame, saletés, lumière qui traverse la toile. */
export function habille(m: MeshStandardNodeMaterial, j: JeuTissu, uvn: Noeud, d: Noeud, w: Noeud, normaleMonde: Noeud, ao: Noeud, transl: number): void {
  const { teinte, meuble } = peinture(uvn, d, w, j.herald, j.bruit), q = uvn.mul(d), B = texture(j.bruit), Tr = texture(j.toileN)
  const tache = B.sample(q.mul(0.21).add(w.x.mul(0.31))).r, gr = B.sample(q.mul(1.3)), bas = smoothstep(0.70, 1.05, uvn.y.add(tache.sub(0.5).mul(0.6)))
  // trame : fils plus sombres dans les creux, quelques gros fils irréguliers
  const tr = Tr.sample(q.mul(2.6)), fil = B.sample(vec2(q.x.mul(9), q.y.mul(0.35))).b.add(B.sample(vec2(q.x.mul(0.35), q.y.mul(9))).b).sub(1)
  const trame = tr.a.sub(0.5).mul(0.75).add(fil.mul(0.42)).add(1)
  let c = teinte.mul(mix(0.70, 1.14, tache)).mul(mix(0.84, 1.08, gr.b)).mul(trame.clamp(0.5, 1.5))
  // décoloration par le soleil et la pluie, en coulures verticales
  const coule = B.sample(vec2(q.x.mul(0.8).add(w.x), q.y.mul(0.09))).g; c = mix(c, c.mul(0.7).add(vec3(0.055, 0.048, 0.036)), smoothstep(0.55, 0.85, coule).mul(0.5))
  c = mix(c, c.mul(vec3(0.62, 0.52, 0.42)), bas.mul(0.6))
  const fin = B.sample(q.mul(4.7).add(w.x)), mont = smoothstep(0.45, 1.05, uvn.y), gicle = smoothstep(0.60, 0.90, fin.b.mul(0.50).add(gr.b.mul(0.18)).add(mont.mul(0.36))).mul(mont).mul(smoothstep(2.2, 0.9, positionWorld.y))
  c = mix(c, c.mul(0.30).add(vec3(0.040, 0.029, 0.019)), gicle.mul(0.80))
  // ourlet cousu
  const bord = min(min(uvn.x, uvn.x.oneMinus()).mul(d.x), min(uvn.y, uvn.y.oneMinus()).mul(d.y)), ourlet = smoothstep(0.0045, 0.0015, abs(bord.sub(0.028))); c = c.mul(ourlet.mul(0.38).oneMinus())
  c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.06)
  // toile trempée : plus sombre et plus brillante, surtout dans le bas et le long des coulures
  const trempe = U.sol.w.mul(smoothstep(0.25, 0.7, coule.mul(0.6).add(uvn.y.mul(0.35)).add(tache.mul(0.25))).mul(0.45).add(0.55)); c = c.mul(mix(vec3(1), vec3(0.37, 0.38, 0.40), trempe))
  m.colorNode = c
  m.roughnessNode = mix(float(0.90), float(0.38), trempe).sub(meuble.mul(0.10))
  m.aoNode = ao
  const pli = B.sample(vec2(q.x.mul(0.9), q.y.mul(0.22))).rg.sub(0.5), froisse = B.sample(q.mul(0.62).add(0.21)).rg.sub(0.5)
  const tx = tr.rg.sub(0.5), nx = tx.x.mul(1.15).add(pli.x.mul(0.40)).add(froisse.x.mul(0.42)), ny = tx.y.mul(1.15).add(pli.y.mul(0.16)).add(froisse.y.mul(0.34))
  const tg = vec3(normaleMonde.z, 0, normaleMonde.x.negate()).add(vec3(0.0001, 0, 0)).normalize()
  const n = normaleMonde.add(tg.mul(nx)).add(vec3(0, ny, 0)).normalize()
  m.normalNode = cameraViewMatrix.transformDirection(n)
  // toile à contre-jour : le soleil traverse, plus fort si l'on regarde vers lui
  const v = positionWorld.sub(cameraPosition).normalize(), face = dot(n, U.soleil), vers = max(dot(v, U.soleil), 0)
  const trav = max(face.negate(), 0).mul(0.75).add(0.12).mul(vers.pow(3).mul(1.3).add(0.45))
  m.emissiveNode = c.mul(c.add(0.25)).mul(U.couleurSoleil).mul(trav).mul(transl / Math.PI).mul(ao)
}

/** Matière des toiles fusionnées (auvents, tentures, tentes). */
export function matiereToile(j: JeuTissu, transl = 0.9): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide })
  const pose = attribute('pose', 'vec4'), cote = attribute('cote', 'vec4')
  const q0 = uv().mul(cote.yz)
  m.positionNode = Fn(() => {
    const base = positionLocal.toVar(), n = normalLocal
    const s = pose.w
    positionPrevious.assign(base.add(n.mul(onde(q0, cote.x, U.tempsPrec).mul(s))))
    return base.add(n.mul(onde(q0, cote.x, U.temps).mul(s)))
  })()
  const e = 0.12, inc = varying(Fn(() => vec3(onde(q0.add(vec2(e, 0)), cote.x, U.temps).sub(onde(q0.sub(vec2(e, 0)), cote.x, U.temps)), onde(q0.add(vec2(0, e)), cote.x, U.temps).sub(onde(q0.sub(vec2(0, e)), cote.x, U.temps)), 0).mul(pose.w).div(2 * e))())
  const nv = varying(normalLocal), wv = varying(pose), dv = varying(cote)
  const nm = nv.normalize().mul(faceDirection)
  // tangente horizontale approchée de la toile
  const tg = vec3(nm.z, 0, nm.x.negate()).add(vec3(0.0001, 0, 0)).normalize()
  habille(m, j, uv(), dv.yz, wv, nm.sub(tg.mul(inc.x)).sub(vec3(0, inc.y, 0)).normalize(), dv.w, transl)
  return m
}
void vec4; void cos; void transformNormalToView
