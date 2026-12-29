// Robe des montures : poil court couché dans le sens de pousse, peau nue, corne, taches, sueur, boue et poussière. Tout est recolorable.
import { Color, DoubleSide, FrontSide, MeshPhysicalNodeMaterial, type Texture } from 'three/webgpu'
import type { Look, Motif } from './apparence'
import { U } from './arene/etat'
import { T } from './matieres'
import { image } from './modeles'
import { lit } from './pelage-geo'
import { brins } from './pelage-lumiere'
import { bruit, grains, nuage } from './pelage-bruit'
/* eslint-disable @typescript-eslint/no-explicit-any */
const { texture, uv, uniform, float, vec2, vec3, mix, smoothstep, abs, clamp, sin, step, dot, max, min, floor, fract, normalize, cross, exp2, sqrt, pow, dFdx, dFdy, positionGeometry, normalGeometry, normalView, tangentView, positionLocal, normalLocal, tangentLocal, positionPrevious, instanceIndex, Fn, If } = T
export interface Robe {
  mat: MeshPhysicalNodeMaterial; regle(l: Look): void; sueur: { value: number }; boue: { value: number }
  /** couches de poil au-dessus de la peau, et leur nombre */ coque: MeshPhysicalNodeMaterial; couches: { value: number }
}
const MOTIF: Motif[] = ['uni', 'pie', 'pommele', 'zebre', 'leopard', 'balzanes', 'galaxie']
export const TUILE = .08, CELLULE = .052
/** poil posé partout sans étirement ni couture : l'image de brins est tournée dans le sens de pousse, par cellules qui se fondent */
function brinsPeau(t: Texture, p: any, n: any, sens: any, echelles: number[]) {
  const d = normalize(sens.sub(n.mul(dot(sens, n)))).toVar(), b = cross(n, d).toVar(), q = p.div(CELLULE).toVar(), i0 = floor(q.add(dot(q, vec3(1 / 3)))).toVar(), x0 = q.sub(i0).add(dot(i0, vec3(1 / 6))).toVar(), g = step(x0.yzx, x0.xyz).toVar(), l = float(1).sub(g).toVar(), i1 = min(g.xyz, l.zxy).toVar(), i2 = max(g.xyz, l.zxy).toVar()
  const C: [any, any][] = [[x0, vec3(0)], [x0.sub(i1).add(1 / 6), i1], [x0.sub(i2).add(1 / 3), i2], [x0.sub(.5), vec3(1)]], px = dFdx(p).toVar(), py = dFdy(p).toVar(), gx = vec2(dot(px, b), dot(px, d)).toVar(), gy = vec2(dot(py, b), dot(py, d)).toVar(), S = echelles.map(() => [] as any[]); let w2: any = float(0), ws: any = float(0); const W: any[] = []
  for (const [x, o] of C) { const w = pow(max(float(.6).sub(dot(x, x)), 0), 5).toVar(), c = i0.add(o), h = fract(sin(vec2(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)))).mul(43758.547)), u = vec2(dot(x, b), dot(x, d)).mul(CELLULE); W.push(w); ws = ws.add(w); echelles.forEach((e, k) => S[k].push(texture(t, u.div(TUILE * e).add(h)).grad(gx.div(TUILE * e), gy.div(TUILE * e)).rgb)) }
  ws = max(ws, 1e-6).toVar(); W.forEach(w => { w2 = w2.add(w.mul(w)) }); const nrm = sqrt(w2).toVar()
  return { d, b, s: S.map(a => { let r: any = vec3(0); a.forEach((v, i) => { r = r.add(v.sub(.5).mul(W[i])) }); return r.div(nrm).toVar() }) }
}
/** épaisseur du poil (m) à partir de la longueur rangée dans la maille */
const LONG = (z: any) => z.mul(z).mul(.05)
/** motif : si on le donne, seul ce motif est calculé (bien moins cher) ; sinon ils le sont tous et regle() choisit */
export async function robe(nom: string, vache: boolean, motif?: Motif): Promise<Robe> {
  const fixe = motif ? MOTIF.indexOf(motif) : -1, peut = (i: number) => fixe < 0 || fixe === i
  const [rel, poil] = await Promise.all([image('../pelage/' + nom + '-relief.webp', false), image('../pelage/poil.webp', false)]); poil.anisotropy = 8
  const cR = uniform(new Color()), cC = uniform(new Color()), cB = uniform(new Color()), cT = uniform(new Color()), mo = uniform(0), sueur = uniform(0), boue = uniform(0), couches = uniform(8), taureau = nom === 'taureau'
  const batit = (coque: boolean) => {
    const m = new MeshPhysicalNodeMaterial(), A = lit(), p = positionGeometry.toVarying('vRepos'), n = normalize(normalGeometry.toVarying('vNRepos')).toVar(), nu = A.peau.x, hum = A.peau.y, ao = A.peau.z, L = LONG(A.peau.w).toVar(), crin = A.zone.x, corne = A.zone.y, bas = A.zone.z, creux = A.zone.w
    const H = coque ? float(1).sub(float(instanceIndex).div(couches)).toVarying('vH') : float(0) // la première couche dessinée est la plus haute
    const { b, d, s } = brinsPeau(poil, p, n, A.sens, coque ? [1] : [1, 5.3]), f = s[0], gros = coque ? vec3(0) : s[1]; void b; void d
    const R = texture(rel, uv()).rgb, det = exp2(R.z.sub(.5).div(.35).mul(.55)), poilu = clamp(smoothstep(.0006, .0028, L), 0, 1).mul(corne.oneMinus()).toVar()
    // bruits de la robe, à l'échelle du corps
    const g = nuage(p.mul(2.1)).toVar(), g2 = bruit(p.mul(9)).toVar()
    // les bords de taches suivent les brins : chaque poil porte la couleur de sa racine
    const pj = p.sub(d.mul(f.z.mul(.016).add(f.y.mul(.008)))).add(b.mul(f.z.mul(.004))).toVar(), gj = nuage(pj.mul(2.1)).toVar(), frange = f.z.mul(.30).add(f.y.mul(.18))
    const pie = nom === 'vache' ? smoothstep(.44, .56, A.signe.x.add(frange.mul(.50)).add(bruit(pj.mul(26)).mul(.05))) : smoothstep(-.015, .015, gj.add(bruit(pj.mul(17)).mul(.035)).sub(.03).add(smoothstep(.35, .0, p.y).mul(.6)))
    const wo = grains(pj.mul(vec3(15, 13, 15)).add(g.mul(1.3))), pom = smoothstep(.62, .30, wo.add(f.z.mul(.10)).add(g2.mul(.10))).mul(smoothstep(-.45, .45, p.y.sub(vache ? .75 : 1.0).add(g.mul(.7)))), zeb = smoothstep(-.10, .10, sin(pj.z.mul(34).add(pj.y.mul(7)).add(gj.mul(5))).add(bruit(pj.mul(vec3(4, 14, 9))).mul(.45)))
    // léopard : rosettes déformées et rompues sur le corps, taches pleines sur les jambes et la tête
    const wl = grains(pj.mul(7.6).add(vec3(bruit(pj.mul(12)), bruit(pj.mul(12).add(7.3)), bruit(pj.mul(12).add(19.1))).mul(.22)).add(gj.mul(.35))).add(bruit(pj.mul(34)).mul(.045)), cassure = smoothstep(-.20, -.04, bruit(pj.mul(14).add(3.7))), plein = max(bas, smoothstep(-.95, -1.25, p.z)), leo = mix(smoothstep(.20, .235, wl).mul(smoothstep(.42, .385, wl)).mul(cassure), smoothstep(.27, .22, grains(pj.mul(17).add(gj.mul(.6))).add(bruit(pj.mul(30)).mul(.06))), plein), leoC = smoothstep(.27, .20, wl).mul(plein.oneMinus())
    const est = (i: number) => fixe < 0 ? step(abs(mo.sub(i)), .4) : float(fixe === i ? 1 : 0), clair = clamp(dot(cR, vec3(.3, .59, .11)).mul(3.2), 0, 1)
    // robe : dos plus sombre, ventre et fesses plus clairs, nuances larges
    let k: any = cR.mul(mix(1, .50, A.signe.z.mul(mix(.95, .45, clair)))); k = mix(k, k.mul(vec3(1.42, 1.30, 1.16)).add(vec3(.010, .007, .004)), A.signe.w.mul(mix(.62, .30, clair))); k = k.mul(g.mul(.16).add(g2.mul(.05)).add(1)).mul(mix(vec3(1), vec3(1.07, .99, .90), g.mul(.5).add(.5).mul(clair.oneMinus())))
    const basN = smoothstep(.30, .72, bas.add(frange.mul(.45)).add(g2.mul(.12))); k = mix(k, cB.mul(g2.mul(.10).add(1)), basN.mul(.94))
    if (peut(1)) k = mix(k, cT, est(1).mul(pie)); if (peut(2)) k = mix(k, mix(cR, cT, .72), est(2).mul(pom).mul(float(1).sub(basN))); if (peut(3)) k = mix(k, cT, est(3).mul(zeb)); if (peut(4)) k = mix(k, mix(cR.mul(.55), cT, leoC.oneMinus()), est(4).mul(max(leo, leoC.mul(.6))))
    const signe = smoothstep(.38, .62, A.signe.y.add(frange.mul(.8)).add(bruit(pj.mul(23)).mul(.16))), blanc = (peut(5) ? peut(1) ? max(est(5).mul(signe), est(1).mul(pie)) : est(5).mul(signe) : peut(1) ? est(1).mul(pie) : float(0)).toVar(); if (peut(5)) k = mix(k, cT, est(5).mul(signe))
    const et = smoothstep(.80, .84, bruit(p.mul(60)).mul(.5).add(.5)), neb = mix(vec3(.03, .01, .10), vec3(.35, .05, .45), smoothstep(-.4, .5, g)).add(vec3(.0, .25, .45).mul(smoothstep(.1, .6, nuage(p.mul(3.3).add(4))))).add(et.mul(1.2)); if (peut(6)) k = mix(k, neb, est(6))
    k = mix(k, cC, clamp(crin.mul(1.2), 0, 1))
    // brins : chacun sa teinte, racine plus sombre, pointe plus claire
    // un poil noir renvoie encore 2 % de la lumière : en dessous, le volume disparaît à l'ombre
    k = k.add(vec3(.0195, .0174, .0162).mul(smoothstep(.055, .0, dot(k, vec3(.3, .59, .11)))).mul(poilu))
    const lumK = dot(k, vec3(.3, .59, .11)), haut = coque ? H : f.y.mul(1.5).add(.5).clamp(0, 1)
    k = k.mul(exp2(f.z.mul(mix(2.5, 1.35, smoothstep(.0, .4, lumK))).add(gros.z.mul(.75)).mul(poilu))).mul(mix(1, mix(.60, 1.12, haut), poilu)).mul(mix(1, det, poilu.mul(vache ? .75 : .55)))
    // peau nue : sombre chez le cheval, rose sous le blanc, mouchetée ; corne en fibres
    const mouch = smoothstep(.12, .34, bruit(p.mul(95)).add(g2.mul(.5))), rose = vec3(.50, .245, .19), gris = vec3(.052, .040, .036), base = nom === 'vache' ? smoothstep(.02, .14, dot(k, vec3(.3, .59, .11))) : blanc, grain = grains(p.mul(vache ? 330 : 420)), peau = mix(gris, rose, base.mul(mouch.mul(.55).oneMinus())).mul(det.mul(.7).add(.3)).mul(mix(.80, 1.08, smoothstep(.0, .6, grain))).mul(mix(1, .16, hum.mul(smoothstep(.62, .25, ao))))
    k = mix(peau, k, mix(smoothstep(.75, .25, nu), 1, coque ? 1 : 0)); const cavite = smoothstep(.34, .12, ao).mul(max(nu, hum)); k = k.mul(mix(1, .12, cavite))
    const sabot = step(p.y, .45), fibre = bruit(vec3(p.x.mul(210), p.y.mul(9), p.z.mul(210))), anneau = sin(p.y.mul(vache ? 520 : 430).add(p.z.mul(90)).add(g2.mul(3))), cSab = mix(vec3(.060, .047, .036), vec3(.36, .27, .17), clamp(est(5).mul(A.signe.y), 0, 1).mul(.8)).mul(fibre.mul(.35).add(anneau.mul(.10)).add(1))
    const cx = vache ? (taureau ? smoothstep(1.33, 1.45, p.y) : smoothstep(1.51, 1.59, p.y)) : float(0), strie = bruit(vec3(abs(p.x).mul(taureau ? 60 : 150), p.y.mul(150), p.z.mul(taureau ? 22 : 60))), an2 = sin(abs(p.x).mul(330).add(p.z.mul(-240)).add(strie.mul(2.4))).mul(cx.oneMinus()), cCorne = mix(vec3(.56, .47, .33), vec3(.045, .036, .030), smoothstep(.1, .95, cx.add(strie.mul(.18)))).mul(strie.mul(.22).add(an2.mul(.08)).add(1)); k = mix(k, mix(cCorne, cSab, sabot), corne)
    // sueur (encolure, épaules, flancs, entre-cuisses), écume là où ça frotte
    // pluie : le dessus est trempé, l'eau coule en traînées sur les flancs, le ventre reste presque sec
    const pluie = U.sol.w.mul(clamp(smoothstep(-.10, .55, n.y.add(g.mul(.35))).add(smoothstep(-.06, .20, bruit(vec3(p.x.mul(26).add(g2), p.y.mul(3.4), p.z.mul(26))).add(g.mul(.30)).add(n.y.mul(.35))).mul(.85)), .12, 1))
    const chaud = clamp(smoothstep(.95, .35, ao).mul(.8).add(smoothstep(.35, .7, p.y.mul(.6).sub(p.z.mul(.35))).mul(.55)).add(g.mul(.5)), 0, 1), mouil = max(clamp(sueur.mul(1.5).mul(chaud), 0, 1), pluie).mul(poilu).toVar(), ecume = smoothstep(.74, .95, nuage(p.mul(vec3(26, 17, 26))).mul(.6).add(smoothstep(.62, .30, ao).mul(.55)).add(sueur.mul(.35)).add(f.y.mul(.25))).mul(smoothstep(.45, .85, sueur)).mul(poilu).mul(step(.55, p.y)).toVar()
    k = k.mul(mix(1, .50, mouil)); k = mix(k, vec3(.62, .60, .54), ecume.mul(.6))
    // boue : projections sur le bas, collée dans le poil, claire quand elle a séché ; poussière sur le dessus
    const ny = n.y, mb = nuage(p.mul(vec3(8, 5, 8))), ecl = grains(p.mul(31).add(mb.mul(1.5))), niv = p.y.mul(-1.35).add(.62).add(boue.mul(1.0)).add(ny.mul(-.22)), terre = clamp(smoothstep(.36, .60, mb.mul(.42).add(niv).add(f.y.mul(.35)).add(det.sub(1).mul(-.4))).add(smoothstep(.20, .10, ecl).mul(smoothstep(.05, .55, boue.mul(.9).add(niv.mul(.8)).add(mb.mul(.4))))), 0, 1).toVar(), sec = smoothstep(-.2, .35, bruit(p.mul(6).add(7)).add(p.y.mul(.5)))
    k = mix(k, mix(vec3(.060, .042, .027), vec3(.225, .165, .108), sec).mul(f.z.mul(.5).add(1)).mul(g2.mul(.12).add(1)), terre.mul(.90)); k = mix(k, vec3(.30, .235, .165), clamp(boue.mul(.25).add(.015), 0, .25).mul(smoothstep(-.1, .8, ny.add(g.mul(.6)))).mul(poilu))
    k = mix(vec3(dot(k, vec3(.3, .59, .11))), k, .92)
    m.colorNode = max(k, vec3(.0080, .0070, .0064)).mul(mix(1, .62, smoothstep(.55, .25, creux).mul(mix(.6, 1, nu))))
    // relief : muscles et plis (carte), brins, touffes, peau grenue
    const net = poilu.mul(mix(1, .55, mouil)), rx = R.x.mul(2).sub(1).add(f.x.mul(coque ? .75 : .62).mul(net)).add(gros.x.mul(.26).mul(poilu)), ry = R.y.mul(2).sub(1).add(f.y.mul(-.30).mul(net)).add(bruit(p.mul(260)).mul(.10).mul(nu).mul(smoothstep(.0016, .0004, T.fwidth(p).length()))), N0 = normalView, T0 = normalize(tangentView.sub(N0.mul(dot(N0, tangentView)))).toVar(), B0 = cross(N0, T0)
    m.normalNode = normalize(N0.add(B0.mul(rx)).add(T0.mul(ry))); const sens = T0.add(B0.mul(f.x.mul(.55).add(gros.x.mul(.35)))).add(N0.mul(f.y.mul(.35).add(.12)))
    const sec1 = terre.mul(.9).add(ecume).clamp(0, 1), part = poilu.mul(sec1.oneMinus())
    m.roughnessNode = clamp(mix(mix(mix(.50, .24, hum), .56, poilu), (vache ? mix(.44, .30, cx) : float(.44)).add(strie.mul(.05)), corne).sub(mouil.mul(.22)).add(terre.mul(.32)).add(ecume.mul(.2)), .12, 1); m.metalness = 0; m.specularIntensityNode = mix(mix(1, .42, poilu), .75, corne).mul(terre.mul(.75).oneMinus()).mul(mix(1, .25, cavite)); m.aoNode = clamp(ao.mul(1.06), 0, 1).mul(mix(.55, 1, smoothstep(.2, .6, creux))).mul(coque ? mix(.72, 1, H) : mix(1, f.y.mul(1.3).add(.80).clamp(.45, 1), poilu))
    brins(m, { sens, poil: part, rug: mix(.23, .17, mouil).add(crin.mul(-.04)).add(clair.mul(.03)), decal: f.z.mul(3).add(gros.z.mul(2.2)).clamp(-1, 1), contre: 0, couche: 1, eclat: mix(vache ? .5 : .8, 1.7, mouil).mul(mix(1.9, 1, smoothstep(.0, .10, lumK))) })
    if (coque) {
      // chaque couche monte et se couche vers l'arrière ; elle ne garde que les brins assez hauts
      m.positionNode = Fn(() => { const l = LONG(T.attribute('p_peau', 'vec4').w).toVar(), nv = T.modelWorldMatrix.mul(T.vec4(positionLocal, 1)).xyz.sub(T.cameraPosition).normalize().dot(normalize(normalLocal)).negate(), lev = max(smoothstep(.62, .34, nv), smoothstep(.009, .015, l)), h = float(1).sub(float(instanceIndex).div(couches)), lon = smoothstep(.010, .030, l), e: any = normalize(normalLocal).mul(l.mul(h).mul(mix(.40, .30, lon))).add(normalize(tangentLocal).mul(l.mul(h.mul(h)).mul(mix(.55, .85, lon)))).add(vec3(0, -1, 0).mul(l.mul(h.mul(h)).mul(lon).mul(.25))).toVar(); e.assign(mix(normalize(normalLocal).mul(-.004), e, lev)); positionPrevious.addAssign(e); return positionLocal.add(e) })()
      m.opacityNode = step(mix(.36, .74, H).add(T.interleavedGradientNoise(T.screenCoordinate.xy.add(T.time.mul(53).fract().mul(37))).sub(.5).mul(.05)), f.y.add(.5)).mul(step(.0012, L)); m.alphaTest = .5; m.side = FrontSide; m.shadowSide = DoubleSide
    }
    return m
  }
  void If
  return { mat: batit(false), coque: batit(true), couches, sueur, boue, regle(l) { cR.value.set(l.robe); cC.value.set(l.crins); cB.value.set(l.motif === 'balzanes' ? l.robe : l.bas); cT.value.set(l.tache); mo.value = MOTIF.indexOf(l.motif) } }
}
