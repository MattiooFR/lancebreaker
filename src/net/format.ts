// Duel en ligne : un seul ordinateur calcule le combat. Il envoie à l'autre où est chaque os, l'état des deux combattants et ce qui vient de se passer ;
// l'autre lui renvoie ses ordres. Chacun se voit au départ du même côté que dans une partie seul : chez l'invité, le monde fait un demi-tour et les camps s'échangent.
import { repos } from '../sim/allure'
import type { Commande, Cote, Evt, Joute } from '../sim/joute'
import { IO, OS, PLI } from '../sim/pose'
import { LISTE, MORCEAUX, type Morceau } from '../sim/modele'
import { ZONES, type Taille } from '../sim/duel'
import type { Geste } from '../sim/gestes'
import { clamp, conj, irot, qmul, sub, type Q, type V3 } from '../sim/math'

const ETATS = ['selle', 'chute', 'sol', 'ko'] as const, LAMES = ['fourreau', 'sort', 'main', 'perdue'] as const, PHASES = ['garde', 'arme', 'frappe', 'retour', 'heurt'] as const, COUPS: Taille[] = ['droite', 'gauche', 'haut', 'bas', 'estoc']
const GESTES: Geste[] = ['assis', 'encaisse', 'vacille', 'accroche', 'victoire', 'vole', 'traine', 'roule', 'souffle', 'retourne', 'quatre', 'genou', 'debout', 'redresse', 'assoit', 'inerte', 'garde', 'descend']
const EVTS = new Set<Evt['type']>(['taille', 'pare', 'lames', 'siffle', 'tranche', 'degaine', 'garde', 'pas', 'ecuBrise', 'mort', 'reprend', 'volte', 'droit', 'heurt', 'touche', 'brise', 'glisse', 'desarconne', 'sol', 'pose', 'lache', 'trebuche', 'releve', 'agrippe', 'sauve', 'cabre', 'ecart', 'descend', 'atterrit'])
/** nombres qui glissent d'une image à l'autre, puis ceux qui sautent (compteurs, chronomètres remis à zéro) */
const GLISSE = ['phase', 'vit', 'tour', 'choc', 'sonne', 'fatigue', 'abaisse', 'peur', 'longueur'] as const, SAUTE = ['boucle', 'passes', 'dernier', 'tEtat', 'tG', 'traine'] as const
const D_GLISSE = ['ecuPv', 'ecuBras', 'vie', 'sang', 'saigne', 'vigueur'] as const, D_SAUTE = ['t', 'tMort', 'ouvert', 'tHeurt', 'portes', 'usure'] as const, POSE = ['tors', 'pen', 'roul'] as const
const BAL = Object.keys(repos()), NB = BAL.length, NG = GLISSE.length + D_GLISSE.length + POSE.length + 1 /* cap */, NS = SAUTE.length + D_SAUTE.length + 2 /* sens */
/** dans l'allure, les pieds posés sont des lieux du monde : p et r en z, k et l en x */
const MONDE = BAL.map(k => /^[prkl]\d$/.test(k))
/** articulations d'un camp : adresse et nombre de valeurs (7 : corps libre, 4 : rotule, 1 : charnière) */
type Art = [number, 7 | 4 | 1]
const arts = new WeakMap<Cote, Art[]>()
const articule = (c: Cote): Art[] => { let a = arts.get(c); if (!a) arts.set(c, a = [[c.qa[0], 7], ...OS.slice(1).map((n, i): Art => [c.qa[i + 1], PLI[n] ? 1 : 4]), [c.ecuQ, 4], [c.troncQ, 7], [c.couQ, 4], [c.craneQ, 4], [c.lanceQ, 7], [c.epeeQ, 7]]); return a }
const TAILLES: (7 | 4 | 1)[] = [7, ...OS.slice(1).map((n): 4 | 1 => PLI[n] ? 1 : 4), 4, 7, 4, 4, 7, 7], NQ = TAILLES.reduce<number>((a, b) => a + b, 0)

