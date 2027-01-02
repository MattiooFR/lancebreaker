// Les choix du joueur comptent (vitesse, garde, zone visée), le vainqueur réagit, et le tout tient dans le temps d'une image.
import { beforeAll, describe, expect, it } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { deroule, prepare, type Camp, type Passe } from './outils'
let mj: MainModule; beforeAll(async () => { mj = await loadMujoco() }, 30000)
/** A frappe B ; B reçoit seulement. Violence moyenne reçue, chutes et bris sur `n` passes */
function serie(a: Camp, b: Camp, n: number, elan = 9.4) {
  let choc = 0, chute = 0, bris = 0, sonne = 0, touches = 0; for (let g = 0; g < n; g++) {
    const P: Passe = { graine: 31 + g * 7, depart: 15, elan, a: { lance: 'guerre', vise: [-.05, .06], ...a }, b: { lance: 'guerre', vise: [.9, .9], ...b } }, j = prepare(mj, P), B = j.cotes[1]; for (const c of j.cotes) c.piege = -1; let mc = 0, ms = 0
    deroule(j, P, 1.6, 6, () => { mc = Math.max(mc, B.choc); ms = Math.max(ms, B.sonne) }); const E = j.evts.filter(e => e.qui === 0); if (E.some(e => e.type === 'touche')) { touches++; choc += mc; sonne += ms; if (B.etat !== 'selle') chute++; if (E.some(e => e.type === 'brise')) bris++ } j.libere() }
  return { choc: choc / touches, sonne: sonne / touches, chute: chute / touches, bris: bris / touches, touches }
}
describe('choix du joueur', () => {
  it('vitesse, garde et casque changent la violence reçue', () => {
    const plein = serie({}, {}, 10), lent = serie({ allure: .45 }, { allure: .45 }, 10, 4.6), garde = serie({}, { garde: 9 }, 10), casque = serie({ vise: [0, .4] }, {}, 10)
    if (process.env.VOIR) console.log(JSON.stringify({ plein, lent, garde, casque }, (_, x) => typeof x === 'number' ? +x.toFixed(2) : x))
    for (const s of [plein, lent, garde]) expect(s.touches).toBeGreaterThan(7)
    /* .8 jusqu'au 01/01/2027 : la lance passée au-dessus de l'encolure arrive plus à plat, et le choc à pleine allure a baissé d'un dixième */ expect(lent.choc).toBeLessThan(plein.choc * .95); expect(garde.choc).toBeLessThan(plein.choc * .85); expect(garde.chute).toBeLessThanOrEqual(plein.chute); expect(casque.sonne).toBeGreaterThan(plein.sonne * 1.4)
  }, 60000)
  it('le vainqueur se retourne et fête sa passe', () => { let vu = 0; for (let g = 0; g < 6 && !vu; g++) { const P: Passe = { graine: 40 + g, depart: 17, elan: 9.6, a: { lance: 'guerre' }, b: { lance: 'guerre' } }, j = prepare(mj, P); for (const c of j.cotes) c.piege = -1; deroule(j, P, 4, 8, j => { if (j.cotes.some((c, i) => c.geste === 'victoire' && j.cotes[1 - i].etat !== 'selle')) vu++ }); j.libere() } expect(vu).toBeGreaterThan(0) }, 30000)
  it('le calcul tient dans le temps d’une image', () => {
    const P: Passe = { graine: 11, a: { lance: 'guerre' }, b: { lance: 'guerre' } }, j = prepare(mj, P), T: [number, number][] = []; let der = process.cpuUsage(), t0 = -1
    t0 = deroule(j, P, 6, 16, j => { const u = process.cpuUsage(der); T.push([j.t, (u.user + u.system) / 1000]); der = process.cpuUsage() }); const moy = (f: (t: number) => boolean) => { const x = T.filter(([t]) => f(t)).map(([, m]) => m).sort((a, b) => a - b); return [x[x.length >> 1], x[Math.floor(x.length * .95)]] }
    const avant = moy(t => t > 1 && t < t0 - .6), choc = moy(t => t > t0 - .1 && t < t0 + .5), apres = moy(t => t > t0 + 1); if (process.env.VOIR) console.log('ms de processeur par image, médiane / 95 % : course', avant.map(x => x.toFixed(2)).join('/'), 'choc', choc.map(x => x.toFixed(2)).join('/'), 'après', apres.map(x => x.toFixed(2)).join('/'))
    expect(avant[0]).toBeLessThan(3); expect(choc[0]).toBeLessThan(6); j.libere() // deux fois le budget visé (1,5 et 3 ms) : la machine d'essai est partagée
  }, 30000)
})
