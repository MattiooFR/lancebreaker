// Le salon sans réseau : le vrai code du serveur (worker/index.js) et de vrais « Salon », reliés par de fausses prises qu'on coupe quand on veut. Le temps est celui de vitest (vi.useFakeTimers).
import { vi } from 'vitest'
/** la ligne d'un joueur. `trajet` : aller simple, en ms ; `coupe` : plus rien ne passe ; `muette` : la coupure ne se voit pas, les appels restent sans réponse au lieu d'échouer aussitôt ; `fantome` : après le retour du réseau, le temps que met le serveur à apprendre qu'une prise était morte ; `tardif` : un appel abandonné pendant la coupure arrive quand même au serveur, tant de ms après le retour (0 : jamais) */
export interface Reseau { trajet: number; coupe: boolean; muette: boolean; fantome: number; tardif: number; /** appels refusés de suite : Chrome les espace lui-même ; mesuré le 31/12/2026 : une seconde en tout sur les onze premiers, puis plus d'une seconde par appel */ echecs: number; prises: Set<FausseWS> }
export const ligne = (): Reseau => ({ trajet: 20, coupe: false, muette: false, fantome: 3000, tardif: 0, echecs: 0, prises: new Set() })
export const lignes: Record<string, Reseau> = {}, salons = new Map<string, { s: any; pret: unknown }>()
type Colis = { d?: string | Uint8Array; fin?: number }
/** le salon de ce code, côté serveur */
function salon(code: string, Salon: any) {
  let x = salons.get(code); if (x) return x; const L: Bout[] = [], garde = new Map<string, unknown>(); x = { s: null, pret: null }; salons.set(code, x)
  x.s = new Salon({ storage: { get: async (k: string) => garde.get(k), put: (k: string, v: unknown) => garde.set(k, structuredClone(v)), setAlarm() { } }, blockConcurrencyWhile: (f: () => Promise<void>) => x.pret = f(), acceptWebSocket: (w: Bout) => L.push(w), getWebSockets: () => L.filter(w => w.readyState < 3) }, {}); return x
}
/** une prise vue du serveur */
class Bout {
  readyState = 1; private note: unknown = null; constructor(private c: FausseWS) { }
  serializeAttachment(x: unknown) { this.note = structuredClone(x) } deserializeAttachment() { return this.note }
  send(d: string | Uint8Array) { this.c.passe({ d }, false) } close(fin: number) { if (this.readyState < 2) { this.readyState = 2; this.c.passe({ fin }, false) } }
}
/** une prise vue du jeu : les états et les événements d'un navigateur */
export class FausseWS {
  static Salon: any; private static appelant: FausseWS
  readyState = 0; binaryType = ''; bufferedAmount = 0; onopen?: () => void; onmessage?: (e: { data: unknown }) => void; onclose?: (e: { code: number }) => void
  private code: string; private r: Reseau; private bout: Bout | null = null; /** ce qui attend l'ouverture ou la fin de la coupure */ private file: [Colis, boolean][] = []
  constructor(readonly url: string) { const u = new URL(url); this.code = u.pathname.slice(-4); this.r = lignes[u.searchParams.get('pid')!] ??= ligne(); this.r.prises.add(this); this.appelle([1, 2, 4, 8, 16, 32]) }
  /** un appel sans réponse est refait après 1, 2, 4… secondes, comme le fait l'ordinateur */
  private appelle(T: number[]) { if (this.readyState) return; const r = this.r; if (!r.coupe) setTimeout(() => void this.entre(), r.trajet * 2); else if (!r.muette) setTimeout(() => this.meurt(1006), ++r.echecs > 11 ? 1500 : 100); else if (T.length) setTimeout(() => this.appelle(T.slice(1)), T[0] * 1000) }
  private async entre() {
    const x = salon(this.code, FausseWS.Salon); await x.pret; if (this.readyState || this.r.coupe) return this.appelle([1, 2, 4, 8, 16, 32]); FausseWS.appelant = this; void x.s.fetch({ url: this.url })
    setTimeout(() => { if (this.readyState) return; this.readyState = 1; this.r.echecs = 0; this.onopen?.(); this.vide() }, this.r.trajet)
  }
  static paire() { const c = FausseWS.appelant; return { 0: c, 1: c.bout = new Bout(c) } }
  vide() { for (const [x, monte] of this.file.splice(0)) this.passe(x, monte) }
  passe(x: Colis, monte: boolean) {
    if (!this.readyState || this.r.coupe) { this.file.push([x, monte]); return }
    setTimeout(() => {
      if (this.r.coupe) { this.file.push([x, monte]); return } if (x.fin) { this.meurt(x.fin); return } const d = x.d!
      if (!monte) { if (this.readyState === 1) this.onmessage?.({ data: typeof d === 'string' ? d : d.slice().buffer }) } else if (this.bout?.readyState === 1) salon(this.code, FausseWS.Salon).s.webSocketMessage(this.bout, d)
    }, this.r.trajet)
  }
  send(d: string | Uint8Array) { if (this.readyState === 1) this.passe({ d: typeof d === 'string' ? d : d.slice() }, true) }
  /** sur une ligne muette, le navigateur attend la réponse de l'autre bout, puis ferme quand même : soixante secondes dans Chrome (mesuré le 31/12/2026) */
  close() { if (this.readyState > 1) return; if (!this.readyState && this.r.coupe && this.r.tardif) this.revient(); const d = this.readyState ? this.r.coupe ? 60000 : this.r.trajet * 2 : 1; this.readyState = 2; setTimeout(() => this.meurt(1006), d) }
  /** l'ordinateur renvoie tout seul la demande d'un appel que le jeu a abandonné : le serveur la croit neuve, puis apprend qu'elle est morte */
  private revient() { const { r } = this; if (r.coupe) { setTimeout(() => this.revient(), 50); return } setTimeout(() => { const s = salon(this.code, FausseWS.Salon).s; FausseWS.appelant = this; void s.fetch({ url: this.url }); const b = this.bout!; setTimeout(() => { b.readyState = 3; s.webSocketClose(b) }, 200) }, r.tardif) }
  /** la prise est morte chez le joueur ; le serveur l'apprend aussitôt, ou quelque temps après la coupure */
  meurt(code: number) {
    if (this.readyState === 3) return; this.readyState = 3; const { r, bout } = this, tard = r.coupe; r.prises.delete(this); this.onclose?.({ code }); if (!bout) return
    const dit = () => { if (r.coupe) { setTimeout(dit, 50); return } setTimeout(() => { if (bout.readyState < 3) { bout.readyState = 3; salon(this.code, FausseWS.Salon).s.webSocketClose(bout) } }, tard ? r.fantome : r.trajet) }; dit()
  }
}
/** coupe la ligne ; franche, le navigateur ferme ses prises sur-le-champ */
export function coupe(r: Reseau, muette: boolean) { r.coupe = true; r.muette = muette; if (!muette) for (const p of [...r.prises]) p.meurt(1006) }
export function rend(r: Reseau) { r.coupe = false; for (const p of [...r.prises]) p.vide() }
/** pose le faux monde à la place du navigateur */
export async function monde() {
  const G = vi.stubGlobal; salons.clear(); for (const k in lignes) delete lignes[k]; G('window', globalThis); G('location', { protocol: 'http:', host: 'x', href: 'http://x/' }); G('WebSocket', FausseWS); G('WebSocketPair', function () { return FausseWS.paire() }); G('Response', class { })
  FausseWS.Salon = (await import('../worker/index.js' as string)).Salon
}
