// La pointe doit arriver où le cavalier vise ; l'imprécision ne doit venir que de lui.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import type { Cote, Joute } from '../src/sim/joute'
import { add, dot, mad, mul, rot, sub } from '../src/sim/math'
import { deroule, ecart, ESPECES, prepare, type Passe } from './outils'
const ZONES: Record<string, [number, number]> = { casque: [0, .40], corps: [-.05, .06], ecu: [.17, .02] }
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() })
/** écart de la pointe au point visé, en cm, dans le plan que l'adversaire traverse */
export const manque = (j: Joute, c: Cote) => { const a = j.cotes[1 - c.i], tip = mad(j.P(c.lance), rot(j.O(c.lance), [0, 0, -1]), c.arme.avant), d = rot(c.face, [1, 0, 0]), r = sub(tip, add(j.P(a.corps[2]), add([0, .10 + c.cmd.vise[1], 0], mul(d, c.cmd.vise[0])))); return Math.hypot(dot(r, d), r[1]) * 100 }
describe('visée', () => {
  ESPECES.forEach((ea, n) => Object.entries(ZONES).forEach(([zone, vise], k) => it(`${ea}, ${zone} : moins de 6 cm au contact, lance en place en moins d'une seconde`, () => {
    const eb = ESPECES[(n + k + 1) % 4], P: Passe = { graine: n * 3 + k + 1, depart: 40, a: { espece: ea, lance: 'guerre', vise, taille: [.85, 1, 1.15][k] }, b: { espece: eb, lance: 'courtoisie', vise, taille: [1.1, .9, 1][k] } }, j = prepare(mj, P), der = [99, 99], ordre = [-1, -1], prete = [-1, -1]
    deroule(j, P, .1, 14, j => { for (const c of j.cotes) { const m = manque(j, c); if (c.cmd.couche && ordre[c.i] < 0) ordre[c.i] = j.t; if (ordre[c.i] > 0 && prete[c.i] < 0 && m < 10) prete[c.i] = j.t; if (c.dernier < 0 && !c.contact && ecart(j) < 8 && !j.evts.some(e => e.type === 'touche')) der[c.i] = m } })
    for (const c of j.cotes) { expect(der[c.i], `camp ${c.i}`).toBeLessThan(6); expect(prete[c.i] - ordre[c.i]).toBeLessThan(1); const e = j.evts.find(e => e.type === 'touche' && e.qui === c.i); expect(e?.zone, `camp ${c.i} touche`).toBeDefined(); if (zone === 'casque') expect(e!.zone).toBe('casque') }
    j.libere()
  })))
})
