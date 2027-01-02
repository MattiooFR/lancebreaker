// La lance couchée passe au-dessus de l'encolure, de la tête et des oreilles de sa propre monture, et à côté du corps de son cavalier, où qu'il vise. Signalé par Mathieu le 01/01/2027 : elle traversait la tête du cheval.
// Les os sont ceux de l'écran (render/monture.ts), refaits ici sans passer par src/sim/encolure.ts : un test ne se sert pas du calcul qu'il juge.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { MONTURES } from '../src/sim/allure'
import { add, clamp, conj, dot, ID, irot, len, mad, mix3, mul, qmul, rot, slerp, sub, type V3 } from '../src/sim/math'
import { Joute, type Cote } from '../src/sim/joute'
const HAMPE = .04, TALON = .034, VISEES: [number, number][] = [[-.2, .15], [-.05, .06], [.17, .02], [0, .4]]
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
/** plus petite distance entre la lance (de `g` vers `d`, longue de `l`) et l'os de `a` à `b` */
const ecartOs = (g: V3, d: V3, l: number, a: V3, b: V3) => { let m = 9; for (let i = 0; i <= 12; i++) { const q = mix3(a, b, i / 12); m = Math.min(m, len(sub(q, mad(g, d, clamp(dot(sub(q, g), d), 0, l))))) } return m }
function cou(j: Joute, c: Cote): [V3, V3, number][] {
  const os = MONTURES[c.eq.espece].os, B = (n: string) => os.find(o => o.nom === n), s = c.eq.taille, R = j.os(c), pli = qmul(conj(R.q), j.O(c.cou)), nuque = qmul(conj(j.O(c.cou)), j.O(c.crane)), S: [V3, V3, number][] = []; let q = R.q, p = R.p, avant: V3 = [0, 0, 0]
  for (const [n, part] of [['enc1', .42], ['enc2', .33], ['enc3', .25], ['tete', 0]] as const) { const o = B(n)!, t = o.tete as V3; p = add(p, rot(q, mul(sub(t, avant), s))); avant = t; q = qmul(q, part ? slerp(ID, pli, part) : nuque); S.push([p, add(p, rot(q, mul(sub(o.bout as V3, t), s))), o.rayon * s]) }
  for (const n of ['oreilleD', 'oreilleG']) { const o = B(n); if (o) S.push([add(p, rot(q, mul(sub(o.tete as V3, avant), s))), add(p, rot(q, mul(sub(o.bout as V3, avant), s))), .012]) } return S
}
/** place entre le talon de la lance et le buste du cavalier, pris pour l'ellipsoïde qu'en fait la physique */
const COEUR: V3 = [0, .115, -.012]
const buste = (j: Joute, c: Cote, g: V3, d: V3) => { let m = 9; for (let i = 0; i <= 20; i++) { const p = sub(irot(j.O(c.corps[2]), sub(mad(g, d, -c.arme.arriere * i / 20), j.P(c.corps[2]))), COEUR), f = Math.hypot(p[0] / .205, p[1] / .235, p[2] / .165) + 1e-6; m = Math.min(m, len(p) * (1 - 1 / f) - TALON) } return m }
export function marges(espece: string, lance: string, vise: [number, number]) {
  const j = new Joute(mj as any, [{ espece, taille: 1, lance, poids: 1 }, { espece: 'cheval', taille: 1, lance: 'courtoisie', poids: 1 }] as any, 11, 24, true), [A, B] = j.cotes; let c = 9, b = 9, n = 0; j.avance(1 / 60); j.elance(9)
  for (let i = 0; i < 260; i++) { const d = j.devant(A, B); A.cmd.allure = B.cmd.allure = 1; A.cmd.vise = vise; A.cmd.couche = d < 40; j.avance(1 / 60); if (d < .5 || A.dernier > 0 || A.etat !== 'selle' || A.contact) break; if (A.abaisse < .5) continue
    const g = j.P(A.lance), v = rot(j.O(A.lance), [0, 0, -1]); n++; for (const [p, q, r] of cou(j, A)) c = Math.min(c, ecartOs(g, v, A.arme.avant, p, q) - r - HAMPE); b = Math.min(b, buste(j, A, g, v)) }
  j.libere(); return { cou: c * 100, buste: b * 100, n }
}
describe('la lance couchée ne traverse ni sa monture ni son cavalier', () => {
  for (const [espece, lance] of [['cheval', 'courtoisie'], ['cheval', 'guerre'], ['cheval', 'legere'], ['cheval', 'acier'], ['poney', 'courtoisie'], ['vache', 'courtoisie'], ['taureau', 'courtoisie']]) it(`${espece}, ${lance}`, () => {
    /* un frôlement, en cm ; avant la correction, 10 à 20. La lance d'acier, presque deux fois plus lourde, pèse sur la main : mesurée à 4,1 */ const tolere = lance === 'acier' ? 4.5 : 2.5
    for (const v of VISEES) { const m = marges(espece, lance, v); if (process.env.VOIR) console.log(espece, lance, v.join('/'), 'cou', m.cou.toFixed(1), 'buste', m.buste.toFixed(1)); else { expect(m.n).toBeGreaterThan(30); expect(m.cou, `${v} : encolure (cm)`).toBeGreaterThan(-tolere); expect(m.buste, `${v} : buste (cm)`).toBeGreaterThan(-tolere) } }
  }, 60000)
})
