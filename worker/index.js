// Brise-lance en ligne : les fichiers du jeu, et un salon par duel. Le salon ne connaît pas les règles : il dit qui est là et passe les messages de l'un à l'autre.
import { DurableObject } from 'cloudflare:workers'

const SALON = /^\/ws\/([A-Z]{4})$/, JOUR = 86_400_000
export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(SALON)
    if (!m) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Introuvable', { status: 404 })
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 })
    return env.SALON.get(env.SALON.idFromName(m[1])).fetch(req)
  },
}

/** le message dit pourquoi : le code de fermeture n'arrive pas toujours jusqu'au jeu */
const ferme = (ws, code, mot) => { ws.serializeAttachment(null); try { ws.send(JSON.stringify({ k: mot })) } catch { /* déjà parti */ } ws.close(code, mot) }
export class Salon extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => { this.noms = (await ctx.storage.get('noms')) ?? { suivant: 1, ids: {} } })
  }
  /** Joueurs présents. Le plus ancien calcule le combat. */
  membres(sauf) { return this.ctx.getWebSockets().filter((ws) => ws !== sauf && ws.readyState === 1).map((ws) => ({ ws, ...ws.deserializeAttachment() })).filter((m) => m.id).sort((a, b) => a.id - b.id) }
  async fetch(req) {
    const q = new URL(req.url).searchParams, pid = (q.get('pid') || '').slice(0, 40), { 0: client, 1: ws } = new WebSocketPair(), ici = this.membres(), moi = ici.find((m) => m.pid === pid)
    this.ctx.acceptWebSocket(ws)
    const reponse = () => new Response(null, { status: 101, webSocket: client })
    // Un code tout neuf déjà pris par d'autres : le jeu en tirera un autre
    if (!pid || (!moi && ici.length >= (q.get('neuf') === '1' ? 1 : 2))) { ferme(ws, 4001, 'plein'); return reponse() }
    // Une coupure ou une page rechargée : on retrouve son rang
    const id = this.noms.ids[pid] ?? this.noms.suivant
    if (!this.noms.ids[pid]) { this.noms.ids[pid] = id; this.noms.suivant = id + 1; this.ctx.storage.put('noms', this.noms) }
    if (moi) ferme(moi.ws, 4002, 'ailleurs')
    ws.serializeAttachment({ pid, id }); this.ctx.storage.setAlarm(Date.now() + JOUR); this.dis()
    return reponse()
  }
  /** Oublie un salon resté vide une journée. */
  async alarm() { if (this.membres().length) this.ctx.storage.setAlarm(Date.now() + JOUR); else { await this.ctx.storage.deleteAll(); this.noms = { suivant: 1, ids: {} } } }
  dis(sauf) { const l = this.membres(sauf), ids = l.map((m) => m.id); for (const m of l) try { m.ws.send(JSON.stringify({ k: 'salon', moi: m.id, ids })) } catch { /* parti entre-temps */ } }
  webSocketMessage(ws, data) {
    const moi = ws.deserializeAttachment(); if (!moi?.id || (typeof data === 'string' ? data.length > 16_000 : data.byteLength > 4096)) return
    if (data === 'p') return ws.send('q')
    // « > » : vient de l'autre joueur, jamais du salon
    const passe = typeof data === 'string' ? '>' + data : data
    for (const m of this.membres(ws)) try { m.ws.send(passe) } catch { /* parti entre-temps */ }
  }
  webSocketClose(ws) { this.dis(ws) }
  webSocketError(ws) { this.dis(ws) }
}
