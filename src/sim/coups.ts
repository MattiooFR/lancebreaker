// Les coups d'épée, du pied jusqu'à la pointe. Un vrai coup part du sol : le pied avance, les hanches s'ouvrent, le buste suit, la main tire, et la lame, restée en arrière, fouette en dernier.
import { add, arc, clamp, lerp, mix3, mul, norm, qexp, qlog, rot, smooth, type V3 } from './math'
export type Taille = 'haut' | 'droite' | 'gauche' | 'bas' | 'estoc'
/** Tout le corps à un instant. main `m` : vue du buste, corps au repos ; lame `d` : vue de face (x à droite, −z devant) ; `tors` `pen` `roul` : le buste tourne (positif = vers la gauche), penche en avant, penche à gauche ; `tb` `bas` `av` : le bassin tourne, descend (m), avance sur les appuis (m) */
export interface Pose { m: V3; d: V3; tors: number; pen: number; roul: number; tb: number; bas: number; av: number }
const P = (m: V3, d: V3, tors: number, pen: number, roul: number, tb: number, bas: number, av: number): Pose => ({ m, d: norm(d), tors, pen, roul, tb, bas, av })
/** en garde : genoux fléchis, épaule gauche et écu devant, la pointe menace le visage */
export const GARDE = P([.250, 1.330, -.46], [-.20, .62, -.76], -.34, .15, 0, -.30, .050, 0)
export interface Coup { /** armé, au contact, en fin de course */ A: Pose; C: Pose; F: Pose; /** la main passe par l'extérieur */ bombe: V3; /** du lâcher au contact, puis du contact à la fin (s) */ tc: number; fin: number; /** distance entre les deux hommes au contact (m) */ portee: number; /** le pied qui avance avec le coup : 1 droit, −1 gauche */ pied: 1 | -1 }
export const COUPS: Record<Taille, Coup> = {
  haut: { A: P([.14, 1.80, -.10], [.10, .40, .91], -.62, -.13, -.05, -.42, .02, -.07), C: P([.05, 1.47, -.55], [0, 0, -1], .20, .24, .03, .22, .07, .05), F: P([-.06, 1.03, -.44], [-.14, -.80, -.58], .46, .50, .05, .34, .12, .08), bombe: [.02, .07, 0], tc: .235, fin: .21, portee: 1.38, pied: 1 },
  droite: { A: P([.40, 1.61, .00], [.42, .56, .71], -1.02, .02, -.12, -.58, .05, -.08), C: P([.12, 1.41, -.54], [0, 0, -1], .22, .18, .06, .30, .07, .05), F: P([-.28, 1.12, -.32], [-.90, -.38, -.20], .86, .28, .12, .52, .09, .07), bombe: [.12, 0, 0], tc: .225, fin: .21, portee: 1.38, pied: 1 },
  gauche: { A: P([-.17, 1.56, -.30], [-.60, .56, .56], .74, .04, .12, .36, .05, -.07), C: P([.16, 1.39, -.55], [0, 0, -1], -.12, .18, -.05, -.20, .07, .05), F: P([.52, 1.20, -.16], [.92, -.24, -.28], -.80, .22, -.12, -.52, .09, .07), bombe: [-.05, .02, -.05], tc: .220, fin: .21, portee: 1.38, pied: -1 },
  bas: { A: P([.46, 1.42, .04], [.62, .34, .71], -.98, .10, -.14, -.60, .09, -.08), C: P([.16, 1.08, -.50], [0, -.4, -.9], .18, .46, .10, .30, .19, .05), F: P([-.26, 1.00, -.34], [-.88, -.40, -.05], .74, .52, .14, .50, .17, .06), bombe: [.12, -.02, 0], tc: .250, fin: .23, portee: 1.34, pied: 1 },
  estoc: { A: P([.35, 1.22, .06], [-.05, .08, -1], -.92, .06, -.06, -.56, .07, -.10), C: P([.07, 1.42, -.66], [0, 0, -1], .52, .26, .02, .42, .11, .10), F: P([.07, 1.41, -.67], [0, .02, -1], .58, .30, .02, .46, .13, .12), bombe: [0, 0, 0], tc: .205, fin: .12, portee: 1.54, pied: 1 },
}

/** angle le plus court vers la direction b, à la fraction t */
export const tourneVers = (a: V3, b: V3, t: number): V3 => rot(qexp(mul(qlog(arc(a, b)), t)), a)
/** mélange deux poses, chaque étage du corps à son rythme : main, lame, buste, bassin */
export const melange = (a: Pose, b: Pose, m: number, l = m, t = m, h = t): Pose => ({ m: mix3(a.m, b.m, m), d: tourneVers(a.d, b.d, l), tors: lerp(a.tors, b.tors, t), pen: lerp(a.pen, b.pen, t), roul: lerp(a.roul, b.roul, t), tb: lerp(a.tb, b.tb, h), bas: lerp(a.bas, b.bas, h), av: lerp(a.av, b.av, h) })
/** armer : les hanches et le buste s'enroulent d'abord, la lame part en arrière en dernier */
export const arme = (de: Pose, C: Coup, t: number): Pose => melange(de, C.A, smooth(.02, .29, t), smooth(.03, .30, t), smooth(0, .24, t), smooth(0, .20, t))
/** frapper. `T` : durée jusqu'au contact ; `vise` : direction de la lame qui passe par la cible */
export function frappe(de: Pose, C: Coup, t: number, T: number, vise: V3, estoc: boolean): Pose {
  const x = t / T, c: Pose = { ...C.C, d: vise }; if (x < 1) { const m = clamp((x - .08) / .92, 0, 1) ** 1.5, N = melange(de, c, m, clamp((x - .15) / .85, 0, 1) ** 1.75, smooth(.05, 1.0, x), smooth(0, .82, x)); N.m = add(N.m, mul(C.bombe, Math.sin(Math.PI * m))); return N }
  const y = clamp((t - T) / C.fin, 0, 1), k = 1 - (1 - y) ** 1.8; return melange(c, estoc ? { ...C.F, d: vise } : C.F, k, k, 1 - (1 - y) ** 2.4)
}