export interface Etat { q: Float32Array; bal: Float32Array; g: Float32Array; s: Float32Array; /** armure puis chair, zone par zone */ zones: Float32Array; etat: number; geste: number; phase: number; type: number; lame: number; bits: number; coupe: number; restes: (Float32Array | null)[] }
/** un instant du combat, vu par l'invité ; `ms` : horloge de celui qui calcule ; `k` : ralenti en cours ; `seul` : il attend l'autre */
export interface Vue { seq: number; ms: number; t: number; k: number; parti: boolean; seul: boolean; c: [Etat, Etat]; premier: number; evts: Evt[] }
export const IMAGE = 0, ORDRES = 1
const PLACE = 4096

class Plume {
  v = new DataView(new ArrayBuffer(PLACE)); o = 0
  u8(x: number) { this.v.setUint8(this.o, x); this.o++ } u16(x: number) { this.v.setUint16(this.o, x); this.o += 2 } u32(x: number) { this.v.setUint32(this.o, x >>> 0); this.o += 4 } f(x: number) { this.v.setFloat32(this.o, x); this.o += 4 } i16(x: number) { this.v.setInt16(this.o, clamp(Math.round(x), -32767, 32767)); this.o += 2 }
  fini() { return new Uint8Array(this.v.buffer, 0, this.o) }
}
class Oeil {
  v: DataView; o = 0
  constructor(readonly a: Uint8Array) { this.v = new DataView(a.buffer, a.byteOffset, a.byteLength) }
  u8() { return this.v.getUint8(this.o++) } u16() { const x = this.v.getUint16(this.o); this.o += 2; return x } u32() { const x = this.v.getUint32(this.o); this.o += 4; return x } f() { const x = this.v.getFloat32(this.o); this.o += 4; return x } i16() { const x = this.v.getInt16(this.o); this.o += 2; return x }
}
const ANGLE = 8000, UN = 32767
function art(w: Plume, q: ArrayLike<number>, a: number, n: number) { if (n === 7) { for (let i = 0; i < 3; i++) w.f(q[a + i]); a += 3; n = 4 } if (n === 4) for (let i = 0; i < 4; i++) w.i16(q[a + i] * UN); else w.i16(q[a] * ANGLE) }
/** lit une articulation ; un corps libre fait le demi-tour du monde : x et z changent de signe, l'orientation tourne avec */
function lisArt(r: Oeil, q: Float32Array, a: number, n: number) {
  if (n === 7) { q[a] = -r.f(); q[a + 1] = r.f(); q[a + 2] = -r.f(); const w = r.i16() / UN, x = r.i16() / UN, y = r.i16() / UN, z = r.i16() / UN; q[a + 3] = -y; q[a + 4] = z; q[a + 5] = w; q[a + 6] = -x }
  else if (n === 4) for (let i = 0; i < 4; i++) q[a + i] = r.i16() / UN; else q[a] = r.i16() / ANGLE
}
function camp(w: Plume, j: Joute, c: Cote) {
  const D = c.duel, C = c as unknown as Record<string, number>, X = D as unknown as Record<string, number>
  for (const [a, n] of articule(c)) art(w, j.qpos, a, n); for (const k of BAL) w.f(c.bal[k])
  for (const k of GLISSE) w.f(C[k]); for (const k of D_GLISSE) w.f(X[k]); for (const k of POSE) w.f(D.ici[k]); w.f(c.cap % (2 * Math.PI)); for (const k of SAUTE) w.f(C[k]); for (const k of D_SAUTE) w.f(X[k]); w.f(c.sens ? c.sens[0] : NaN); w.f(c.sens ? c.sens[2] : NaN)
  for (const z of ZONES) w.u8(Math.round(clamp(D.plaque[z], 0, 1) * 255)); for (const z of ZONES) w.u8(Math.round(clamp(D.chair[z], 0, 1) * 255))
  w.u8(ETATS.indexOf(c.etat)); w.u8(GESTES.indexOf(c.geste)); w.u8(PHASES.indexOf(D.phase)); w.u8(COUPS.indexOf(D.type)); w.u8(LAMES.indexOf(D.lame)); w.u8(+c.brisee | +c.tient << 1 | +c.descendu << 2 | +D.actif << 3 | +D.mort << 4 | +!!D.fl << 5); w.u8(D.coupe)
  LISTE.forEach((m, i) => { if (D.coupe & 1 << i) art(w, j.qpos, c.restes[m].q, 7) })
}
function lisCamp(r: Oeil): Etat {
  const F = (n: number) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r.f(); return a }, q = new Float32Array(NQ); let a = 0; for (const n of TAILLES) { lisArt(r, q, a, n); a += n }
  const bal = F(NB); for (let i = 0; i < NB; i++) if (MONDE[i]) bal[i] = -bal[i]; const g = F(NG), s = F(NS); g[NG - 1] -= Math.PI; s[NS - 2] = -s[NS - 2]; s[NS - 1] = -s[NS - 1]; const zones = new Float32Array(ZONES.length * 2); for (let i = 0; i < zones.length; i++) zones[i] = r.u8() / 255
  const e: Etat = { q, bal, g, s, zones, etat: r.u8(), geste: r.u8(), phase: r.u8(), type: r.u8(), lame: r.u8(), bits: r.u8(), coupe: r.u8(), restes: [] }; if (!ETATS[e.etat] || !GESTES[e.geste] || !PHASES[e.phase] || !COUPS[e.type] || !LAMES[e.lame]) throw new Error('état inconnu')
  LISTE.forEach((_, i) => { if (!(e.coupe & 1 << i)) { e.restes[i] = null; return } const x = e.restes[i] = new Float32Array(7); lisArt(r, x, 0, 7) }); for (const x of q) if (!Number.isFinite(x)) throw new Error('place inconnue'); return e
}
const court = (x: number) => Math.round(x * 1000) / 1000, vecteur = (v: V3): V3 => [court(v[0]), court(v[1]), court(v[2])]
const abrege = (e: Evt): Evt => { const x: any = { ...e, t: court(e.t), pos: vecteur(e.pos) }; if (e.n) x.n = vecteur(e.n); if (e.dir) x.dir = vecteur(e.dir); for (const k of ['force', 'vitesse', 'sang', 'fort'] as const) if (typeof x[k] === 'number') x[k] = court(x[k]); return x }
const est3 = (v: unknown): v is V3 => Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x)), tourne = (v: V3): V3 => [-v[0], v[1], -v[2]]
function retourne(e: any): Evt {
  if (!e || !EVTS.has(e.type) || e.qui !== 0 && e.qui !== 1 || !Number.isFinite(e.t) || !est3(e.pos) || e.n && !est3(e.n) || e.dir && !est3(e.dir) || e.morceau && !LISTE.includes(e.morceau)) throw new Error('fait inconnu')
  const x: Evt = { ...e, qui: 1 - e.qui, pos: tourne(e.pos) }; if (e.n) x.n = tourne(e.n); if (e.dir) x.dir = tourne(e.dir); if (e.cible === 0 || e.cible === 1) x.cible = 1 - e.cible; return x
}
/** faits trop nombreux pour un seul envoi : le reste part avec le suivant */ const PAQUET = 12
const plume = new Plume(), encre = new TextEncoder(), lunettes = new TextDecoder()
/** l'instant présent, prêt à partir ; `recus` : combien de faits l'autre a déjà reçus */
export function ecrisImage(j: Joute, o: { manche: number; seq: number; ms: number; k: number; parti: boolean; seul: boolean; recus: number }): Uint8Array {
  const w = plume; w.o = 0; w.u8(IMAGE); w.u8(o.manche); w.u32(o.seq); w.u32(o.ms); w.f(j.t); w.f(o.k); w.u8(+o.parti | +o.seul << 1); for (const c of j.cotes) camp(w, j, c)
  const E = j.evts.slice(o.recus, o.recus + PAQUET); w.u16(o.recus); if (E.length) { const s = encre.encode(JSON.stringify(E.map(abrege))); if (w.o + s.length <= PLACE) { new Uint8Array(w.v.buffer).set(s, w.o); w.o += s.length } } return w.fini()
}
export const mancheDe = (a: Uint8Array) => a.length > 1 ? a[1] : -1
export function lisImage(a: Uint8Array): Vue | null {
  try { const r = new Oeil(a); if (r.u8() !== IMAGE) return null; r.u8(); const seq = r.u32(), ms = r.u32(), t = r.f(), k = r.f(), b = r.u8(), H = lisCamp(r), I = lisCamp(r), premier = r.u16(), reste = a.subarray(r.o), evts = reste.length ? (JSON.parse(lunettes.decode(reste)) as unknown[]).map(retourne) : []; if (!Number.isFinite(t) || !Number.isFinite(k)) return null; return { seq, ms, t, k, parti: !!(b & 1), seul: !!(b & 2), c: [I, H], premier, evts } } catch { return null }
}
/** entre deux instants reçus */
export function entre(a: Etat, b: Etat, f: number): Etat {
  const L = (x: Float32Array, y: Float32Array) => { const z = new Float32Array(x.length); for (let i = 0; i < z.length; i++) z[i] = x[i] + (y[i] - x[i]) * f; return z }
  const angles = (z: Float32Array, x: Float32Array, y: Float32Array, o: number) => { let d = 0; for (let i = 0; i < 4; i++) d += x[o + i] * y[o + i]; const s = d < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { z[o + i] = x[o + i] + (y[o + i] * s - x[o + i]) * f; l += z[o + i] ** 2 } l = Math.sqrt(l) || 1; for (let i = 0; i < 4; i++) z[o + i] /= l }
  const q = L(a.q, b.q); let o = 0; for (const n of TAILLES) { if (n > 1) angles(q, a.q, b.q, o + n - 4); o += n } const g = L(a.g, b.g), i = NG - 1; let d = b.g[i] - a.g[i]; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); g[i] = a.g[i] + d * f
  return { ...(f < .5 ? a : b), q, bal: L(a.bal, b.bal), g, restes: LISTE.map((_, i) => { const x = a.restes[i], y = b.restes[i]; if (!x || !y) return f < .5 ? x : y; const z = L(x, y); angles(z, x, y, 3); return z }) }
}
/** pose les deux combattants dans la joute de l'invité, comme si elle venait d'être calculée ici */
export function applique(j: Joute, c2: [Etat, Etat]) {
  if (!j.xpos.byteLength) j.vues(); const Q = j.qpos, neufs: [Cote, Morceau][] = []
  j.cotes.forEach((c, i) => {
    const e = c2[i], D = c.duel, C = c as unknown as Record<string, number>, X = D as unknown as Record<string, number>; let o = 0; for (const [a, n] of articule(c)) { for (let k = 0; k < n; k++) Q[a + k] = e.q[o + k]; o += n } BAL.forEach((k, n) => { c.bal[k] = e.bal[n] })
    o = 0; for (const k of GLISSE) C[k] = e.g[o++]; for (const k of D_GLISSE) X[k] = e.g[o++]; for (const k of POSE) D.ici[k] = e.g[o++]; c.cap = e.g[o]; o = 0; for (const k of SAUTE) C[k] = e.s[o++]; for (const k of D_SAUTE) X[k] = e.s[o++]; c.sens = Number.isNaN(e.s[o]) ? null : [e.s[o], 0, e.s[o + 1]]
    ZONES.forEach((z, n) => { D.plaque[z] = e.zones[n]; D.chair[z] = e.zones[ZONES.length + n] }); c.etat = ETATS[e.etat]; c.geste = GESTES[e.geste]; D.phase = PHASES[e.phase]; D.type = COUPS[e.type]; D.lame = LAMES[e.lame]; const b = e.bits; c.brisee = !!(b & 1); c.tient = !!(b & 2); c.descendu = !!(b & 4); D.actif = !!(b & 8); D.mort = !!(b & 16); D.fl = b & 32 ? D.fl ?? { t: 0, d: [0, 0, 0], f: 0, haut: 0, vrille: 0 } : null
    LISTE.forEach((m, n) => { const r = e.restes[n]; if (!r) return; const R = c.restes[m]; for (let k = 0; k < 7; k++) Q[R.q + k] = r[k]; if (!(D.coupe & 1 << n)) neufs.push([c, m]) }); D.coupe = e.coupe
  })
  j.mj.mj_kinematics(j.m, j.d); if (!neufs.length) return
  // un membre vient d'être tranché : l'os de rechange prend la place de l'os d'origine, plié comme il l'était
  const m = j.m as any; for (const [c, k] of neufs) { const R = c.restes[k], os = MORCEAUX[k].map(o => IO[o]); os.forEach((o, i) => { c.corps[o] = R.b[i] }); if (os[1] === undefined) continue; const b0 = c.tige[os[0]], b1 = c.tige[os[1]], O0 = j.O(b0), p = irot(O0, sub(j.P(b1), j.P(b0))), q = qmul(conj(O0), j.O(b1)); for (let i = 0; i < 3; i++) m.body_pos[R.b[1] * 3 + i] = p[i]; for (let i = 0; i < 4; i++) m.body_quat[R.b[1] * 4 + i] = q[i] } j.mj.mj_kinematics(j.m, j.d)
}

