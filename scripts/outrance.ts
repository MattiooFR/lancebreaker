// déroule des joutes à outrance entre deux robots, sans écran : node scripts/lance-ts.mjs scripts/outrance.ts graines=1,2,3 detail=1
import load from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
const o = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), mj = await load(), n = (x: number) => x.toFixed(2)
for (const g of (o.graines ?? '1').split(',').map(Number)) {
  const j = new Joute(mj, [0, 1].map(() => ({ espece: 'cheval', taille: 1, lance: o.lance ?? 'courtoisie', poids: 1 })) as any, g, +(o.depart ?? 44), true), ia = [new Pilote({ adresse: +(o.adresse ?? .75), nerfs: .7, cible: [.3, .4, .3], fougue: .6, garde: .3 }, g), new Pilote({ adresse: .7, nerfs: .6, cible: [.3, .4, .3], fougue: .5, garde: .3 }, g + 77)]
  if (o.pied) { j.avance(1 / 60); j.cotes.forEach(c => { if (o.pied === '1' || +o.pied - 2 === c.i) j.desarconne(c) }) }
  const temps: number[] = []; let lu = 0, tf = 0; const max = +(o.max ?? 150), t0 = performance.now(), cpt: Record<string, number> = {}, geste = ['', '']; while (j.t < max) {
    j.cotes.forEach((c, i) => ia[i].maj(j, c, j.cotes[1 - i], j.t > .3)); const s0 = performance.now(); j.avance(1 / 60); temps.push(performance.now() - s0); tf = Math.max(tf, performance.now() - s0)
    for (; lu < j.evts.length; lu++) { const e = j.evts[lu] as any; cpt[e.type] = (cpt[e.type] ?? 0) + 1; if (o.detail && !['sabot', 'pas', 'siffle'].includes(e.type)) console.log(`${n(e.t)} ${'AB'[e.qui]} ${e.type} ${e.zone ?? ''} ${e.morceau ?? ''} f=${n(e.force ?? 0)} ${e.os ?? ''} z=${n(e.pos?.[2] ?? 0)} x=${n(e.pos?.[0] ?? 0)}`) }
    if (o.detail) j.cotes.forEach((c, i) => { const k = c.etat + ':' + (c.etat === 'selle' ? c.boucle >= 0 ? 'volte' : 'ligne' : c.geste); if (k !== geste[i]) { geste[i] = k; const p = j.P(c.corps[0]), m = j.P(c.tronc); console.log(`   ${n(j.t)} ${'AB'[i]} -> ${k} homme ${p.map(n)} monture ${m.map(n)} v=${n(c.vit)} choc=${n(c.choc)}`) } })
    if (!Number.isFinite(j.qpos[0])) { console.log('NAN'); break } if (j.cotes.some(c => c.duel.mort && c.duel.tMort > 3)) break }
  console.log(`graine ${g} : fin ${n(j.t)} s, calcul ${n((performance.now() - t0) / 1000)} s, image : médiane ${n(temps.sort((a, b) => a - b)[temps.length >> 1])}, 99 % ${n(temps[Math.floor(temps.length * .99)])}, pire ${n(tf)} ms |`, j.cotes.map(c => `${'AB'[c.i]} ${c.etat}/${c.geste} mort=${c.duel.mort}(${c.duel.cause}) vie=${n(c.duel.vie)} sang=${n(c.duel.sang)} ecu=${n(c.duel.ecuPv)} coupe=${c.duel.coupe} passes=${c.passes} coups=${c.duel.coups}/${c.duel.portes}`).join(' | '), JSON.stringify(cpt)); (j as any).libere?.()
}
