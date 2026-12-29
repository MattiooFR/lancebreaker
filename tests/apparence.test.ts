import { expect, test } from 'vitest'
import { tacheVisible } from '../src/render/apparence'
test('des rayures blanches sur une robe blanche deviennent sombres', () => { expect(tacheVisible('#e2ddd2', '#e8e2d6', 'zebre')).toBe('#1b1714') })
test('des taches noires sur une robe noire deviennent claires', () => { expect(tacheVisible('#17140f', '#1b1714', 'pie')).toBe('#e8e2d6') })
test('une couleur choisie qui tranche est gardée', () => { expect(tacheVisible('#e2ddd2', '#d65a8e', 'pie')).toBe('#d65a8e'); expect(tacheVisible('#6b3a1c', '#e8e2d6', 'pie')).toBe('#e8e2d6') })
test('le léopard a des rosettes sombres sur robe claire', () => { expect(tacheVisible('#c08a45', '#e8e2d6', 'leopard')).toBe('#1b1714') })
