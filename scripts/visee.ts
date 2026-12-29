import loadMujoco from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
const mj = await loadMujoco()
for (const [ea, eb, la, lb, dep] of [['cheval','poney','guerre','courtoisie',44],['cheval','cheval','guerre','guerre',44],['cheval','cheval','guerre','guerre',30]] as any[]) for (const g of [11,12]) {
  const j = new Joute(mj as any, [{ espece: ea, taille: 1, lance: la, poids: 1 }, { espece: eb, taille: 1, lance: lb, poids: 1 }] as any, g, dep), [A, B] = j.cotes, P = [new Pilote({ adresse: 1, nerfs: .9, cible: [0,1,0], fougue: 1, garde: 0 }, 5), new Pilote({ adresse: 1, nerfs: .9, cible: [0,1,0], fougue: 1, garde: 0 }, 6)]
  for (let i = 0; i < 20; i++) j.avance(1/60); let log = ''; for (let i = 0; i < 700; i++) { P[0].maj(j, A, B, true); P[1].maj(j, B, A, true); j.avance(1/60); const e = j.P(B.corps[2])[2] - j.P(A.corps[2])[2]; if (e > -3.4 && e < -1.6) { const g = j.P(A.lance), q = j.O(A.lance), L = A.arme.avant, d = [-2*(q[1]*q[3]+q[0]*q[2]), -2*(q[2]*q[3]-q[0]*q[1]), -(1-2*(q[1]**2+q[2]**2))], t = j.P(B.corps[2]); log += ` e${e.toFixed(2)} pointe[${[0,1,2].map(k => (g[k]+d[k]*L).toFixed(2))}] torse[${t.map(x => x.toFixed(2))}]` } if (e > 3) break }
  console.log(ea, eb, dep, 'g', g, 'evts', j.evts.filter(e => e.type !== 'pose').map(e => e.type + e.qui + (e.zone ?? '')).join(' ') || 'RIEN', 'ab', A.abaisse.toFixed(2), 'v', A.vit.toFixed(1), log.slice(0, 420)); j.libere() }
