// Les hommes à pied pèsent-ils leur poids ? Deux robots se battent, sans image : cadence des coups, bassin au-dessus des pieds, pieds qui glissent, à-coups de la lame hors des chocs.
// node scripts/lance-ts.mjs scripts/poids.ts [graines=1,2,3] [s=14] [adv=3] [mou=1 : ils marchent et se couvrent sans frapper]
import load from '@mujoco/mujoco'
import { Joute } from '../src/sim/joute'
import { Pilote } from '../src/jeu/ia'
import { TOURNOI } from '../src/jeu/adversaires'
import { enGarde } from '../src/sim/duel'
import { IO } from '../src/sim/pose'
import { EPEE } from '../src/sim/modele'
import { dot, len, mad, mul, rot, sub, type V3 } from '../src/sim/math'
const o = Object.fromEntries(process.argv.slice(2).filter(a => a.includes('=')).map(a => a.split('='))), mj = await load(), eq = { espece: 'cheval', taille: 1, lance: 'courtoisie', poids: 1 }, S = +(o.s ?? 14), H = 1 / 250
const L: Record<string, number[]> = {}, note = (k: string, v: number) => (L[k] ??= []).push(v), q = (k: string, p: number) => { const l = (L[k] ?? [0]).slice().sort((a, b) => a - b); return l[Math.min(l.length - 1, Math.floor(l.length * p))] }; let temps = 0, pas = 0, coups = 0, acoups = 0, vrilles = 0
for (const g of (o.graines ?? '1,2,3').split(',').map(Number)) {
  const j = new Joute(mj as any, [eq, eq] as any, 100 + g * 17, 4, true), [A, B] = j.cotes, car = TOURNOI[+(o.adv ?? 3)].car, P = [new Pilote({ ...car, adresse: .7 }, 5 + g), new Pilote(car, 60 + g)]; j.demembre = false; j.avance(1 / 60); j.cotes.forEach(c => j.desarconne(c)); let deb = -1
  const E = j.cotes.map(() => ({ w: [0, 0, 0] as V3, vb: [0, 0, 0] as V3, n: 0, u: [1, 1], pic: 0, t: 0, ph: '' }))
  while (j.t < 60 && (deb < 0 || j.t < deb + S)) {
    P[0].maj(j, A, B, true); P[1].maj(j, B, A, true); if (o.mou) for (const c of j.cotes) c.cmd.pied.arme = c.cmd.pied.heurt = false; for (const c of j.cotes) { const D = c.duel; D.vie = D.sang = 1; D.saigne = 0; D.plaque.tete = D.plaque.tronc = 1 }
    for (let i = 0; i < 4; i++) { j.avance(H)
      if (!j.cotes.every(c => enGarde(c) && c.duel.lame === 'main' && c.tG > .8)) continue; if (Math.hypot(j.P(A.corps[0])[0] - j.P(B.corps[0])[0], j.P(A.corps[0])[2] - j.P(B.corps[0])[2]) > 3.6) continue; if (deb < 0) deb = j.t; temps += H
      j.cotes.forEach((c, k) => { const e = E[k], D = c.duel, b = j.P(c.corps[0]), v = j.V(c.corps[0], b), F = ['D', 'G'].map(s => j.P(c.corps[IO['pied' + s]])), d: V3 = [F[1][0] - F[0][0], 0, F[1][2] - F[0][2]], r: V3 = [b[0] - F[0][0], 0, b[2] - F[0][2]], s = Math.max(0, Math.min(1, dot(r, d) / Math.max(1e-6, dot(d, d))))
        note('appui', len(sub(r, mul(d, s)))); note('ecart', len(d)); note('hauteur', b[1]); note('vit', Math.hypot(v[0], v[2])); if (e.n) note('acc', Math.hypot(v[0] - e.vb[0], v[2] - e.vb[2]) / H); e.vb = v
        c.pieds.forEach((f, i) => { const x = c.corps[IO['pied' + 'DG'[i]]], vp = j.V(x, j.P(x)); if (f.u >= 1) note('glisse', Math.hypot(vp[0], vp[2])); else note('vole', Math.hypot(vp[0], vp[2])); if (f.u < e.u[i]) pas++; e.u[i] = f.u })
        const w = j.W(c.epee), ax = rot(j.O(c.epee), [0, 0, -1]), choc = j.evts.slice(-12).some(x => ['taille', 'pare', 'lames', 'heurt'].includes(x.type) && j.t - x.t < .16); if (e.n && !choc) { const dw = mul(sub(w, e.w), 1 / H), tr = dot(dw, ax), al = len(mad(dw, ax, -tr)); if (D.phase !== 'frappe') { note('alame', al); note('avrille', Math.abs(tr)); if (al > 900) acoups++; if (Math.abs(tr) > 2500) vrilles++ } } e.w = w
        const pt = len(sub(j.V(c.epee, mad(j.P(c.epee), ax, EPEE.pointe)), v)); if (D.phase !== e.ph) { if (D.phase === 'arme') e.t = j.t; if (D.phase === 'frappe') { coups++; e.pic = 0; note('arme', j.t - e.t); e.t = j.t } if (e.ph === 'frappe') { note('pic', e.pic); note('frappe', j.t - e.t) } e.ph = D.phase } if (D.phase === 'frappe') e.pic = Math.max(e.pic, pt); e.n++ }) } }
  j.libere() }
const n = (x: number, d = 2) => x.toFixed(d), T2 = temps * 2
console.log(`${n(temps, 0)} s au contact · coups ${n(coups / temps)}/s à deux · armé ${n(q('arme', .5))} s · frappe ${n(q('frappe', .5))} s · pointe ${n(q('pic', .5), 1)} m/s (max ${n(q('pic', 1), 1)})
bassin hors des pieds : ${n(q('appui', .5) * 100, 0)} cm au milieu, ${n(q('appui', .95) * 100, 0)} cm au pire (95 %) · écart des pieds ${n(q('ecart', .5) * 100, 0)} / ${n(q('ecart', .95) * 100, 0)} cm · hauteur ${n(q('hauteur', .05))} à ${n(q('hauteur', .95))} m
bassin : vitesse ${n(q('vit', .5))} / ${n(q('vit', .95))} m/s · accélération ${n(q('acc', .5), 1)} / ${n(q('acc', .95), 1)} m/s² · pas ${n(pas / T2)}/s par homme, pied en l'air à ${n(q('vole', .95), 1)} m/s, pied posé qui glisse à ${n(q('glisse', .5) * 100, 0)} / ${n(q('glisse', .95) * 100, 0)} cm/s
lame hors des chocs et des frappes : accélération ${n(q('alame', .5), 0)} / ${n(q('alame', .99), 0)} rad/s² · à-coups ${n(acoups * H / T2 * 1000, 1)} ms/s · vrille ${n(q('avrille', .5), 0)} / ${n(q('avrille', .99), 0)} rad/s², à-coups ${n(vrilles * H / T2 * 1000, 1)} ms/s`)
