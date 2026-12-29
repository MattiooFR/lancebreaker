// Ombrage du poil et du crin : chaque brin est un cylindre translucide. Reflet blanc décalé vers la racine, reflet coloré décalé vers la pointe,
// lumière qui traverse à contre-jour (Marschner, forme de Karis). La peau nue, la corne et le cuir gardent l'ombrage habituel.
import { PhysicalLightingModel, type MeshPhysicalNodeMaterial } from 'three/webgpu'
import { T } from './matieres'
const { float, vec3, dot, normalize, mix, max, sqrt, exp, pow, asin, cos, abs, smoothstep, clamp, normalView, positionViewDirection, diffuseColor, roughness, cameraWorldMatrix } = T
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Brins {
  /** direction du brin, repère de la caméra, vers la pointe */ sens: any
  /** 1 = poil, 0 = peau, corne, écume */ poil: any
  /** largeur du reflet le long du brin (0,1 mouillé à 0,45 mat) */ rug: any
  /** décalage propre à chaque brin, -1 à 1 */ decal: any
  /** part de lumière qui traverse le brin à contre-jour */ contre: any
  /** 1 = poil couché sur un corps opaque, 0 = crin libre */ couche: number
  /** force des reflets */ eclat: any
}
const gauss = (b: any, x: any) => exp(x.mul(x).div(b.mul(b)).mul(-.5)).div(b.mul(2.5066))
export class LumiereBrins extends PhysicalLightingModel {
  private t: any; private sv: any; private vp: any; private r: any
  constructor(private b: Brins) { super() }
  start(builder: any) { this.t = normalize(this.b.sens).toVar(); this.sv = dot(this.t, positionViewDirection).toVar(); this.vp = positionViewDirection.sub(this.t.mul(this.sv)).toVar(); this.r = float(this.b.rug).toVar(); super.start(builder) }
  direct(d: any, builder?: any) {
    const { lightDirection: L, lightColor: C, reflectedLight: R } = d, b = this.b, p = float(b.poil), V = positionViewDirection, t = this.t, sv = this.sv, sl = dot(t, L).toVar(), alb = diffuseColor.rgb, nl = dot(normalView, L).toVar(), vl = dot(V, L).toVar()
    super.direct({ ...d, lightColor: C.mul(p.oneMinus()) } as any, builder as any)
    const lp = L.sub(t.mul(sl)), cphi = clamp(dot(lp, this.vp).div(sqrt(dot(lp, lp).mul(dot(this.vp, this.vp)).add(1e-4))), -1, 1).toVar(), ch = sqrt(clamp(cphi.mul(.5).add(.5), 0, 1)).toVar(), cd = max(cos(abs(asin(clamp(sv, -.999, .999)).sub(asin(clamp(sl, -.999, .999)))).mul(.5)), .15).toVar(), s = sl.add(sv), dc = float(b.decal).mul(.055)
    const F = (c: any) => float(.0465).add(pow(clamp(float(1).sub(c), 0, 1), 5).mul(.9535)), rr = this.r
    // reflet de surface, reflet interne coloré
    const spR = gauss(max(rr.mul(ch).mul(1.414), .05), s.add(.075).add(dc)).mul(ch).mul(b.couche ? .16 : .19).mul(F(sqrt(clamp(vl.mul(.5).add(.5), 0, 1)))).mul(vec3(1, .93, .85)), f2 = F(cd.mul(.5)), spT = gauss(rr.mul(1.9), s.sub(.13).add(dc)).mul(exp(cphi.mul(17).sub(16.78)).add(b.couche ? .16 : .05)).mul(f2.oneMinus().pow(2)).mul(f2).mul(pow(max(alb, vec3(.004)), vec3(float(.8).div(cd)))).mul(1.35)
    // lumière traversante
    const h2 = ch.mul(cphi.mul(-.8).add(.6).mul(.645).add(1)), ft = F(cd.mul(sqrt(clamp(h2.mul(h2).oneMinus(), 0, 1)))), tt = gauss(rr.mul(.9), s.add(-.035)).mul(exp(cphi.mul(-3.65).sub(3.98))).mul(ft.oneMinus().pow(2)).mul(pow(max(alb, vec3(.004)), vec3(float(.42).div(cd)))).mul(b.contre)
    const E = C.mul(p)
    if (b.couche) {
      // pelage : le corps porte ombre ; le terminateur est adouci par l'épaisseur du poil, un duvet éclairé borde les contours
      const w = smoothstep(-.10, .32, nl), st = sqrt(clamp(sl.mul(sl).oneMinus(), 0, 1)), wr = clamp(nl.add(.12).div(1.12), 0, 1), dif = mix(clamp(nl, 0, 1), wr.mul(wr), .5).mul(mix(1, st.mul(1.12), .45)), nv = clamp(dot(normalView, V), 0, 1), duv = pow(nv.oneMinus(), 3).mul(smoothstep(.2, -.9, vl).mul(1.6).add(.22)).mul(clamp(nl.add(.45), 0, 1))
      R.directDiffuse.addAssign(E.mul(alb).mul(dif).mul(1 / Math.PI)); R.directDiffuse.addAssign(E.mul(sqrt(max(alb, vec3(.0004)))).mul(duv).mul(.045)); R.directSpecular.addAssign(E.mul(spR.add(spT)).mul(w).mul(b.eclat))
    } else {
      // crin : la lumière se diffuse de brin en brin (normale fictive tournée vers l'œil)
      const nf = normalize(this.vp), k = clamp(dot(nf, L).add(1).div(4), 0, 1).mul(.55).add(clamp(nl.mul(.5).add(.5), 0, 1).pow(1.6).mul(.45)), lum = max(dot(alb, vec3(.3, .59, .11)), .002)
      R.directDiffuse.addAssign(E.mul(mix(alb, sqrt(max(alb, vec3(0))).mul(sqrt(lum)), .5)).mul(k).mul(sqrt(clamp(sl.mul(sl).oneMinus(), 0, 1)).mul(.7).add(.3)).mul(1 / Math.PI).mul(1.05)); R.directSpecular.addAssign(E.mul(spR.add(spT)).mul(b.eclat)); R.directSpecular.addAssign(E.mul(tt).mul(mix(.03, 1, smoothstep(.02, .16, lum)))) /* un crin noir ne laisse rien passer : sinon les torches le blondissent */
    }
  }
  /** ciel reflété : la normale est ramenée perpendiculaire au brin, le reflet s'étire donc en travers du poil */
  indirectRadiance(radianceAt: any, builder: any) {
    const V = positionViewDirection, n = normalize(mix(normalView, normalize(this.vp.add(normalView.mul(.35))), float(this.b.poil).mul(.62))), q = max(roughness, .05), dir = normalize(mix(V.negate().reflect(n), n, pow(q, 4))).transformDirection(cameraWorldMatrix)
    builder.context.radiance.addAssign(radianceAt(dir, q).mul(mix(1, float(this.b.eclat).mul(this.b.couche ? mix(2.7, .5, smoothstep(.012, .075, dot(diffuseColor.rgb, vec3(.3, .59, .11))))   : mix(.62, .38, smoothstep(.008, .05, dot(diffuseColor.rgb, vec3(.3, .59, .11))))), this.b.poil)))
  }
}
/** branche l'ombrage de brins sur une matière */
export function brins(m: MeshPhysicalNodeMaterial, b: Brins) { (m as any).setupLightingModel = () => new LumiereBrins(b); const k = 'brins' + Math.random().toString(36).slice(2); m.customProgramCacheKey = () => k; return m }
