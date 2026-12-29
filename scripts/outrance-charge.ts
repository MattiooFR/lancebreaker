// à chaque passage du cavalier devant l'homme à pied : écart latéral, frappe, instant, distance mini lame-cavalier
import load from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
import { rot, add } from '../src/sim/math'
const mj = await load(), g0 = +(process.argv[2] ?? 4), n = (x: number) => x.toFixed(2)
for (const g of [g0, g0 + 1]) { const j = new Joute(mj, [0, 1].map(() => ({ espece: 'cheval', taille: 1, lance: 'courtoisie', poids: 1 })) as any, g, 14, true), ia = [new Pilote({ adresse: .75, nerfs: .7, cible: [.3, .4, .3], fougue: .6, garde: .3 }, g), new Pilote({ adresse: .7, nerfs: .6, cible: [.3, .4, .3], fougue: .5, garde: .3 }, g + 77)]
  j.avance(1 / 60); j.desarconne(j.cotes[0]); const [A, B] = j.cotes; let lu = 0, d0 = 99, min = 9, info = ''; while (j.t < 90 && B.etat === 'selle') { j.cotes.forEach((c, i) => ia[i].maj(j, c, j.cotes[1 - i], j.t > .3)); j.avance(1 / 60); const d = B.boucle >= 0 ? 99 : j.devant(B, A), D = A.duel, tip = add(j.P(A.epee), rot(j.O(A.epee), [0, 0, -.75])), t = j.P(B.corps[2]), tr = j.P(B.tronc); if (Math.abs(d) < 3) min = Math.min(min, Math.hypot(tip[0] - t[0], tip[1] - t[1], tip[2] - t[2]), Math.hypot(tip[0] - tr[0], tip[1] - tr[1]) )
    for (; lu < j.evts.length; lu++) { const e = j.evts[lu]; if (e.type === 'siffle' && !e.qui) info += ` frappe à d=${n(d)} ${D.type}`; if (['taille', 'touche', 'desarconne', 'heurt'].includes(e.type)) info += ` [${e.type} ${e.zone ?? ''} ${n(e.force ?? 0)}]` }
    if (d0 < 98 && d0 >= -2.5 && d < -2.5) { console.log(`g${g} t=${n(j.t)} v=${n(B.vit)} x homme ${n(j.P(A.corps[0])[0])} cheval ${n(tr[0])} geste ${A.geste} lame ${D.lame} mini ${n(min)}${info}`); min = 9; info = '' } d0 = d } console.log(`g${g} fin ${n(j.t)} ${B.etat}${info}`); j.libere() }
