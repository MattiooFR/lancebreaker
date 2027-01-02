// Matières du harnais : cuirs cousus et patinés, tôles gravées et dorées, laiton, fer, laine piquée. Un seul nuanceur par famille, choisi par le genre de la pièce.
// Attribut info : x = genre + variante (.25 = cousu, .5 = cousu et repoussé, ou gravé pour le métal), y = distance au bord (m), z = longueur le long du bord (m), w = 0 creux, .5 neutre, 1 usé
import { CanvasTexture, Color, DoubleSide, MeshPhysicalNodeMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three/webgpu'
import { Images } from './images'
import { METAUX } from './acier'
import { Reflets } from './acier-reflets'
import type { Look } from './apparence'
import { blason } from './blason'
import { T } from './matieres'
const { attribute, uniform, texture, uv, vec2, vec3, float, mix, smoothstep, step, abs, max, min, clamp, floor, fract, fwidth, dot, sqrt, select, dFdx, dFdy, positionView, positionGeometry, normalViewGeometry, faceDirection } = T
type N = any
export const CUIR = { bride: 0, teint: 1, fauve: 2, second: 3, noir: 4 }, METAL = { arme: 0, laiton: 1, fer: 2, email: 3, poli: 4 }, COUSU = .25, REPOUSSE = .5, GRAVE = .5
const tl = new Images(), cache = new Map<string, Promise<Texture>>()
const planche = (f: string) => { let p = cache.get(f); if (!p) { p = tl.loadAsync(`harnais/${f}.webp`).then(t => { t.flipY = false; t.colorSpace = NoColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 12; return t }); cache.set(f, p) } return p }
/** couleur portée par une vraie teinture : ni noire à zéro, ni fluo */
const teinture = (hex: string, k = 1): N => { const c = new Color(hex), l = c.r * .3 + c.g * .6 + c.b * .1; return vec3(...[c.r, c.g, c.b].map((x, i) => Math.min(.62, x * .88 + l * .10 + [.012, .010, .009][i]) * k)) }
/** repère de surface dans l'œil : sens de u, sens de v, normale */
/** calcul fait ici et non dans la carte graphique : Firefox (donc Zen) refuse un programme où une fonction ne reçoit que des nombres fixes, et l'objet entier disparaît */
const fixe = (r: number) => { const t = Math.min(1, Math.max(0, (r - .12) / .28)); return .35 + .65 * t * t * (3 - 2 * t) }
const repere = (U: N, n: N) => { const a = dFdx(positionView), b = dFdy(positionView), ua = dFdx(U), ub = dFdy(U), pb = b.cross(n), pa = n.cross(a), t = pb.mul(ua.x).add(pa.mul(ub.x)), s = pb.mul(ua.y).add(pa.mul(ub.y)), k = T.inverseSqrt(max(max(dot(t, t), dot(s, s)), 1e-20)); return { u: t.mul(k).toVar(), v: s.mul(k).toVar() } }
const pente = (c: N, k: N | number = 1) => { const xy = c.xy.sub(.5).mul(2); return xy.div(sqrt(max(float(1).sub(dot(xy, xy)), .1))).mul(k) }
/** les images du cuir, de l'acier et de la laine : les mêmes pour tous */
export const planches = () => Promise.all(['cuir-n', 'cuir-m', 'acier-n', 'acier-m', 'laine-n', 'gravure'].map(planche))
export interface Matieres { cuir: MeshPhysicalNodeMaterial; metal: MeshPhysicalNodeMaterial; etoffe: MeshPhysicalNodeMaterial; boue: { value: number }; mouille: { value: number }; libere(): void }
export async function matieres(l: Look): Promise<Matieres> {
  const [[cn, cm, an, am, la, gv], bl] = await Promise.all([planches(), blason(l, 256, 256)])
  const tb = new CanvasTexture(bl); tb.colorSpace = SRGBColorSpace; tb.anisotropy = 8; const boue = uniform(.3), mouille = uniform(0)
  const info = attribute('info', 'vec4'), g = floor(info.x.add(.01)).toVar(), va = info.x.sub(g).toVar(), d = info.y, lo = info.z, w = info.w, est = (i: number) => step(abs(g.sub(i)), .4), un = (x: N) => float(1).sub(x), creux = smoothstep(.45, .04, w), N0 = () => normalViewGeometry.mul(faceDirection).toVar()
  const terre = (br: N, force: number) => smoothstep(.62, .84, br.mul(.42).add(boue.mul(.55)).add(creux.mul(.16)).add(force).sub(positionGeometry.y.sub(.75).mul(.42))).mul(smoothstep(.02, .25, boue)).toVar(), brun = (br: N) => mix(vec3(.052, .035, .022), vec3(.17, .122, .08), smoothstep(.3, .75, br))

  const cuir = new MeshPhysicalNodeMaterial({ side: DoubleSide }); {
    const U = uv(), n = N0(), R = repere(U, n), RB = repere(vec2(lo, d), n), A = texture(cn, U.div(.19)).toVar(), F = texture(cn, U.yx.div(.081).add(.37)), M = texture(cm, U.div(.23).add(.21)).toVar(), pat = M.r, fis = M.b
    const cousu = step(.2, va), rep = step(.4, va), fl = fwidth(lo).toVar(), fd = fwidth(d).toVar()
    const base = mix(mix(mix(mix(vec3(.070, .030, .0135), teinture(l.c1, .54), est(1)), vec3(.165, .078, .033), est(2)), teinture(l.c2, .54), est(3)), vec3(.026, .019, .015), est(4)).toVar()
    const use = smoothstep(.55, 1, w.add(pat.sub(.5).mul(.55))).toVar(), bord = smoothstep(.0032, .0002, d), clair = base.mul(1.35).add(vec3(.020, .012, .006))
    let c = base.mul(mix(.70, 1.24, pat)); c = mix(c, clair, use.mul(.6)); c = c.mul(mix(1, .80, smoothstep(.55, .35, A.b))).mul(mix(1, .62, fis.mul(.7)))
    // point sellier : fil ciré posé en biais dans son sillon
    const pas = .0062, q = lo.div(pas), dd = d.sub(.0058), a = fract(q).sub(.5).mul(pas), vu = smoothstep(.55, .22, fl.div(pas)).mul(smoothstep(.0011, .0004, fd)).toVar(), sil = smoothstep(.0016, .0004, abs(dd)).mul(cousu).mul(smoothstep(.0060, .0016, fd)).toVar(), e = T.length(vec2(a.add(dd.mul(.8)).div(.0023), dd.div(.00062))), fil = smoothstep(1.12, .72, e).mul(cousu).toVar(), dedans = dd.div(.00062).mul(fil).mul(vu)
    const teinteFil = mix(vec3(.40, .32, .21), vec3(.17, .115, .065), est(0).add(est(4)).min(1)).mul(mix(.55, 1.1, pat)); c = c.mul(mix(1, .42, sil)); c = mix(c, teinteFil, mix(sil.mul(.30), fil, vu))
    // cuir repoussé : rinceaux frappés le long du bord
    const tg = d.sub(.013).div(.024), Gz = texture(gv, vec2(lo.div(.096), tg)), bande = rep.mul(smoothstep(0, .05, tg)).mul(smoothstep(1, .95, tg)).toVar(), filet = rep.mul(max(smoothstep(.0009, .0002, abs(d.sub(.0115))), smoothstep(.0009, .0002, abs(d.sub(.0385))))).mul(smoothstep(.0030, .0008, fd)); c = c.mul(mix(1, mix(.50, 1.06, Gz.b), bande)).mul(mix(1, .45, filet))
    c = c.mul(mix(1, .46, bord)).mul(mix(1, .40, creux)); const te = terre(pat, 0), sale = clamp(te, 0, 1); c = mix(c, brun(M.g), sale); c = c.mul(mix(1, .62, mouille.mul(un(sale.mul(.4)))))
    const pg = pente(A, .85).add(pente(F, .42).yx).mul(mix(1, .55, use)), pb = pente(Gz, .62).mul(bande), rond = mix(float(0), smoothstep(.0030, 0, d), step(1e-6, d))
    cuir.normalNode = n.add(R.u.mul(pg.x)).add(R.v.mul(pg.y)).add(RB.u.mul(pb.x)).add(RB.v.mul(pb.y.sub(rond.mul(.35)).add(dedans.mul(1.1)).add(dd.div(.0012).clamp(-1, 1).mul(sil).mul(un(fil)).mul(-.5)))).normalize()
    cuir.colorNode = c; cuir.metalness = 0; cuir.specularIntensity = .6; const ru = mix(.40, .62, M.g).sub(use.mul(.13)).add(creux.mul(.2)).add(fis.mul(.12)).sub(est(4).mul(.05)).sub(bord.mul(.06)); cuir.roughnessNode = clamp(mix(mix(ru, float(.9), sale), float(.22), mouille.mul(.75)).add(fil.mul(vu).mul(.2)), .12, 1); cuir.aoNode = mix(1, .35, creux)
  }
  const metal = new MeshPhysicalNodeMaterial({ side: DoubleSide }); {
    const k = METAUX[l.metal], pe = l.metal === 'peint', U = uv(), n = N0(), R = repere(U, n), RB = repere(vec2(lo, d), n), A = texture(an, U.div(.30)).toVar(), M = texture(am, U.yx.div(.41).add(.13)).toVar(), tache = M.r, ray = M.g, ox = M.b, fd = fwidth(d).toVar(), rouille = (METAUX[l.metal] as any).rouille ?? (l.metal === 'rouille' ? 1 : .15)
    const co = (h: string) => { const c = new Color(h); return vec3(c.r, c.g, c.b) }, vif = smoothstep(.0030, .0004, d).mul(step(1e-6, d)), use = clamp(max(vif, smoothstep(.6, 1, w)).add(tache.sub(.55).mul(.6)).add(ray.mul(.7)), 0, 1).toVar()
    const cA = pe ? co(l.teinte) : co(k.c), cL = vec3(.80, .545, .225), cF = vec3(.165, .155, .148), cP = vec3(.60, .585, .56), a0 = est(0), a1 = est(1), a2 = est(2), a3 = est(3), a4 = est(4)
    // peinture : éclats sur les bords et les rayures, l'acier apparaît
    const eclat = pe ? smoothstep(.50, .58, max(vif.mul(.75), ox.mul(.85)).add(ray.mul(.35)).add(tache.sub(.5).mul(.35))).mul(a0).toVar() : float(0)
    let c = cA.mul(a0).add(cL.mul(a1)).add(cF.mul(a2)).add(cP.mul(a4)).add(texture(tb, uv()).rgb.mul(.82).mul(mix(.75, 1.05, tache)).mul(a3)).toVar() as N, m = float(k.m).mul(a0).add(a1).add(a2.mul(.88)).add(a4) as N, r = float(k.r + .03).mul(a0).add(a1.mul(.27)).add(a2.mul(.46)).add(a3.mul(.42)).add(a4.mul(.22)) as N
    c = mix(c, co(k.bruni), use.mul(k.usure).mul(pe ? 0 : .8).mul(a0)); c = mix(c, vec3(.33, .32, .31), use.mul(.7).mul(a2)); c = mix(c, vec3(.98, .74, .36), use.mul(.45).mul(a1)); c = mix(c, vec3(.42, .40, .38), eclat); m = mix(m, 1, eclat); r = mix(r, .36, eclat); r = r.add(tache.sub(.45).mul(.16)).add(ray.mul(.08)); c = c.mul(mix(.84, 1.06, tache))
    // bordure gravée à l'eau-forte et dorée
    const tg = d.sub(.0058).div(.0165), G = texture(gv, vec2(lo.div(.066), tg)).toVar(), gr = step(.4, va).mul(a0), aa = fd.div(.0165).max(.02), bande = gr.mul(smoothstep(0, aa, tg)).mul(smoothstep(1, float(1).sub(aa), tg)).toVar(), motif = smoothstep(.35, .65, G.b).mul(bande).toVar(), fi = gr.mul(max(smoothstep(.0011, .0004, abs(d.sub(.0050))), smoothstep(.0011, .0004, abs(d.sub(.0231))))).mul(smoothstep(.0045, .0012, fd)).toVar(), or = max(motif, fi).toVar()
    c = mix(c, c.mul(pe ? .55 : .42).add(vec3(.012, .009, .006)), bande.mul(un(motif)).mul(.85)); r = mix(r, float(.55), bande.mul(un(motif)).mul(.8)); const dorure = or.mul(mix(1, .35, ray.max(vif)).mul(mix(.75, 1, tache))); c = mix(c, vec3(.90, .62, .26), dorure); m = mix(m, 1, dorure); r = mix(r, .25, dorure)
    // oxydes au fond des creux
    const ver = clamp(creux.mul(1.1).add(ox.mul(.35)), 0, 1).toVar(), rou = smoothstep(.42, 1.0, ox.mul(.36 + rouille * .75).add(creux.mul(.46)).add(rouille * .26)).mul(a0.mul(pe ? .4 : l.metal === 'dore' || l.metal === 'cuivre' ? 0 : .7).add(a2).add(a4.mul(.5))).toVar()
    c = mix(c, mix(vec3(.075, .048, .022), vec3(.05, .085, .06), smoothstep(.5, .9, ox)), ver.mul(a1).mul(.88)); m = m.mul(un(ver.mul(a1).mul(.65))); r = mix(r, .62, ver.mul(a1)); c = mix(c, c.mul(.30).add(vec3(.020, .013, .007)), creux.mul(un(a1)).mul(.85)); r = r.add(creux.mul(a0).mul(.14)); c = mix(c, mix(vec3(.085, .032, .013), vec3(.24, .095, .032), tache), rou.mul(.9)); m = m.mul(un(rou.mul(.85))); r = mix(r, .82, rou)
    const te = terre(tache, -.10); c = mix(c, brun(tache), te); m = m.mul(un(te)); r = mix(r, .9, te); r = mix(r, r.mul(.55), mouille); const face = select(faceDirection.greaterThan(0), 1, 1); void face
    const lisse = un(a3).mul(fixe(k.r)), pg = pente(A, .9).mul(a0.mul(lisse).add(a2.mul(1.4)).add(a1.mul(.5)).add(a4.mul(.4))).mul(un(bande)), pb = pente(G, .8).mul(bande)
    metal.normalNode = n.add(R.u.mul(pg.x)).add(R.v.mul(pg.y)).add(RB.u.mul(pb.x)).add(RB.v.mul(pb.y)).normalize(); metal.colorNode = c; metal.metalnessNode = clamp(m, 0, 1); metal.roughnessNode = clamp(r, .07, 1); metal.aoNode = mix(1, .3, creux); (metal as any).envNode = new (Reflets as any)(null)
  }
  const etoffe = new MeshPhysicalNodeMaterial({ side: DoubleSide }); {
    // feutre de laine piqué en losanges, galon tissé et passepoil
    const U = uv(), n = N0(), R = repere(U, n), RB = repere(vec2(lo, d), n), W = texture(la, U.div(.052)).toVar(), M = texture(cm, U.div(.55)).toVar(), fd = fwidth(d).toVar(), meme = l.c1 === l.c2, c1 = teinture(meme ? l.c1 : l.c2, .9), c3 = teinture(l.c3, .95), pb = .058
    const ga = step(.012, d).mul(step(d, .040)).toVar(), p1 = U.x.add(U.y).div(pb), p2 = U.x.sub(U.y).div(pb), a1 = fract(p1).sub(.5), a2 = fract(p2).sub(.5), fq = fwidth(p1).toVar(), li = (a: N) => smoothstep(.055, .008, un(abs(a).mul(2))).mul(smoothstep(.30, .06, fq)), pique = max(li(a1), li(a2)).mul(un(ga)).mul(step(.040, d)).toVar(), bosse = vec2(a1.add(a2), a1.sub(a2)).mul(-.62).mul(un(ga)).mul(step(.040, d)).mul(smoothstep(.5, .1, fq))
    const tis = abs(fract(lo.div(.0046).add(d.div(.0092))).sub(.5)).mul(2), vt = smoothstep(.5, .15, fwidth(lo).div(.0046)), coin = smoothstep(.52, .60, w), dents = max(coin, step(abs(fract(lo.div(.028)).sub(.5)).mul(2), abs(d.sub(.026)).div(.012))); const galon = mix(c3, c1.mul(.5).add(vec3(.02, .014, .008)), un(dents).mul(.75)).mul(mix(1, mix(.62, 1.15, tis), vt)), passe = smoothstep(.0075, .0055, d)
    let c = mix(c1, galon, ga); c = mix(c, c3.mul(.8), passe); c = c.mul(mix(.62, 1.22, M.r)).mul(mix(.72, 1.18, W.b)).mul(mix(1, .45, pique)).mul(mix(1, .4, creux)).mul(mix(1, .55, smoothstep(.0022, .0006, abs(d.sub(.0085))).mul(smoothstep(.004, .001, fd))))
    const te = terre(M.r, .06); c = mix(c, brun(M.g), te.mul(.9)); c = c.mul(mix(1, .58, mouille)); const pg = pente(W, .8); etoffe.normalNode = n.add(R.u.mul(pg.x.add(bosse.x))).add(R.v.mul(pg.y.add(bosse.y))).add(RB.v.mul(passe.mul(d.sub(.0035).div(-.0035)).mul(.6))).normalize()
    etoffe.colorNode = c; etoffe.roughnessNode = mix(mix(float(.92), float(.62), ga), .45, mouille.mul(.7)); etoffe.metalness = 0; etoffe.sheenNode = c.mul(.35); etoffe.sheenRoughness = .55; etoffe.aoNode = mix(1, .35, creux)
  }
  void min; return { cuir, metal, etoffe, boue, mouille, libere() { cuir.dispose(); metal.dispose(); etoffe.dispose(); tb.dispose() } }
}
