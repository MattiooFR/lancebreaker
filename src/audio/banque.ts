/** Banque de sons : un fichier par famille, plusieurs variantes dedans. Chargée à la demande ; un fichier absent ne casse rien. */
export interface Fiche {
  f: string
  /** variantes : [début, durée] en secondes */
  v: [number, number][]
  /** instant du tic de repère dans le fichier d'origine */
  a?: number
  /** points de boucle */
  b?: [number, number]
}
export interface Pret { tampon: AudioBuffer; fiche: Fiche; decal: number }

/** Où le tic de repère (20 ms, jamais joué) tombe-t-il une fois décodé ? L'écart est le retard ajouté par le navigateur. */
function repere(b: AudioBuffer): number {
  const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(0.1 * b.sampleRate))
  let p = 0, k = 0
  for (let i = 0; i < n; i++) { const x = Math.abs(d[i]); if (x > p) { p = x; k = i } }
  return p > 0.05 ? k / b.sampleRate : -1
}

export class Banque {
  fiches: Record<string, Fiche> = {}
  private prets = new Map<string, Pret>()
  private enCours = new Map<string, Promise<Pret | null>>()
  private absents = new Set<string>()
  private rates = new Set<string>()
  private file: string[] = []
  private actifs = 0
  constructor(private racine: string) {}

  async ouvrir(): Promise<void> {
    try { const r = await fetch(this.racine + 'manifeste.json'); if (r.ok) this.fiches = await r.json() } catch { /* muet plutôt que cassé */ }
  }
  duree(nom: string, v = 0): number { return this.fiches[nom]?.v[v]?.[1] ?? 0 }
  existe(nom: string) { return nom in this.fiches && !this.absents.has(nom) }
  pret(nom: string): Pret | undefined { return this.prets.get(nom) }
  oublier(nom: string) { this.prets.delete(nom) }

  charger(ctx: BaseAudioContext, nom: string): Promise<Pret | null> {
    const deja = this.prets.get(nom); if (deja) return Promise.resolve(deja)
    const cours = this.enCours.get(nom); if (cours) return cours
    const fiche = this.fiches[nom]
    if (!fiche || this.absents.has(nom)) return Promise.resolve(null)
    const p = (async () => {
      try {
        const r = await fetch(this.racine + fiche.f, { signal: AbortSignal.timeout(25000) })
        if (!r.ok) throw new Error(String(r.status))
        const tampon = await ctx.decodeAudioData(await r.arrayBuffer())
        const tic = fiche.a === undefined ? -1 : repere(tampon), e = tic < 0 ? 0 : tic - fiche.a!
        const pret = { tampon, fiche, decal: Math.abs(e) < 0.001 ? 0 : e }
        this.prets.set(nom, pret)
        return pret
      } catch { if (this.rates.has(nom)) this.absents.add(nom); this.rates.add(nom); return null } // un second essai est permis
      finally { this.enCours.delete(nom) }
    })()
    this.enCours.set(nom, p)
    return p
  }
  /** Chargement de fond, trois fichiers à la fois, dans l'ordre d'importance. */
  precharger(ctx: BaseAudioContext, noms: string[]) {
    for (const n of noms) if (this.existe(n) && !this.prets.has(n) && !this.file.includes(n)) this.file.push(n)
    const suite = () => {
      while (this.actifs < 3 && this.file.length) {
        this.actifs++
        this.charger(ctx, this.file.shift()!).finally(() => { this.actifs--; suite() })
      }
    }
    suite()
  }
}
