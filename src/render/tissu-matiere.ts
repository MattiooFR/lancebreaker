// Matière des étoffes : laine et soie damassée tissées, blasons brodés, galons, cordonnets, franges, doublure, boue, lumière qui traverse.
import { Color, DoubleSide, MeshPhysicalNodeMaterial, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping, type Texture } from 'three/webgpu'
import { Images } from './images'
import type { Look, Partition } from './apparence'
import { U } from './arene/etat'
import { T } from './matieres'
const { vec2, vec3, float, mix, smoothstep, abs, max, min, step, fract, floor, sin, cos, length, dot, fwidth, texture, attribute, select, frontFacing, faceDirection, dFdx, dFdy, positionView, cameraViewMatrix, positionWorld, sqrt, clamp } = T
type N = any
const tl = new Images(), cache = new Map<string, Promise<Texture>>()
export const planche = (f: string, repete = true) => { let p = cache.get(f); if (!p) { p = tl.loadAsync(`etoffes/${f}.webp`).then(t => { t.flipY = false; t.colorSpace = NoColorSpace; t.wrapS = t.wrapT = repete ? RepeatWrapping : ClampToEdgeWrapping; t.anisotropy = f === 'froisse' || f === 'taches' ? 4 : 16 /* taches et froissé sont flous par nature */; return t }); cache.set(f, p) } return p }
export interface Fils { trame: Texture; satin: Texture; galon: Texture; damas: Texture; froisse: Texture; taches: Texture; meuble: Texture | null; meubleN: Texture | null }
export async function fils(l: Look): Promise<Fils> { const m = l.meuble !== 'aucun', [trame, satin, galon, damas, froisse, taches, meuble, meubleN] = await Promise.all([planche('trame'), planche('satin'), planche('galon'), planche('damas'), planche('froisse'), planche('taches'), m ? planche('meuble-' + l.meuble, false) : null, m ? planche('meuble-' + l.meuble + '-n', false) : null]); return { trame, satin, galon, damas, froisse, taches, meuble, meubleN } }

/** teinture naturelle : jamais noire à zéro ni fluo */
export const teinture = (hex: string): [number, number, number] => { const c = new Color(hex), l = c.r * .3 + c.g * .6 + c.b * .1; return [c.r, c.g, c.b].map((x, i) => Math.min(.66, Math.max(0, x * 1.03 - l * .03) * [.80, .79, .78][i] + [.006, .0055, .0055][i])) as [number, number, number] }
export const lumiereDe = (hex: string) => { const c = new Color(hex); return c.r * .3 + c.g * .6 + c.b * .1 }
export const estMetal = (hex: string) => { const c = new Color(hex), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); return (h.l > .30 && h.h > .09 && h.h < .17 && h.s > .5) || (h.s < .25 && h.l > .6) }
/** or ou argent filé, d'après la couleur des meubles */
export const filMetal = (l: Look): [number, number, number] => { const c = new Color(l.c3), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); return h.s < .25 && h.l > .6 ? [.80, .79, .76] : [.88, .61, .24] }
/** distance signée (m) à la limite du second émail ; positive = second émail. x vers la tête (dextre), y vers le haut. */
export function champSd(p: Partition, x: N, y: N, W = .92): N {
  const H = W, r2 = Math.SQRT1_2
  switch (p) {
    case 'parti': return x.negate(); case 'coupe': return y.negate(); case 'ecartele': return min(abs(x), abs(y)).mul(select(x.mul(y).lessThan(0), 1, -1))
    case 'tranche': return x.sub(y).mul(r2); case 'bande': return float(W * .20 * r2).sub(abs(x.sub(y)).mul(r2)); case 'fasce': return float(H * .14).sub(abs(y)); case 'pal': return float(W * .14).sub(abs(x))
    case 'chevron': return float(.125 * H).sub(abs(y.add(abs(x)).sub(H * .24))).mul(r2)
    case 'burele': { const q = H / 8; return abs(fract(y.div(2 * q).add(.25)).sub(.5)).mul(2 * q).sub(q / 2) }
    case 'echiquete': { const q = W / 6, d = (a: N) => abs(fract(a.div(2 * q)).sub(.5)).mul(2 * q).sub(q / 2), a = d(x), b = d(y); return min(abs(a), abs(b)).mul(select(a.mul(b).lessThan(0), 1, -1)) }
    case 'losange': { const a = W / 5, b = W / 3.6; return cos(x.div(a / 2).mul(Math.PI / 2 * 1)).add(cos(y.div(b / 2).mul(Math.PI / 2))).mul(a * .22) }
    default: return float(-1)
  }
}
export const repete = (p: Partition) => p === 'burele' || p === 'echiquete' || p === 'losange'
/** repère local d'une texture, tiré de l'écran : T = sens de u, B = sens de v, dans l'espace de la vue */
export const repere = (uv: N, n: N) => { const a = dFdx(positionView), b = dFdy(positionView), ua = dFdx(uv), ub = dFdy(uv), pb = b.cross(n), pa = n.cross(a), t = pb.mul(ua.x).add(pa.mul(ub.x)), s = pb.mul(ua.y).add(pa.mul(ub.y)), k = T.inverseSqrt(max(max(dot(t, t), dot(s, s)), 1e-20)); return { T: t.mul(k).toVar(), B: s.mul(k).toVar() } }
/** pente tirée d'une image de normales */
export const pente = (c: N, k: N | number = 1) => { const xy = c.xy.sub(.5).mul(2); return xy.div(sqrt(max(float(1).sub(dot(xy, xy)), .08))).mul(k) }
/** ajoute la lumière qui traverse le tissu quand on le regarde à contre-jour */
export function traverse(m: MeshPhysicalNodeMaterial, couleur: N) {
  const base = (m as any).setupLightingModel.bind(m); (m as any).setupLightingModel = (...a: unknown[]) => { const l = base(...a), d = l.direct.bind(l); l.direct = (o: any, b: any) => { const dos = dot(T.normalView, o.lightDirection).negate(); o.reflectedLight.directDiffuse.addAssign(couleur.mul(o.lightColor).mul(smoothstep(.0, .9, dos)).mul(1 / Math.PI)); d(o, b) }; return l }
  // l'ombre portée est cherchée de l'autre côté du tissu, sinon il se ferait de l'ombre à lui-même
  const n = attribute('normal', 'vec3').normalize().mul(faceDirection); (m as any).receivedShadowPositionNode = positionWorld.add(n.mul(select(dot(n, U.soleil).lessThan(0), -.06, .012)))
}
/** position animée par la carte graphique, avec la position précédente */
export const anime = (m: MeshPhysicalNodeMaterial) => { (m as any).positionNode = T.Fn(() => { T.positionPrevious.assign(attribute('avant', 'vec3')); return T.positionLocal })() }

