// Duel en ligne sur une bonne ligne, puis une coupure : le combat est le même des deux côtés, et il attend celui qui se tait.
import { expect, it } from 'vitest'
import { demi, duel, loin, verifie } from './reseau'
it('bonne ligne : même mort, mêmes faits, dans le même ordre', () => verifie('bonne ligne', 1, { trajet: 15, gigue: 5, perte: 0 }), 90000)
it('coupure de trois secondes : le combat attend, puis reprend', () => { const { H, I, attente, t } = duel(2, 30, { trajet: 20, gigue: 5, perte: 0 }, 8, s => s > 2 && s < 5); expect(attente).toBeGreaterThan(60); expect(attente).toBeLessThan(110); expect(H.t).toBeLessThan(t - 1.2); expect(loin(demi(H.P(H.cotes[0].corps[0])), I.P(I.cotes[1].corps[0]))).toBeLessThan(1.2); H.libere(); I.libere() }, 40000)
