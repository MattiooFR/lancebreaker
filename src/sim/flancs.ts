// Largeur vraie du tronc des montures (relevée sur les modèles affichés par scripts/flancs.mjs) et pose de jambe qui l'épouse.
import relevés from './flancs.json'
import { MONTURES, type Espece } from './allure'
import { add, clamp, lerp, mad, sub, type V3 } from './math'
import { IO, LONG, TETE } from './pose'
const F = relevés as { haut: number; py: number; avant: number; pz: number; especes: Record<string, { gelules: number[][]; large: number[][] }> }
/** gélules de collision du tronc : [hauteur de l'axe, rayon, début, fin], depuis le siège, pour une taille 1 */
export const gelules = (e: Espece) => F.especes[e].gelules
/** demi-largeur du tronc à la hauteur y et à l'avancée z comptées depuis le creux du dos (z négatif vers la tête) ; 0 au-dessus et au-dessous */
export function flanc(e: Espece, s: number, y: number, z: number): number { const L = F.especes[e].large, c = clamp((z / s - F.avant) / F.pz, 0, L.length - 1.001), r = (F.haut - y / s) / F.py, n = L[0].length; if (r < 0 || r > n - 1) return 0; const i = Math.floor(c), k = Math.min(n - 2, Math.floor(r)), u = c - i, v = r - k; return s * lerp(lerp(L[i][k], L[i][k + 1], v), lerp(L[i + 1][k], L[i + 1][k + 1], v), u) }
/** distance d'un point au flanc, dans la coupe où il se trouve : positive dehors, négative dedans */
export function hors(e: Espece, s: number, p: V3): number {
  const x = Math.abs(p[0]), dedans = x < flanc(e, s, p[1], p[2]), h = .02; let m = 9, a = flanc(e, s, p[1] + .22, p[2]), ya = p[1] + .22; for (let y = ya - h; y > p[1] - .23; y -= h) { const b = flanc(e, s, y, p[2]); if (a || b) { const dx = b - a, u = clamp(((x - a) * dx + (p[1] - ya) * (y - ya)) / (dx * dx + h * h), 0, 1); m = Math.min(m, Math.hypot(x - a - dx * u, p[1] - ya - (y - ya) * u)) } a = b; ya = y } return dedans ? -m : m
}
/** épaisseur de la jambe armée côté monture, de la hanche au genou puis du genou à la cheville (m), relevée sur les armures */
export const CUISSE = [.112, .112, .114, .114, .100, .090, .082, .074, .072], MOLLET = [.074, .076, .072, .078, .076, .068, .055, .046, .044]
/** hauteur du bassin au-dessus du creux du dos ; épaisseur du quartier de selle entre la jambe et le poil */
export const ASSISE = .205, QUARTIER = .020
/** jambe droite, depuis le creux du dos : hanche, genou, cheville (x vers l'extérieur) */
export interface Jambe { hanche: V3; genou: V3; cheville: V3 }
const faites = new Map<string, Jambe>()
/** de combien le bassin peut monter, pieds aux étriers, avant que la jambe soit tendue */
export const detente = ({ hanche: h, cheville: c }: Jambe) => Math.max(0, Math.sqrt(Math.max(0, (.985 * (LONG[IO.cuisseD] + LONG[IO.tibiaD])) ** 2 - (h[0] - c[0]) ** 2 - (h[2] - c[2]) ** 2)) - h[1] + c[1])
/** cherche la jambe la plus naturelle qui ne rentre nulle part : cuisse posée sur le quartier, genou contre la bête, tibia le long du flanc */
export function jambe(e: Espece, s: number): Jambe {
  const cle = e + s.toFixed(3), v = faites.get(cle); if (v) return v; const hanche: V3 = add(sub(TETE[IO.cuisseD], TETE[IO.bassin]), [0, ASSISE, 0]), l1 = LONG[IO.cuisseD], l2 = LONG[IO.tibiaD]
  const dir = (a: number, o: number, l: number): V3 => [Math.sin(o) * l, -Math.cos(o) * Math.cos(a) * l, -Math.cos(o) * Math.sin(a) * l], essai = (A: V3, d: V3, ep: number[], k0: number) => { let pire = 9, sur = 0; for (let k = k0; k < 9; k++) { const j = hors(e, s, mad(A, d, k / 8)) - ep[k] - QUARTIER; pire = Math.min(pire, j); if (k > 3) sur += Math.max(0, j) } return [pire, sur / 5] }
  const cherche = (A: V3, l: number, ep: number[], k0: number, note: (a: number, o: number, sur: number) => number, a0: number, a1: number, o0: number, o1: number): V3 => { let m = 1e9, B: V3 = A; for (let a = a0; a <= a1; a += .04) for (let o = o0; o <= o1; o += .03) { const d = dir(a, o, l), [p, sur] = essai(A, d, ep, k0), n = note(a, o, sur) + (p < 0 ? 60 * -p : 0); if (n < m) { m = n; B = add(A, d) } } return B }
  const genou = cherche(hanche, l1, CUISSE, 2, (a, o, sur) => 2.2 * sur + .5 * (a - .55) ** 2 + .9 * Math.max(0, o - .35) ** 2, .25, 1.35, .15, 1.25), cheville = cherche(genou, l2, MOLLET, 0, (a, o, sur) => 2.5 * sur + .6 * (a - .06) ** 2 + 1.4 * Math.max(0, o - .05) ** 2, -.14, .34, -.45, .55)
  const j = { hanche, genou, cheville }; faites.set(cle, j); return j
}
export { MONTURES }
