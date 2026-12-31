// En VR, la place de la main choisit le coup.
import { expect, test } from 'vitest'
import { coupDeMain } from '../src/jeu/vr'
const haute: [number, number, number] = [0, .8, -.3]
test('la main levée, à droite, à gauche, basse ou en pointe donne le bon coup', () => {
  expect(coupDeMain([.05, .1, -.1], haute)).toBe('haut'); expect(coupDeMain([.42, -.2, 0], haute)).toBe('droite'); expect(coupDeMain([-.2, -.2, -.2], haute)).toBe('gauche'); expect(coupDeMain([.35, -.7, 0], haute)).toBe('bas'); expect(coupDeMain([.25, -.4, .05], [0, 0, -1])).toBe('estoc')
})
