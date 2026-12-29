// La jambe du cavalier épouse sa monture : ni cuisse ni mollet dans le ventre, au repos comme au galop.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import montures from '../src/donnees/montures.json'
import table from '../src/sim/flancs.json'
import { ASSISE, CUISSE, hors, MOLLET } from '../src/sim/flancs'
import { add, irot, mad, rot, sub, type V3 } from '../src/sim/math'
import { BOUT, IO, TETE } from '../src/sim/pose'
import type { Cote, Joute } from '../src/sim/joute'
import { ESPECES, ordonne, prepare } from './outils'
// @ts-expect-error script sans types
import { releve } from '../scripts/flancs.mjs'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
/** profondeur (m) du point de jambe armée le plus enfoncé dans le tronc affiché */
export function enfoncement(j: Joute, c: Cote): number {
  const p = j.P(c.tronc), q = j.O(c.tronc), C: V3 = sub([0, c.siege[1] - ASSISE, c.siege[2]], c.C); let pire = -9
  for (const S of 'DG') for (const [n, ep, k0] of [['cuisse' + S, CUISSE, 2], ['tibia' + S, MOLLET, 0]] as const) { const i = IO[n], a = j.P(c.corps[i]), b = add(a, rot(j.O(c.corps[i]), sub(BOUT[i], TETE[i]))); for (let k = k0; k < 9; k++) pire = Math.max(pire, ep[k] - hors(c.eq.espece, c.eq.taille, sub(irot(q, sub(mad(a, sub(b, a), k / 8), p)), C))) } return pire
}
describe('jambes', () => {
  for (const espece of ESPECES) {
    it(`${espece} : la table des flancs est celle du modèle affiché`, () => { const v: number[][] = releve((montures as any)[espece], espece), t = (table.especes as any)[espece].large as number[][]; let pire = 0; v.forEach((l, i) => l.forEach((x, k) => { pire = Math.max(pire, Math.abs(x - t[i][k])) })); expect(pire).toBeLessThan(.003) })
    it(`${espece} : jamais plus de 1,5 cm dans le tronc, au repos et au galop`, () => {
      for (const [taille, autre] of [[1, .85], [1.15, 1]]) { const P = { graine: 5, attente: 1, a: { espece, taille }, b: { espece, taille: autre } }, j = prepare(mj, P), pire = [-9, -9]; while (j.t < 5.4) { ordonne(j, P); j.avance(1 / 60); const k = j.t < 1 ? 0 : 1; for (const c of j.cotes) pire[k] = Math.max(pire[k], enfoncement(j, c)) } if (process.env.VOIR) console.log(espece, taille, autre, 'repos', (pire[0] * 100).toFixed(1), 'galop', (pire[1] * 100).toFixed(1), 'cm, v', j.cotes[0].vit.toFixed(1)); expect(pire[0]).toBeLessThan(.015); expect(pire[1]).toBeLessThan(.015); j.libere() }
    }, 30000)
  }
})
