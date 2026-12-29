// met pied à terre à l'arrêt, au galop et dans la volte, sur chaque monture : node scripts/lance-ts.mjs scripts/descente.ts [detail=1]
import load from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { enGarde } from '../src/sim/duel'
import { IO } from '../src/sim/pose'
const o = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), mj = await load(), n = (x: number) => x.toFixed(2)
for (const [espece, taille] of (o.monture ? [[o.monture, +(o.taille ?? 1)]] : [['cheval', 1], ['cheval', 1.12], ['poney', 1], ['vache', 1], ['taureau', 1]]) as [string, number][]) for (const quand of (o.quand ?? 'arret,galop,volte').split(',')) {
  const j = new Joute(mj, [0, 1].map(() => ({ espece, taille, lance: 'courtoisie', poids: 1 })) as any, +(o.g ?? 3), 44, true), c = j.cotes[0]; let t0 = -1, t1 = -1, arme = -1, haut = 0, bas = 9, der = -1, chocs = 0
  for (let i = 0; i < 60 * 45; i++) {
    c.cmd.allure = quand === 'arret' ? 0 : 1; j.cotes[1].cmd.allure = 0; const demande = quand === 'arret' ? j.t > .5 : quand === 'galop' ? j.t > 3 : c.boucle > +(o.ou ?? 6); if (demande && t0 < 0) { t0 = j.t; c.cmd.descend = true } j.avance(1 / 60); if (!Number.isFinite(j.qpos[0])) { console.log('NAN'); break }
    if (c.etat !== 'selle' && t1 < 0) t1 = j.t; if (t1 > 0) { const b = j.P(c.corps[0]), m = j.P(c.tronc), v = j.V(c.corps[0], b); haut = Math.max(haut, b[1]); if (j.t < t1 + 4) bas = Math.min(bas, b[1]); if (Math.hypot(...v) > 4) chocs++; if (o.detail && j.t - der > .099 && j.t < t1 + 4) { der = j.t; console.log(`  ${n(j.t - t1)} ${c.geste} bassin ${b.map(n)} but ${c.efforts.p?.map(n)} pieds ${[IO.piedD, IO.piedG].map(k => j.P(c.corps[k]).map(n).join(' ')).join(' | ')} buste ${n(1 - 2 * (j.O(c.corps[2])[1] ** 2 + j.O(c.corps[2])[3] ** 2))} monture ${m.map(n)} v=${n(c.vit)}`) } }
    if (arme < 0 && enGarde(c) && c.duel.lame === 'main') arme = j.t; if (arme > 0 && j.t > arme + 1) break }
  const p = j.P(c.corps[0]); console.log(`${espece} ${taille} ${quand} : arrêt en ${n(t1 - t0)} s, épée en main ${n(arme - t1)} s après, bassin ${n(bas)}–${n(haut)}, trop vite ${chocs}, chutes ${j.evts.filter(e => e.qui === 0 && (e.type === 'sol' || e.type === 'desarconne')).length}, flanc ${(c as any).descente?.s ?? '-'}, homme ${p.map(n)}, ${c.geste}`); j.libere()
}
