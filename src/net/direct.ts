/** Ce que les deux bouts d'une liaison directe se disent pour se trouver ; passe par le salon. */
export type Signal = { sdp: RTCSessionDescriptionInit } | { ice: RTCIceCandidateInit } | { again: true }
/** Donne à chacun son adresse vue de l'extérieur. Rien du jeu n'y passe. */
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
/** Sans rien recevoir pendant ce temps, on ne compte plus sur elle. */
const QUIET = 700

/**
 * Liaison directe entre deux appareils, sans détour par le salon. Les messages peuvent se perdre ou se doubler : ils ne s'attendent jamais les uns les autres.
 * Elle peut ne jamais s'ouvrir (certains réseaux l'interdisent) : tout passe alors par le salon, comme avant.
 */
export class Peer {
  private pc: RTCPeerConnection | null = null
  private ch: RTCDataChannel | null = null
  private wait: RTCIceCandidateInit[] = []
  private heard = -Infinity
  private dead = false
  constructor(private first: boolean, private tell: (s: Signal) => void, private on: (a: Uint8Array) => void) { if (first) void this.call() }
  /** Elle marche, et l'autre bout vient de parler. */
  get live() { return this.ch?.readyState === 'open' && performance.now() - this.heard < QUIET }
  send(a: Uint8Array) {
    const c = this.ch; if (c?.readyState !== 'open' || c.bufferedAmount > 30_000) return
    try { c.send(a as Uint8Array<ArrayBuffer>) } catch { /* elle vient de se fermer */ }
  }
  private make() {
    this.pc?.close(); this.wait = []; const pc = new RTCPeerConnection({ iceServers: ICE }); this.pc = pc
    pc.onicecandidate = (e) => { if (e.candidate) this.tell({ ice: e.candidate.toJSON() }) }
    pc.ondatachannel = (e) => this.take(e.channel)
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.first && !this.dead && pc === this.pc) setTimeout(() => !this.dead && void this.call(), 2500) }
    return pc
  }
  private take(c: RTCDataChannel) { this.ch = c; c.binaryType = 'arraybuffer'; c.onmessage = (e) => { this.heard = performance.now(); if (e.data instanceof ArrayBuffer) this.on(new Uint8Array(e.data)) } }
  private async call() {
    try { const pc = this.make(); this.take(pc.createDataChannel('jeu', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(); this.tell({ sdp: pc.localDescription!.toJSON() }) } catch { /* pas de liaison directe ici */ }
  }
  async hear(s: Signal) {
    if (this.dead) return
    try {
      if ('again' in s) { if (this.first) await this.call(); return }
      if ('ice' in s) { if (this.pc?.remoteDescription) await this.pc.addIceCandidate(s.ice); else this.wait.push(s.ice); return }
      const early = s.sdp.type === 'offer' ? this.wait : [], pc = s.sdp.type === 'offer' ? this.make() : this.pc; if (!pc) return
      await pc.setRemoteDescription(s.sdp); for (const c of [...early, ...this.wait]) await pc.addIceCandidate(c).catch(() => { /* chemin inutilisable */ })
      this.wait = []; if (s.sdp.type === 'offer') { await pc.setLocalDescription(); this.tell({ sdp: pc.localDescription!.toJSON() }) }
    } catch { /* on reste sur le salon */ }
  }
  close() { this.dead = true; this.ch?.close(); this.pc?.close() }
}