/** ce que l'invité renvoie : ses ordres, combien de faits il a reçus, et l'heure de la dernière image pour mesurer l'aller-retour */
export interface Ordres { seq: number; echo: number; depuis: number; recus: number; bonds: number; heurts: number; cmd: Commande }
export function ecrisOrdres(manche: number, o: Ordres): Uint8Array {
  const w = plume, k = o.cmd, p = k.pied; w.o = 0; w.u8(ORDRES); w.u8(manche); w.u32(o.seq); w.u32(o.echo); w.u16(Math.min(65535, Math.round(o.depuis))); w.u16(o.recus); w.u8(o.bonds & 255); w.u8(o.heurts & 255); w.u8(+k.couche | +k.garde << 1 | +k.libre << 2 | +k.descend << 3 | +p.arme << 4 | +p.garde << 5 | +!!p.but << 6); w.u8(p.coup ? COUPS.indexOf(p.coup) + 1 : 0)
  for (const x of [k.allure, ...k.vise, k.penche, ...k.regard, ...p.marche, p.cap % (2 * Math.PI), p.haut, p.cote ?? 0, ...(p.but ?? [0, 0, 0])]) w.f(x); return w.fini()
}
/** ordres reçus, remis dans le monde de celui qui calcule et ramenés à ce qu'un joueur a le droit de demander */
export function lisOrdres(a: Uint8Array): Ordres | null {
  try {
    const r = new Oeil(a); if (r.u8() !== ORDRES) return null; r.u8(); const seq = r.u32(), echo = r.u32(), depuis = r.u16(), recus = r.u16(), bonds = r.u8(), heurts = r.u8(), b = r.u8(), coup = r.u8(), [allure, vx, vy, penche, r0, r1, m0, m1, cap, haut, cote, x, y, z] = Array.from({ length: 14 }, () => { const v = r.f(); if (!Number.isFinite(v)) throw new Error('ordre illisible'); return v }), n = Math.max(1, Math.hypot(m0, m1))
    return { seq, echo, depuis, recus, bonds, heurts, cmd: { allure: clamp(allure, 0, 1.06), couche: !!(b & 1), garde: !!(b & 2), vise: [clamp(vx, -.45, .45), clamp(vy, -.12, .58)], penche: clamp(penche, -1, 1), regard: [clamp(r0, -1.6, 1.6), clamp(r1, -1.2, 1.2)], libre: !!(b & 4), descend: !!(b & 8), pied: { marche: [m0 / n, m1 / n], cap: cap + Math.PI, but: b & 64 ? [-x, y, -z] : null, coup: COUPS[coup - 1] ?? '', arme: !!(b & 16), garde: !!(b & 32), haut: clamp(haut, -1, 1), cote: clamp(cote, -1, 1), bond: false, heurt: false } } }
  } catch { return null }
}
export type { Q }
