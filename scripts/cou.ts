// De combien la tête plie-t-elle pendant les chutes ? node scripts/lance-ts.mjs scripts/cou.ts [courses]. Un vrai cou s'arrête vers 50-60 degrés, un gorgerin bien avant.
import loadMujoco from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
import { TOURNOI } from '../src/jeu/adversaires'
import { JOUEUR } from '../src/render/apparence'
const nb = +(process.argv.slice(-1)[0].match(/^\d+$/) ? process.argv.slice(-1)[0] : 8), mj = await loadMujoco(), eq = (l: any) => ({ espece: l.espece, taille: l.taille, lance: l.lance, poids: l.poids }), selle: number[] = [], chute: number[] = []
for (let g = 0; g < nb; g++) {
  const a = TOURNOI[g % TOURNOI.length], j = new Joute(mj as any, [eq(JOUEUR), eq(a.look)] as any, 100 + g * 17, 44), P = [new Pilote({ adresse: .85, nerfs: .9, cible: [0, 2, 1], fougue: 1, garde: 0 }, 5 + g), new Pilote({ adresse: .85, nerfs: .9, cible: [0, 2, 1], fougue: 1, garde: 0 }, 60 + g)], d = (j as any).d, m = (j as any).m
  const id = (n: string) => (mj as any).mj_name2id(m, 1, n), c = ['A', 'B'].map(k => [id(k + 'torse'), id(k + 'tete')]), axe = (b: number) => [1, 4, 7].map(i => d.xmat[b * 9 + i])
  for (let i = 0; i < 900; i++) { P.forEach((p, k) => p.maj(j, j.cotes[k], j.cotes[1 - k], i > 20)); j.avance(1 / 60); for (const k of [0, 1]) { const [u, v] = c[k].map(axe), an = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 57.3; (j.evts.some((e: any) => e.type === 'desarconne' && e.qui === k) ? chute : selle).push(an) } }
  j.libere()
}
const q = (T: number[], k: number) => [...T].sort((x, y) => x - y)[Math.floor((T.length - 1) * k)]?.toFixed(0) ?? '-'
console.log(`en selle : médiane ${q(selle, .5)}°, 99 % sous ${q(selle, .99)}°, maximum ${q(selle, 1)}° | à terre ou en chute (${(chute.length / 60).toFixed(0)} s) : médiane ${q(chute, .5)}°, 90 % sous ${q(chute, .9)}°, maximum ${q(chute, 1)}°`)
