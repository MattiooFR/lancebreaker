// Mettre pied à terre de son plein gré : il se dresse sur l'étrier, passe la jambe par-dessus la croupe, se laisse glisser le long du flanc et tombe sur ses pieds.
// Comme partout : une intention recalculée à chaque instant, des muscles limités, un vrai poids qui se reçoit.
import { add, clamp, lerp, mix3, mul, norm, qmul, rot, ry, rx, smooth, sub, type Q, type V3 } from './math'
import { ASSISE, flanc } from './flancs'
import { IO } from './pose'
import { bras, COTES, dosDroit, incline, main, pied, tete } from './gestes'
import { LICE } from './modele'
import { RATELIER } from './piste'
import type { Cote, Joute } from './joute'
/** la descente en cours : flanc choisi (1 à droite), repère de la monture au départ, point quitté, écart au sol, sommet de la croupe */
export interface Descente { s: 1 | -1; o: V3; f: Q; p0: V3; x: number; croupe: number; pose: boolean }
/** instants du geste, en secondes : dressé, jambe passée, pieds au sol, debout */
const DRESSE = .42, PASSE = 1.02, SOL = 1.58, FIN = 2.05, RECUL = .68
/** hauteur du dos de la monture, `z` mètres derrière la selle (vue depuis la selle) */
const dos = (c: Cote, z: number) => { let y = .6; while (y > -.6 && flanc(c.eq.espece, c.eq.taille, y, z) < .05) y -= .02; return y }
/** y a-t-il la place de poser les pieds de ce côté ? ni barrière, ni râtelier, ni palissade, ni l'autre homme */
function libre(j: Joute, c: Cote, s: number, x: number) {
  const p = j.P(c.tronc), q = add(p, rot(c.face, [s * x, 0, 0])), a = j.cotes[1 - c.i], z = Math.abs(q[2]), r = j.P(a.tige[0])
  return Math.abs(q[0]) < 5.7 && z < 54 && !(z < LICE + .6 && (Math.abs(q[0]) < .62 || q[0] * p[0] < 0)) && !(Math.abs(q[0]) < 1.3 && Math.abs(z - RATELIER) < .75) && !(a.etat !== 'selle' && Math.hypot(r[0] - q[0], r[2] - q[2]) < .9)
}
/** la monture est arrêtée, il tient en selle : il peut descendre */
export const peutDescendre = (c: Cote) => c.etat === 'selle' && c.vit < .4 && c.tCabre < 0 && c.faux < 0 && !c.lutte && c.danger < .6 && c.choc < .35
export function descend(j: Joute, c: Cote) {
  const x = c.cote + .20, s = libre(j, c, -1, x) || !libre(j, c, 1, x) ? -1 : 1, p = j.P(c.tronc); c.descente = { s, o: [p[0], 0, p[2]], f: c.face, p0: j.P(c.corps[0]), x, croupe: c.siege[1] - ASSISE + dos(c, RECUL * c.eq.taille), pose: false }
  c.descendu = true; c.cmd.descend = false; c.etat = 'sol'; c.tEtat = 0; c.geste = 'descend'; c.tG = 0; c.traine = -1; c.lutte = false; c.prises = [null, null]; c.veutPrise = [null, null]; c.tSeul = 0; c.pieds = []; c.essais = 0; c.sens = rot(c.face, [0, 0, -1])
  for (const b of c.corps) j.filtre(b, 2, 3); j.filtre(c.ecu, 0, 1); j.lache(c); j.note(c, 'descend')
}
/** un point vu depuis la selle (droite, hauteur au-dessus du sol, arrière), dans le monde */
const lieu = (c: Cote, D: Descente, x: number, y: number, z: number): V3 => { const p = add(D.o, rot(D.f, [x, 0, c.siege[2] - c.C[2] + z])); return [p[0], y, p[2]] }
/** le chemin du bassin : il monte, passe de côté, descend le long du flanc, plie en se recevant */
function bassin(c: Cote, D: Descente, T: number): V3 { const y0 = D.p0[1], h = smooth(0, DRESSE, T), b = smooth(PASSE - .06, SOL + .02, T), plie = smooth(SOL - .04, SOL + .10, T) * smooth(FIN + .05, SOL + .12, T), l = lieu(c, D, D.s * D.x * smooth(DRESSE - .02, SOL - .10, T), 0, -.02 * h), d = sub(D.p0, lieu(c, D, 0, 0, 0)), k = 1 - smooth(0, .5, T); return [l[0] + d[0] * k, lerp(y0 + .15 * h, .915, b) - .13 * plie, l[2] + d[2] * k] }
/** la jambe qui passe : de l'étrier, en arrière et en haut, par-dessus la croupe, puis au sol */
function passeJambe(c: Cote, D: Descente, T: number, i: number, sol: V3): V3 {
  const e = c.hanches[i], s = D.s, r = RECUL * c.eq.taille, haut = D.croupe + .17, P: [number, V3][] = [[.14, lieu(c, D, e[0], e[1], e[2] - c.siege[2])], [.50, lieu(c, D, -s * .34, haut - .16, r - .06)], [.70, lieu(c, D, -s * .06, haut + .05, r)], [.92, lieu(c, D, s * D.x * .85, haut - .10, r - .12)], [1.16, lieu(c, D, s * (D.x + .10), (haut + .1) * .62, .24)], [SOL - .02, sol]]
  if (T <= P[0][0]) return P[0][1]; for (let k = 1; k < P.length; k++) if (T < P[k][0]) { const [a, A] = P[k - 1], [b, B] = P[k], u = (T - a) / (b - a), A0 = P[Math.max(0, k - 2)][1], B1 = P[Math.min(P.length - 1, k + 1)][1], u2 = u * u, u3 = u2 * u; return [0, 1, 2].map(n => .5 * (2 * A[n] + (B[n] - A0[n]) * u + (2 * A0[n] - 5 * A[n] + 4 * B[n] - B1[n]) * u2 + (3 * A[n] - A0[n] - 3 * B[n] + B1[n]) * u3)) as V3 } return sol
}
/** un instant de la descente. Rend vrai quand il est debout, prêt à tirer l'épée. */
export function descente(j: Joute, c: Cote, dt: number): boolean {
  const D = c.descente!, E = c.efforts, T = c.tG, s = D.s, a = j.cotes[1 - c.i], pb = j.P(c.corps[0]), qt = j.O(c.corps[2]), p = bassin(c, D, T), p1 = bassin(c, D, T + dt)
  // il se tourne vers sa selle en passant la jambe, puis se remet face au champ
  const ya = s * .80 * smooth(DRESSE, PASSE, T) * (1 - .6 * smooth(SOL + .06, FIN, T)), cap = qmul(ry(ya), D.f), h = rot(cap, [0, 0, -1]), dr = rot(cap, [1, 0, 0]), pen = .10 + .46 * smooth(.05, .55, T) * (1 - smooth(PASSE, SOL - .05, T)) + .22 * smooth(SOL - .05, SOL + .10, T) * (1 - smooth(SOL + .15, FIN, T)); c.sens = h
  E.p = p; E.v = mul(sub(p1, p), 1 / dt); E.porte = 1 - .3 * smooth(SOL - .02, SOL + .08, T) * smooth(FIN, SOL + .14, T); E.elan = 9; E.qb = incline(h, pen * .55); E.qt = incline(h, pen); E.couple = 1.25; c.poids.fill(1.15)
  const f = lieu(c, D, s * D.x, .115, 0), pq = qmul(ry(s * .80), D.f), ph = rot(pq, [0, 0, -1]), pd = rot(pq, [1, 0, 0]) // une fois posés, les pieds ne tournent plus
  COTES.forEach(([S, q], i) => {
    const sol = add(f, add(mul(pd, q * .15), mul(ph, q === s ? -.06 : .08))), porte = q === s, e = c.hanches[i], et = lieu(c, D, e[0], e[1], e[2] - c.siege[2]), but = porte ? mix3(et, sol, smooth(PASSE - .02, SOL - .05, T)) : passeJambe(c, D, T, i, sol)
    if (porte) { const v = Math.sin(Math.PI * clamp((T - PASSE) / (SOL - PASSE), 0, 1)) * .10; but[0] += dr[0] * q * v; but[2] += dr[2] * q * v } // il écarte le pied du flanc
    pied(j, c, S, but, porte || T > PASSE ? add(h, mul(dr, q * .25)) : add(mul(h, .5), add(mul(dr, q * .5), [0, .3, 0])), T > SOL - .1 ? pq : cap, T < SOL - .08 ? -.45 * smooth(.1, .5, T) : 0)
    // les mains tiennent l'arçon jusqu'à ce que les pieds touchent
    const ar = add(j.P(c.tronc), rot(j.O(c.tronc), [q * .06, c.siege[1] - ASSISE - c.C[1] + .17, c.siege[2] - c.C[2] - .30])), lb = smooth(porte ? SOL + .02 : PASSE + .10, porte ? SOL + .30 : SOL, T), repos: V3 = [q * .36, 1.06, -.16]
    if (lb < .5) main(j, c, S, ar, add(mul(dr, q * .7), [0, -.6, 0]), .08); else bras(c, S, repos, [q * .7, -.5, .6], [0, -1, -.3], .06)
  })
  dosDroit(c, rx(-.10 * smooth(.05, .55, T) * (1 - smooth(PASSE, SOL, T)))); const va = sub(j.P(a.corps[4]), j.P(c.corps[4])), bas = smooth(.5, 1.0, T) * (1 - smooth(SOL, FIN, T)); tete(c, qt, norm(mix3(add(mul(norm(va), .6), mul(h, .6)), add(h, [0, -.9, 0]), bas)), .85, 1)
  if (!D.pose && T > SOL - .05 && Math.min(j.P(c.corps[IO.piedD])[1], j.P(c.corps[IO.piedG])[1]) < .17) { D.pose = true; j.note(c, 'atterrit', { pos: f }) }
  if (T < FIN) return false; if (pb[1] > .70 && rot(qt, [0, 1, 0])[1] > .7) { c.ancre = [pb[0], 0, pb[2]]; c.pieds = []; c.descente = null; return true }; return false
}
