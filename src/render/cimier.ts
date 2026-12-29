// Cimiers : plumes et panache d'autruche, ou pièces héraldiques (cornes, ailes, couronne, canard, étendard) posées sur un tortil et son mantelet d'étoffe.
import { Group, type BufferGeometry, type Mesh } from 'three/webgpu'
import { tirage, type V3 } from '../sim/math'
import type { Look } from './apparence'
import { geometrie } from './modeles'
import { canard, cornes, couronne, douille, etendard, mantelet, secondes, tortil, tourCasque } from './tissu-cimiers'
import { fils } from './tissu-matiere'
import { plumesAile, plumesAutruche, Souffle, type Brin, type Vanne } from './tissu-plumes'
/** origine de l'objet, dans le repère du casque */
const O: V3 = [0, 1.835, .035]
/** Objet porté au sommet du casque, dans le repère du casque. `userData.pret` : promesse tenue quand les pièces qui se règlent sur le casque sont posées. */
export function faitCimier(l: Look): Group | null {
  if (l.cimier === 'aucun') return null
  const G = new Group(), air = new Souffle(); G.position.set(...O); G.userData.pret = Promise.resolve()
  if (l.cimier === 'plumes' || l.cimier === 'panache') { const d = douille(l); G.add(d); G.add(plumesAutruche(l.cimier === 'plumes' ? plumes(l) : panache(l), air)); G.userData.pret = geometrie(l.casque).then(g => { const h = sommet(g, .02, .035); G.position.y = h - .001; void d }); return G }
  G.userData.pret = Promise.all([geometrie(l.casque), fils(l)]).then(([g, f]) => {
    const R = new Group(); R.position.set(-O[0], -O[1], -O[2]); G.add(R); const met = (y: number, z: number, m: Mesh[]) => { const e = new Group(); e.position.set(0, y, z); for (const x of m) e.add(x); R.add(e) }
    const top = sommet(g, .10, .005), assise = l.cimier === 'couronne' ? .108 : .090; let y = top - .012; for (; y > top - .14; y -= .004) if (moyenne(g, y) >= assise) break
    if (l.cimier === 'couronne') { const t = tourCasque(g, y - .014, .0035); for (const m of couronne(l, a => t(a), y - .018)) R.add(m); R.add(mantelet(l, f, air, g, y - .010)); return }
    R.add(tortil(l, f, tourCasque(g, y, .0085), y)); R.add(mantelet(l, f, air, g, y + .004))
    if (l.cimier === 'cornes') met(top - .004, .005, cornes(l)); else if (l.cimier === 'ailes') met(top - .012, .005, [plumesAile(ailes(l), air)]); else if (l.cimier === 'canard') met(top - .018, .004, canard()); else met(top - .004, .02, etendard(l, f, air))
  }); return G
}
/** hauteur du casque autour de (0, z), dans un rayon r */
function sommet(g: BufferGeometry, r: number, z: number) { const P = g.attributes.position; let y = 0; for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i), P.getZ(i) - z) < r) y = Math.max(y, P.getY(i)); return y || O[1] }
function moyenne(g: BufferGeometry, y: number) { const t = tourCasque(g, y); let s = 0; for (let i = 0; i < 24; i++) s += t(i / 24 * 6.2832).r; return s / 24 }
/** cinq grandes plumes qui montent puis retombent en arrière */
function plumes(l: Look): Brin[] { const C = [l.c1, secondes(l), l.c1, l.c3, secondes(l)], r = tirage(3); return [[0, .02, .62], [-.42, .10, .56], [.42, .10, .57], [-.85, .20, .47], [.85, .20, .48], [0, .34, .44]].map(([t, p, L], i) => ({ base: [Math.sin(t) * .004, .030, Math.cos(t) * .004] as V3, tour: t + (r() - .5) * .12, pente: p, courbe: 2.25 + r() * .5, L, larg: .068 + r() * .014, c: C[i % 5], graine: i + 1 })) }
/** panache : une gerbe serrée au centre, qui s'ouvre de tous les côtés */
function panache(l: Look): Brin[] { const C = [l.c1, secondes(l)], r = tirage(5), o: Brin[] = []; for (const [n, p, L, k, d] of [[3, .04, .47, 1.7, .3], [5, .24, .42, 2.0, 0], [6, .52, .33, 2.2, .5]] as number[][]) for (let i = 0; i < n; i++) { const t = (i + d) / n * 6.2832 + (r() - .5) * .25; o.push({ base: [Math.sin(t) * .006, .030, Math.cos(t) * .006], tour: t, pente: p + (r() - .5) * .08, courbe: k + r() * .5, L: L * (.93 + r() * .14) * (1 + .12 * Math.cos(t)), larg: .060 + r() * .014, c: n === 6 && i % 3 === 2 ? l.c3 : C[(i + n) % 2], graine: 20 + o.length }) } return o }
/** un « vol » : deux ailes dressées, bord d'attaque vers l'avant, pointes en haut et en arrière */
function ailes(l: Look): Vanne[] {
  const o: Vanne[] = [], r = tirage(7), c2 = secondes(l), bras = (t: number): [number, number] => { const a: [number, number] = [.010, .005], b: [number, number] = [-.062, .085], c: [number, number] = [-.020, .185], u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]] }
  for (const s of [-1, 1]) {
    const ev = .20, N: V3 = [s * Math.cos(ev), -Math.sin(ev), 0], pose = (q: [number, number], an: number, L: number, w: number, couche: number, c: string, d: string, genre: number, arc: number, face: number) => { const h = q[1], x = s * (.046 + h * Math.tan(ev)) + N[0] * couche, y = h + N[1] * couche, hy = Math.cos(an), hz = Math.sin(an); o.push({ p: [x, y, q[0]], d: [s * hy * Math.sin(ev), hy * Math.cos(ev), hz], n: [N[0] * face, N[1] * face, 0], L, l: w, c, c2: d, arc: arc * face, graine: o.length + 1, genre }) }
    for (let i = 0; i < 19; i++) { const t = 1 - i / 18, main = t > .45, an = main ? .10 + (1 - t) / .55 * .95 : 1.05 + (.45 - t) / .45 * .62, L = main ? .262 - .052 * ((1 - t) / .55) ** 1.5 : .205 - .070 * (.45 - t) / .45; pose(bras(t), an + (r() - .5) * .03, L * (.97 + r() * .06), .040, -.0005 * i, l.c1, c2, 0, .09, 1) }
    for (const face of [1, -1]) for (const [n, k, w, e, c, d] of [[17, .56, .036, .0045, c2, l.c1], [16, .36, .031, .0085, l.c1, l.c3], [15, .22, .026, .0120, c2, l.c1], [13, .13, .021, .0150, l.c1, l.c1]] as [number, number, number, number, string, string][]) for (let i = 0; i < n; i++) { const t = 1 - (i + .5 * (n % 2)) / n, an = t > .45 ? .16 + (1 - t) / .55 * .90 : 1.06 + (.45 - t) / .45 * .62; pose(bras(Math.max(0, t)), an + (r() - .5) * .05, .235 * k * (.94 + r() * .12) * (t > .45 ? 1 : .86), w, face * e - .0003 * i * face, c, d, 1, .16, face) }
  } return o
}
