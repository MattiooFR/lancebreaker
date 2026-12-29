// Les montures : un sabot posé ne glisse pas et n'entre pas dans le sol ; le pas a toujours un pied à terre, le galop se pose en quatre temps puis décolle.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { CARACTERE } from '../src/sim/allure'
import type { V3 } from '../src/sim/math'
import { ESPECES, osMonture, prepare } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const SABOTS = ['sabotD', 'sabotG', 'sabotAD', 'sabotAG'], med = (x: number[], p: number) => [...x].sort((a, b) => a - b)[Math.floor(x.length * p)] ?? 0
describe('allures', () => {
  for (const [e, espece] of ESPECES.entries()) it(espece, () => {
    const ca = CARACTERE[espece], autre = ESPECES[(e + 1) % 4], V = { pas: 1.05, trot: ca.trotte + .35, galop: ca.vmax * .97 }
    for (const [nom, v] of Object.entries(V)) {
      const j = prepare(mj, { graine: 3, depart: 70, elan: nom === 'pas' ? .5 : v * .9, a: { espece, taille: .95 }, b: { espece: autre } }), c = j.cotes[0]; c.piege = j.cotes[1].piege = -1
      const glisse: number[] = [], pose: number[] = []; let bas = 9, air = 0, n = 0, temps = 0, foulees = 0, avant: V3[] = [], ph = c.phase
      while (j.t < 6) { for (const k of j.cotes) { k.cmd.allure = v / CARACTERE[k.eq.espece].vmax; k.cmd.couche = false } j.avance(1 / 60); if (j.t < 2.5) { ph = c.phase; continue }
        const O = osMonture(j, c), P = SABOTS.map(s => O.bout(s)); n++; foulees += (c.phase - ph + 1.5) % 1 - .5; ph = c.phase; let sol = 0
        P.forEach((p, i) => { bas = Math.min(bas, p[1]); const ap = c.pattes.appui[i]; if (ap) sol++; if (ap === 2) { temps++; pose.push(i) } if (ap === 1 && avant.length) glisse.push(Math.hypot(p[0] - avant[i][0], p[2] - avant[i][2])) }); if (!sol) air++; avant = P }
      const A = air / n, g = [med(glisse, .5), med(glisse, .95), Math.max(...glisse)].map(x => x * 1000)
      if (process.env.VOIR) console.log(espece, nom, 'v', c.vit.toFixed(2), 'foulées', foulees.toFixed(1), 'poses/foulée', (temps / foulees).toFixed(2), 'en l\'air', (A * 100).toFixed(0) + '%', 'glisse mm', g.map(x => x.toFixed(1)).join('/'), 'bas mm', (bas * 1000).toFixed(1), 'ordre', pose.slice(0, 12).map(i => ['AD', 'AG', 'PD', 'PG'][i]).join(' '))
      expect(bas).toBeGreaterThan(-.008); expect(g[1]).toBeLessThan(6); expect(temps / foulees).toBeGreaterThan(3.6); expect(temps / foulees).toBeLessThan(4.4)
      if (nom === 'pas') expect(A).toBeLessThan(.01); if (nom === 'trot') expect(A).toBeLessThan(.25); if (nom === 'galop') { expect(A).toBeGreaterThan(.12); expect(A).toBeLessThan(.4) }
      j.libere()
    }
  }, 30000)
})
