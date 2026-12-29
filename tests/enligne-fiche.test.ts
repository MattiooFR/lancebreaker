// Ce qu'un joueur dit de lui à l'autre : une tenue de l'atelier passe intacte, tout le reste est écarté.
import { expect, it } from 'vitest'
import { nomAuHasard, NOM, propreFiche, propreLook, propreNom } from '../src/net/fiche'
import { hasardLook, TOURNOI } from '../src/jeu/adversaires'
import { JOUEUR } from '../src/render/apparence'
import { tirage } from '../src/sim/math'
const fiche = (x: object = {}) => ({ vie: 'abc', nom: 'Raoul', look: JOUEUR, sang: true, ralenti: true, manche: 2, pret: 3, combat: null, ...x })
it('une tenue faite à l’atelier arrive telle quelle', () => { const R = tirage(8); for (const l of [JOUEUR, ...TOURNOI.map(a => a.look), ...Array.from({ length: 300 }, () => hasardLook(R))]) { const p = propreLook(l, l.nom); expect({ ...p, taille: 0, poids: 0 }).toEqual({ ...l, taille: 0, poids: 0 }); expect(p.taille).toBeCloseTo(Math.min(1.14, Math.max(.88, l.taille)), 9); expect(propreLook(p, l.nom)).toEqual(p) } })
it('une tenue fabriquée à la main est ramenée à ce que l’atelier permet', () => {
  const p = propreLook({ ...JOUEUR, espece: 'dragon', casque: '__proto__', robe: 'url(//ailleurs)', c1: '#abc', chanfrein: 'oui', taille: 40, poids: NaN, lance: ['epee'], intrus: 1 }); expect(p).toEqual({ ...JOUEUR, taille: 1.14 }); for (const x of [null, 3, 'x', [], undefined]) expect(propreLook(x)).toEqual(JOUEUR)
})
it('le nom est court et sans caractère caché', () => { expect(propreNom('  Raoul \n le\u202E  Bossu\u0000 ')).toBe('Raoul le Bossu'); expect(propreNom('x'.repeat(200)).length).toBe(NOM); expect(propreNom({})).toBe(''); const R = tirage(3); for (let i = 0; i < 200; i++) { const n = nomAuHasard(R); expect(propreNom(n)).toBe(n.trim()) } })
it('une fiche illisible est refusée, une fiche étrange est rendue inoffensive', () => {
  for (const x of [null, 'a', {}, { vie: '' }, { vie: 'x'.repeat(50) }]) expect(propreFiche(x)).toBeNull(); expect(propreFiche(fiche())).toMatchObject({ nom: 'Raoul', manche: 2, pret: 3, combat: null })
  expect(propreFiche(fiche({ nom: '', manche: -4, pret: 1.5, sang: 'oui', combat: { manche: 3, graine: 7, temps: 'tempete' } }))).toMatchObject({ nom: 'Un inconnu', manche: 0, pret: 0, sang: false, combat: null }); expect(propreFiche(fiche({ combat: { manche: 3, graine: 7, temps: 'nuit', sang: true } }))!.combat).toEqual({ manche: 3, graine: 7, temps: 'nuit', sang: true, ralenti: false })
})
