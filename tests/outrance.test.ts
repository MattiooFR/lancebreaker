// Joute à outrance : passes enchaînées sans coupure, chute, épée tirée, brèche de la barrière, membres tranchés, et toujours un mort à la fin.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { Pilote } from '../src/jeu/ia'
import { enGarde, meurt, tranche } from '../src/sim/duel'
import { Joute } from '../src/sim/joute'
import { LISTE, MORCEAUX, PASSAGE } from '../src/sim/modele'
import { IO } from '../src/sim/pose'
import { prepare } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const eq = { espece: 'cheval' as const, taille: 1, lance: 'courtoisie' as const, poids: 1 }, monte = (g: number, depart = 44) => new Joute(mj, [eq, eq], g, depart, true)
const robots = (g: number) => [new Pilote({ adresse: .75, nerfs: .7, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g), new Pilote({ adresse: .7, nerfs: .6, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g + 77)]
const suit = (j: Joute, max: number, vu: () => boolean | void, ia?: Pilote[]) => { while (j.t < max) { ia?.forEach((p, i) => p.maj(j, j.cotes[i], j.cotes[1 - i], j.t > .3)); j.avance(1 / 60); if (!Number.isFinite(j.qpos[0])) throw new Error('la physique a explosé à ' + j.t); if (vu()) return true } return false }
const aPied = (j: Joute, qui = [0, 1]) => { j.avance(1 / 60); for (const i of qui) j.desarconne(j.cotes[i]) }
describe('à cheval', () => {
  it('sans chute, chacun fait demi-tour au bout, change de côté, reprend une lance et recharge', () => {
    const j = monte(3), v0 = j.cotes.map(c => c.voie); let saut = 0, av = j.cotes.map(c => j.P(c.tronc)); const croise: number[] = []
    const ok = suit(j, 60, () => { j.cotes.forEach((c, i) => { const p = j.P(c.tronc); saut = Math.max(saut, Math.hypot(p[0] - av[i][0], p[2] - av[i][2])); av[i] = p; c.cmd.allure = j.t > .3 ? 1 : 0; c.cmd.couche = false }); const d = Math.abs(av[0][2] - av[1][2]); if (d < 1 && (!croise.length || j.t - croise[croise.length - 1] > 5)) croise.push(j.t); return croise.length === 3 })
    expect(ok, 'trois passes').toBe(true); expect(saut, 'aucune monture ne se téléporte').toBeLessThan(.35); for (const c of j.cotes) { expect(c.passes).toBe(2); expect(c.etat).toBe('selle'); expect(c.tient).toBe(true) } expect(j.evts.filter(e => e.type === 'volte').length).toBe(4)
    expect(j.cotes.map(c => Math.sign(c.voie))).toEqual(v0.map(Math.sign)); expect(Math.sign(j.cotes[0].voie)).not.toBe(Math.sign(j.cotes[1].voie)); j.libere()
  }, 60000)
  it('la joute d’origine n’a ni épée, ni demi-tour, ni brèche', () => { const j = prepare(mj, {}); expect(j.outrance).toBe(false); expect(j.cotes[0].epee).toBeFalsy(); for (let i = 0; i < 30; i++) j.avance(1 / 60); expect(j.cotes[0].boucle).toBeLessThan(0); j.libere() })
})
describe('à pied', () => {
  it('désarçonné, il se relève, passe l’écu au bras et tire l’épée', () => { const j = monte(5, 12); aPied(j); expect(suit(j, 20, () => j.cotes.every(c => enGarde(c) && c.duel.lame === 'main' && c.duel.ecuBras > .99))).toBe(true); for (const c of j.cotes) { const m = j.P(c.epee), h = j.P(c.corps[IO.mainD]); expect(Math.hypot(m[0] - h[0], m[1] - h[1], m[2] - h[2]), 'épée dans la main').toBeLessThan(.2); expect(j.P(c.corps[IO.tete])[1]).toBeGreaterThan(1.35) } j.libere() }, 40000)
  it('la barrière arrête un homme, sauf à la brèche', () => {
    for (const [z, passe] of [[6, false], [0, true]] as [number, boolean][]) { const j = monte(8, 12); aPied(j); suit(j, 20, () => j.cotes.every(c => c.duel.lame === 'main')); const A = j.cotes[0], B = j.cotes[1], loin = [z > 3 ? -5 : 5.8, 0, z > 3 ? -30 : 30]; let phase = 0; const s = () => Math.sign(j.P(A.corps[0])[0]), s0 = s(), t0 = j.t; void B; void loin
      suit(j, t0 + 16, () => { const p = j.P(A.corps[0]), k = A.cmd.pied, va = (x: number, zz: number) => { const dx = x - p[0], dz = zz - p[2]; k.cap = Math.atan2(-dx, -dz); k.marche = [1, 0]; return Math.hypot(dx, dz) < .35 }; if (!phase) { if (va(s0 * 1.6, z)) phase = 1 } else va(-s0 * 2, z); return s() !== s0 && Math.abs(p[0]) > .9 })
      const p = j.P(A.corps[0]); expect(Math.sign(p[0]) !== s0, passe ? 'il doit passer' : 'il ne doit pas passer').toBe(passe); if (passe) expect(Math.abs(p[2])).toBeLessThan(PASSAGE); j.libere() }
  }, 90000)
  it('un membre tranché se détache, tombe au sol, et le reste du corps tient', () => {
    for (const m of ['brasD', 'jambeG', 'tete'] as const) { const j = monte(9, 12); aPied(j); suit(j, 20, () => j.cotes.every(c => c.duel.lame === 'main')); const c = j.cotes[1], b = c.tige[IO[MORCEAUX[m][0]]]; tranche(j, c, m, j.P(b), [1, .1, 0], 1); if (m === 'tete') meurt(j, c, 'tete'); expect(c.duel.coupe).toBe(1 << LISTE.indexOf(m)); suit(j, j.t + 4, () => { })
      const p = j.P(c.corps[IO[MORCEAUX[m][0]]]), v = j.V(c.corps[IO[MORCEAUX[m][0]]], p); expect(p[1], m + ' au sol').toBeLessThan(.4); expect(p[1]).toBeGreaterThan(0); expect(Math.hypot(...v), m + ' immobile').toBeLessThan(1); if (m !== 'jambeG') expect(c.duel.lame, 'plus d’épée en main').toBe('perdue'); j.libere() }
  }, 90000)
  it('membres tranchés désactivés : aucune lame ne coupe', () => { const j = monte(1, 7); j.demembre = false; aPied(j); suit(j, 45, () => j.cotes.some(c => c.duel.mort), robots(1)); expect(j.cotes.map(c => c.duel.coupe)).toEqual([0, 0]); j.libere() }, 90000)
})
describe('jusqu’à la mort', () => {
  for (const g of [1, 2, 3]) it(`duel à l’épée ${g} : un mort, un survivant`, () => { const j = monte(g, 7); aPied(j); expect(suit(j, 100, () => j.cotes.some(c => c.duel.mort), robots(g))).toBe(true); expect(j.evts.filter(e => e.type === 'mort').length).toBe(1); expect(j.evts.some(e => e.type === 'pare' || e.type === 'lames'), 'des parades').toBe(true); j.libere() }, 120000)
  it('un cavalier contre un homme à pied : le combat se finit', () => { const j = monte(4, 14); aPied(j, [0]); expect(suit(j, 170, () => j.cotes.some(c => c.duel.mort), robots(4))).toBe(true); j.libere() }, 180000)
})
