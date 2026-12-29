// Le tournoi est-il bien dosé ? node scripts/lance-ts.mjs scripts/equilibre.ts [adversaires, ex. 0,1] [combats] [adresse du joueur]
// ARME=masse ou MONTURE=vache devant la commande change l'équipement du joueur.
// PIED=1 : les deux commencent à terre, pour ne juger que l'escrime.
// Joue des combats entiers, sans image, de la première charge à la mort de l'un des deux.
import loadMujoco from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
import { TOURNOI } from '../src/jeu/adversaires'
import { JOUEUR } from '../src/render/apparence'
const [qui = '0,1,2,3,4,5', nb = '6', adr = '.6'] = process.argv.slice(2).filter(x => /^[.,\d]+$/.test(x)), mj = await loadMujoco(), eq = (l: any) => ({ espece: l.espece, taille: l.taille, lance: l.lance, poids: l.poids }), MAX = +(process.env.MAX ?? 240)
for (const n of qui.split(',').map(Number)) {
  const a = TOURNOI[n], R = { joueur: 0, rival: 0, double: 0, sansFin: 0 }, duree: number[] = [], passes: number[] = [], causes: Record<string, number> = {}, chute = [0, 0], t0 = performance.now(); let casse = 0; const K: Record<string, [number, number]> = {}, note = (k: string, q: number, v = 1) => { (K[k] ??= [0, 0])[q] += v }
  for (let g = +(process.env.DE ?? 0); g < +(process.env.DE ?? 0) + +nb; g++) {
    const j = new Joute(mj as any, [eq({ ...JOUEUR, lance: process.env.ARME ?? JOUEUR.lance, espece: process.env.MONTURE ?? JOUEUR.espece }), eq(a.look)] as any, 100 + g * 17, process.env.PIED ? 4 : 44, true), [A, B] = j.cotes, P = [new Pilote({ adresse: +adr, nerfs: .7, cible: [0, 2, 1], fougue: .6, garde: .3 }, 5 + g), new Pilote(a.car, 60 + g)]
    if (process.env.PIED) { j.avance(1 / 60); j.cotes.forEach(c => j.desarconne(c)) }
    while (j.t < MAX && !j.cotes.some(c => c.duel.mort && c.duel.tMort > 1)) { P[0].maj(j, A, B, j.t > .3); P[1].maj(j, B, A, j.t > .3); j.avance(1 / 60); if (!Number.isFinite(j.qpos[0])) { casse++; break } }
    const m = [A.duel.mort, B.duel.mort]; if (m[0] && m[1]) R.double++; else if (m[1]) R.joueur++; else if (m[0]) R.rival++; else { R.sansFin++; if (process.env.DETAIL) console.log(`sans fin, graine ${g} :`, j.cotes.map(c => `${c.etat}/${c.geste} lame ${c.duel.lame} boucle ${c.boucle} écu ${c.duel.ecuPv.toFixed(2)} vie ${c.duel.vie.toFixed(2)} sang ${c.duel.sang.toFixed(2)} coupe ${c.duel.coupe} passes ${c.passes} place ${j.P(c.corps[0]).map(x => x.toFixed(1))} monture ${j.P(c.tronc).map(x => x.toFixed(1))} v ${c.vit.toFixed(1)}`).join(' | '), j.evts.slice(-400).filter((e: any) => !['pas', 'siffle'].includes(e.type)).slice(-14).map((e: any) => `${e.t.toFixed(0)}:${'AB'[e.qui]}${e.type}`).join(' ')) }
    const c = m[1] ? B : m[0] ? A : null; if (c) causes[c.duel.cause] = (causes[c.duel.cause] ?? 0) + 1; for (const q of [0, 1]) if (j.evts.some((e: any) => e.type === 'desarconne' && e.qui === q)) chute[q]++; for (const e of j.evts as any[]) if (['taille', 'pare', 'lames', 'siffle'].includes(e.type)) note(e.type, e.qui); for (const q of [0, 1]) { note('coups', q, j.cotes[q].duel.coups); note('portés', q, j.cotes[q].duel.portes); note('sang perdu', q, 1 - j.cotes[q].duel.sang) } duree.push(j.t); passes.push(Math.max(A.passes, B.passes)); (j as any).libere?.()
  }
  const moy = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length
  console.log(`${(process.env.ARME ?? process.env.MONTURE ?? '').padEnd(8)}${n} ${a.look.nom.padEnd(22)} ${nb} combats | joueur ${R.joueur} · rival ${R.rival} · les deux ${R.double} · sans fin ${R.sansFin} | tombés ${chute.join('/')} | ${moy(duree).toFixed(0)} s, ${moy(passes).toFixed(1)} passes (de ${Math.min(...duree).toFixed(0)} à ${Math.max(...duree).toFixed(0)} s) | ${JSON.stringify(causes)}${process.env.DETAIL ? ' | ' + Object.entries(K).map(([k, v]) => `${k} ${v.map(x => (x / +nb).toFixed(1)).join('/')}`).join(' · ') : ''}${casse ? ' | CALCUL CASSÉ ' + casse : ''} | ${((performance.now() - t0) / 1000).toFixed(0)} s`)
}
