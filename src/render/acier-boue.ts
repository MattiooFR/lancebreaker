// Boue de la lice après une chute : plaques humides et épaisses là où le corps a porté (épaules, dos, hanches, genoux), traînées minces, éclaboussures. L'acier reste visible entre les taches, les arêtes sont essuyées.
import { T } from './matieres'
import { TGoutte, TMartel } from './acier-textures'
import type { trois as Trois } from './acier'
const { float, vec3, mix, smoothstep, max, abs, exp } = T
/** `q` : 0 propre, .3 un côté éclaboussé, .6 environ 40 % couvert, 1 roulé dans la boue */
export function crotte(trois: typeof Trois, p: any, n: any, creux: any, arete: any, q: any, casque: boolean) {
  // propre : la carte saute les douze lectures d'image (q vient du jeu, le même pour toute la pièce) ; les entrées sont figées avant le test, sinon elles ne seraient calculées que dans la branche
  const R = T.Fn(() => { const P = vec3(p).toVar(), N = vec3(n).toVar(), C = float(creux).toVar(), A = float(arete).toVar(), Z = T.mat3(vec3(0), vec3(0), vec3(0, .8, 1)).toVar(); T.If(q.greaterThan(.001), () => { const b = boue(trois, P, N, C, A, q, casque); Z.assign(T.mat3(b.coul, b.g, vec3(b.part, b.rug, b.ao))) }); return Z })().toVar(), z = R.element(2)
  return { coul: R.element(0), g: R.element(1), part: z.x, rug: z.y, ao: z.z }
}
function boue(trois: typeof Trois, p: any, n: any, creux: any, arete: any, brut: any, casque: boolean) {
  // une chute ordinaire donne .42 à .53 : c'est là que la boue doit déjà bien se voir
  const q = T.min(brut.mul(1.3), brut.mul(.35).add(.41)).toVar()
  const a = trois(TMartel(), p, n, 1 / .92, 4), b = trois(TMartel(), p.add(.31), n, 1 / .23, 4), c = trois(TMartel(), p.mul(vec3(1, .17, 1)).add(.11), n, 1 / .21, 4), go = trois(TGoutte(), p.add(.07), n, 1 / .27, 6), cote = smoothstep(-.05, .13, p.x), ax = abs(p.x), bosse = (y: any, l: number) => exp(p.y.sub(y).div(l).pow(2).negate())
  const zone = casque ? float(.55) : max(bosse(1.44, .09).mul(smoothstep(.07, .15, ax)), max(smoothstep(-.01, .09, p.z).mul(smoothstep(.88, 1.0, p.y)).mul(.85), max(bosse(.92, .10).mul(.9), max(bosse(.53, .09).mul(smoothstep(.06, -.04, p.z)), max(bosse(1.2, .07).mul(smoothstep(.27, .33, ax)).mul(.8), bosse(.40, .16).mul(smoothstep(.04, -.04, p.z)).mul(.75)))))).toVar()
  const s = mix(cote, 1, smoothstep(.14, .46, brut).mul(.85)).toVar(), L = a.v.z.mul(.62).add(b.v.z.mul(.38)).add(zone.mul(.15)).add(creux.mul(.09)).sub(arete.mul(.17)).add(s.sub(1).mul(.30)).toVar(), seuil = mix(.90, .585, smoothstep(0, .54, q)).sub(smoothstep(.62, 1, q).mul(.16)), actif = smoothstep(.01, .06, q)
  const plaque = smoothstep(seuil, seuil.add(.028), L).mul(actif).toVar(), epais = smoothstep(seuil, seuil.add(.13), L).mul(actif).toVar(), film = smoothstep(.0, .09, c.v.z.add(zone.mul(.10)).add(s.sub(1).mul(.4)).sub(arete.mul(.2)).sub(mix(.86, .63, smoothstep(.05, .6, q)))).mul(actif).mul(.62).toVar(), eclab = go.v.z.mul(smoothstep(.0, .07, a.v.w.add(s.sub(1).mul(.5)).sub(mix(.72, .50, smoothstep(.05, .5, q))))).mul(actif).toVar()
  const part = max(plaque.mul(mix(.86, 1, epais)), max(film, eclab)).toVar(), humide = max(epais.mul(smoothstep(.38, .58, b.v.w)), eclab.mul(.5)).toVar(), coul = mix(mix(vec3(.135, .092, .058), vec3(.080, .052, .031), epais), vec3(.040, .025, .015), humide).mul(mix(.75, 1.2, b.v.z))
  return { part, coul, rug: mix(.80, .30, humide), g: b.g.mul(1.5).add(a.g.mul(.9)).mul(epais.mul(.8).add(.2)).add(go.g.mul(eclab).mul(.55)), ao: epais.mul(-.25).add(1) }
}
