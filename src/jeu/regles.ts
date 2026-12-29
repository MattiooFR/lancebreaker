// Les points d'une course. Lance brisée au corps ou sur l'écu : 1, au casque : 2 ; désarçonné : 3 ; monture touchée : -1.
import { LANCES, type TypeLance } from '../sim/modele'
export interface Coup { type: string; zone?: string; force?: number }
/** Une arme courte ne casse pas : c'est un coup franc, assez appuyé, qui marque. Rend 0 si le coup a ripé. */
export function coupFranc(arme: TypeLance, e: Coup): number {
  const a = LANCES[arme]; if (e.type !== 'glisse' || a.brise || a.avant > 1.5 || !['casque', 'ecu', 'corps', 'bras'].includes(e.zone ?? '')) return 0
  return (e.force ?? 0) < a.rupture * .72 ? 0 : e.zone === 'casque' ? 2 : 1
}
