// Une garde bien placée arrête-t-elle le coup ? node scripts/lance-ts.mjs scripts/garde.ts [sans : sans écu] [retard en s avant l'impact, .2 par défaut]
import loadMujoco from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { add, mad, rot, sub, cross, dot } from '../src/sim/math'
import { EPEE } from '../src/sim/modele'
import { IO } from '../src/sim/pose'
import { COUPS, type Taille } from '../src/sim/coups'
const mj = await loadMujoco(), seul = process.env.COUP, sans = process.argv.includes('sans'), avance = +(process.argv.slice(2).find(x => /^[.\d]+$/.test(x)) ?? .2), eq = { espece: 'cheval', taille: 1, lance: 'courtoisie', poids: 1 }
for (const coup of ['droite', 'gauche', 'haut', 'bas', 'estoc'] as Taille[]) if (!seul || seul === coup) for (const but of ['tete', 'corps']) { const L: string[] = []; for (const [g, loin] of [[1, 1.55], [2, 1.75], [3, 1.95]]) {
  const j = new Joute(mj as any, [eq, eq] as any, g * 7, 4, true), [c, a] = j.cotes; j.demembre = false; j.avance(1 / 60); j.cotes.forEach(q => j.desarconne(q))
  const face = () => j.cotes.forEach((q, i) => { const o = j.P(q.corps[0]), p = j.P(j.cotes[1 - i].corps[2]), k = q.cmd.pied; k.cap = Math.atan2(-(p[0] - o[0]), -(p[2] - o[2])); k.but = [p[0], p[1] + (coup === 'bas' ? -.56 : but === 'tete' ? .42 : -.05), p[2]] })
  while (j.t < 25 && !j.cotes.every(q => q.duel.lame === 'main' && q.geste === 'garde')) { face(); j.avance(1 / 60) }
  j.cotes.forEach((q, i) => { const Z = i ? -loin / 2 : loin / 2, p = j.P(q.corps[0]), dx = 3.1 - p[0], dz = Z - p[2], Q = q as any; for (const n of [Q.qa[0], Q.epeeQ]) { j.qpos[n] += dx; j.qpos[n + 2] += dz } q.ancre = [3.1, 0, Z]; for (const f of q.pieds) for (const n of ['p', 'de', 'vers'] as const) f[n] = [f[n][0] + dx, f[n][1], f[n][2] + dz]; q.sens = [0, 0, i ? 1 : -1]; q.cmd.pied.cap = i ? Math.PI : 0 }); (j as any).mj.mj_forward(j.m, j.d)
  if (sans) { a.duel.ecuPv = 0; for (const b of [a.ecu, a.ecuB]) j.filtre(b, 0, 0) }
  const t0 = j.t, k = c.cmd.pied, K = a.cmd.pied, n0 = j.evts.length, ch = .75, tc = ch + COUPS[coup].tc; while (j.t < t0 + 1.9) { face(); k.coup = coup; k.arme = j.t - t0 < ch; K.garde = j.t - t0 > tc - avance; K.haut = coup === 'haut' ? 1 : coup === 'bas' ? -.9 : .35; K.cote = coup === 'droite' ? -.6 : coup === 'gauche' ? .6 : 0; j.avance(1 / 60)
    if (process.env.VOIR && loin === 1.75 && c.duel.phase === 'frappe') { // tout vu par celui qui se couvre : x à droite, y hauteur, z vers l'autre en négatif
      const H = a.sens!, D = cross(H, [0, 1, 0]), o = j.P(a.corps[2]), vu = (p: any) => { const d = sub(p, o); return [dot(d, D), p[1], -dot(d, H)].map(x => x.toFixed(2).padStart(5)).join(' ') }, ax = rot(j.O(c.epee), [0, 0, -1]), g = j.P(c.epee), e = a.ecuB; console.log(`${coup} ${but} ${(c.duel.t * 1000).toFixed(0).padStart(4)} ms main ${vu(g)} | milieu ${vu(mad(g, ax, .5))} | pointe ${vu(mad(g, ax, EPEE.pointe))} || écu ${vu(add(j.P(e), rot(j.O(e), [0, -.03, -.045])))} face ${[0, 1, 2].map(i => { const n = rot(j.O(e), [0, 0, -1]); return (i === 1 ? n[1] : i ? -dot(n, H) : dot(n, D)).toFixed(2) }).join(' ')} épée ${vu(j.P(a.epee))} → ${vu(mad(j.P(a.epee), rot(j.O(a.epee), [0, 0, -1]), .8))} but ${vu(k.but)} avantG ${vu(j.P(a.corps[IO.avantG]))}`) } }
  const e = (j.evts as any[]).slice(n0).find(e => ['taille', 'pare', 'lames'].includes(e.type) && e.qui === 0); L.push(e ? `${e.type}${e.zone ? ' ' + e.zone : ''}${e.fort ? ' juste' : ''} ${(e.force ?? 0).toFixed(2)}` : 'rien'); (j as any).libere?.() }
  console.log(coup.padEnd(7), but.padEnd(6), L.map(x => x.padEnd(20)).join(' | ')) }
