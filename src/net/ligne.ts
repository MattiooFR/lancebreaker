// La ligne entre les deux joueurs pendant un combat. Chez celui qui calcule (l'hôte), elle applique les ordres de l'invité et envoie l'image du combat ;
// chez l'invité, elle remplace la physique : elle rejoue ce qu'elle reçoit, avec juste assez de retard pour que ce soit fluide.
import type { Commande, Cote, Joute } from '../sim/joute'
import { qlog, qmul, conj, mul, clamp, type Q, type V3 } from '../sim/math'
import { IO } from '../sim/pose'
import { applique, ecrisImage, ecrisOrdres, entre, IMAGE, lisImage, lisOrdres, mancheDe, ORDRES, type Ordres, type Vue } from './format'
/** soixante envois par seconde ; sans nouvelles pendant SILENCE, le combat attend ; retard ajouté chez l'invité pour lisser les à-coups : RESERVE au plus */
const PAS = 1000 / 60, SILENCE = 1500, RESERVE = 200
const copie = (k: Commande): Commande => ({ ...k, vise: [...k.vise], regard: [...k.regard], pied: { ...k.pied, marche: [...k.pied.marche], but: k.pied.but && [...k.pied.but] } })
const calme = (k: Commande) => { k.allure = 0; k.couche = k.garde = k.descend = false; k.penche = 0; const p = k.pied; p.marche = [0, 0]; p.arme = p.garde = p.bond = p.heurt = false; p.coup = '' }
export class Ligne {
  /** ralenti en cours, reçu de l'hôte ; aller-retour mesuré, en ms */ k = 1; aller = 60; /** le signal du départ est donné */ parti = false
  private seq = 0; private envoi = -1e9; private entendu: number; private bonds = 0; private heurts = 0
  // hôte
  private ordres: Ordres | null = null; private faits: [number, number] | null = null; private file: { ms: number; k: Commande }[] = []; private recus = 0; private bond = false; private heurt = false
  // invité
  private vues: Vue[] = []; private base = Infinity; private gigue = 0; /** plus grand trou récent entre deux images */ private trou = PAS; private marge = 40; private heure = -Infinity; /** où elle serait sans attendre la dernière image */ private voulu = -Infinity; private evts: Vue['evts'] = []; private lus = 0; private der: { ms: number; quand: number } | null = null; private tete: { q: Q; w: V3 } | null = null
  /** `regles` : ce que les deux joueurs acceptent ; `horloge` : en ms (remplacée dans les essais) */
  constructor(readonly hote: boolean, readonly manche: number, readonly regles: { sang: boolean; ralenti: boolean }, private pars: (a: Uint8Array) => void, private horloge: () => number = () => performance.now()) { this.entendu = horloge() }
  /** depuis combien de temps l'autre se tait, en ms */ get silence() { return this.horloge() - this.entendu }
  /** l'autre ne répond plus : on l'attend */ get attend() { return this.silence > SILENCE }
  /** le combat est joué : on n'attend plus personne */ fini = false
  /** l'autre a chargé la lice : on l'a entendu au moins une fois */ la = false
  /** tient la ligne pendant qu'on regarde autre chose (le coup fatal revu) */ tient(j: Joute) { if (this.hote) this.calcule(j, 0, 1, true); else this.commande(j.cotes[0], this.horloge()) }
  /** un message binaire de l'autre joueur */
  recoit(a: Uint8Array) {
    if (mancheDe(a) !== this.manche) return; const n = this.horloge()
    if (a[0] === ORDRES && this.hote) { const o = lisOrdres(a); if (!o) return; this.entendu = n; this.la = true; if (this.ordres && o.seq <= this.ordres.seq) return; this.ordres = o; this.recus = Math.max(this.recus, o.recus); if (o.echo) this.aller += (clamp((n >>> 0) - o.echo - o.depuis, 0, 1000) - this.aller) * .1; const f = this.faits; if (f) { if (o.bonds !== f[0]) this.bond = true; if (o.heurts !== f[1]) this.heurt = true } this.faits = [o.bonds, o.heurts] }
    if (a[0] === IMAGE && !this.hote) {
      const v = lisImage(a); if (!v) return; this.entendu = n; this.la = true; const V = this.vues; if (V.some(x => x.seq === v.seq)) return
      // les faits arrivent dans l'ordre et une seule fois, même quand des messages se perdent
      for (let i = this.lus - v.premier; i >= 0 && i < v.evts.length; i++) { this.evts.push(v.evts[i]); this.lus++ }
      const e = n - v.ms; this.base = Math.min(this.base + .01, e); { /* un à-coup isolé compte peu, des à-coups répétés font reculer l'image */ const x = e - this.base, g = this.gigue; this.gigue = x > g ? g + (x - g) * .25 : g * .99 } if (v.ms < this.heure) return; let i = V.length; while (i && V[i - 1].seq > v.seq) i--; V.splice(i, 0, v); if (V.length > 90) V.shift(); if (!this.der || v.ms > this.der.ms) { /* arrivée après son heure : le trou est celui qu'on vient de voir */ if (this.der) this.trou = Math.max(PAS, this.trou * .99, Math.min(100, v.ms < this.voulu ? n - this.der.quand : v.ms - this.der.ms)); this.der = { ms: v.ms, quand: n } }
    }
  }
  /** un instant de jeu. Rend la durée écoulée dans le combat. */
  avance(j: Joute, h: number, dt: number, k: number, parti: boolean): number { return this.hote ? this.calcule(j, h, k, parti) : this.rejoue(j, dt) }
  private calcule(j: Joute, h: number, k: number, parti: boolean): number {
    const [A, B] = j.cotes, n = this.horloge(), seul = this.attend && !this.fini; this.parti = parti; if (seul) h = 0
    const o = this.ordres; if (o) { const c = B.cmd = copie(o.cmd); c.pied.bond = this.bond; c.pied.heurt = this.heurt; if (h > 0) this.bond = this.heurt = false; if (B.etat !== 'selle') c.descend = false } if (!parti || !o) calme(B.cmd)
    // celui qui calcule n'attend jamais ses propres gestes : pour ne pas l'avantager, ils partent avec la moitié du trajet de l'autre
    const voulu = A.cmd; A.cmd = this.retarde(voulu, n); j.avance(h); A.cmd = voulu; if (A.etat !== 'selle') voulu.descend = false
    if (n - this.envoi >= PAS - 3) { this.envoi = Math.max(this.envoi + PAS, n - PAS); this.pars(ecrisImage(j, { manche: this.manche, seq: ++this.seq, ms: n, k, parti, seul, recus: this.recus })) } return h
  }
  private retarde(k: Commande, n: number): Commande { const F = this.file, but = n - Math.min(80, this.aller / 2); F.push({ ms: n, k: copie(k) }); let bond = false, heurt = false; while (F.length > 1 && F[1].ms <= but) { const x = F.shift()!; bond ||= x.k.pied.bond; heurt ||= x.k.pied.heurt } const p = F[0].k, r = copie(p); r.pied.bond ||= bond; r.pied.heurt ||= heurt; p.pied.bond = p.pied.heurt = false; return r }
  private rejoue(j: Joute, dt: number): number {
    const n = this.horloge(), V = this.vues, A = j.cotes[0]; this.commande(A, n); if (!V.length) return 0
    const d = this.der!, r = this.trou + 4, but = clamp(r + this.gigue, 20, RESERVE); this.marge += clamp(but - this.marge, -.03 * dt * 1000, .3 * dt * 1000)
    // le trajet s'est allongé plus que la réserve ne peut absorber : il devient le trajet de référence. Et l'horloge ne dépasse jamais la dernière image reçue, sinon toutes les suivantes sont jetées comme trop vieilles et l'image reste figée (31/12/2026)
    this.base = Math.max(this.base, d.quand - d.ms + r - RESERVE); this.voulu = n - this.base - this.marge; const T = this.heure = Math.max(this.heure, Math.min(d.ms, this.voulu)); while (V.length > 2 && V[1].ms <= T) V.shift()
    const a = V[0], b = V[1] ?? a, f = b === a ? 0 : clamp((T - a.ms) / Math.max(1, b.ms - a.ms), 0, 1), t0 = j.t; applique(j, [entre(a.c[0], b.c[0], f), entre(a.c[1], b.c[1], f)]); j.t = Math.max(t0, a.t + (b.t - a.t) * f); this.k = a.k + (b.k - a.k) * f; this.parti ||= f < .5 ? a.parti : b.parti
    const E = this.evts; while (E.length && E[0].t <= j.t + 1e-3) j.evts.push(E.shift()!); if (A.etat !== 'selle') A.cmd.descend = false
    // la secousse du casque : vitesse de rotation de la tête, déduite de deux images
    const h = j.t - t0, q = j.O(A.corps[IO.tete]); if (h > 1e-4) { const w = this.tete ? mul(qlog(qmul(q, conj(this.tete.q))), 1 / h) : [0, 0, 0] as V3; this.tete = { q, w } } const w = this.tete?.w ?? [0, 0, 0]; j.W = () => w; return h
  }
  private commande(A: Cote, n: number) {
    const k = A.cmd; if (k.pied.bond) this.bonds++; if (k.pied.heurt) this.heurts++; k.pied.bond = k.pied.heurt = false; if (n - this.envoi < PAS - 3) return; this.envoi = Math.max(this.envoi + PAS, n - PAS)
    this.pars(ecrisOrdres(this.manche, { seq: ++this.seq, echo: this.der?.ms ?? 0, depuis: this.der ? n - this.der.quand : 0, recus: this.lus, bonds: this.bonds, heurts: this.heurts, cmd: k }))
  }
}
