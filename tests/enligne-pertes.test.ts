// Duel en ligne sur une mauvaise ligne : lente, irrégulière, un message sur dix se perd. Le combat reste le même des deux côtés.
import { it } from 'vitest'
import { verifie } from './reseau'
it('ligne lente qui perd un message sur dix : même mort, mêmes faits, dans le même ordre', () => verifie('ligne à pertes', 3, { trajet: 60, gigue: 40, perte: .1 }), 90000)
