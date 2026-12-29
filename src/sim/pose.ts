// Squelette du cavalier : repères au repos, membres pliés vers une cible, postures.
import corps from '../donnees/corps.json'
import { add, clamp, cross, dot, len, mad, mat2q, mul, norm, qmul, conj, rot, sub, type Q, type V3, axe, ID, qlog, qexp } from './math'
export const OS = corps.os.map(o => o.nom); export type Os = string
export const IO: Record<string, number> = Object.fromEntries(OS.map((n, i) => [n, i]))
export const PARENT = corps.os.map(o => o.parent ? OS.indexOf(o.parent) : -1)
export const TETE = corps.os.map(o => o.tete as V3), BOUT = corps.os.map(o => o.bout as V3), MASSE = corps.os.map(o => o.masse)
export const DIR = OS.map((_, i) => norm(sub(BOUT[i], TETE[i]))), LONG = OS.map((_, i) => len(sub(BOUT[i], TETE[i])))
/** axe de pliage du coude et du genou, au repos */
export const PLI: Record<string, V3> = {}
for (const c of 'DG') { PLI['avant' + c] = norm(cross(DIR[IO['bras' + c]], [0, 0, -1])); PLI['tibia' + c] = norm(cross(DIR[IO['cuisse' + c]], [0, 0, 1])) }
const base = (d: V3, n: V3): Q => { const x = norm(d), z = norm(mad(n, x, -dot(n, x))), y = cross(z, x); return mat2q([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]) }
/** Amène le bout du membre (os a puis b) sur `cible`, pli tourné vers `pole` ; tout est exprimé dans le repère du parent de a. */
export function membre(a: string, b: string, cible: V3, pole: V3): [Q, number] {
  const A = IO[a], B = IO[b], S = TETE[A], l1 = LONG[A], l2 = LONG[B]; let d = sub(cible, S); const D = clamp(len(d), Math.abs(l1 - l2) + .01, (l1 + l2) * .998); d = norm(d)
  const c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), s = Math.sqrt(1 - c * c), p = norm(mad(pole, d, -dot(pole, d)))
  const u1 = norm(add(mul(d, c), mul(p, s))), coude = mad(S, u1, l1), u2 = norm(sub(add(S, mul(d, D)), coude)), n = norm(cross(u1, u2)), pli = PLI[b]
  const q1 = qmul(base(u1, len(cross(u1, u2)) < 1e-4 ? cross(d, p) : n), conj(base(DIR[A], pli)))
  // angle déjà présent au repos entre les deux segments, mesuré autour de l'axe de pliage
  const r = Math.atan2(dot(cross(DIR[A], DIR[B]), pli), dot(DIR[A], DIR[B])); return [q1, Math.acos(clamp(dot(u1, u2), -1, 1)) - r]
}
/** limite l'amplitude d'une rotation */
export const borne = (q: Q, m: number): Q => { const r = qlog(q), l = len(r); return l > m ? qexp(mul(r, m / l)) : q }
/** cinématique : orientation et position monde de chaque os */
export function enchaine(loc: Q[], p0: V3, q0: Q): { p: V3[]; q: Q[] } {
  const p: V3[] = [], q: Q[] = []; OS.forEach((_, i) => { const a = PARENT[i]; if (a < 0) { p[i] = p0; q[i] = q0 } else { q[i] = qmul(q[a], loc[i]); p[i] = add(p[a], rot(q[a], sub(TETE[i], TETE[a]))) } }); return { p, q }
}
export { ID, axe }
