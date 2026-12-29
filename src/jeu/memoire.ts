// Magnétoscope : garde les dernières secondes de physique et les rejoue avec les mêmes personnages, sous d'autres angles.
import { Joute, type Cote, type Evt } from '../sim/joute'
import type { Balance } from '../sim/allure'
import type { Duel } from '../sim/duel'
import { LISTE, MORCEAUX } from '../sim/modele'
import { IO } from '../sim/pose'
import type { Q, V3 } from '../sim/math'
interface Etatc { phase: number; vit: number; bal: Balance; brisee: boolean; longueur: number; peur: number; tient: boolean; etat: Cote['etat']; cap: number; duel: Pick<Duel, 'ecuBras' | 'ecuPv' | 'lame' | 'coupe' | 'saigne' | 'mort'> }
interface Cliche { t: number; p: Float32Array; q: Float32Array; c: [Etatc, Etatc] }
export class Memoire {
  s: Cliche[] = []; evts: Evt[] = []; private der = -1
  constructor(readonly j: Joute, readonly duree = 9) { }
  note() { const j = this.j, d = Math.abs(j.P(j.cotes[0].corps[2])[2] - j.P(j.cotes[1].corps[2])[2]), aPied = j.cotes.every(c => c.etat !== 'selle'), pas = d < 7 ? aPied ? .008 : .004 : .016; if (j.t - this.der < pas) return; this.der = j.t; const E = (c: Cote): Etatc => ({ phase: c.phase, vit: c.vit, bal: { ...c.bal }, brisee: c.brisee, longueur: c.longueur, peur: c.peur, tient: c.tient, etat: c.etat, cap: c.cap, duel: { ecuBras: c.duel.ecuBras, ecuPv: c.duel.ecuPv, lame: c.duel.lame, coupe: c.duel.coupe, saigne: c.duel.saigne, mort: c.duel.mort } }); this.s.push({ t: j.t, p: Float32Array.from(j.xpos), q: Float32Array.from(j.xquat), c: [E(j.cotes[0]), E(j.cotes[1])] }); while (this.s.length > 2 && this.s[0].t < j.t - this.duree) this.s.shift() }
}
/** se comporte comme une joute en cours, mais lit le passé */
export class Rejeu {
  cotes: [Cote, Cote]; t = 0; private a!: Cliche; private b!: Cliche; private f = 0
  constructor(readonly m: Memoire) { this.cotes = m.j.cotes.map(c => Object.create(c)) as [Cote, Cote] }
  va(t: number) { const s = this.m.s; this.t = t; let i = s.findIndex(x => x.t > t); if (i < 0) i = s.length - 1; i = Math.max(1, i); this.a = s[i - 1]; this.b = s[i]; this.f = Math.min(1, Math.max(0, (t - this.a.t) / Math.max(1e-6, this.b.t - this.a.t))); this.cotes.forEach((c, k) => { const A = this.a.c[k], B = this.b.c[k], f = this.f, l = (x: number, y: number) => x + (y - x) * f, bal = { ...A.bal }; for (const n in bal) (bal as any)[n] = l((A.bal as any)[n], (B.bal as any)[n]); const live = Object.getPrototypeOf(c) as Cote, corps = [...live.tige]; LISTE.forEach((m, i) => { if (A.duel.coupe & 1 << i) MORCEAUX[m].forEach((o, n) => { corps[IO[o]] = live.restes[m].b[n] }) }); Object.assign(c, { corps, cap: A.cap, duel: { ...live.duel, ...A.duel }, phase: l(A.phase, B.phase), vit: l(A.vit, B.vit), bal, brisee: A.brisee, longueur: A.longueur, peur: A.peur, tient: A.tient, etat: A.etat }) }) }
  P = (b: number): V3 => { const A = this.a.p, B = this.b.p, f = this.f, o = b * 3; return [A[o] + (B[o] - A[o]) * f, A[o + 1] + (B[o + 1] - A[o + 1]) * f, A[o + 2] + (B[o + 2] - A[o + 2]) * f] }
  O = (b: number): Q => { const A = this.a.q, B = this.b.q, f = this.f, o = b * 4, s = A[o] * B[o] + A[o + 1] * B[o + 1] + A[o + 2] * B[o + 2] + A[o + 3] * B[o + 3] < 0 ? -1 : 1, q = [0, 1, 2, 3].map(i => A[o + i] + (B[o + i] * s - A[o + i]) * f), l = Math.hypot(...q) || 1; return q.map(x => x / l) as Q }
  os(c: Cote) { return Joute.prototype.os.call(this as unknown as Joute, c) }
}
