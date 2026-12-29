// Le chemin des montures dans le mode « à outrance » : au bout de la lice, une volte autour de la barrière ramène chacun de l'autre côté, prêt pour la passe suivante.
// Repère : u = le long de la course, w = vers la droite du cavalier. La barrière reste toujours à sa gauche.
import { smooth } from './math'
import { LICE, VOIE } from './modele'
/** rayon de la volte et endroit où elle commence ; allure la plus vive qu'un cheval y tient */
export const VOLTE = 2.7, ENTREE = LICE - 3.5, ALLURE_VOLTE = 3.4
const R = VOLTE, A = Math.acos((VOIE + R) / (2 * R)), L1 = R * A, L2 = R * (Math.PI + 2 * A), CU = ENTREE + 2 * R * Math.sin(A)
/** longueur de la volte ; `PRISE` : à mi-chemin, là où l'on saisit une lance neuve au râtelier planté en `RATELIER` */
export const TOUR = 2 * L1 + L2, PRISE = TOUR / 2, RATELIER = CU + R + .82
export interface Point { u: number; w: number; /** cap par rapport au départ, vers la gauche */ h: number }
function brut(s: number): Point {
  if (s <= 0) return { u: ENTREE + s, w: VOIE, h: 0 }
  if (s < L1) { const f = s / R; return { u: ENTREE + R * Math.sin(f), w: VOIE + R * (1 - Math.cos(f)), h: -f } }
  if (s < L1 + L2) { const h = -A + (s - L1) / R; return { u: CU + R * Math.sin(h), w: R * Math.cos(h), h } }
  if (s < TOUR) { const h = Math.PI + A - (s - L1 - L2) / R; return { u: ENTREE - R * Math.sin(h), w: -VOIE - R - R * Math.cos(h), h } }
  return { u: ENTREE - (s - TOUR), w: -VOIE, h: Math.PI }
}
/** la volte, courbes adoucies : une monture ne change pas de main d'un coup */
export function volte(s: number): Point { let u = 0, w = 0, h = 0; for (let k = -3; k <= 3; k++) { const p = brut(s + k * .4); u += p.u; w += p.w; h += p.h } return { u: u / 7, w: w / 7, h: h / 7 } }
/** une monture sans cavalier va se ranger au bout, à l'écart de la volte ; `cote` : place de rangement, en w */
export const FIN_GARE = 57.5
export function gare(u: number, cote: number): Point { const f = (x: number) => VOIE + (cote - VOIE) * smooth(47.5, 55, x), w = f(u); return { u, w, h: -Math.atan2(f(u + .3) - f(u - .3), .6) } }
