// Une même poussée, de plus en plus forte : combien de cavaliers restent droits, s'agrippent, pendent, tombent ?
// node scripts/lance-ts.mjs scripts/gradation.ts [cote|arriere|avant] [n=8] [60,120,…] ; VOIR=1 : déroulé de chaque cas
import loadMujoco, { type MainModule } from '@mujoco/mujoco'; import { ordonne, prepare } from '../tests/outils'; import { add, rot, type V3 } from '../src/sim/math'
const D: Record<string, V3> = { cote: [1, 0, .25], arriere: [.15, 0, 1], avant: [.1, 0, -1] }
/** pousse le cavalier A de N newtons-secondes en 20 ms et dit ce qu'il devient en 5 s */
export function pousse(mj: MainModule, sens: string, N: number, graine: number) {
  const P = { graine, depart: 40, elan: 9 }, j = prepare(mj, P), c = j.cotes[0]; c.piege = -1; const va = () => { ordonne(j, P); for (const q of j.cotes) q.cmd.couche = false; j.avance(1 / 60) }; for (let k = 0; k < 20; k++) va()
  const p0 = j.muscles.bind(j); let T = 0, q = 0, m = 0, l = 0, L = ''; j.muscles = x => { p0(x); if (x === c && T < .02) { T += .002; const b = c.corps[2]; j.pousse(b, rot(c.face, D[sens].map(x => x * N / .02) as V3), add(j.P(b), [0, .1, 0])) } }; c.choc = Math.min(1.25, N / 330)
  for (let k = 0; k < 300; k++) { va(); if (c.prises[0] || c.prises[1]) q++; if (c.etat === 'selle') { m = Math.max(m, Math.abs(c.theta)); if (Math.abs(c.theta) > .45) l++; if (k % 15 === 0) L += `${c.theta.toFixed(2)}${c.prises.map(x => x ? 'x' : '-').join('')}${c.poigne.toFixed(1)}/${c.effort.toFixed(1)} ` } }
  const r = { issue: c.etat !== 'selle' ? 'tombé' : m > .45 ? 'pendu puis remonté' : q ? 'agrippé' : 'droit', flanc: l / 60, cause: c.cause, L }; j.libere(); return r
}
if (/gradation/.test(process.argv[1])) { const mj = await loadMujoco(), [, , sens = 'cote', n = '8', F = '60,120,180,240,300,380,480,600'] = process.argv; for (const N of F.split(',').map(Number)) { const R: Record<string, number> = {}, du: string[] = []; for (let g = 1; g <= +n; g++) { const r = pousse(mj, sens, N, g * 5 + 2); R[r.issue] = (R[r.issue] ?? 0) + 1; if (r.flanc) du.push(r.flanc.toFixed(1)); if (process.env.VOIR) console.log('   ', g, r.issue, r.cause, r.L) } console.log(sens, N, 'N·s :', JSON.stringify(R), '| secondes sur le flanc', du.join(' ')) } }
