import { expect, test } from 'vitest'
import { coupFranc } from '../src/jeu/regles'
import { LANCES, type TypeLance } from '../src/sim/modele'
const fort = (t: TypeLance, zone = 'ecu') => coupFranc(t, { type: 'glisse', zone, force: LANCES[t].rupture * .9 })
test('une arme courte marque sur un coup franc', () => { for (const t of ['masse', 'marteau', 'epee'] as TypeLance[]) { expect(fort(t)).toBe(1); expect(fort(t, 'casque')).toBe(2) } })
test('un coup qui ripe, ou sur la monture, ne marque pas', () => { expect(coupFranc('masse', { type: 'glisse', zone: 'ecu', force: 3000 })).toBe(0); expect(fort('masse', 'monture')).toBe(0); expect(coupFranc('masse', { type: 'touche', zone: 'ecu', force: 9000 })).toBe(0) })
test('une lance ne marque pas par ce moyen', () => { for (const t of ['guerre', 'courtoisie', 'legere', 'acier', 'balai', 'baguette'] as TypeLance[]) expect(fort(t)).toBe(0) })
