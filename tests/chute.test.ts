// Les chutes : personne ne passe à travers le sol, chacun finit par terre, se relève ou reste sonné, et la violence du coup décide de la suite.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import type { Joute } from '../src/sim/joute'
import { OS } from '../src/sim/pose'
import { pousse } from '../scripts/gradation'
import { deroule, ESPECES, prepare, type Passe } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
/** hauteur du point le plus bas de chaque membre, d'après ses vraies formes de collision */
const plusBas = (j: Joute, b: number) => {
  const m = j.m as any, d = j.d as any; let y = 9
  for (let g = m.body_geomadr[b], n = g + m.body_geomnum[b]; g < n; g++) {
    const t = m.geom_type[g], [r, h, p] = [0, 1, 2].map(i => m.geom_size[g * 3 + i]), R = [3, 4, 5].map(i => Math.abs(d.geom_xmat[g * 9 + i])), c = d.geom_xpos[g * 3 + 1]
    y = Math.min(y, c - (t === 2 ? r : t === 3 ? r + h * R[2] : t === 4 ? Math.hypot(r * R[0], h * R[1], p * R[2]) : r * R[0] + h * R[1] + p * R[2])) // sphère, capsule, ellipsoïde, boîte
  } return y
}
describe('chutes', () => {
  it('un cavalier désarçonné ne traverse jamais le sol', () => {
    const sorts: Record<string, number> = {}; let tombes = 0, debout = 0
    for (let g = 0; g < 14; g++) {
      const vise: [number, number] = g % 3 === 2 ? [0, .4] : [-.05, .06], a = { espece: ESPECES[g % 4], lance: 'guerre' as const, vise }, P: Passe = { graine: 11 + g, depart: 17, elan: 9.6, a, b: { ...a, espece: ESPECES[(g + 1) % 4] } }, j = prepare(mj, P), enfonce = j.cotes.map(() => OS.map(() => 0)); for (const c of j.cotes) c.piege = -1; let bas = 9, long = 0, qui = ''
      deroule(j, P, 11, 16, j => { for (const c of j.cotes) if (c.etat !== 'selle') OS.forEach((o, i) => { const y = plusBas(j, c.corps[i]); if (y < bas) { bas = y; qui = o } const e = enfonce[c.i]; if (y < -.03) { e[i] += 1 / 60; long = Math.max(long, e[i]) } else e[i] = 0 }) })
      for (const c of j.cotes) if (c.etat !== 'selle') { tombes++; if (c.geste === 'debout') debout++; sorts[c.geste] = (sorts[c.geste] ?? 0) + 1; expect(c.etat).not.toBe('chute') }
      if (process.env.VOIR) console.log(g, 'plus bas', bas.toFixed(3), qui, 'enfoncé', long.toFixed(2) + 's', j.cotes.map(c => c.etat + '/' + c.geste + '/' + c.cause).join(' '))
      expect(bas).toBeGreaterThan(-.09); expect(long).toBeLessThan(.2); j.libere()
    }
    if (process.env.VOIR) console.log(JSON.stringify(sorts)); expect(tombes).toBeGreaterThan(6); expect(debout).toBeGreaterThan(0); expect(Object.keys(sorts).length).toBeGreaterThan(1)
  }, 60000)
  it('plus la poussée est forte, plus la suite est grave', () => {
    const S = [80, 260, 420].map(N => Array.from({ length: 6 }, (_, k) => pousse(mj, 'cote', N, k * 5 + 7).issue)); if (process.env.VOIR) console.log(JSON.stringify(S))
    expect(S[0].filter(x => x === 'droit').length).toBeGreaterThan(4); expect(S[1].filter(x => x !== 'droit').length).toBeGreaterThan(3); expect(S[1].filter(x => x !== 'tombé').length).toBeGreaterThan(2); expect(S[2].filter(x => x === 'tombé').length).toBeGreaterThan(4)
  }, 60000)
})
