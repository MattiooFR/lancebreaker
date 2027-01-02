// Acier poli à la main, laiton, cuir et mailles des armures et des casques ; le même acier sert aux armes et aux garnitures.
import { Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalNodeMaterial, NoColorSpace, RedFormat, RepeatWrapping, type Texture } from 'three/webgpu'
import { Images } from './images'
import type { Look, Metal } from './apparence'
import { T } from './matieres'
import { image } from './modeles'
import { crotte } from './acier-boue'
import { plaies, ROUGE, SEC, sang, type Plaies } from './sang'
import { Reflets, voisin, type Voisin } from './acier-reflets'
import { PENTE, pretes, TCuir, TFin, TGoutte, TMaille, TMartel, TPeinture } from './acier-textures'
const { texture, uv, attribute, uniform, float, vec2, vec3, mix, smoothstep, normalMap, clamp, max, abs, dot, cross, normalize } = T
interface Fini { c: string; r: number; e: number; m: number; usure: number; bruni: string; rouille: number; patine: string; crasse: number }
/** c couleur du reflet, r matité au plus poli, e ce que l'usure et les reprises de polissage y ajoutent, m métal, usure des arêtes vers `bruni`, rouille et patine des creux */
export const METAUX: Record<Metal, Fini> = {
  poli: { c: '#c3c5c6', r: .16, e: .22, m: 1, usure: .45, bruni: '#d0d2d4', rouille: .19, patine: '#231b14', crasse: .80 },
  brosse: { c: '#a9a8a5', r: .33, e: .17, m: 1, usure: .55, bruni: '#c9c8c5', rouille: .30, patine: '#2a2119', crasse: .75 },
  noirci: { c: '#35312f', r: .36, e: .16, m: .92, usure: .95, bruni: '#a5a3a0', rouille: .22, patine: '#120f0d', crasse: .6 },
  bleui: { c: '#363d4a', r: .18, e: .16, m: 1, usure: .45, bruni: '#77748c', rouille: .06, patine: '#0b0c12', crasse: .5 },
  dore: { c: '#f3a850', r: .20, e: .16, m: 1, usure: .35, bruni: '#f8bd70', rouille: 0, patine: '#64260b', crasse: .75 },
  cuivre: { c: '#d28a66', r: .27, e: .17, m: 1, usure: .5, bruni: '#eeb08c', rouille: 0, patine: '#2c3a2c', crasse: .85 },
  rouille: { c: '#6d655e', r: .52, e: .18, m: .9, usure: .55, bruni: '#8f8983', rouille: 1, patine: '#2b160b', crasse: .9 },
  peint: { c: '#a11d1b', r: .55, e: .12, m: 0, usure: .8, bruni: '#b4b3b0', rouille: .28, patine: '#1d120d', crasse: .7 },
}
/** pluie sur tout l'acier, les écus et les hampes : 0 sec, 1 ruisselant */
export const mouille = uniform(0)
export interface Acier { mat: MeshPhysicalNodeMaterial; regle(l: Look): void; boue: { value: number }; plaies: Plaies; bosses: { value: number }; mouille: { value: number }; voisin: Voisin }
export const relief = (t: Texture, k = 1) => normalMap(texture(t, uv()), vec2(k, k))
/** trois projections d'une matière répétable sur un objet au repos : valeur mêlée et pente dans le repère de l'objet */
export function trois(t: Texture, p: any, n: any, ech: number, dur = 6, tasse: any = null) {
  let w = abs(n).pow(vec3(dur)); const x = texture(t, vec2(p.z, p.y).mul(ech)), y = texture(t, vec2(p.x, p.z).mul(ech)), z = texture(t, vec2(p.x, p.y).mul(ech).add(.37)); if (tasse) w = w.mul(vec3(tasse(x), tasse(y), tasse(z))); w = w.div(max(w.x.add(w.y).add(w.z), 1e-5)).toVar()
  const v = x.mul(w.x).add(y.mul(w.y)).add(z.mul(w.z)).toVar(), a = x.xy.mul(2).sub(1), b = y.xy.mul(2).sub(1), c = z.xy.mul(2).sub(1); return { v, g: vec3(b.x.mul(w.y).add(c.x.mul(w.z)), a.y.mul(w.x).add(c.y.mul(w.z)), a.x.mul(w.x).add(b.y.mul(w.y))).mul(PENTE).toVar() }
}
export interface Reglage { cM: any; cB: any; cP: any; rug: any; ec: any; met: any; us: any; rouille: any; crasse: any; peint: any; liser: any; cL: any; revenu: any }
export const reglage = (): Reglage => ({ cM: uniform(new Color()), cB: uniform(new Color()), cP: uniform(new Color()), rug: uniform(.3), ec: uniform(.12), met: uniform(1), us: uniform(.3), rouille: uniform(0), crasse: uniform(.5), peint: uniform(0), liser: uniform(0), cL: uniform(new Color('#e2b25c')), revenu: uniform(0) })
export function finis(u: Reglage, metal: Metal, teinte: string) { const k = METAUX[metal]; u.cM.value.set(metal === 'peint' ? teinte : k.c); u.cB.value.set(k.bruni); u.cP.value.set(k.patine); u.rug.value = k.r; u.ec.value = k.e; u.met.value = k.m; u.us.value = k.usure; u.rouille.value = k.rouille; u.crasse.value = k.crasse; u.peint.value = metal === 'peint' ? 1 : 0; u.liser.value = metal === 'bleui' || metal === 'noirci' ? 1 : 0; u.revenu.value = metal === 'bleui' ? 1 : 0 }
/** acier : `creux` 0..1 fond des plis, `arete` 0..1 bords vifs, `bas` 0..1 exposition à la pluie et à la sueur */
export function tole(u: Reglage, p: any, n: any, creux: any, arete: any, bord: any = float(0)) {
  const f = trois(TFin(), p, n, 1 / .16), g = trois(TMartel(), p, n, 1 / .55, 4), voile = f.v.z, rayure = f.v.w, ro = g.v.z, main = g.v.w
  const use = clamp(smoothstep(.15, .85, arete.add(main.sub(.5).mul(.7))).add(rayure.mul(.9)), 0, 1).mul(u.us)
  let coul = mix(u.cM, u.cB, use.mul(u.peint.oneMinus())), rug = u.rug.add(smoothstep(.28, .78, main.mul(.55).add(voile.mul(.45)).add(ro.sub(.5).mul(.25))).mul(u.ec)).add(voile.sub(.42).mul(.05)).add(rayure.mul(.07)).sub(arete.mul(.03)), met = float(u.met)
  coul = coul.mul(mix(.80, 1.06, smoothstep(.2, .7, main)))
  // acier bleui au feu : le bleu nuit dérive un peu vers le violet, les arêtes plus chauffées passent au violet puis à la paille
  const feu = arete.add(main.sub(.5).mul(.55)).toVar(); coul = mix(coul, coul.mul(mix(vec3(.82, 1.02, 1.0), vec3(1.18, .92, 1.04), smoothstep(.35, .75, main))), u.revenu); coul = mix(coul, mix(vec3(.105, .058, .135), vec3(.46, .30, .13), smoothstep(.55, .95, feu)), u.revenu.mul(smoothstep(.18, .62, feu)).mul(.72))
  // émaux des frettages et bords dorés au feu des armures bleuies ou noircies
  const li = u.liser.mul(bord).toVar(); coul = mix(coul, u.cL, li); met = mix(met, 1, li); rug = mix(rug, float(.24).add(voile.mul(.08)), li)
  // peinture à l'huile sur l'acier : écaillée aux arêtes, craquelée, coups de brosse
  const pe = { v: T.Fn(() => { const P = vec3(p).toVar(), N = vec3(n).toVar(), Z = T.vec4(.5).toVar(); T.If(u.peint.greaterThan(.5), () => { Z.assign(trois(TPeinture(), P, N, 1 / .30, 4).v) }); return Z })().toVar() }, nu = u.peint.mul(smoothstep(.02, .06, arete.mul(.92).add(rayure.mul(.55)).add(pe.v.x.sub(.5).mul(.70)).sub(.27))).toVar(), acierNu = mix(vec3(.50, .49, .47), vec3(.17, .085, .045), smoothstep(.45, .7, ro)); const lisse = u.peint.mul(nu.oneMinus())
  coul = mix(coul, mix(coul, vec3(dot(coul, vec3(.3, .5, .2))), .14).mul(mix(vec3(.50, .42, .38), vec3(.92, .88, .86), smoothstep(.18, .72, pe.v.w.mul(.55).add(main.mul(.45))))).mul(mix(.74, 1.08, pe.v.z)).mul(mix(1, .40, pe.v.y.mul(.8))), lisse); rug = mix(rug, mix(.56, .78, pe.v.z).add(pe.v.y.mul(.15)), lisse); coul = mix(coul, acierNu, nu); met = mix(met, float(.95), nu); rug = mix(rug, float(.36).add(ro.mul(.2)), nu)
  // crasse grasse puis rouille au fond des plis, autour des rivets et des charnières
  const sale = clamp(creux.mul(1.25).add(main.sub(.6).mul(.35)).mul(u.crasse), 0, 1).toVar(); coul = mix(coul, u.cP, sale.mul(.80)); met = met.mul(mix(1, .45, sale)); rug = mix(rug, float(.55), sale.mul(.75))
  const r0 = smoothstep(.62, .80, ro.mul(.62).add(creux.mul(.34)).add(u.rouille.mul(.46)).add(rayure.mul(.05)).sub(li)).mul(smoothstep(0, .05, u.rouille)).toVar(), teR = mix(vec3(.105, .036, .013), vec3(.30, .115, .035), smoothstep(.3, .8, voile.add(ro.sub(.6)))); coul = mix(coul, teR, r0.mul(.92)); met = met.mul(r0.mul(.9).oneMinus()); rug = mix(rug, float(.80), r0)
  const bosse = mix(float(.55), float(1.1), u.rug.clamp(0, .5).mul(2)), gr = f.g.mul(mix(float(.27), float(.36), smoothstep(.15, .4, u.rug))).mul(lisse.oneMinus()).add(g.g.mul(.085).mul(bosse)).add(g.g.mul(r0).mul(.5))
  return { coul, met, rug, gr, main, voile, rayure, ro }
}
/** l'eau : fonce et lustre, perle en gouttes, ruisselle */
export function pluie(p: any, n: any, e: { coul: any; met: any; rug: any; gr: any }, force: any = mouille) {
  const R = T.Fn(() => {
    const P = vec3(p).toVar(), N = vec3(n).toVar(), C = vec3(e.coul).toVar(), G = vec3(e.gr).toVar(), M = float(e.met).toVar(), U = float(e.rug).toVar(), Z = T.mat3(C, G, vec3(M, U, 0)).toVar()
    T.If(force.greaterThan(.001), () => { // au sec, rien de tout cela n'est calculé
      const a = trois(TGoutte(), P, N, 1 / .07, 8), b = trois(TGoutte(), P.add(vec3(.013, T.time.mul(.045), .031)), N, 1 / .12, 8), w = force, go = max(a.v.z.mul(smoothstep(.0, .35, w)), b.v.w.mul(smoothstep(.35, .8, w))).mul(smoothstep(-.75, .1, N.y)).toVar(), film = w.mul(.85)
      Z.assign(T.mat3(C.mul(mix(1, mix(.52, 1, M), film)).mul(mix(1, .88, go)), mix(G, a.g.mul(.8).add(b.g.mul(b.v.w).mul(.6)), go), vec3(M, mix(U, U.mul(.45).add(.03), film).mul(go.oneMinus()).add(go.mul(.045)), 0)))
    }); return Z
  })().toVar(), z = R.element(2); return { coul: R.element(0), gr: R.element(1), met: z.x, rug: z.y }
}
const rouges = new Map<string, Promise<Texture>>(), un = (f: string) => { let q = rouges.get(f); if (!q) rouges.set(f, q = new Images().loadAsync('modeles/' + f).then(t => { t.flipY = false; t.colorSpace = NoColorSpace; t.format = RedFormat; t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 12; return t })); return q }
/** repère porté par les sommets, dans l'œil : (tangente, bitangente, normale) redressées comme à la cuisson */
const repere = () => { const N = T.normalView, t = T.tangentView, t1 = normalize(t.sub(N.mul(dot(N, t)))); return { N, t: t1, b: cross(N, t1) } }
/** acier d'une armure ou d'un casque : cuir, laiton et mailles viennent des masques */
export async function acier(nom: string): Promise<Acier> {
  const [nx, ny, ai, ma, te] = await Promise.all([un(nom + '-nx.webp'), un(nom + '-ny.webp'), image(nom + '-aire.webp', false), image(nom + '-masque.webp', false), /* seules les mailles gardent la couleur d'origine du cuir */ nom === 'mailles' ? image(nom + '-teinte.webp', true) : null, pretes]), mat = new MeshPhysicalNodeMaterial(), u = reglage(), boue = uniform(0), bosses = uniform(0), v = voisin(), casque = !['gothique', 'milanaise', 'mailles'].includes(nom)
  const p = attribute('repos', 'vec3'), n0 = normalize(T.varying(attribute('normal', 'vec3'))), t0 = T.varying(attribute('tangent', 'vec4').xyz), tr = normalize(t0.sub(n0.mul(dot(n0, t0)))), b0 = cross(n0, tr), A = texture(ai, uv()), M = texture(ma, uv()), cuir = M.x.toVar(), maille = M.y.toVar(), laiton = (nom === 'heaume' ? M.z.mul(0) : M.z).toVar(), jour = A.x, sillon = max(smoothstep(.97, .78, A.y), smoothstep(.45, .20, A.z)).toVar(), creux = clamp(sillon.mul(.62).add(smoothstep(.72, .30, A.x).mul(.40)), 0, 1).toVar(), arete = smoothstep(.56, .78, A.z).toVar()
  const bord = smoothstep(.74, .86, A.z.add(T.mx_noise_float(p.mul(30)).mul(.02))), e = tole(u, p, n0, creux, arete, casque ? bord.mul(0) : bord.mul(0))
  let coul = e.coul, met = e.met, rug = e.rug, gr = e.gr
  // laiton patiné des bordures et des boucles
  coul = mix(coul, mix(vec3(.80, .54, .22), vec3(.13, .085, .03), clamp(creux.add(e.main.sub(.55)), 0, 1).mul(.85)), laiton); met = mix(met, float(1).sub(creux.mul(.4)), laiton); rug = mix(rug, float(.24).add(e.voile.mul(.14)), laiton)
  // cuir : grain, usure aux bords, couleur d'origine pour les coutures
  const cu = trois(TCuir(), p, n0, 1 / .06), teint = te ? texture(te, uv()).rgb.mul(vec3(.80, .66, .56)) : vec3(.085, .045, .026); const cCuir = mix(teint.mul(mix(.45, 1.15, cu.v.z)), teint.mul(1.9).add(.015), smoothstep(.45, .9, arete.add(cu.v.w.sub(.45)))).mul(mix(1, .5, creux))
  coul = mix(coul, cCuir, cuir); met = met.mul(cuir.oneMinus()); rug = mix(rug, mix(.62, .42, cu.v.w), cuir); gr = mix(gr, cu.g.mul(.55), cuir)
  // mailles rivetées sur le gambison
  if (['gothique', 'mailles', 'bassinet'].includes(nom)) { const m = trois(TMaille(), p, n0, 1 / .046, 10, (x: any) => x.z.add(.12)), fer = smoothstep(.35, .65, m.v.w).toVar(), fil = mix(vec3(.05, .042, .036), mix(vec3(.30, .295, .285), vec3(.17, .09, .05), smoothstep(.56, .75, e.ro.add(u.rouille.mul(.2)))), smoothstep(.12, .75, m.v.z)); coul = mix(coul, mix(vec3(.030, .024, .019), fil.mul(mix(.55, 1, jour)), fer), maille); met = mix(met, fer.mul(.92), maille); rug = mix(rug, mix(float(.9), float(.36), fer), maille); gr = mix(gr, m.g.mul(.95).mul(fer), maille) }
  // fond des cannelures, recouvrements et pied des rivets : le métal n'y voit plus ni le soleil ni le ciel
  const ombre = sillon.mul(.62).oneMinus().mul(mix(.40, 1, smoothstep(.25, .85, jour))).toVar(); coul = coul.mul(mix(float(1), ombre, met.mul(.85)))
  // intérieur des tôles : doublure de cuir et de toile, pas un trou noir
  const face = T.frontFacing.select(1, 0); if (true) { const d = float(1).sub(face); coul = mix(coul, vec3(.150, .108, .070).mul(mix(.55, 1.15, cu.v.z)).mul(mix(.7, 1.1, e.main)), d); met = met.mul(face); rug = mix(rug, .8, d) }
  const bo = crotte(trois, p, n0, creux, arete, boue, casque), terre = bo.part.mul(face); coul = mix(coul, bo.coul, terre); met = met.mul(terre.oneMinus()); rug = mix(rug, bo.rug, terre); gr = mix(gr, bo.g, terre)
  const pl = plaies(), sg = sang(pl, p, creux); coul = mix(coul, mix(SEC, ROUGE.mul(.72), smoothstep(.25, .9, sg)), smoothstep(.02, .35, sg).mul(.93)); met = met.mul(smoothstep(.02, .4, sg).oneMinus()); rug = mix(rug, float(.40).sub(creux.mul(.12)), smoothstep(.02, .4, sg)); gr = mix(gr, gr.mul(.75), sg)
  const w = pluie(p, n0, { coul, met, rug, gr }), px = T.length(T.fwidth(p)), flou = smoothstep(.0004, .004, px)
  mat.colorNode = w.coul; mat.metalnessNode = clamp(w.met, 0, 1); mat.roughnessNode = clamp(w.rug.add(flou.mul(.05)).add(maille.mul(flou).mul(.14)), .05, 1); mat.aoNode = mix(float(.06), float(1), jour.pow(1.6).mul(sillon.mul(.55).oneMinus())).mul(mix(.62, 1, face))
  const dec = (t: Texture) => { const q = texture(t, uv()).x.mul(2).sub(1); return q.mul(q.abs()) }, d = vec2(dec(nx), dec(ny)).sub(vec2(dot(w.gr, tr), dot(w.gr, b0))).toVar(), R = repere(); mat.normalNode = normalize(R.t.mul(d.x).add(R.b.mul(d.y)).add(R.N.mul(T.sqrt(max(float(1).sub(dot(d, d)), .06)))))
  mat.side = DoubleSide; mat.envNode = new Reflets(v) as any
  return { mat, boue, plaies: pl, bosses, mouille, voisin: v, regle(l) { finis(u, l.metal, l.teinte) } }
}
