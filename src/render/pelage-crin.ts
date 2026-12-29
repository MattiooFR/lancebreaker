// Matière des crins (crinière, toupet, queue, fanons) : rubans couverts de brins, bords découpés brin par brin, deux reflets et contre-jour.
import { Color, DoubleSide, MeshPhysicalNodeMaterial, type Texture } from 'three/webgpu'
import { T } from './matieres'
import { image } from './modeles'
import { U } from './arene/etat'
import { brins } from './pelage-lumiere'
/* eslint-disable @typescript-eslint/no-explicit-any */
const { float, vec2, vec3, mix, smoothstep, clamp, texture, uniform, normalize, exp2, log2, max, dFdx, dFdy, dot } = T
export const BANDES = 8
export const planche = () => image('../pelage/crins.webp', false)
/** bande : numéro de la mèche dans la planche ; u, v : en travers et le long ; alea, couche : 0 à 1 ; sens, cote, nor : repère de la caméra */
export function matiereCrin(t: Texture, couleur: string, o: { bande: any; u: any; v: any; alea: any; couche: any; sens: any; cote: any; nor: any; racine?: any; clair?: number }) {
  const m = new MeshPhysicalNodeMaterial({ side: DoubleSide }), co = uniform(new Color(couleur)), st = vec2(o.bande.add(o.u.mul(.96).add(.02)).div(BANDES), o.v.mul(.985).add(.004)), s = texture(t, st).toVar()
  // au loin, les brins plus fins qu'un point d'image sont épaissis au lieu de disparaître
  const dx = dFdx(st).mul(vec2(2048, 1024)), dy = dFdy(st).mul(vec2(2048, 1024)), lod = log2(max(max(dot(dx, dx), dot(dy, dy)), 1)).mul(.5), a = s.g.mul(lod.mul(.42).add(1)), tr = T.interleavedGradientNoise(T.screenCoordinate.xy.add(T.time.mul(61).fract().mul(47))).sub(.5)
  m.opacityNode = clamp(a.sub(.42).add(tr.mul(smoothstep(.0, 2.5, lod).mul(.42).add(.16))).add(.5), 0, 1).mul(T.step(s.r.mul(7.3).add(o.alea.mul(5)).fract().mul(o.racine ?? .07), o.v)); m.alphaTest = .5
  const lum = dot(co, vec3(.3, .59, .11)), var_ = exp2(s.r.sub(.62).mul(mix(2.1, 1.1, smoothstep(.0, .35, lum))).add(o.alea.sub(.5).mul(.55)))
  m.colorNode = co.add(vec3(.0064, .0057, .0053).mul(smoothstep(.05, .0, lum))).mul(o.clair ?? 1).mul(var_).mul(mix(.62, 1.22, smoothstep(0, .9, o.v))).mul(mix(.55, 1.05, s.b)).mul(mix(1, .55, U.sol.w)); m.roughness = .5; m.metalness = 0; m.specularIntensity = .35
  m.aoNode = mix(.38, 1, clamp(o.couche.mul(.75).add(s.b.mul(.35)), 0, 1)); m.normalNode = normalize(o.nor)
  if (o.clair) (m as any).receivedShadowPositionNode = T.positionWorld.add(T.normalWorldGeometry.mul(.03)) // poils posés sur la peau : elle ne leur fait pas d'ombre
  brins(m, { sens: normalize(o.sens).add(normalize(o.cote).mul(s.r.sub(.62).mul(.30).add(o.alea.sub(.5).mul(.12)))), poil: float(1), rug: mix(.20, .27, o.alea).mul(mix(1, .72, U.sol.w)) /* trempé : reflet plus serré */, decal: s.r.sub(.62).mul(2.6).clamp(-1, 1), contre: .8, couche: 0, eclat: mix(.62, .75, smoothstep(.01, .2, lum)) }); return m
}
