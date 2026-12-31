// Les coups d'épée, du pied jusqu'à la pointe. Un vrai coup part du sol : le pied avance, les hanches s'ouvrent, le buste suit, la main tire, et la lame, restée en arrière, fouette en dernier.
import { add, arc, clamp, lerp, mix3, mul, norm, qexp, qlog, rot, smooth, sub, type V3 } from './math'
export type Taille = 'haut' | 'droite' | 'gauche' | 'bas' | 'estoc'
/** Tout le corps à un instant. main `m` : vue du buste, corps au repos ; lame `d` : vue de face (x à droite, −z devant) ; `tors` `pen` `roul` : le buste tourne (positif = vers la gauche), penche en avant, penche à gauche ; `tb` `bas` `av` : le bassin tourne, descend (m), avance sur les appuis (m) */
export interface Pose { m: V3; d: V3; tors: number; pen: number; roul: number; tb: number; bas: number; av: number }
const P = (m: V3, d: V3, tors: number, pen: number, roul: number, tb: number, bas: number, av: number): Pose => ({ m, d: norm(d), tors, pen, roul, tb, bas, av })
/** en garde : genoux fléchis, épaule gauche et écu devant, la pointe menace le visage */
export const GARDE = P([.250, 1.330, -.46], [-.20, .62, -.76], -.34, .17, 0, -.30, .012, 0)
export interface Coup { /** armé, au contact, en fin de course */ A: Pose; C: Pose; F: Pose; /** la main passe par l'extérieur */ bombe: V3; /** du lâcher au contact, puis du contact à la fin (s) */ tc: number; fin: number; /** distance entre les deux hommes au contact (m) */ portee: number; /** le pied qui avance avec le coup : 1 droit, −1 gauche */ pied: 1 | -1 }
/** Une épée d'un kilo et demi au bout d'un bras en plates : près d'une seconde et demie pour armer, frapper et laisser passer l'élan. Le poids recule d'abord sur la jambe arrière, puis tombe dans le coup. */
export const COUPS: Record<Taille, Coup> = {
  haut: { A: P([.14, 1.80, -.08], [.10, .40, .91], -.62, -.15, -.05, -.42, .000, -.10), C: P([.05, 1.47, -.55], [0, 0, -1], .20, .24, .03, .22, .035, .07), F: P([-.08, 1.00, -.42], [-.16, -.84, -.52], .52, .54, .05, .40, .085, .13), bombe: [.02, .07, 0], tc: .42, fin: .40, portee: 1.38, pied: 1 },
  droite: { A: P([.40, 1.61, .00], [.42, .56, .71], -1.02, .02, -.12, -.58, .020, -.11), C: P([.12, 1.41, -.54], [0, 0, -1], .22, .18, .06, .30, .035, .07), F: P([-.28, 1.12, -.32], [-.90, -.38, -.20], .92, .30, .12, .58, .055, .12), bombe: [.12, 0, 0], tc: .40, fin: .40, portee: 1.38, pied: 1 },
  gauche: { A: P([-.17, 1.56, -.30], [-.60, .56, .56], .74, .04, .12, .36, .020, -.10), C: P([.16, 1.39, -.55], [0, 0, -1], -.12, .18, -.05, -.20, .035, .07), F: P([.52, 1.20, -.16], [.92, -.24, -.28], -.84, .24, -.12, -.56, .055, .12), bombe: [-.05, .02, -.05], tc: .39, fin: .40, portee: 1.38, pied: -1 },
  bas: { A: P([.46, 1.42, .04], [.62, .34, .71], -.98, .10, -.14, -.60, .050, -.11), C: P([.16, 1.08, -.50], [0, -.4, -.9], .18, .46, .10, .30, .135, .07), F: P([-.26, 1.00, -.34], [-.88, -.40, -.05], .78, .54, .14, .54, .115, .10), bombe: [.12, -.02, 0], tc: .44, fin: .42, portee: 1.34, pied: 1 },
  estoc: { A: P([.35, 1.22, .06], [-.05, .08, -1], -.92, .06, -.06, -.56, .030, -.13), C: P([.07, 1.42, -.66], [0, 0, -1], .52, .26, .02, .42, .060, .12), F: P([.07, 1.41, -.68], [0, .02, -1], .60, .31, .02, .48, .075, .15), bombe: [0, 0, 0], tc: .33, fin: .20, portee: 1.54, pied: 1 },
}

