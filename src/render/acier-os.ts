// Os intermédiaires des armures : épaulière, cubitière, tassette et genouillère tournent de moitié entre les deux os qu'elles relient, comme des plaques articulées par des courroies.
import type { Cote, Joute } from '../sim/joute'
import { LISTE, MORCEAUX } from '../sim/modele'
import { IO, OS, TETE } from '../sim/pose'
import { slerp, type Q, type V3 } from '../sim/math'
import { pose, type Squelette } from './modeles'
/** [nom, os du dessus, os du dessous (il donne la charnière), part de la rotation du dessous] */
export const DEMI: [string, string, string, number][] = (['D', 'G'] as const).flatMap(c => [['epaule' + c, 'torse', 'bras' + c, .5], ['coude' + c, 'bras' + c, 'avant' + c, .5], ['tasse' + c, 'bassin', 'cuisse' + c, .62], ['genou' + c, 'cuisse' + c, 'tibia' + c, .5]] as [string, string, string, number][])
export const NOMS = [...OS, ...DEMI.map(d => d[0])], TETES: V3[] = [...TETE, ...DEMI.map(d => TETE[IO[d[2]]])]
export const PAR_NOM: Record<string, V3> = Object.fromEntries(NOMS.map((n, i) => [n, TETES[i]]))
/** pose tout le squelette d'une armure sur le corps physique ; `main` corrige l'orientation des poings */
export function poseArmure(sk: Squelette, j: Joute, c: Cote, main?: (nom: string) => { p: V3; q: Q } | null) {
  OS.forEach((n, i) => { const b = sk.idx[n]; if (b !== undefined) { const m = main && n.startsWith('main') ? main(n) : null; pose(sk.os[b].matrixWorld, m ? m.p : j.P(c.corps[i]), m ? m.q : j.O(c.corps[i])) } })
  // un membre tranché emporte ses os, pas la charnière qui reste au corps
  const parti = (l: string) => c.duel.coupe !== 0 && LISTE.some((m, i) => c.duel.coupe & 1 << i && (MORCEAUX[m] as readonly string[]).includes(l))
  for (const [n, h, l, k] of DEMI) { const b = sk.idx[n]; if (b !== undefined) pose(sk.os[b].matrixWorld, j.P(c.tige[IO[l]]), slerp(j.O(c.tige[IO[h]]), j.O(c.tige[IO[l]]), parti(l) ? 0 : k)) }
}
