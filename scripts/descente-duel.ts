// A met pied à terre à un moment donné, B lui répond, puis duel jusqu'à la mort : node scripts/lance-ts.mjs scripts/descente-duel.ts quand=0,3,6,12,18 [adv=0,5 : les vrais rivaux] [detail=1]
import load from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
import { enGarde } from '../src/sim/duel'
import { TOURNOI } from '../src/jeu/adversaires'
const o = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), mj = await load(), n = (x: number) => x.toFixed(1)
for (const n0 of (o.adv ?? '-1').split(',').map(Number)) for (const quand of (o.quand ?? '0,2,4,6,9,12,16,20').split(',').map(Number)) for (const g of (o.graines ?? '1').split(',').map(Number)) {
  const R = TOURNOI[n0], E = { espece: o.monture ?? 'cheval', taille: 1, lance: 'courtoisie', poids: 1 }, L = R?.look, j = new Joute(mj, [E, L ? { espece: L.espece, taille: L.taille, lance: L.lance, poids: L.poids } : E] as any, g, 44, true), [A, B] = j.cotes, ia = [new Pilote({ adresse: .75, nerfs: .7, cible: [.3, .4, .3], fougue: .6, garde: .3 }, g), new Pilote(R?.car ?? { adresse: .7, nerfs: .6, cible: [.3, .4, .3], fougue: .5, garde: .3 }, g + 77)]
  const T: Record<string, number> = {}, vu = (k: string, ok: boolean) => { if (ok) T[k] ??= j.t }; let lu = 0, zA = 0, zB = 0
  while (j.t < 150) { j.cotes.forEach((c, i) => ia[i].maj(j, c, j.cotes[1 - i], j.t > .3)); if (j.t >= quand + .3 && A.etat === 'selle') A.cmd.descend = true; j.avance(1 / 60); vu('A à terre', A.etat !== 'selle'); vu('B à terre', B.etat !== 'selle'); if (B.etat !== 'selle' && !zB) { zA = j.P(A.corps[0])[2]; zB = j.P(B.corps[0])[2] } const p = j.P(A.tige[0]), q = j.P(B.tige[0]); vu('à portée', enGarde(A) && enGarde(B) && Math.hypot(p[0] - q[0], p[2] - q[2]) < 2.6 && (p[0] * q[0] > 0 || Math.abs(p[2]) < 2.4 || Math.abs(p[2]) > 46)); vu('mort', A.duel.mort || B.duel.mort)
    for (; lu < j.evts.length; lu++) { const e = j.evts[lu]; if (o.detail && ['descend', 'atterrit', 'desarconne', 'sol', 'heurt', 'mort', 'volte', 'droit', 'degaine', 'touche', 'releve'].includes(e.type)) console.log(`   ${n(e.t)} ${'AB'[e.qui]} ${e.type} ${e.pos.map(n)}`) } if (T.mort && j.t > T.mort + 1 || !Number.isFinite(j.qpos[0])) break }
  console.log(`${L ? L.nom + ', ' + L.espece + ' : ' : ''}demande à ${quand} s, graine ${g} :`, Object.entries(T).map(([k, v]) => `${k} ${n(v)}`).join(', '), `| au moment où B descend : A z=${n(zA)}, B z=${n(zB)} | descendus ${A.descendu}/${B.descendu}, tombés ${j.evts.filter(e => e.type === 'desarconne').map(e => 'AB'[e.qui]).join('') || '-'}, renversés ${j.evts.filter(e => e.type === 'heurt' && e.cible !== e.qui && j.cotes[e.qui].etat === 'selle').length}, ${A.duel.mort ? 'B' : B.duel.mort ? 'A' : 'personne'} gagne (${A.duel.cause || B.duel.cause})`); j.libere()
}