/** angle le plus court vers la direction b, à la fraction t */
export const tourneVers = (a: V3, b: V3, t: number): V3 => rot(qexp(mul(qlog(arc(a, b)), t)), a)
/** mélange deux poses, chaque étage du corps à son rythme : main, lame, buste, bassin */
export const melange = (a: Pose, b: Pose, m: number, l = m, t = m, h = t): Pose => ({ m: mix3(a.m, b.m, m), d: tourneVers(a.d, b.d, l), tors: lerp(a.tors, b.tors, t), pen: lerp(a.pen, b.pen, t), roul: lerp(a.roul, b.roul, t), tb: lerp(a.tb, b.tb, h), bas: lerp(a.bas, b.bas, h), av: lerp(a.av, b.av, h) })
/** armer : le poids passe sur la jambe arrière, les hanches et le buste s'enroulent, la lame part en arrière en dernier */
export const arme = (de: Pose, C: Coup, t: number): Pose => melange(de, C.A, smooth(.05, .56, t), smooth(.08, .60, t), smooth(0, .50, t), smooth(0, .42, t))
/** part doucement et arrive lancé */
const lance = (x: number) => { x = clamp(x, 0, 1); return x * x * (2.1 - 1.1 * x) }, /** sa pente à l'arrivée */ PENTE = .9
/** reprend une vitesse de départ `v` et la laisse mourir : aucun arrêt au passage de la cible */
const meurt = (y: number, v: number) => { y = clamp(y, 0, 1); v = clamp(v, .3, 2.9); return v * (y * y * y - 2 * y * y + y) + 3 * y * y - 2 * y * y * y }
const ang = (a: V3, b: V3) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)), rap = (a: number, b: number) => Math.abs(a) / Math.max(.02, Math.abs(b))
/** la lame prend son élan pendant les six premiers dixièmes, puis court sur sa lancée : elle est à pleine vitesse où qu'elle rencontre l'autre */
const ELAN = .6, court = (x: number) => { x = clamp(x, 0, 1); const a = 1 / (ELAN * (2 - ELAN)); return x < ELAN ? a * x * x : a * ELAN * (2 * x - ELAN) }, COURSE = 2 / (2 - ELAN)
/** frapper : les hanches tirent le buste, le buste tire la main, la lame tombe en dernier et passe au travers. `T` : durée jusqu'au contact ; `vise` : direction de la lame qui passe par la cible */
export function frappe(de: Pose, C: Coup, t: number, T: number, vise: V3, estoc: boolean): Pose {
  const x = t / T, c: Pose = { ...C.C, d: vise }, X0 = .14, X1 = .25; if (x < 1) { const m = court((x - X0) / (1 - X0)), N = melange(de, c, m, court((x - X1) / (1 - X1)), lance(x), lance(x * 1.12)); N.m = add(N.m, mul(C.bombe, Math.sin(Math.PI * m))); return N }
  const F = estoc ? { ...C.F, d: vise } : C.F, r = C.fin / T, y = (t - T) / C.fin, dm = Math.hypot(...sub(c.m, de.m)), fm = Math.hypot(...sub(F.m, c.m)); return melange(c, F, meurt(y, COURSE / (1 - X0) * r * rap(dm, fm)), meurt(y, COURSE / (1 - X1) * r * rap(ang(de.d, c.d), ang(c.d, F.d))), meurt(y, PENTE * r * rap(c.tors - de.tors, F.tors - c.tors)), meurt(y, PENTE * r * .6 * rap(c.tb - de.tb, F.tb - c.tb)))
}
/** Le corps suit l'intention comme une masse au bout d'un ressort, sans la dépasser : aucun geste ne démarre, ne s'arrête ni ne change de sens d'un coup. `V` : vitesse de chaque part du geste ; `w` : vivacité (rad/s) */
export function suit(p: Pose, V: Pose, but: Pose, w: number, dt: number): Pose {
  const k = Math.exp(-w * dt), un = (a: number, b: number, v: number): [number, number] => { const e = a - b, q = (v + w * e) * dt; return [b + (e + q) * k, (v - w * q) * k] }, N: Pose = { ...p, m: [0, 0, 0], d: [0, 0, 0] }
  for (const n of ['m', 'd'] as const) for (let i = 0; i < 3; i++) [N[n][i], V[n][i]] = un(p[n][i], but[n][i], V[n][i]); for (const n of ['tors', 'pen', 'roul', 'tb', 'bas', 'av'] as const) [N[n], V[n]] = un(p[n], but[n], V[n]); const l = Math.hypot(...N.d) || 1; N.d = mul(N.d, 1 / l); return N
}
/** le même ressort pour un point */
export function suit3(p: V3, v: V3, but: V3, w: number, dt: number) { const k = Math.exp(-w * dt); for (let i = 0; i < 3; i++) { const e = p[i] - but[i], q = (v[i] + w * e) * dt; p[i] = but[i] + (e + q) * k; v[i] = (v[i] - w * q) * k } }
export const immobile = (): Pose => ({ m: [0, 0, 0], d: [0, 0, 0], tors: 0, pen: 0, roul: 0, tb: 0, bas: 0, av: 0 })
