// Toutes les montures avec toutes les armes et des tailles de 0,85 à 1,15, de l'arrêt à 44 m jusqu'à 10 s après le choc : rien de fou, rien qui traverse, rien qui tremble.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { ASSISE, hors } from '../src/sim/flancs'
import { add, irot, len, mul, rot, sub, type V3 } from '../src/sim/math'
import { BOUT, OS, TETE } from '../src/sim/pose'
import type { Cote, Joute } from '../src/sim/joute'
import { ARMES, deroule, ESPECES, prepare, type Camp, type Passe } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const milieu = (j: Joute, c: Cote, i: number): V3 => add(j.P(c.corps[i]), rot(j.O(c.corps[i]), mul(sub(BOUT[i], TETE[i]), .5)))
const TOUS: Camp[] = ESPECES.flatMap((espece, e) => ARMES.map((lance, a) => ({ espece, lance, taille: [.85, 1, 1.15][(e + a) % 3], poids: [.6, 1, 1.3][(e * 2 + a) % 3], vise: ([[-.05, .06], [.17, .02], [0, .4]] as [number, number][])[(e + 2 * a) % 3] })))
describe('toutes les combinaisons', () => {
  for (let k = 0; k < 18; k++) { const a = TOUS[k], b = TOUS[35 - k]; it(`${a.espece} ${a.lance} ${a.taille} contre ${b.espece} ${b.lance} ${b.taille}`, () => {
    const P: Passe = { graine: +(process.env.GRAINE ?? 11) + k, a, b }, j = prepare(mj, P); let vmax = 0, bas = 9, lice = 9, dedans = 0, duree = 0, secousse = 0, n = 0, avant: V3[] = [], vite: V3[] = [], pose = 0; const dur = [0, 0]
    const t0 = deroule(j, P, 10, 40, j => {
      for (let i = 0; i < j.qvel.length; i++) vmax = Math.max(vmax, Math.abs(j.qvel[i]))
      for (const c of j.cotes) { const creux = sub([0, c.siege[1] - ASSISE, c.siege[2]], c.C), pm = j.P(c.tronc), qm = j.O(c.tronc); let pire = 0
        OS.forEach((_, i) => { const p = milieu(j, c, i); bas = Math.min(bas, p[1], j.P(c.corps[i])[1]); if (p[1] < 1.2 && Math.abs(p[2]) < 46) lice = Math.min(lice, Math.abs(p[0])); if (c.etat !== 'selle') { const l = irot(qm, sub(p, pm)); if (Math.abs(l[2]) < .5) pire = Math.max(pire, -hors(c.eq.espece, c.eq.taille, sub(l, creux))) } })
        if (pire > .10) { dur[c.i] += 1 / 60; duree = Math.max(duree, dur[c.i]); dedans = Math.max(dedans, pire) } else dur[c.i] = 0 }
      if (j.t > 12) { const m = j.cotes.flatMap(c => [2, 4].map(i => sub(j.P(c.corps[i]), c.etat === 'selle' ? j.P(c.tronc) : [0, 0, 0]))); if (avant.length) { const v = m.map((p, i) => mul(sub(p, avant[i]), 60)); if (vite.length) { const s = Math.max(...v.map((x, i) => len(sub(x, vite[i])))); if (s > 1.2) n++; secousse = Math.max(secousse, s) } vite = v } avant = m } // un à-coup : la vitesse du buste ou de la tête saute d'une image à l'autre
      for (const c of j.cotes) if (c.etat === 'chute') pose = Math.max(pose, c.tEtat)
    })
    if (process.env.VOIR) console.log(k, a.espece, a.lance, '/', b.espece, b.lance, 'choc', t0.toFixed(1), 'v max', vmax.toFixed(0), 'plus bas', bas.toFixed(2), 'lice', lice.toFixed(2), 'dans la bête', dedans.toFixed(2), duree.toFixed(2) + 's', 'à-coup', secousse.toFixed(2), n, 'en chute', pose.toFixed(1) + 's', j.cotes.map(c => c.etat + '/' + c.geste).join(' '))
    expect(t0).toBeGreaterThan(0); for (const x of j.qpos) expect(Number.isFinite(x)).toBe(true)
    expect(vmax).toBeLessThan(110) // au-delà, un corps s'emballe
    expect(bas).toBeGreaterThan(0) // le milieu de chaque membre reste au-dessus du sol
    expect(lice).toBeGreaterThan(.04) // et hors de l'épaisseur de la barrière
    expect(duree).toBeLessThan(.25) // jamais logé dans le ventre de sa monture
    expect(n).toBeLessThan(4) // rien ne tremble une fois l'élan passé
    expect(pose).toBeLessThan(3); // désarçonné, il finit par terre et ne reste pas posé sur sa bête
    j.libere() }, 30000) }
})
