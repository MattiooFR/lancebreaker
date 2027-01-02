// Duel en ligne sur une mauvaise ligne : lente, irrégulière, étroite, un message sur dix se perd, ou le trajet s'allonge en plein combat. Le combat reste le même des deux côtés, et l'image de l'invité ne reste jamais figée.
import { expect, it } from 'vitest'
import { duel, faits, verifie, type Reseau } from './reseau'
it('ligne lente qui perd un message sur dix : même mort, mêmes faits, dans le même ordre', () => verifie('ligne à pertes', 3, { trajet: 60, gigue: 40, perte: .1 }), 90000)
const mediane = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1]
/** quatorze secondes de charge ; `arret` : plus long arrêt permis de l'image chez l'invité ; `periodes` : de combien elle peut retarder entre deux secondes, tout en ms */
function regarde(nom: string, reseau: Reseau, arret: number, periodes: { de: number; a: number; retard: number }[]) {
  const d = duel(3, 30, reseau, 14), fh = faits(d.H.evts, 0), fi = faits(d.I.evts, 1), ages = periodes.map(p => mediane(d.vu.filter(x => x.s >= p.de && x.s < p.a).map(x => x.age)))
  console.log(`${nom} : arrêt ${d.arret.toFixed(0)} ms, retard ${ages.map(x => x.toFixed(0)).join(' puis ')} ms, ${fi.length} faits sur ${fh.length}`)
  expect(d.arret, 'arrêt de l’image').toBeLessThan(arret); periodes.forEach((p, i) => expect(ages[i], `retard de ${p.de} à ${p.a} s`).toBeLessThan(p.retard)); expect(d.recule, 'le combat ne recule jamais').toBe(0)
  // aucun fait perdu, aucun en double : ceux de l'hôte, dans l'ordre, sauf les tout derniers, encore en route
  expect(fi).toEqual(fh.slice(0, fi.length)); expect(d.H.evts.slice(d.I.evts.length).every(e => e.t > d.I.t - .01), 'tout ce qui est passé a été vu').toBe(true); d.H.libere(); d.I.libere()
}
// le trajet s'allonge à 4 s et redevient normal à 9 s : l'image s'arrête le temps du trajet en plus, pas davantage, et le retard s'en va avec lui
for (const plus of [100, 400]) it(`trajet allongé de ${plus} ms en plein combat : l’image repart, puis le retard s’en va`, () => regarde(`+${plus} ms`, { trajet: s => s > 4 && s < 9 ? 30 + plus : 30, gigue: 3, perte: 0 }, plus + 60, [{ de: 2, a: 4, retard: 80 }, { de: 6.5, a: 9, retard: plus + 90 }, { de: 13, a: 14, retard: 200 }]), 90000)
it('trajet qui s’allonge peu à peu, de 40 ms par seconde : l’image suit', () => regarde('dérive', { trajet: s => 30 + 40 * Math.max(0, s - 2), gigue: 3, perte: 0 }, 60, [{ de: 13, a: 14, retard: 560 }]), 90000)
it('ligne très irrégulière : l’image ne s’arrête pas', () => regarde('à-coups', { trajet: 50, gigue: 60, perte: 0 }, 60, [{ de: 2, a: 14, retard: 190 }]), 90000)
it('connexion de l’hôte trop étroite pour soixante images par seconde : l’image retarde, mais avance', () => regarde('512 kb/s', { trajet: 30, gigue: 5, perte: 0, debit: 64000 }, 200, [{ de: 8, a: 14, retard: 620 }]), 90000)
// par le salon, rien ne se perd, mais un message en retard retient tous les suivants : l'invité apprend de ces trous et garde de la réserve
it('messages retenus par le salon : l’image s’arrête rarement', () => { const { H, I, part, recule } = duel(3, 7, { trajet: 20, gigue: 9, perte: .03, retient: 200 }, 40, undefined, true); console.log(`salon : image arrêtée ${(part * 100).toFixed(1)} % du temps`); expect(part).toBeLessThan(.012); expect(recule).toBe(0); H.libere(); I.libere() }, 90000)
