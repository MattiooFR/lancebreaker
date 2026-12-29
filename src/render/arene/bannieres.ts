/** Bannières et oriflammes au vent : maillages instanciés, une fonction de battement commune aux deux instants (image courante et précédente). */
import { BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { t, type Noeud } from './outils'
import { U } from './etat'
import { habille, type JeuTissu } from './tissus'

const { Fn, attribute, float, vec2, vec3, positionLocal, positionPrevious, uv, sin, cos, varying, cross, mix, smoothstep, faceDirection, max, abs, atan } = t

export interface Banniere { x: number; y: number; z: number; l: number; h: number; maison: number; motif: number; meuble: number; genre: 'mat' | 'gonfanon'; cap?: number; queue?: number }

/** Point d'un drapeau. s = 0 à la hampe, 1 au bout ; v = 0 en haut, 1 en bas. */
const battement = (s: Noeud, v: Noeud, taille: Noeud, ph: Noeud, T: Noeud): Noeud => {
  const w = T.mul(U.force.mul(0.35).add(0.65)), f = U.force.clamp(0.3, 1.6)
  const souffle = sin(w.mul(0.53).add(ph)).mul(0.22).add(sin(w.mul(1.31).add(ph.mul(2.1))).mul(0.12))
  const L = taille.x, x = s.mul(L)
  const k1 = x.mul(2.6).sub(w.mul(5.2)).add(ph).add(v.mul(0.9)), k2 = x.mul(5.7).sub(w.mul(9.7)).add(ph.mul(1.9)).sub(v.mul(1.6)), k3 = x.mul(1.2).sub(w.mul(2.1)).add(ph.mul(0.7)).add(v.mul(1.9))
  const amp = smoothstep(0, 0.9, s).mul(0.75).add(s.mul(0.25))
  const lat = sin(k1).mul(0.13).add(sin(k2).mul(0.045)).add(sin(k3).mul(0.11)).mul(amp).mul(L.mul(0.55).add(0.35))
  // la toile retombe quand le vent faiblit et se raccourcit quand elle ondule
  const tombe = s.mul(s).mul(L).mul(float(0.55).sub(f.mul(0.32)).sub(souffle.mul(0.5))).max(0)
  const av = x.mul(float(0.93).sub(sin(k1).pow(2).mul(amp).mul(0.10))).sub(tombe.mul(0.28))
  return vec3(av, v.negate().mul(taille.y).sub(tombe).add(sin(k3.add(1)).mul(0.035).mul(amp)), lat)
}
const pendu = (s: Noeud, v: Noeud, taille: Noeud, ph: Noeud, T: Noeud): Noeud => {
  const w = T.mul(U.force.mul(0.3).add(0.7)), a = v.mul(v)
  const lat = sin(w.mul(1.7).add(ph)).mul(0.10).add(sin(w.mul(0.61).add(ph.mul(1.3))).mul(0.12)).add(0.10).mul(a).add(sin(v.mul(4.2).sub(w.mul(3.6)).add(s.mul(2.4)).add(ph)).mul(0.045).mul(v)).add(sin(s.mul(7).add(ph)).mul(0.018).mul(v)).mul(U.force)
  return vec3(s.sub(0.5).mul(taille.x).mul(float(1).sub(a.mul(0.05))), v.negate().mul(taille.y).add(a.mul(abs(lat)).mul(0.12)), lat)
}

export function bannieres(liste: Banniere[], j: JeuTissu): Group {
  const g = new Group(); g.name = 'bannieres'
  for (const genre of ['mat', 'gonfanon'] as const) {
    const L = liste.filter((b) => b.genre === genre); if (!L.length) continue
    const plan = new PlaneGeometry(1, 1, genre === 'mat' ? 30 : 10, genre === 'mat' ? 14 : 22), geo = new InstancedBufferGeometry()
    geo.setIndex(plan.index); geo.setAttribute('position', plan.getAttribute('position')); geo.setAttribute('uv', plan.getAttribute('uv')); geo.setAttribute('normal', plan.getAttribute('normal'))
    geo.instanceCount = L.length
    const lieu = new Float32Array(L.length * 4), taille = new Float32Array(L.length * 4), pose = new Float32Array(L.length * 4)
    L.forEach((b, i) => { lieu.set([b.x, b.y, b.z, (i * 2.399) % 6.283], i * 4); taille.set([b.l, b.h, b.cap ?? 0, b.queue ?? 0], i * 4); pose.set([b.maison, b.motif, b.meuble, 0], i * 4) })
    geo.setAttribute('lieu', new InstancedBufferAttribute(lieu, 4)); geo.setAttribute('taille', new InstancedBufferAttribute(taille, 4)); geo.setAttribute('pose', new InstancedBufferAttribute(pose, 4))
    const m = new MeshStandardNodeMaterial({ side: DoubleSide })
    const li = attribute('lieu', 'vec4'), ta = attribute('taille', 'vec4'), po = attribute('pose', 'vec4')
    const f = genre === 'mat' ? battement : pendu
    // cap : direction du vent pour les drapeaux, orientation fixe pour les gonfanons
    const cap = genre === 'mat' ? atan(U.vent.y, U.vent.x).add(sin(U.temps.mul(0.21).add(li.w)).mul(0.16)) : ta.z
    const capP = genre === 'mat' ? atan(U.vent.y, U.vent.x).add(sin(U.tempsPrec.mul(0.21).add(li.w)).mul(0.16)) : ta.z
    const tourne = (p: Noeud, c: Noeud): Noeud => vec3(p.x.mul(cos(c)).sub(p.z.mul(sin(c))), p.y, p.x.mul(sin(c)).add(p.z.mul(cos(c))))
    const s = uv().x, v = uv().y.oneMinus()
    // queue fendue ou effilée : le bas (ou le bout) se resserre en deux pointes
    const forme = (S: Noeud, V: Noeud): Noeud[] => genre === 'mat'
      ? [S, mix(V, V.sub(0.5).mul(float(1).sub(S.mul(0.62))).add(0.5), ta.w)]
      : [S, V.mul(float(1).sub(ta.w.mul(0.16).mul(smoothstep(0.32, 0, abs(abs(S.sub(0.5)).sub(0.25)).mul(-1).add(0.25)))))]
    const point = (S: Noeud, V: Noeud, T: Noeud, c: Noeud): Noeud => { const [a, b] = forme(S, V); return tourne(f(a, b, ta.xy, li.w, T), c).add(li.xyz) }
    m.positionNode = Fn(() => { positionPrevious.assign(point(s, v, U.tempsPrec, capP)); void positionLocal; return point(s, v, U.temps, cap) })()
    const e = 0.02
    const nm = varying(Fn(() => cross(point(s, v.sub(e), U.temps, cap).sub(point(s, v.add(e), U.temps, cap)), point(s.add(e), v, U.temps, cap).sub(point(s.sub(e), v, U.temps, cap))).normalize())())
    habille(m, j, vec2(s, v), varying(ta).xy, varying(po), nm.normalize().mul(faceDirection).negate(), float(1), 1.15)
    const me = new Mesh(geo, m); me.frustumCulled = false; me.castShadow = me.receiveShadow = true; me.name = `bannieres-${genre}`; g.add(me)
  }
  return g
}
void max; void BufferAttribute
