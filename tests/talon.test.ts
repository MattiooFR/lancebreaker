// Le port de la lance : le talon (la partie sous la main) reste à l'extérieur de la jambe droite, dressé comme pendant l'abaissement, et la hampe évite le casque et la vue.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { add, clamp, dot, irot, len, mix3, rot, sub } from '../src/sim/math'
import { BOUT, IO, TETE } from '../src/sim/pose'
import type { Cote, Joute } from '../src/sim/joute'
import { ARMES, ecart, ESPECES, ordonne, prepare, type Passe } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
// débord de l'armure affichée autour de l'os (cm), relevé sur les trois armures du jeu, du haut vers le bas du membre
const ARMURE: Record<string, { dehors: number[]; avant: number[]; arriere: number[] }> = {
  cuisse: { dehors: [12, 12.5, 13.4, 10, 10, 10, 10, 11.3, 10.8, 12.9, 14.4], avant: [12, 12, 12, 12, 12, 12, 12.7, 13.3, 10.4, 11.2, 11.2], arriere: [10, 11, 11.2, 11.3, 11, 11, 11.6, 11.4, 11.3, 10.4, 10.6] },
  tibia: { dehors: [14.4, 14, 12.7, 9.9, 10.5, 10.4, 8.8, 6.8, 6.1, 5.4, 6], avant: [11, 10, 8.7, 7.6, 6, 5.6, 4.8, 3.9, 3.7, 4.2, 6.9], arriere: [10.6, 11.1, 11.2, 13.1, 13.4, 12.6, 12, 10.8, 9.9, 9.1, 9.7] },
  pied: { dehors: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6.6], avant: [7, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], arriere: [9, 9, 8, 8, 7, 7, 7, 7, 7, 7, 5.5] },
}
/** rayon affiché du talon */
const TALON: Record<string, number> = { courtoisie: .034, guerre: .033, legere: .028, acier: .029, masse: .024, marteau: .022, epee: .029, balai: .018, baguette: .057 }
/** plus petit vide entre le talon et la jambe droite armée (m) ; négatif : ils se traversent */
export function vide(j: Joute, c: Cote): [number, string] {
  const g = j.P(c.lance), q = j.O(c.lance), bout = add(g, rot(q, [0, 0, c.arme.arriere])), haut = add(g, rot(q, [0, 0, .10])), F = c.face, e = sub(bout, haut), E = dot(e, e); let m = 9, ou = ''
  for (const [n, k0] of [['cuisse', 3], ['tibia', 0], ['pied', 0]] as const) { const b = c.corps[IO[n + 'D']], o = j.P(b), f = add(o, rot(j.O(b), sub(BOUT[IO[n + 'D']], TETE[IO[n + 'D']]))); for (let k = k0; k <= 20; k++) { const p = mix3(o, f, k / 20), t = clamp(dot(sub(p, haut), e) / E, 0, 1), d = irot(F, sub(mix3(haut, bout, t), p)), a = ARMURE[n], i = Math.round(k / 2), h = Math.hypot(d[0], d[2]) || 1, w = Math.max(0, d[0] / h) ** 2, z = d[2] > 0 ? a.arriere[i] : a.avant[i], R = (w * a.dehors[i] + (1 - w) * z) / 100, dedans = n !== 'cuisse' && d[0] < 0 && Math.abs(d[2]) < R && Math.abs(d[1]) < .05 /* coincé entre la jambe et la bête */, v = (dedans ? 0 : len(d)) - R - TALON[c.eq.lance]; if (v < m) { m = v; ou = n + (k / 20).toFixed(1) } } } return [m, ou]
}
describe('port de la lance', () => {
  for (const espece of ESPECES) it(espece, () => {
    for (let k = 0; k < 5; k++) {
      const lance = ARMES[2 * k], autre = ARMES[(2 * k + 1) % 9] /* les neuf armes y passent */, taille = [1, .85, 1.15, 1, 1][k], P: Passe = { graine: 3 + k, attente: 1, a: { espece, lance, taille }, b: { espece, lance: autre, taille: [.85, 1.15, 1, 1, .92][k] } }, j = prepare(mj, P), M = j.cotes.map(() => ({ repos: [9, ''], galop: [9, ''], abaisse: [9, ''], casque: 9, vue: 180 } as Record<string, any>)); for (const c of j.cotes) c.piege = -1
      while (j.t < 12 && ecart(j) > 6) { ordonne(j, P); if (j.t < 4.2) for (const c of j.cotes) c.cmd.couche = false; j.avance(1 / 60); for (const c of j.cotes) { const m = M[c.i], v = vide(j, c), q = c.abaisse > 0 ? 'abaisse' : c.vit < .3 ? 'repos' : 'galop'; if (j.t > .15 && c.abaisse < 1 && v[0] < m[q][0]) m[q] = [v[0], v[1] + '@' + c.abaisse.toFixed(2)]
        const b = c.corps[IO.tete], qt = j.O(b), o = add(j.P(b), rot(qt, sub([0, 1.692, -.068], TETE[IO.tete]))), centre = add(j.P(b), rot(qt, sub([0, 1.70, -.01], TETE[IO.tete]))), g = j.P(c.lance), ax = rot(j.O(c.lance), [0, 0, -1]); for (let s = .1; s < c.arme.avant; s += .05) { const p = add(g, [ax[0] * s, ax[1] * s, ax[2] * s]); m.casque = Math.min(m.casque, len(sub(p, centre)) - .17 - .037); const d = irot(qt, sub(p, o)); if (c.abaisse === 0 && j.t > .15) m.vue = Math.min(m.vue, Math.acos(-d[2] / len(d)) * 57.3) } } }
      j.cotes.forEach(c => { const m = M[c.i]; if (process.env.VOIR) console.log(espece, c.eq.lance.padEnd(10), c.eq.taille, 'vide cm : repos', (m.repos[0] * 100).toFixed(1), m.repos[1], '| galop', (m.galop[0] * 100).toFixed(1), m.galop[1], '| abaisse', (m.abaisse[0] * 100).toFixed(1), m.abaisse[1], '| casque', (m.casque * 100).toFixed(0), '| angle au regard', m.vue.toFixed(0) + '°', '| incliné', (Math.asin(irot(c.face, rot(j.O(c.lance), [0, 0, -1]))[0]) * 57.3).toFixed(0)) })
      j.cotes.forEach(c => { const m = M[c.i], n = `${espece} ${c.eq.lance} ${c.eq.taille}`; expect(m.repos[0], n + ' : talon au repos').toBeGreaterThan(.015); expect(m.galop[0], n + ' : talon au galop').toBeGreaterThan(.004); expect(m.abaisse[0], n + ' pendant l’abaissement').toBeGreaterThan(.004); expect(m.casque, n + ' casque').toBeGreaterThan(.06); expect(m.vue, n + ' vue').toBeGreaterThan(22) }); j.libere()
    }
  }, 30000)
})
