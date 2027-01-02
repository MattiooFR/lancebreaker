// Duel en ligne : ce que voit l'invité est bien le combat de l'hôte, vu de l'autre bout de la lice, et ses ordres arrivent, même sur une mauvaise ligne.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { Pilote } from '../src/jeu/ia'
import { applique, ecrisImage, ecrisOrdres, entre, lisImage, lisOrdres, type Ordres } from '../src/net/format'
import { Joute, type Cote } from '../src/sim/joute'
import { meurt, tranche } from '../src/sim/duel'
import type { V3 } from '../src/sim/math'
import { tirage } from '../src/sim/math'
import { MORCEAUX } from '../src/sim/modele'
import { IO } from '../src/sim/pose'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
const EQ = [{ espece: 'cheval' as const, taille: 1, lance: 'courtoisie' as const, poids: 1 }, { espece: 'taureau' as const, taille: 1.1, lance: 'masse' as const, poids: 1.2 }]
/** la même joute chez les deux joueurs : chacun y est le premier */
const paire = (graine: number, distance: number) => [new Joute(mj, [EQ[0], EQ[1]], graine, distance, true), new Joute(mj, [EQ[1], EQ[0]], graine, distance, true)] as const
const robot = (g: number, adresse = .75) => new Pilote({ adresse, nerfs: .7, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g)
const o = { manche: 3, seq: 1, ms: 1000, k: 1, parti: true, seul: false, recus: 0 }
const demi = (v: V3): V3 => [-v[0], v[1], -v[2]], loin = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const pieces = (c: Cote) => [...c.corps, ...c.tige, c.tronc, c.cou, c.crane, c.ecu, c.lance, c.epee]
/** plus grand écart, en mètres, entre un corps chez l'hôte et le même chez l'invité ; et entre deux directions qu'il porte */
function ecarts(H: Joute, I: Joute) {
  /* après un pas, les corps ont un pas de retard sur les articulations : on les remet d'accord */ H.mj.mj_kinematics(H.m, H.d); let place = 0, sens = 0, morceau = 0; H.cotes.forEach((c, i) => { const h = pieces(c), g = pieces(I.cotes[1 - i]); expect(g.length).toBe(h.length); h.forEach((b, n) => { place = Math.max(place, loin(demi(H.P(b)), I.P(g[n]))); const [w, x, y, z] = H.O(b), [W, X, Y, Z] = I.O(g[n]), d = Math.abs(-y * W + z * X + w * Y - x * Z); const a = 2 * Math.acos(Math.min(1, d)); if (c.restes.brasG.b.includes(b)) morceau = Math.max(morceau, a); else sens = Math.max(sens, a) }) }); return { place, sens, morceau }
}
describe('l’image du combat', () => {
  it('chaque os est au même endroit chez l’invité, à cheval puis à pied, membres tranchés compris', () => {
    const [H, I] = paire(5, 9), A = robot(5), B = robot(82); let place = 0, sens = 0, morceau = 0, taille = 0, lus = 0, n = 0
    const suit = (duree: number) => { const fin = H.t + duree; while (H.t < fin) { A.maj(H, H.cotes[0], H.cotes[1], true); B.maj(H, H.cotes[1], H.cotes[0], true); H.avance(1 / 60); if (n++ % 3) continue; const a = ecrisImage(H, { ...o, recus: lus }); taille = Math.max(taille, a.length); const v = lisImage(a)!; expect(v, 'image lisible').toBeTruthy(); lus += v.evts.length; applique(I, v.c); const e = ecarts(H, I); place = Math.max(place, e.place); sens = Math.max(sens, e.sens); morceau = Math.max(morceau, e.morceau) } }
    suit(1.5); for (const c of H.cotes) if (c.etat === 'selle') H.desarconne(c); suit(3)
    const c = H.cotes[1]; expect(c.duel.mort, 'encore en vie').toBe(false); tranche(H, c, 'brasG', H.P(c.tige[IO[MORCEAUX.brasG[0]]]), [1, .1, 0], 1); suit(3); if (!c.duel.mort) meurt(H, c, 'coups'); suit(1)
    console.log(`écart ${(place * 1000).toFixed(2)} mm, ${(sens * 57.3).toFixed(2)}°, image de ${taille} octets`)
    expect(place).toBeLessThan(.001); expect(sens).toBeLessThan(.002); /* le pli figé d'un bras tombé à terre : l'invité le relève sur la première image reçue après la coupe, jusqu'à 50 ms plus tard, et un avant-bras qui bouge a tourné d'une dizaine de degrés */ expect(morceau).toBeLessThan(.2); expect(taille).toBeLessThan(4096)
    // l'état affiché suit : c'est l'invité qui a perdu un bras et la vie
    const moi = I.cotes[0], lui = H.cotes[1]; expect(moi.duel.coupe).toBe(lui.duel.coupe); expect(moi.duel.mort).toBe(true); expect(moi.etat).toBe(lui.etat); expect(moi.duel.vie).toBeCloseTo(lui.duel.vie, 4); expect(moi.corps[IO[MORCEAUX.brasG[0]]]).toBe(moi.restes.brasG.b[0]); H.libere(); I.libere()
  }, 60000)
  it('entre deux images, le mouvement est continu', () => {
    const [H, I] = paire(2, 20), A = robot(2), B = robot(9); const tour = () => { A.maj(H, H.cotes[0], H.cotes[1], true); B.maj(H, H.cotes[1], H.cotes[0], true); H.avance(1 / 60) }
    for (let i = 0; i < 60; i++) tour(); const a = lisImage(ecrisImage(H, o))!, pa = H.P(H.cotes[1].corps[2]); tour(); tour(); const b = lisImage(ecrisImage(H, o))!, pb = H.P(H.cotes[1].corps[2]); applique(I, [entre(a.c[0], b.c[0], .5), entre(a.c[1], b.c[1], .5)]); const p = I.P(I.cotes[0].corps[2]); expect(loin(p, demi([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]))).toBeLessThan(.01); H.libere(); I.libere()
  }, 30000)
  it('un message abîmé est ignoré, jamais appliqué', () => {
    const [H, I] = paire(1, 9); H.avance(1 / 60); const bon = ecrisImage(H, o).slice(), R = tirage(4); expect(lisImage(bon)).toBeTruthy(); for (let n = 0; n < bon.length; n += 97) expect(lisImage(bon.slice(0, n)), `coupé à ${n}`).toBeNull()
    for (let i = 0; i < 200; i++) { const x = bon.slice(); for (let k = 0; k < 6; k++) x[1 + Math.floor(R() * (x.length - 1))] = Math.floor(R() * 256); expect(() => lisImage(x)).not.toThrow(); expect(() => lisOrdres(x)).not.toThrow() } H.libere(); I.libere()
  }, 30000)
})
describe('les ordres de l’invité', () => {
  const cmd = (): Ordres['cmd'] => ({ allure: 1, couche: true, garde: false, vise: [.1, .2], penche: -1, regard: [.1, 0], libre: false, descend: false, pied: { marche: [1, 0], cap: .4, but: [1, 1.2, -3], coup: 'haut', arme: true, garde: false, haut: .3, cote: -.5, bond: false, heurt: false } })
  it('arrivent dans le monde de l’hôte, demi-tour compris', () => { const r = lisOrdres(ecrisOrdres(1, { seq: 7, echo: 5, depuis: 12, recus: 3, bonds: 1, heurts: 2, cmd: cmd() }))!; expect(r).toMatchObject({ seq: 7, echo: 5, depuis: 12, recus: 3, bonds: 1, heurts: 2 }); expect(r.cmd.pied.coup).toBe('haut'); expect(r.cmd.pied.cap).toBeCloseTo(.4 + Math.PI, 5); r.cmd.pied.but!.forEach((x, i) => expect(x).toBeCloseTo([-1, 1.2, 3][i], 5)) })
  it('sont ramenés à ce qu’un joueur peut faire', () => { const k = cmd(); k.allure = 50; k.vise = [9, -9]; k.pied.marche = [40, 30]; k.pied.haut = 7; const r = lisOrdres(ecrisOrdres(1, { seq: 1, echo: 0, depuis: 0, recus: 0, bonds: 0, heurts: 0, cmd: k }))!.cmd; expect(r.allure).toBeLessThanOrEqual(1.06); expect(r.vise).toEqual([.45, -.12]); expect(Math.hypot(...r.pied.marche)).toBeCloseTo(1, 5); expect(r.pied.haut).toBe(1); k.allure = NaN; expect(lisOrdres(ecrisOrdres(1, { seq: 1, echo: 0, depuis: 0, recus: 0, bonds: 0, heurts: 0, cmd: k }))).toBeNull() })
})
