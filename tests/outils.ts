// Outils communs aux essais sans écran : piloter une passe et la suivre jusqu'au bout.
import type { MainModule } from '@mujoco/mujoco'
import { Joute, type Cote } from '../src/sim/joute'
import { MONTURES, type Espece } from '../src/sim/allure'
import { add, conj, ID, mul, qmul, rot, rx, rz, slerp, sub, type Q, type V3 } from '../src/sim/math'
import type { TypeLance } from '../src/sim/modele'
export const ESPECES: Espece[] = ['cheval', 'poney', 'vache', 'taureau']
export const ARMES: TypeLance[] = ['courtoisie', 'guerre', 'legere', 'acier', 'masse', 'marteau', 'epee', 'balai', 'baguette']
export interface Camp { espece?: Espece; lance?: TypeLance; taille?: number; poids?: number; vise?: [number, number]; allure?: number; garde?: number; penche?: number; adresse?: number }
export interface Passe { graine?: number; depart?: number; /** vitesse de départ, pour ne simuler que la rencontre */ elan?: number; a?: Camp; b?: Camp; attente?: number }
const un = (c: Camp = {}) => ({ espece: c.espece ?? 'cheval' as Espece, taille: c.taille ?? 1, lance: c.lance ?? 'courtoisie' as TypeLance, poids: c.poids ?? 1 })
export const ecart = (j: Joute) => Math.abs(j.P(j.cotes[0].corps[2])[2] - j.P(j.cotes[1].corps[2])[2])
export function prepare(mj: MainModule, o: Passe): Joute { const j = new Joute(mj, [un(o.a), un(o.b)], o.graine ?? 1, o.depart ?? 44); if (o.elan) (j as any).elance?.(o.elan); return j }
/** les ordres qu'un joueur appliqué donnerait à cet instant */
export function ordonne(j: Joute, o: Passe) {
  j.cotes.forEach((c: Cote, i) => { const k = (i ? o.b : o.a) ?? {}, d = ecart(j), h = c.cmd; h.allure = j.t > (o.attente ?? .3) || o.elan ? k.allure ?? 1 : 0; h.couche = d < 36 && c.dernier < 0; h.vise = k.vise ?? [-.05, .06]; h.garde = !!k.garde && d < k.garde && c.dernier < 0; h.penche = k.penche && d < 14 && c.dernier < 0 ? k.penche : 0; h.regard = [Math.min(.55, Math.atan2(1.46, Math.max(1, d))), 0] })
}
/** déroule la passe jusqu'à `apres` secondes après le premier choc (ou `max` secondes en tout) */
export function deroule(j: Joute, o: Passe, apres = 5, max = 24, vu?: (j: Joute) => void) {
  let t0 = -1, lu = 0; while (j.t < max) { ordonne(j, o); j.avance(1 / 60); vu?.(j); for (; lu < j.evts.length; lu++) if (t0 < 0 && j.evts[lu].type === 'touche') t0 = j.evts[lu].t; if (t0 >= 0 && j.t > t0 + apres) break; if (!Number.isFinite(j.qpos[0]) || !Number.isFinite(j.qpos[1])) break } return t0
}
/** os de la monture posés comme à l'écran */
export function osMonture(j: Joute, c: Cote) {
  const m = MONTURES[c.eq.espece], s = c.eq.taille, noms = m.os.map(o => o.nom), R = j.os(c), A = c.pattes.angles, E = c.pattes.ecart, Ec = qmul(conj(R.q), j.O(c.cou)), Et = qmul(conj(j.O(c.cou)), j.O(c.crane)), f = [.42, .33, .25], p: V3[] = [], q: Q[] = []
  m.os.forEach((o, i) => { const a = o.parent ? noms.indexOf(o.parent) : -1, n = o.nom, h = o.tete as V3; let l: Q = ID, d: V3 = [0, 0, 0]; if (n.startsWith('enc')) l = slerp(ID, Ec, f[+n[3] - 1]); else if (n === 'tete') l = Et; else { const w = A.get(n); if (w) l = rx(w); const z = E.get(n); if (z) l = qmul(rz(z), l); const gl = c.pattes.glisse.get(n); if (gl) d = gl }
    if (a < 0) { p[i] = add(R.p, rot(R.q, mul(h, s))); q[i] = R.q } else { q[i] = qmul(q[a], l); p[i] = add(p[a], rot(q[a], mul(add(sub(h, m.os[a].tete as V3), d), s))) } })
  return { noms, p, q, bout: (n: string): V3 => { const i = noms.indexOf(n), o = m.os[i]; return add(p[i], rot(q[i], mul(sub(o.bout as V3, o.tete as V3), s))) }, os: m.os, s }
}
