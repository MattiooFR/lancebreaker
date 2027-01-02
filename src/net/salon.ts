// Le salon : deux joueurs qui se retrouvent avec un code de quatre lettres. Il se rétablit tout seul après une coupure et cherche un chemin direct entre les deux ordinateurs.
import { Peer, type Signal } from './direct'
import { propreFiche, type Combat, type Fiche } from './fiche'
export const nouveauCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => 'ABCDEFGHJKLMNPRSTUVWXYZ'[b % 23]).join('')
export const propreCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
export const lien = (code: string) => { const u = new URL(location.href); u.search = `?salon=${code}`; u.hash = ''; return u.href }
const jeton = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
/** reconnaît cet onglet s'il perd la connexion ou recharge la page */
const pid = () => { try { return (sessionStorage['brise-lance:salon'] ||= jeton()) as string } catch { return jeton() } }
export type Fin = 'plein' | 'ailleurs' | 'injoignable' | 'parti'
export interface Suites { /** quelqu'un arrive, part, change de tenue ou se dit prêt */ change(): void; combat(c: Combat, hote: boolean): void; /** le combat en cours ne peut pas continuer */ rompu(): void; octets(a: Uint8Array): void; fini(f: Fin): void }
export class Salon {
  moi: Fiche; autre: Fiche | null = null; /** l'autre est relié en ce moment */ present = false; /** relié au salon */ relie = false; code: string
  private ws: WebSocket | null = null; private rang = 0; private hote = false; private essais = 0; /** début de la coupure */ private depuis = 0; private mort = false; private id = pid(); private pair: Peer | null = null; private pairDe = ''; private passe = 0; private pouls = 0; private muets = 0; /** appels abandonnés sans réponse */ private laches = 0; /** battements de trois secondes depuis le dernier signe de l'autre, en plein combat */ private tus = 0; /** dernier combat qu'on a quitté avant la fin */ private laisse = 0; private retard = 0; private vieCombat = ''
  /** `neuf` : on ouvre le salon ; si le code est déjà pris, on en tire un autre */
  constructor(code: string, private neuf: boolean, moi: Omit<Fiche, 'vie' | 'manche' | 'pret' | 'combat'>, private on: Suites) { this.code = code; this.moi = { ...moi, vie: jeton().slice(0, 36), manche: 0, pret: 0, combat: null }; this.ouvre() }
  /** numéro du prochain combat */ get prochain() { return Math.max(this.moi.manche, this.autre?.manche ?? 0) + 1 }
  get pret() { return this.moi.pret === this.prochain } get autrePret() { return this.present && this.autre?.pret === this.prochain }
  /** les messages du combat passent sans détour par le salon */ get direct() { return !!this.pair?.live }
  private ouvre() {
    const w = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${new URL('ws/', location.href).pathname}${this.code}?pid=${this.id}&neuf=${+this.neuf}`); w.binaryType = 'arraybuffer'
    /* une page figée pendant un chargement n'est pas une ligne coupée : on compte les questions sans réponse, pas les secondes (28/12/2026). On compte dès l'appel : passé pendant une coupure, il peut rester en suspens bien après le retour du réseau. Et on rappelle sans attendre `onclose`, que Chrome ne donne qu'au bout d'une minute quand plus rien ne répond (31/12/2026) */
    w.onopen = () => { this.muets = 0 }; this.muets = 0; clearInterval(this.pouls); this.pouls = window.setInterval(() => {
      /* l'autre ne reviendra plus : il renonce après deux minutes et demie, on l'attend trois minutes ; cinq si le salon le croit encore là, sa page est peut-être seulement cachée. Le salon reste ouvert */ if (this.relie && this.vieCombat && ++this.tus > (this.present ? 100 : 60)) { this.present = false; this.abandonne(); this.on.rompu() }
      if (this.muets++ > 3) { if (!w.readyState) this.laches++; w.close(); perdue(0) } else if (w.readyState === 1) w.send('p')
    }, 3000)
    w.onmessage = e => { if (w !== this.ws || this.mort) return; this.muets = 0; if (e.data instanceof ArrayBuffer) { this.tus = 0; this.on.octets(new Uint8Array(e.data)); return } const s = e.data as string; if (s === 'q') return; try { if (s[0] === '>') this.entend(JSON.parse(s.slice(1))); else this.serveur(JSON.parse(s)) } catch { /* message abîmé */ } }
    const perdue = (code: number) => {
      if (w !== this.ws || this.mort) return; this.ws = null; clearInterval(this.pouls); this.relie = false; if (code === 4001) { this.plein(); return } if (code === 4002 && !this.laches) { this.arrete('ailleurs'); return }
      /* un appel abandonné peut arriver au salon après celui qui a réussi, et prendre sa place : ce n'est pas un autre onglet, on la reprend */ if (code === 4002) this.laches--
      /* dix essais pour entrer ; pour retrouver un salon où l'on était, deux minutes et demie, le temps qu'une box redémarre : l'autre attend, et le combat avec lui. On compte en temps : Chrome espace lui-même les appels qui échouent. Sans réponse, la coupure a déjà quinze secondes */
      const n = performance.now(); if (!this.essais++) this.depuis = n - (code ? 0 : 15000); if (this.rang ? n - this.depuis > 150000 : this.essais > 10) { this.arrete('injoignable'); return } this.on.change(); setTimeout(() => { if (!this.mort && !this.ws) this.ouvre() }, code ? Math.min(2500, 300 * this.essais) : 300)
    }; w.onclose = e => perdue(e.code)
  }
  /** complet ; pour un salon qu'on ouvrait, le code était déjà pris : un autre */
  private plein() { if (!this.neuf) { this.arrete('plein'); return } clearInterval(this.pouls); const w = this.ws; this.code = nouveauCode(); this.ouvre(); w?.close() }
  private serveur(m: { k: string; moi?: number; ids?: number[] }) {
    if (m.k === 'plein') { this.plein(); return } if (m.k === 'ailleurs') { /* sinon, la fermeture suit */ if (!this.laches) this.arrete('ailleurs'); return } if (m.k !== 'salon' || !Array.isArray(m.ids)) return; if (!this.relie) this.tus = 0; this.essais = 0; this.relie = true; this.neuf = false; this.rang = m.moi ?? 0; const la = m.ids.length > 1; this.hote = Math.min(...m.ids) === this.rang; if (la) this.dis(); if (la !== this.present && !la) this.present = false; this.on.change()
  }
  /** ce que dit l'autre joueur */
  private entend(m: { k: string; f?: unknown; d?: Signal; n?: number }) {
    this.tus = 0; if (m.k === 'part') { this.arrete('parti'); return } if (m.k === 'stop') { if (this.vieCombat && m.n === this.moi.manche) { this.vieCombat = ''; this.on.rompu() } return } if (m.k === 'rtc' && m.d) { void this.joint().hear(m.d); return } if (m.k !== 'moi') return
    const f = propreFiche(m.f); if (!f) return; const neuf = !this.present || this.autre?.vie !== f.vie; this.autre = f; this.present = true; if (this.pairDe !== f.vie) { this.pair?.close(); this.pair = null; this.pairDe = f.vie; if (this.hote) this.joint() }
    // la page de l'autre a été rechargée : le combat qu'elle portait est perdu
    if (this.vieCombat && this.vieCombat !== f.vie) { this.vieCombat = ''; this.on.rompu() } if (neuf) { this.dis(); /* il était absent quand on a quitté le combat : il doit le savoir */ if (this.laisse) this.parle({ k: 'stop', n: this.laisse }) }
    if (!this.hote && f.combat && f.combat.manche > this.moi.manche && this.moi.pret === f.combat.manche) this.lance(f.combat); else this.accorde(); this.on.change()
  }
  /** les deux sont prêts pour le même combat : l'hôte le lance */
  private accorde() { const n = this.prochain, a = this.autre; if (!this.hote || !a || !this.present || this.moi.pret !== n || a.pret !== n) return; const T = ['aube', 'plomb', 'pluie', 'neige', 'nuit'] as const; this.moi.combat = { manche: n, graine: Math.floor(Math.random() * 1e6), temps: T[Math.floor(Math.random() * T.length)], sang: this.moi.sang && a.sang, ralenti: this.moi.ralenti && a.ralenti }; this.lance(this.moi.combat) }
  private lance(c: Combat) { this.moi.manche = c.manche; this.vieCombat = this.autre!.vie; this.tus = 0; this.dis(); this.on.combat(c, this.hote) }
  /** le combat est allé au bout */ repos() { this.vieCombat = '' }
  /** retour à l'atelier en plein combat : l'autre doit le savoir */ abandonne() { if (!this.vieCombat) return; this.vieCombat = ''; this.laisse = this.moi.manche; this.parle({ k: 'stop', n: this.laisse }) }
  veut(oui: boolean) { this.moi.pret = oui ? this.prochain : 0; this.dis(); this.accorde(); this.on.change() }
  /** nouvelle tenue, nouveau nom, nouveaux réglages : dit une fois que ça ne bouge plus */
  change(x: Partial<Pick<Fiche, 'nom' | 'look' | 'sang' | 'ralenti'>>) { Object.assign(this.moi, structuredClone(x)); clearTimeout(this.retard); /* changer d'armes, c'est n'être plus prêt */ if (x.look && this.moi.pret) { this.moi.pret = 0; this.dis(); this.on.change(); return } this.retard = window.setTimeout(() => this.dis(), 250) }
  private dis() { clearTimeout(this.retard); this.parle({ k: 'moi', f: this.moi }) }
  private parle(m: unknown) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)) }
  private joint() { return this.pair ??= new Peer(this.hote && typeof RTCPeerConnection === 'function', d => this.parle({ k: 'rtc', d }), a => { this.tus = 0; this.on.octets(a) }) }
  /** un message du combat : par le chemin direct s'il marche ; sinon par le salon, trente fois par seconde au plus */
  octets(a: Uint8Array) { const w = this.ws, d = this.pair, n = performance.now(); d?.send(a); if (!d?.live && n - this.passe > 25 && w?.readyState === 1 && w.bufferedAmount < 40000) { this.passe = n; w.send(a as Uint8Array<ArrayBuffer>) } }
  private arrete(f: Fin) { this.ferme(); this.on.fini(f) }
  quitte() { if (this.mort) return; this.parle({ k: 'part' }); this.ferme() }
  private ferme() { this.mort = true; clearInterval(this.pouls); clearTimeout(this.retard); this.relie = this.present = false; this.pair?.close(); this.ws?.close() }
}
