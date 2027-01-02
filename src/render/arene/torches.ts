/** Feux de la nuit : une seule « lumière » qui évalue, pour chaque point, les quatre torches les plus proches des deux rangées. Aucune ne porte d'ombre. Toujours visible pour three, même de jour (tests/lumieres.test.ts). */
import { AdditiveBlending, AnalyticLightNode, BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Light, Mesh, MeshBasicNodeMaterial, type DataTexture, type NodeBuilder } from 'three/webgpu'
import { t, type Noeud } from './outils'
import { U } from './etat'
import type { Torche } from './enceinte'

const { If, Loop, attribute, float, vec2, vec3, vec4, uv, texture, positionGeometry, positionWorld, cameraViewMatrix, roughness, varying, mix, smoothstep, max, sin, floor, fract, mrt, dot } = t

/** Deux rangées de torches ; aux deux bouts, là où les cavaliers attendent, elles deviennent de grands braseros plus proches de la piste. */
export const RANGEE = { x: 7, z0: -52, pas: 8, n: 14, y: 2.72, xb: 4.5, yb: 1.85, bout: 40, force: 3.1 }
const COULEUR = [1, 0.46, 0.14]

/** Vacillement propre à chaque torche. */
const vacille = (id: Noeud): Noeud => { const p = U.temps.add(id.mul(7.31)); return sin(p.mul(9.7)).mul(0.07).add(sin(p.mul(23.1).add(id)).mul(0.05)).add(sin(p.mul(3.3).add(id.mul(2))).mul(0.10)).add(0.92) }

export class Torcheres extends Light { readonly isTorcheres = true; constructor() { super(0xffffff, 1); (this as { type: string }).type = 'Torcheres' } }

class NoeudTorcheres extends (AnalyticLightNode as unknown as new (l: Light) => Noeud) {
  static get type(): string { return 'NoeudTorcheres' }
  setup(builder: NodeBuilder): void {
    const poli = roughness.toVar()
    const p = positionWorld, k = p.z.sub(RANGEE.z0).div(RANGEE.pas), b = floor(k)
    // de jour aussi, derrière une question : une lumière de plus ou de moins ferait refaire tous les programmes, 90 à la première nuit, 27 s figées dans Firefox. Une boucle et non quatre copies : le chargement n'en est pas plus long.
    If(U.torches.greaterThan(0), () => { Loop(4, ({ i: q }: Noeud) => {
      const s = q.lessThan(2).select(-1, 1), i = b.add(float(q.mod(2))), z = i.mul(RANGEE.pas).add(RANGEE.z0), dedans = max(i.negate(), i.sub(RANGEE.n - 1)).lessThan(0.5).select(1, 0), id = i.add(s.mul(20))
      const g = smoothstep(RANGEE.bout - 0.1, RANGEE.bout, z.abs()), v = vec3(mix(RANGEE.x, RANGEE.xb, g).mul(s), mix(RANGEE.y, RANGEE.yb, g), z).add(vec3(sin(U.temps.mul(11).add(id)).mul(0.03), sin(U.temps.mul(8.3).add(id.mul(3))).mul(0.05), 0)).sub(p), d2 = dot(v, v)
      // s'éteint avant que la voisine ne prenne sa place : aucun saut quand on avance
      const fen = smoothstep(RANGEE.pas, RANGEE.pas * 0.45, v.z.abs()), att = fen.mul(dedans).mul(vacille(id)).div(d2.add(0.9)).mul(U.torches).mul(mix(1, RANGEE.force, g))
      // largeur du feu vue du point éclairé : l'éclat sur le métal s'étale et perd sa pointe brûlée
      roughness.assign(poli.mul(poli).add(mix(0.17, 1.2, g).div(d2.add(0.05).sqrt().mul(1.35))).clamp(0, 1).sqrt())
      ;(builder as Noeud).lightsNode.setupDirectLight(builder, this, { lightDirection: cameraViewMatrix.transformDirection(v.normalize()), lightColor: vec3(COULEUR[0], COULEUR[1], COULEUR[2]).mul(att) })
    }); roughness.assign(poli) })
  }
}
;(Torcheres as unknown as { registerNode(n: unknown): void }).registerNode(NoeudTorcheres)

export function flammes(torches: Torche[], bruit: DataTexture): Mesh {
  const g = new InstancedBufferGeometry(), a = new Float32Array(torches.length * 4); torches.forEach((q, i) => a.set([q.x, q.grand ? 1.12 : 2.32, q.z, Math.round((q.z - RANGEE.z0) / RANGEE.pas) + Math.sign(q.x) * 20], i * 4))
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('lieu', new InstancedBufferAttribute(a, 4)); g.instanceCount = torches.length
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }), li = attribute('lieu', 'vec4'), P = positionGeometry
  const o = U.camera.xz.sub(li.xz).normalize(), id = varying(li.w), gr = smoothstep(2, 1.5, li.y), L = mix(0.78, 1.9, gr), H = mix(1.05, 1.95, gr)
  m.positionNode = vec3(li.x.add(o.y.mul(P.x.mul(L))), li.y.add(P.y.mul(H)).sub(0.06), li.z.sub(o.x.mul(P.x.mul(L)))).add(vec3(U.vent.x, 0, U.vent.y).mul(P.y.mul(P.y)).mul(U.force.mul(0.16)))
  // langues de feu : deux couches de bruit qui montent, tordues, plus étroites vers le haut
  const u = uv(), B = texture(bruit), h = u.y, n1 = B.sample(vec2(u.x.mul(0.16).add(id.mul(0.37)), h.mul(0.17).sub(U.temps.mul(0.42)))).r, n2 = B.sample(vec2(u.x.mul(0.42).add(id.mul(0.71)), h.mul(0.34).sub(U.temps.mul(0.83)))).g
  const x = u.x.sub(0.5).add(n1.sub(0.5).mul(h).mul(0.62)).add(n2.sub(0.5).mul(h).mul(0.20)), large = mix(0.19, 0.015, h.pow(0.8)).mul(smoothstep(0, 0.12, h).mul(0.45).add(0.55))
  const d = float(1).sub(x.abs().div(large)), haut = float(1).sub(h.mul(1.12)).add(n2.sub(0.5).mul(0.75)).add(vacille(id).sub(0.92))
  const f = smoothstep(0, 0.75, d).mul(smoothstep(0, 0.35, haut)).mul(smoothstep(0, 0.05, h)).mul(n2.mul(0.7).add(0.62))
  const halo = max(float(1).sub(u.sub(vec2(0.5, 0.30)).mul(vec2(2.05, 1.65)).length()), 0).pow(3).mul(0.10)
  m.colorNode = mix(vec3(2.6, 0.36, 0.02), vec3(8.5, 3.4, 0.62), f.pow(1.6)).mul(f).add(vec3(2.6, 1.0, 0.25).mul(halo)).mul(U.torches.min(1)); m.opacityNode = float(1)
  m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) })
  void fract
  const me = new Mesh(g, m); me.frustumCulled = false; me.renderOrder = 19; me.name = 'flammes'; return me
}