export const LANGUE = .15
/** Bord en lambrequins : distance au contour (négatif = dans le tissu), en mètres. s = abscisse en langues, h = hauteur au-dessus du bas. */
export function lambrequin(s: N, h: N, frange: number, creux: number, w = LANGUE) { const x = fract(s).sub(.5).mul(w), r = w / 2 - .006, cy = float(frange + r), rond = select(h.greaterThan(cy), abs(x).sub(r), length(vec2(x, cy.sub(h))).sub(r)), haut = float(frange + creux).sub(h), k = .012, q = clamp(float(.5).add(haut.sub(rond).mul(.5 / k)), 0, 1); return { sd: mix(haut, rond, q).sub(q.mul(q.oneMinus()).mul(k)), x, bas: cy.sub(sqrt(max(float(r * r).sub(x.mul(x)), 0))), n: floor(s) } }

/** cotte = vêtement du cavalier : mêmes attributs, dessins plus petits, encolure découpée (zone.y = distance au bord du col) */
export interface Options { cotte?: boolean; langue?: number; /** pleine étoffe, loin de l'ourlet : ni lambrequins, ni franges, ni découpe, donc rien à calculer deux fois derrière une autre étoffe */ plein?: boolean; /** réglages partagés avec l'autre matière de la même housse */ avec?: { boue: any; mouille: any } }
/** hauteur au-dessus de l'ourlet (m) à partir de laquelle l'étoffe est pleine ; sur l'encolure, distance au bord de tête */
export const PLEIN = .200, PLEIN_COU = .050
/** Matière d'une housse de tournoi. Attributs attendus : pat (u, v, hauteur au-dessus de l'ourlet, abscisse d'ourlet), arm (x, y du blason), zone (bord vertical, couture du haut, pièce, hauteur au repos), tan (tangente, tension) */
export function matiereHousse(l: Look, f: Fils, o: Options = {}): { mat: MeshPhysicalNodeMaterial; boue: { value: number }; mouille: { value: number } } {
  const m = new MeshPhysicalNodeMaterial({ side: DoubleSide, alphaTest: o.plein ? 0 : .5 }), pl = !!o.plein, pat = attribute('pat', 'vec4'), arm = attribute('arm', 'vec4').xy, zone = attribute('zone', 'vec4'), nor4 = attribute('normal', 'vec4'), tan4 = attribute('tan', 'vec4'), dehors = frontFacing, uvp = pat.xy, boue = o.avec?.boue ?? T.uniform(.20), mouille = o.avec?.mouille ?? T.uniform(0)
  const n0 = cameraViewMatrix.transformDirection(nor4.xyz.normalize()).toVar(), R = repere(uvp, n0), ct = !!o.cotte, LG = o.langue ?? LANGUE, piece = zone.z, encol = step(1.5, piece), bas = float(1).sub(encol)
  const c1 = vec3(...teinture(l.c1)), c2 = vec3(...teinture(l.c2)), c3 = vec3(...teinture(l.c3)), uni = l.c1 === l.c2 || l.partition === 'plein', or = vec3(...filMetal(l)), doublure = vec3(...teinture(uni ? l.c3 : lumiereDe(l.c2) < .02 || estMetal(l.c2) ? l.c3 : l.c2)).mul(.62)
  // ourlet
  const FR = ct ? .020 : .034, CR = ct ? .058 : .105, L = lambrequin(pat.w, pat.z, FR, CR, LG), sd = pl ? float(-1) : (ct ? max(L.sd, zone.y.negate()) : mix(L.sd, pat.z.negate(), encol)).toVar(), bord = min(zone.x, 9.)
  // champ du blason ; sur l'encolure, les pièces simples restent d'un seul émail
  const e = champSd(l.partition, arm.x, arm.y, ct ? .50 : .92), aa = fwidth(e).mul(.7).add(.0004), se = uni ? float(0) : smoothstep(aa.negate(), aa, e).mul(repete(l.partition) ? 1 : 1).toVar(), autre = uni ? float(0) : pl ? se : mix(se, step(.5, fract(L.n.mul(.5).add(.25))), bas.mul(step(pat.z, FR + CR + .004)))
  const champ = mix(c1, c2, autre).toVar()
  // damas ton sur ton : figure en satin, fond en armure
  const da = smoothstep(.40, .60, texture(f.damas, uvp.div(ct ? .21 : .30)).r).toVar(), tr = texture(f.trame, uvp.div(.046)), sa = texture(f.satin, uvp.div(vec2(.017, .017))), fro = texture(f.froisse, uvp.div(.62)), ta = texture(f.taches, uvp.div(.83).add(.37)), ta2 = texture(f.taches, uvp.div(.21))
  const fil = mix(tr.b, sa.b.mul(.5).add(.42), da), usure = fro.b.sub(.5).mul(2)
  let coul: N = champ.mul(mix(.48, 1.18, fil)).mul(mix(.90, 1.05, da)).mul(usure.mul(.13).add(1)), rug: N = mix(.92, .56, da).sub(usure.mul(.05)), met: N = float(0), p: N = mix(pente(tr, 1.0), pente(sa, .8), da), sheen: N = champ.mul(mix(.24, .12, da)).add(.003)
  // froissé : plus marqué là où le tissu est serré
  p = p.add(pente(fro, .34))
  // couture cordée entre les émaux
  if (!uni) { const cd = repete(l.partition) ? .0016 : .0030, d = e.div(cd), cv = smoothstep(1, .8, abs(d)).mul(pl ? 1 : select(pat.z.greaterThan(FR + CR + .035), 1, bas.oneMinus())); coul = mix(coul, or.mul(sin(arm.x.add(arm.y).mul(1500)).mul(.25).add(.75)), cv.mul(repete(l.partition) ? .85 : 1)); met = mix(met, .75, cv); rug = mix(rug, .45, cv); coul = coul.mul(mix(1, .62, smoothstep(2.6, 1, abs(d)).mul(cv.oneMinus()))) }
  // meuble brodé : grand sur le flanc, petit sur l'encolure
  let broderie: N = float(0), n1: N = vec3(0)
  if (f.meuble && f.meubleN) {
    const S = ct ? float(.27) : mix(.60, .25, encol), c = arm.sub(vec2(0, mix(.015, .0, encol))), uv = vec2(float(.5).sub(c.x.div(S)), float(.5).sub(c.y.div(S))).toVar(), dans = step(.004, uv.x).mul(step(uv.x, .996)).mul(step(.004, uv.y)).mul(step(uv.y, .996)), A = texture(f.meuble, uv), B = texture(f.meubleN, uv), sm = A.r.sub(.5).mul(48), li = A.g.sub(.5).mul(24), w = fwidth(sm).mul(.75).add(.02), cou = smoothstep(w.negate(), w, sm.add(4.4)).mul(dans), cor = smoothstep(4.6, 3.9, abs(sm)).mul(dans), tl = smoothstep(1.9, 1.0, li).mul(cou).mul(cor.oneMinus()), mt = estMetal(l.c3) ? .72 : 0
    const soie = c3.mul(mix(.45, 1.42, A.b)), ombre = mix(.45, 1, B.b), fonce = c3.mul(.16).add(vec3(.018, .012, .008)), cordon = (lumiereDe(l.c3) > .2 ? or.mul(mix(.35, 1.05, A.b)) : or.mul(mix(.40, 1.15, A.b)))
    coul = coul.mul(mix(1, smoothstep(-13, -3, sm).mul(.45).oneMinus(), dans)); coul = mix(coul, mix(mix(soie, cordon, cor), fonce, tl).mul(ombre), cou); rug = mix(rug, mix(mix(.46, .60, A.b.oneMinus()), .36, cor), cou); met = mix(met, max(float(mt), cor.mul(.85)).mul(tl.oneMinus()), cou); sheen = mix(sheen, c3.mul(.25), cou); p = mix(p, pente(tr, .12).add(pente(fro, .2)), cou)
    const Q = repere(uv, n0), q = pente(B, mix(1.0, .75, encol)).mul(dans); n1 = Q.T.mul(q.x).add(Q.B.mul(q.y)); broderie = cou
  }
  // galon d'or au-dessus des lambrequins, le long des bords et des coutures
  const gal = (a: N, d: N, larg: number) => { const v = d.div(larg), k = step(0, v).mul(step(v, 1)), g = texture(f.galon, vec2(a.div(larg * 4), v)); return { k, g } }, pose = (k: N, g: N, q: N) => { coul = mix(coul, or.mul(mix(.22, 1.12, g.b)), k); rug = mix(rug, mix(.50, .33, g.b), k); met = mix(met, .88, k); p = mix(p, q, k); sheen = mix(sheen, vec3(.01), k); broderie = max(broderie, k) }
  const hg = pat.z.sub(FR + CR + (ct ? .006 : .010)), g1 = pl ? null : gal(pat.x, mix(hg, pat.z.sub(.007), encol), ct ? .019 : .030), haut = zone.y, vraiHaut = bas, g2 = gal(ct ? pat.x.add(pat.y) : pat.x, ct ? haut.sub(.006) : haut.add(.013), ct ? .016 : .026), q2 = pente(g2.g, .9), g3 = gal(pat.y, bord.sub(ct ? .005 : .007), ct ? .013 : .022), q3 = pente(g3.g, .9)
  coul = coul.mul(mix(1, smoothstep(0, .010, min(pl ? float(1) : abs(hg.sub(ct ? .0095 : .015)).sub(ct ? .0095 : .015), abs(bord.sub(ct ? .0115 : .018)).sub(ct ? .0065 : .011))).mul(.35).add(.65), bas.mul(step(-.008, hg))))
  pose(g3.k.mul(step(bord, .1)), g3.g, vec2(q3.y, q3.x)); if (g1) pose(g1.k, g1.g, pente(g1.g, .9)); pose(g2.k.mul(vraiHaut), g2.g, q2)
  // cordonnet sur le contour, puis frange
  let frange: N = float(0), ck: N = float(0), relief: N = vec3(0), aF: N = float(1); if (!pl) {
  const co = sd.add(.0042).div(.0042); ck = smoothstep(1.05, .9, abs(co)); const tors = sin(pat.x.add(pat.y).add(sd.mul(.6)).mul(1050)), dsd = vec2(dFdx(sd), dFdy(sd)), gsd = dsd.div(max(length(dsd), 1e-6)); coul = mix(coul, or.mul(tors.mul(.28).add(.72)).mul(sqrt(max(float(1).sub(co.mul(co)), 0)).mul(.6).add(.4)), ck); rug = mix(rug, .40, ck); met = mix(met, .85, ck)
  // relief du cordonnet et de l'ourlet : pente vers l'extérieur du tissu, dans le plan de l'écran
  const px = dFdx(positionView), py = dFdy(positionView), tb = px.mul(gsd.x).add(py.mul(gsd.y)), tbn = tb.div(max(length(tb), 1e-9)); relief = tbn.mul(ck.mul(clamp(co, -1, 1)).mul(1.1))
  const per = .0026, xf = L.x.div(per), brin = floor(xf), al = fract(sin(brin.mul(91.7).add(L.n.mul(17.3))).mul(4375.5)), larg = fwidth(xf), hf = L.bas.sub(pat.z), filF = abs(fract(xf.add(sin(hf.mul(190).add(al.mul(6))).mul(.18))).sub(.5)), dansF = step(0, sd).mul(step(hf, al.mul(.007).add(FR - .009))).mul(step(abs(L.x), LG / 2 - .006)).mul(bas); aF = dansF.mul(max(step(filF, .40), step(.55, larg)))
  frange = step(.0005, sd).mul(bas).toVar(); const cf = mix(or, champ, step(.5, fract(brin.div(8))).mul(.85)); coul = mix(coul, cf.mul(mix(.30, 1.05, smoothstep(.46, .10, filF))).mul(mix(.6, 1, smoothstep(0, .008, hf))), frange); met = mix(met, .45, frange); rug = mix(rug, .55, frange); p = mix(p, vec2(fract(xf).sub(.5).mul(-2.4).mul(smoothstep(.9, .3, larg)), 0), frange)
  }
  // envers : doublure de toile unie, avec le retour de l'ourlet
  const env = tr.b, retour = pl ? smoothstep(.030, .029, bord) : max(smoothstep(-.030, -.029, sd), smoothstep(.030, .029, bord)), dbl = mix(doublure.mul(mix(.6, 1.1, env)), champ.mul(.8).mul(mix(.6, 1.1, env)), retour.mul(ck.oneMinus())).mul(usure.mul(.12).add(1)); const hrs = max(frange, ck)
  coul = select(dehors, coul, mix(dbl, coul, hrs)); rug = select(dehors, rug, mix(.9, rug, hrs)); met = select(dehors, met, met.mul(hrs)); p = select(dehors, p, mix(pente(tr, .7).add(pente(fro, .3)), p, hrs)); n1 = select(dehors, n1, vec3(0)); sheen = select(dehors, sheen, doublure.mul(.4)); broderie = select(dehors, broderie, hrs)
  // boue et poussière : la crotte monte de l'ourlet, éclabousse, et la poussière se pose sur les reliefs
  const y = zone.w, mon = smoothstep(.30, .78, ta.r.add(ta.b.sub(.5).mul(.55)).add(float(.72).sub(y).mul(1.35)).add(boue.mul(.55)).sub(.30)).mul(smoothstep(.0, .08, boue)).mul(bas), ecl = smoothstep(.66, .74, ta2.r).mul(smoothstep(1.05, .50, y)).mul(boue.mul(1.2)).mul(bas), terre = clamp(max(mon.mul(.86), ecl.mul(.8)), 0, 1).toVar(), brun = mix(vec3(.115, .078, .046), vec3(.20, .150, .098), ta2.g)
  coul = mix(coul, brun, terre); met = met.mul(terre.oneMinus()); rug = mix(rug, .93, terre); sheen = sheen.mul(terre.oneMinus()); const pous = smoothstep(1.15, .45, y).mul(.13).add(.03).mul(ta.g.mul(.8).add(.6)); coul = mix(coul, vec3(.24, .19, .135), pous.mul(terre.oneMinus()).mul(met.oneMinus()))
  // creux des plis : moins de ciel
  const cr = nor4.w.mul(select(dehors, 1, -1)), oc = float(1).div(max(cr, 0).mul(.045).add(1)).mul(clamp(max(cr.negate(), 0).mul(.006).add(1), 1, 1.12)); coul = coul.mul(mix(oc, 1, .35))
  coul = mix(coul, coul.mul(coul.add(.35)).mul(1.05), mouille); rug = mix(rug, rug.mul(.55), mouille)
  const nf = n0.add(R.T.mul(p.x)).add(R.B.mul(p.y)).add(n1).add(relief).normalize().mul(faceDirection)
  anime(m); m.colorNode = coul; m.roughnessNode = clamp(rug, .2, 1); m.metalnessNode = met; m.normalNode = nf; m.aoNode = clamp(oc, .25, 1); m.sheenNode = sheen; m.sheenRoughness = .42; m.specularIntensity = .28
  if (!pl) m.opacityNode = max(step(sd, 0), aF)
  traverse(m, champ.mul(champ.add(.04)).mul(.62).mul(broderie.mul(.85).oneMinus()).mul(terre.mul(.8).oneMinus())); void tan4; void texture
  return { mat: m, boue, mouille }
}
