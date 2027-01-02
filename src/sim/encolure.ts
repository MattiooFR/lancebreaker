// La lance couchée passe en travers de l'encolure : d'ici, on mesure la place qu'il lui reste. La monture n'en sait rien et ne change pas son port de tête : c'est la main du cavalier qui monte.
import { MONTURES, type Espece } from './allure'
import { add, clamp, conj, cross, dot, ID, len, mad, mul, qmul, rot, slerp, sub, type Q, type V3 } from './math'
/** part du pli de l'encolure prise par ses deux premiers os, comme à l'écran (render/monture.ts) ; rayon de la hampe */
const PLIS = [.42, .33], HAMPE = .04
const COUS = new Map<string, { v: V3[]; r: number[] }>()
/** les os de l'encolure et de la tête, bout à bout, puis les oreilles vues de la nuque ; et leur grosseur */
function cou(e: Espece, s: number) { const k = e + s; let c = COUS.get(k); if (!c) { const B = (n: string) => MONTURES[e].os.find(o => o.nom === n), L = ['enc1', 'enc2', 'enc3', 'tete'].map(n => B(n)!), P = [...L.map(o => o.tete), L[3].bout] as V3[], o = B('oreilleD')?.bout; COUS.set(k, c = { v: L.map((_, i) => mul(sub(P[i + 1], P[i]), s)), r: L.map(o => o.rayon * s) }); if (o) { c.v.push(mul(sub([0, o[1], o[2]], P[3]), s)); c.r.push(.05 * s) } } return c }
/** où sera tourné un corps dans `t` secondes, s'il continue de tourner à la vitesse `w` : la lance réagit avec ce retard */
export const tourne = (q: Q, w: V3, t: number): Q => { const a = len(w) * t / 2, k = a > 1e-6 ? Math.sin(a) / a * t / 2 : t / 2; return qmul([Math.cos(a), w[0] * k, w[1] * k, w[2] * k], q) }
/** tronc, encolure et tête de la monture, tels que la physique les tient */
export interface Col { e: Espece; s: number; base: V3; tronc: Q; enc: Q; crane: Q }
/** place libre entre la lance (de `g`, vers `d`, longue de `l`) et l'encolure, négative si elle passe dedans ; `loin` : à quelle distance de la main c'est le plus serré */
export function place({ e, s, base, tronc, enc, crane }: Col, g: V3, d: V3, l: number): { jeu: number; loin: number } {
  const { v, r } = cou(e, s), E = qmul(conj(tronc), enc), q1 = qmul(tronc, slerp(ID, E, PLIS[0])), Q5 = [q1, qmul(q1, slerp(ID, E, PLIS[1])), enc, crane, crane]; let p = base, nuque = base, jeu = 9, loin = 1
  for (let i = 0; i < v.length; i++) {
    if (i === 3) nuque = p; else if (i === 4) p = nuque; const u = rot(Q5[i], v[i]), w = sub(g, p), b = dot(d, u), c = dot(u, u) + 1e-9, f = dot(d, w), h = dot(u, w), k = c - b * b; let t = clamp(k > 1e-6 ? (h - b * f) / k : 0, 0, 1); const a = clamp(b * t - f, 0, l); t = clamp((h + a * b) / c, 0, 1)
    const n = sub(mad(g, d, a), mad(p, u, t)), x = len(n), haut = dot(n, cross(cross(u, [0, 1, 0]), u)), j = (haut < 0 && x < r[i] ? -x : x) - r[i] - HAMPE; if (j < jeu) { jeu = j; loin = a } p = add(p, u)
  }
  return { jeu, loin }
}
