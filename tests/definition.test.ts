import { expect, test } from 'vitest'
import { Definition } from '../src/jeu/definition'
const joue = (d: Definition, ms: number, s: number) => { let n = 0; for (let t = 0; t < s; t += ms / 1000) if (d.image(ms)) n++; return n }
test('les à-coups du chargement ne baissent pas la définition', () => { const d = new Definition(); for (let i = 0; i < 25; i++) d.image(110); joue(d, 16.7, 10); expect(d.echelle).toBe(1) })
test('une image ratée sur dix ne baisse rien', () => { const d = new Definition(); joue(d, 16.7, 4); for (let i = 0; i < 600; i++) d.image(i % 10 ? 16.7 : 60); expect(d.echelle).toBe(1) })
test('un vrai retard baisse la définition, sans passer sous le plancher', () => { const d = new Definition(); joue(d, 26, 12); expect(d.echelle).toBeLessThan(1); joue(d, 40, 120); expect(d.echelle).toBeCloseTo(.6, 5) })
test('la définition remonte au début des courses suivantes', () => { const d = new Definition(); joue(d, 26, 12); const bas = d.echelle; joue(d, 16.7, 8); expect(d.course()).toBe(true); expect(d.echelle).toBeGreaterThan(bas); for (let i = 0; i < 4; i++) { joue(d, 16.7, 12); d.course() } expect(d.echelle).toBe(1) })
test('après une remontée ratée, elle patiente avant de réessayer', () => { const d = new Definition(); joue(d, 26, 12); joue(d, 16.7, 8); d.course(); joue(d, 26, 9); joue(d, 16.7, 8); expect(d.course()).toBe(false); joue(d, 16.7, 8); expect(d.course()).toBe(true) })
test('rien ne change pendant un ralenti', () => { const d = new Definition(); for (let i = 0; i < 900; i++) d.image(30, false); expect(d.echelle).toBe(1) })
test('trop lent même au plancher : la qualité est signalée trop lourde', () => { const d = new Definition(); joue(d, 26, 12); expect(d.bout).toBe(false); joue(d, 60, 120); expect(d.bout).toBe(true); d.neuf(); expect(d.bout).toBe(false) })
