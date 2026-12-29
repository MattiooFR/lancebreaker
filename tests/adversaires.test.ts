import { describe, expect, it } from 'vitest'
import { hasard, hasardLook, TOURNOI } from '../src/jeu/adversaires'
import { MEUBLES } from '../src/render/apparence'
import { tirage } from '../src/sim/math'
const LISTES: Record<string, readonly string[]> = {
  espece: ['cheval', 'poney', 'vache', 'taureau'], motif: ['uni', 'balzanes', 'pie', 'pommele', 'zebre', 'leopard', 'galaxie'], capar: ['complet', 'croupe', 'aucun'],
  armure: ['gothique', 'milanaise', 'mailles'], metal: ['poli', 'brosse', 'noirci', 'bleui', 'dore', 'cuivre', 'rouille', 'peint'], casque: ['crapaud', 'heaume', 'bassinet', 'armet'],
  cimier: ['aucun', 'plumes', 'panache', 'cornes', 'ailes', 'couronne', 'etendard', 'canard'], lance: ['courtoisie', 'guerre', 'legere', 'acier', 'masse', 'marteau', 'epee', 'balai', 'baguette'],
  ecu: ['targe', 'ecu', 'rondache', 'pavois'], partition: ['plein', 'parti', 'coupe', 'ecartele', 'tranche', 'bande', 'fasce', 'pal', 'chevron', 'echiquete', 'losange', 'burele'], meuble: MEUBLES,
}
const correct = (l: any) => { for (const k in LISTES) expect(LISTES[k], `${l.nom} : ${k}`).toContain(l[k]); for (const k of ['robe', 'crins', 'bas', 'tache', 'c1', 'c2', 'c3', 'teinte']) expect(l[k], `${l.nom} : ${k}`).toMatch(/^#[0-9a-f]{6}$/i); expect(l.taille).toBeGreaterThan(.85); expect(l.taille).toBeLessThan(1.2) }
describe('adversaires', () => {
  it('les six du tournoi ont une tenue que le jeu sait dessiner', () => { expect(TOURNOI).toHaveLength(6); TOURNOI.forEach(a => correct(a.look)); expect(new Set(TOURNOI.map(a => a.look.nom)).size).toBe(6) })
  it('le dernier est le plus adroit, le premier le moins', () => { const a = TOURNOI.map(x => x.car.adresse); expect(Math.max(...a)).toBe(a[5]); expect(Math.min(...a)).toBe(a[0]) })
  it('mille tenues tirées au sort sont toutes valables', () => { for (let g = 0; g < 1000; g++) { correct(hasard(g).look); correct(hasardLook(tirage(g))) } })
  it('la même graine redonne le même adversaire', () => { expect(hasard(77)).toEqual(hasard(77)); expect(hasard(77)).not.toEqual(hasard(78)) })
  it('les quatre montures sortent au tirage', () => { expect(new Set(Array.from({ length: 200 }, (_, g) => hasard(g).look.espece)).size).toBe(4) })
})
