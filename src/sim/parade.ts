// Parer : aller au-devant de la lame. L'écu se pose en travers de sa course, tourné vers elle ; du côté de l'arme, ou sans écu, c'est l'épée qui barre le passage.
import { add, axe, clamp, cross, dot, irot, len, lerp, mul, norm, qmul, rot, sub, type Q, type V3 } from './math'
import { IO, membre, PLI, TETE } from './pose'
import { ecuAuBras } from './modele'
import type { Cote, Joute } from './joute'
import type { Taille } from './coups'
const EB = ecuAuBras(), CENTRE: V3 = [0, -.03, -.045]
/** d'où vient la lame, vue par celui qui se couvre (x à droite, −z vers l'autre) ; où l'épée la barre ; garde juste : [hauteur, côté] */
const VIENT: Record<Taille, { d: V3; lame: V3; ordre: [number, number] }> = {
  droite: { d: [-1, .30, -.75], lame: [.12, .98, -.12], ordre: [.35, -.6] }, gauche: { d: [1, .25, -.75], lame: [-.10, .98, -.16], ordre: [.35, .6] }, haut: { d: [0, 1, -.62], lame: [-.94, .28, -.20], ordre: [1, 0] }, bas: { d: [-.85, .30, -.75], lame: [-.30, -.90, -.30], ordre: [-.9, 0] }, estoc: { d: [.12, -.05, -1], lame: [-.25, .95, -.20], ordre: [.35, 0] },
}
export interface Parade { t: number; type: Taille; /** la main d'écu et le coude */ ecu: V3; coude: V3; /** la main d'épée et la lame, quand c'est elle qui pare */ main: V3 | null; lame: V3; bas: number }
const COUDES: V3[] = [[-1, -.62, .15], [-1, -1.2, .2], [-1, -.1, .1], [-1, .45, .1], [-.6, -1, .5], [-.7, -.9, -.4], [-1, .9, .3], [-.3, -1, 0]]
/** main et coude qui amènent le centre de l'écu en X, tourné vers `n` (repère du buste au repos) */
function poseEcu(X: V3, n: V3, avant: V3 | null): [V3, V3] {
  const b = IO.brasG, a = IO.avantG; let best: [V3, V3] = [X, COUDES[0]], note = -1e9
  for (const pole of COUDES) { let m: V3 = [...X], e = 1, face = 0; for (let i = 0; i < 5; i++) { const [q1, an] = membre('brasG', 'avantG', m, pole), Q2: Q = qmul(q1, axe(PLI.avantG, clamp(an, -.05, 2.45))), Qs = qmul(Q2, EB.q), c = add(add(add(TETE[b], rot(q1, sub(TETE[a], TETE[b]))), rot(Q2, EB.p)), rot(Qs, CENTRE)), r = sub(X, c); e = len(r); face = dot(rot(Qs, [0, 0, -1]), n); if (i < 4) m = add(m, mul(r, .8)) } const s = face - 3.2 * e - (avant ? .25 * len(sub(norm(pole), norm(avant))) : 0); if (s > note) { note = s; best = [m, pole] } }
  return best
}
/** l'autre arme ou frappe : où mettre l'écu et la lame. Une garde donnée trop haut, trop bas ou du mauvais côté laisse passer */
export function pare(j: Joute, c: Cote, a: Cote, sanEcu: boolean): Parade | null {
  const X = a.duel, k = c.cmd.pied, D = c.duel, av = D.pare; if (a.etat === 'selle' || X.phase !== 'arme' && X.phase !== 'frappe' || !a.cmd.pied.but) return av && j.t - av.t < .16 ? av : null
  if (av && av.type === X.type && j.t - av.t < .03) return av; const V = VIENT[X.type], b = c.corps[2], h = c.sens ?? [0, 0, -1], dr = cross(h, [0, 1, 0]), qt = j.O(b), monde = (v: V3): V3 => [dr[0] * v[0] - h[0] * v[2], v[1], dr[2] * v[0] - h[2] * v[2]], but = a.cmd.pied.but, e0 = clamp(k.haut, -1, 1) - V.ordre[0], e1 = (k.cote ?? 0) - V.ordre[1]
  // la lame arrive plus haut que le point visé, et de côté : on la barre là où elle passera, une main avant le corps
  const y = X.type === 'haut' ? Math.max(1.82, but[1] + .30) : X.type === 'bas' ? Math.max(.58, but[1] + .16) : X.type === 'estoc' ? but[1] * .72 + .30 : 1.30 + .62 * (but[1] - 1.06), x = { droite: -.27, gauche: .31, haut: -.04, bas: -.26, estoc: -.10 }[X.type], z = X.type === 'estoc' ? -.44 : -.34, o = j.P(b)
  const n = norm(monde(V.d)), W = add([o[0], y, o[2]], monde([x + .26 * e1, .34 * e0, z])), P = add(TETE[2], irot(qt, sub(W, o))), nb = irot(qt, n), bas = X.type === 'bas' ? 1 : 0
  const lame = sanEcu || X.type === 'gauche', [ecu, coude] = lame && !sanEcu ? [[-.10, 1.30, -.44] as V3, COUDES[0]] : poseEcu([clamp(P[0], -.42, .30), clamp(P[1], .70, 1.92), clamp(P[2], -.62, -.16)], nb, av?.coude ?? null)
  let main: V3 | null = null; if (lame) { const d = norm(V.lame); main = sub(P, mul(irot(qt, monde(d)), .27)); main = [clamp(main[0], -.32, .56), clamp(main[1], .92, 1.94), clamp(main[2], -.66, -.18)] }
  return { t: j.t, type: X.type, ecu, coude, main, lame: norm(V.lame), bas: lerp(0, .10, bas) }
}
/** l'écu tenu devant soi, face à l'autre, même quand le buste se tord pour armer. `X` : place du centre vue par l'homme (x à droite, hauteur au sol, −z devant) */
export function tenirEcu(j: Joute, c: Cote, X: V3, n: V3, avant: V3 | null): [V3, V3] {
  const b = c.corps[2], h = c.sens ?? [0, 0, -1], dr = cross(h, [0, 1, 0]), qt = j.O(b), o = j.P(b), monde = (v: V3): V3 => [dr[0] * v[0] - h[0] * v[2], v[1], dr[2] * v[0] - h[2] * v[2]], P = add(TETE[2], irot(qt, sub(add([o[0], 0, o[2]], monde(X)), o)))
  return poseEcu([clamp(P[0], -.62, .30), clamp(P[1], .80, 1.80), clamp(P[2], -.66, -.05)], irot(qt, norm(monde(n))), avant)
}
