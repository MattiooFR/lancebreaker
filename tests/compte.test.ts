// Les statistiques d'un vrai combat simulé : des nombres possibles, et rien qui dépasse (16 champs par envoi, noms simples, textes de 40 caractères).
import { beforeAll, expect, test } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { TOURNOI } from '../src/jeu/adversaires'
import { debut, fin, passes } from '../src/jeu/compte'
import { Pilote } from '../src/jeu/ia'
import type { Partie } from '../src/jeu/partie'
import { JOUEUR } from '../src/render/apparence'
import { Joute, type Evt } from '../src/sim/joute'
import { duel } from './reseau'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const envois = () => (globalThis as { playStats?: [string, Record<string, unknown>][] }).playStats ?? []
test('un combat entier se raconte dans les limites', () => {
  const eq = { espece: 'cheval' as const, taille: 1, lance: 'guerre' as const, poids: 1 }, j = new Joute(mj, [eq, eq], 4, 30, true), ia = [4, 81].map(g => new Pilote({ adresse: .75, nerfs: .7, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g))
  const p = { j, camps: [{ look: { ...JOUEUR, nom: 'Nom tapé' } }, { look: TOURNOI[2].look }], ligne: null, reg: { qualite: 'cinema', realiste: false, volume: .85, sensibilite: 1, ralenti: true, sang: true }, qualite: 'cinema', echelle: .8, ms: 16, def: { bout: false }, arene: { ambiance: 'aube' } } as unknown as Partie
  debut(p, TOURNOI[2], 1); while (j.t < 170 && !j.cotes.some(c => c.duel.mort)) { ia.forEach((q, i) => q.maj(j, j.cotes[i], j.cotes[1 - i], true)); j.avance(1 / 60) } expect(j.cotes.some(c => c.duel.mort)).toBe(true)
  fin(p, TOURNOI[2], { chute: [true, true], mort: [j.cotes[0].duel.mort, j.cotes[1].duel.mort], cause: 'sang', duree: j.t, passes: 1 }); j.libere()
  const L = envois(), un = (n: string) => L.find(x => x[0] === n)![1]; expect(L.map(x => x[0]).filter(x => x !== 'passe')).toEqual(['debut', 'tenue', 'fin', 'combat', 'image']); expect(L.filter(x => x[0] === 'passe').length).toBeGreaterThan(0)
  for (const [n, v] of L) { expect(n).toMatch(/^[a-z][a-z0-9_]{0,23}$/); expect(Object.keys(v).length, n).toBeLessThanOrEqual(16); for (const [k, x] of Object.entries(v)) { expect(k).toMatch(/^[a-z][a-z0-9_]{0,23}$/); if (x !== undefined) expect(typeof x === 'number' ? Number.isFinite(x) : typeof x === 'boolean' || typeof x === 'string' && x.length <= 40, `${n}.${k} = ${x}`).toBe(true) } }
  expect(JSON.stringify(L)).not.toContain('Nom tapé'); expect(un('fin').adversaire).toBe('Dame Aliénor de Brume (Moyen)'); expect(un('fin').cause).toBe('Vidé de son sang')
}, 180000)
test('chaque passe garde le meilleur coup de chacun, et s’arrête à la première chute', () => {
  const e = (type: Evt['type'], qui: number, t: number, x: Partial<Evt> = {}): Evt => ({ type, qui, t, pos: [0, 0, 0], ...x }), E = [e('touche', 0, 5, { zone: 'lice', vitesse: 10 }), e('touche', 1, 5, { zone: 'ecu', vitesse: 18 }), e('glisse', 1, 5.1, { zone: 'ecu', vitesse: 18 }), e('droit', 0, 14), e('droit', 1, 14), e('droit', 0, 28), e('droit', 1, 28), e('touche', 0, 33, { zone: 'casque', vitesse: 20 }), e('brise', 0, 33, { zone: 'casque', vitesse: 20 }), e('desarconne', 1, 33.2), e('touche', 0, 47, { zone: 'corps', vitesse: 20 })]
  expect(passes(E, ['guerre', 'guerre']).map(p => [p.resultat, p.zone, p.touche, p.recu, p.vitesse, p.chute])).toEqual([['Barrière touchée', 'Barrière', false, 'Écu', 36, 'Personne'], ['Manqué', undefined, false, 'Manqué', undefined, 'Personne'], ['Lance brisée', 'Casque', true, 'Manqué', 72, 'Adversaire']])
})
test('en ligne, chacun raconte le même combat de son côté', () => {
  const { H, I, lh, li } = duel(3, 20, { trajet: 15, gigue: 5, perte: 0 }, 240 /* il faut un mort : sur douze duels, entre 105 et 211 s */), ami = { ...TOURNOI[0], look: { ...JOUEUR, nom: 'Nom de l’ami' } }, vu = (j: Joute, ligne: typeof lh, moi: 'courtoisie' | 'masse', lui: 'courtoisie' | 'masse') => {
    const n = envois().length, p = { j, camps: [{ look: { ...JOUEUR, lance: moi } }, { look: { ...ami.look, lance: lui } }], ligne, reg: { qualite: 'haute', sang: true, ralenti: true, volume: 1, sensibilite: 1 }, qualite: 'haute', echelle: 1, ms: 16, def: { bout: false }, arene: { ambiance: 'nuit' } } as unknown as Partie
    fin(p, ami, { chute: [false, false], mort: [j.cotes[0].duel.mort, j.cotes[1].duel.mort], cause: j.evts.find(e => e.type === 'mort')?.os, duree: j.t, passes: 1 }, true); const L = envois().slice(n); return { fin: L[0][1], combat: L[1][1], passes: L.filter(x => x[0] === 'passe').map(x => x[1]) }
  }, h = vu(H, lh, 'courtoisie', 'masse'), i = vu(I, li, 'masse', 'courtoisie'); H.libere(); I.libere()
  expect(h.fin.mode).toBe('En ligne'); expect(h.fin.adversaire).toBe('Un ami'); expect(i.fin.gagne).toBe(!h.fin.gagne); expect(i.fin.cause).toBe(h.fin.cause); expect(h.fin.aller).toBeGreaterThan(0); expect(i.fin.aller).toBeUndefined()
  expect([i.combat.epee_recus, i.combat.lances_recues, i.combat.perdus]).toEqual([h.combat.epee_portes, h.combat.lances_portees, h.combat.tranches]); expect(h.passes.length).toBeGreaterThan(0); expect(i.passes.length).toBe(h.passes.length)
  h.passes.forEach((x, k) => { const y = i.passes[k], autre: Record<string, string> = { Joueur: 'Adversaire', Adversaire: 'Joueur' }; expect(y.recu).toBe(x.zone ?? 'Manqué'); expect(x.recu).toBe(y.zone ?? 'Manqué'); expect(y.chute).toBe(autre[x.chute as string] ?? x.chute) })
}, 120000)
