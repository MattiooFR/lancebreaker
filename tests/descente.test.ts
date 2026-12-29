// Descendre de cheval de son plein gré : à tout moment, sur chaque monture, sans tomber, et l'adversaire vient se battre à pied.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { Pilote } from '../src/jeu/ia'
import { enGarde } from '../src/sim/duel'
import { Joute } from '../src/sim/joute'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const eq = { espece: 'cheval' as const, taille: 1, lance: 'courtoisie' as const, poids: 1 }, monte = (g: number, depart = 44) => new Joute(mj, [eq, eq], g, depart, true)
const robots = (g: number) => [new Pilote({ adresse: .75, nerfs: .7, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g), new Pilote({ adresse: .7, nerfs: .6, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g + 77)]
const suit = (j: Joute, max: number, vu: () => boolean | void, ia?: Pilote[]) => { while (j.t < max) { ia?.forEach((p, i) => p.maj(j, j.cotes[i], j.cotes[1 - i], j.t > .3)); j.avance(1 / 60); if (!Number.isFinite(j.qpos[0])) throw new Error('la physique a explosé à ' + j.t); if (vu()) return true } return false }
describe('descendre de cheval quand on veut', () => {
  for (const espece of ['cheval', 'poney', 'vache', 'taureau'] as const) it(`${espece} : à l’arrêt, au galop ou dans la volte, il arrête sa monture et finit debout, l’épée en main, sans tomber`, () => {
    for (const quand of ['arret', 'galop', 'volte']) { const e = { ...eq, espece }, j = new Joute(mj, [e, e], 3, 44, true), c = j.cotes[0]; let t0 = 0; const ok = suit(j, 45, () => { c.cmd.allure = quand === 'arret' ? 0 : 1; if (!t0 && (quand === 'arret' ? j.t > .5 : quand === 'galop' ? j.t > 3 : c.boucle > 6)) { t0 = j.t; c.cmd.descend = true } return enGarde(c) && c.duel.lame === 'main' })
      expect(ok, quand).toBe(true); expect(j.t - t0, quand + ' : durée').toBeLessThan(8); expect(j.evts.filter(e => e.qui === 0 && (e.type === 'sol' || e.type === 'desarconne')).length, quand + ' : aucune chute').toBe(0); expect(c.descendu).toBe(true); expect(c.tient, 'lance lâchée').toBe(false); const p = j.P(c.corps[0]); expect(Math.abs(p[2]) > 46 || Math.abs(p[0]) > .6, quand + ' : pas dans la barrière').toBe(true)
      const z = j.P(c.tronc)[2]; suit(j, j.t + 6, () => { }); expect(Math.abs(j.P(c.tronc)[2] - z), 'la monture s’en va').toBeGreaterThan(3); expect(c.geste, 'elle ne le renverse pas').toBe('garde'); j.libere() }
  }, 60000)
  it('il se ravise avant l’arrêt : la monture repart', () => { const j = monte(3), c = j.cotes[0]; suit(j, 8, () => { c.cmd.allure = 1; c.cmd.descend = j.t > 3 && j.t < 3.8 }); expect(c.etat).toBe('selle'); expect(c.vit).toBeGreaterThan(4); j.libere() }, 30000)
  for (const quand of [0, 9]) it(`demandé à ${quand} s, l’adversaire vient descendre à son tour et on se bat à l’épée`, () => {
    const j = monte(1), [A, B] = j.cotes, ia = robots(1); expect(suit(j, 60, () => { if (j.t > quand + .3 && A.etat === 'selle') A.cmd.descend = true; const p = j.P(A.tige[0]), q = j.P(B.tige[0]); return enGarde(A) && enGarde(B) && Math.hypot(p[0] - q[0], p[2] - q[2]) < 2.6 }, ia)).toBe(true); expect([A.descendu, B.descendu]).toEqual([true, true]); expect(j.evts.some(e => e.type === 'desarconne')).toBe(false); expect(j.t).toBeLessThan(quand + 25); j.libere()
  }, 60000)
})
