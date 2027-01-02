import { Banque, type Pret } from './banque'
import { creerLimiteur } from './limiteur'
import { lin, niveau } from './niveaux'
import { enCours, surLangue } from '../langue'
import { battement, coupSourd, reverbCasque, reverbChamp } from './synthese'
import type { Ambiance, Emetteur, Espece, Geste, Piste, Reaction, Sol, Son, Surface, V3 } from './index'

type Bus = 'proche' | 'impact' | 'dedans' | 'foule' | 'decor' | 'voix' | 'musique' | 'direct'
interface Jeu { pos?: V3; gain?: number; taux?: number; bus?: Bus; retard?: number; prio?: number; ref?: number; envoi?: number; v?: number; large?: boolean; fixe?: boolean; temps?: number }
interface Voix { src: AudioBufferSourceNode; g: GainNode; base: number; temps: number; prio: number; t0: number; fin: number; hrtf: boolean }
interface Boucle { nom: string; src: AudioBufferSourceNode | null; g: GainNode; sortie: AudioNode; pan?: PannerNode; taux: number; temps: number; cible: number; arret: number }
interface Allure { pos: V3; v: number; espece: Espece; effort: number; vu: number; phase: number; dernier: number; souffle: number; dist: number; appr: number; tDist: number }

const borne = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const mel = (a: number, b: number, t: number) => a + (b - a) * t
const MAX_VOIX = 44, MAX_HRTF = 12
const SOURDINES = ['s_proche', 's_foule', 's_decor', 's_musique', 's_dedans']

const ESSENTIELS = ['ui-survol', 'ui-valide', 'ui-retour', 'mus-menu']
const JOUTE = ['sabot-boue-lourd', 'sabot-sable-lourd', 'sabot-neige-lourd', 'cheval-souffle', 'plaques', 'harnais', 'cuir', 'mailles', 'homme-calme', 'homme-fort', 'vent-fente',
  'foule-calme', 'foule-attente', 'foule-clameur', 'choc-ecu', 'choc-plastron', 'choc-casque', 'bris-court', 'bris-long', 'eclats', 'boom', 'glisse-metal', 'chute', 'roule',
  'react-choc', 'react-clameur', 'react-rires', 'homme-coupe', 'homme-reprise', 'visiere-ferme', 'visiere-ouvre', 'lance-abaisse', 'lance-grince', 'tambour-grave', 'tambour-caisse', 'trompettes',
  'ralenti-entre', 'ralenti-sort', 'ralenti-nappe', 'passage', 'heraut-a-vos-lances', 'heraut-laissez-aller', 'heraut-lance-brisee', 'heraut-desarconne', 'heraut-au-heaume', 'heraut-manque', 'mus-tension']

/** Le héraut parle la langue du joueur : ses annonces anglaises portent le même nom, précédé de « en- ». */
const crieur = () => enCours() === 'en' ? 'heraut-en-' : 'heraut-'
const autreLangue = (nom: string) => nom.startsWith('heraut-') && nom.startsWith('heraut-en-') !== (enCours() === 'en')
const joute = () => JOUTE.map(x => x.replace(/^heraut-/, crieur()))

export class Moteur implements Son {
  banque: Banque
  ctx: BaseAudioContext | null = null
  volume: Son['volume']
  private vol = { general: 1, effets: 1, musique: 1, voix: 1 }
  private horloge = 0
  private tic = 0
  private bus!: Record<Bus, GainNode>
  private n!: Record<string, GainNode>
  private f!: Record<string, BiquadFilterNode>
  private reverb!: GainNode
  private voix: Voix[] = []
  private boucles = new Map<string, Boucle>()
  private derniere = new Map<string, number>()
  private oreille: V3 = [0, 1.7, 0]
  private etat = { casque: 0, k: 1, sonne: 0, sonneVu: -9, foule: 0, foulePose: false, effort: 0, respire: false, silence: false, silenceFin: 0, silencePret: 0, choc: -9, reprise: -9, vent: 0 }
  private allures = new Map<string, Allure>()
  private traine: { pos: V3; vu: number; id: string }[] = []
  private emetteurs = new Map<string, { nom: Emetteur; pos: V3; vol: number }>()
  private musiqueVoulue: Piste | null = null
  private ambianceVoulue: Ambiance | null = null
  private tamb = { on: false, t: 0, pas: 0, debut: 0 }
  private finAnnonce = 0
  private annonceEnCours: Voix | null = null
  private prochainCoeur = 0
  private prochainOiseau = 0
  private tampons: Record<string, AudioBuffer> = {}
  private acouphene: { g: GainNode; o: OscillatorNode[] } | null = null
  private limiteur!: AudioNode
  private gradins: PannerNode[] = []
  private places: [V3, V3] | null = null

  constructor(racine: string) {
    this.banque = new Banque(racine)
    const moi = this, v = {} as Son['volume']
    for (const c of ['general', 'effets', 'musique', 'voix'] as const)
      Object.defineProperty(v, c, { enumerable: true, get: () => moi.vol[c], set: (x: number) => { moi.vol[c] = borne(+x || 0); moi.poserVolumes() } })
    this.volume = v
  }
  ouvrir() { return this.banque.ouvrir() }

  // ------------------------------------------------------------------ démarrage et graphe
  private lancement: Promise<void> | null = null
  patience: Promise<unknown> = Promise.resolve()
  demarrer(): Promise<void> {
    const c = this.ctx
    if (c instanceof AudioContext && c.state !== 'running') void c.resume().catch(() => {})
    return (this.lancement ??= (async () => {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      void ctx.resume().catch(() => {})
      await this.brancher(ctx)
      this.horloge = window.setInterval(() => this.avance(), 40)
      document.addEventListener('visibilitychange', () => { if (this.enPause) return; if (document.hidden) void ctx.suspend(); else void ctx.resume() })
      const charge = () => this.patience.then(() => this.banque.precharger(ctx, [...ESSENTIELS, ...joute(), ...Object.keys(this.banque.fiches).filter(x => !x.startsWith('mus-') && !x.startsWith('amb-') && x !== 'pluie-casque' && !autreLangue(x))]))
      void charge(); surLangue(charge)
    })())
  }
  /** Sert aussi au rendu hors ligne de la page d'essai. */
  async brancher(ctx: BaseAudioContext) {
    this.limiteur = await creerLimiteur(ctx)
    const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g }
    const F = (type: BiquadFilterType, freq: number, q = 0.7, gain = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = gain; return f }
    const chaine = (...x: AudioNode[]) => { for (let i = 1; i < x.length; i++) x[i - 1].connect(x[i]); return x[x.length - 1] }
    const n: Record<string, GainNode> = this.n = {}, f: Record<string, BiquadFilterNode> = this.f = {}
    this.bus = { proche: G(), impact: G(), dedans: G(), foule: G(), decor: G(), voix: G(), musique: G(), direct: G() }

    // Sortie : colle légère, volume, limiteur.
    n.maitre = G(); n.general = G()
    const colle = ctx.createDynamicsCompressor()
    colle.threshold.value = -16; colle.ratio.value = 2.2; colle.knee.value = 12; colle.attack.value = 0.012; colle.release.value = 0.28
    n.compense = G(0.72) // l'appareil ajoute son propre gain : on le retire
    chaine(n.maitre, colle, n.compense, n.general, this.limiteur, ctx.destination)

    // Étourdi : tout ce qu'on entend passe derrière un mur.
    f.sourd = F('lowpass', 20000); n.sourd = G(); chaine(f.sourd, n.sourd, n.maitre)
    // Temps ralenti : le grain s'assombrit.
    f.temps = F('lowpass', 20000); f.temps.connect(f.sourd)

    // Le dehors, à travers l'acier et la fente.
    n.dehors = G(); f.c1 = F('lowpass', 20000, 0.6); f.c2 = F('lowpass', 20000, 0.9)
    f.p1 = F('peaking', 390, 1.6); f.p2 = F('peaking', 1180, 3.2); f.b1 = F('lowshelf', 160)
    n.dehorsG = G(); chaine(n.dehors, f.b1, f.p1, f.p2, f.c1, f.c2, n.dehorsG, f.temps)
    f.fente = F('bandpass', 3400, 0.8); n.fente = G(0); chaine(n.dehors, f.fente, n.fente, f.temps)
    const cavite = ctx.createConvolver(); cavite.buffer = reverbCasque(ctx)
    n.cavDehors = G(0); n.cavDedans = G(0.15); chaine(n.dehors, n.cavDehors, cavite, f.temps)
    n.dedansG = G(); n.s_dedans = G(); chaine(this.bus.dedans, n.s_dedans, n.dedansG, f.temps); chaine(n.dedansG, n.cavDedans, cavite)

    // Le choc passe par l'acier et les os : filtre plus léger, jamais coupé par le silence.
    f.i1 = F('lowpass', 20000, 0.7); f.i2 = F('peaking', 390, 1.4); n.impG = G()
    chaine(this.bus.impact, f.i2, f.i1, n.impG, f.temps); n.cavImp = G(0); chaine(this.bus.impact, n.cavImp, cavite)

    // Quasi-silence d'avant le choc, un par famille.
    n.effets = G(); n.effets.connect(n.dehors)
    for (const b of ['proche', 'foule', 'decor'] as const) { n['s_' + b] = G(); chaine(this.bus[b], n['s_' + b], b === 'proche' ? n.effets : n.fondEffets ??= (() => { const g = G(); g.connect(n.dehors); return g })()) }
    n.s_musique = G(); n.d_musique = G(); n.v_musique = G(); f.musique = F('lowpass', 20000)
    chaine(this.bus.musique, n.s_musique, n.d_musique, f.musique, n.v_musique, f.sourd)
    n.d_foule = G(); n.s_foule.disconnect(); n.diffus = G(); chaine(n.s_foule, n.d_foule, n.diffus, n.fondEffets)
    // Deux tribunes fixes dans le monde : quand on tourne la tête, la foule ne tourne pas avec elle.
    const part = ctx.createChannelSplitter(2); n.gradins = G(0); chaine(n.d_foule, n.gradins, part)
    this.gradins = [0, 1].map(c => { const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; part.connect(p, c); p.connect(n.fondEffets); return p })

    // Héraut : dehors aussi, mais il doit rester compris.
    n.v_voix = G(); f.voix = F('lowpass', 20000); f.voix2 = F('peaking', 900, 1.2); n.cavVoix = G(0)
    chaine(this.bus.voix, n.v_voix, f.voix2, f.voix, f.sourd); chaine(n.v_voix, n.cavVoix, cavite)
    this.bus.direct.connect(n.maitre)

    // Champ ouvert.
    this.reverb = G(); const champ = ctx.createConvolver(); champ.buffer = reverbChamp(ctx)
    n.champ = G(0.9); chaine(this.reverb, F('highpass', 190, 0.6), champ, n.champ, n.dehors) // le grave ne traîne pas en plein air

    this.tampons = { coeur: battement(ctx), sourd: coupSourd(ctx), corps: coupSourd(ctx, 78, 41, 0.26) }
    this.ctx = ctx
    this.poserVolumes(); this.poserCasque(0)
    if (this.places) this.tribunes(...this.places)
    if (this.musiqueVoulue) { const p = this.musiqueVoulue; this.musiqueVoulue = null; this.musique(p) }
    if (this.ambianceVoulue) { const a = this.ambianceVoulue; this.ambianceVoulue = null; this.ambiance(a) }
    for (const [id, e] of this.emetteurs) this.emetteur(id, e.nom, e.pos, e.vol)
  }
  preparer(): Promise<void> {
    const ctx = this.ctx
    if (!ctx) return Promise.resolve()
    return joute().reduce((p, x) => p.then(() => this.banque.charger(ctx, x)).then(() => {}), Promise.resolve())
  }
  private enPause = false
  pause(on: boolean) { this.enPause = on; const c = this.ctx; if (c instanceof AudioContext) void (on ? c.suspend() : c.resume()).catch(() => {}) }

  private vers(p: AudioParam, v: number, tc = 0.04, quand = 0) { p.setTargetAtTime(v, Math.max(quand, this.ctx!.currentTime), tc) }
  private poserVolumes() {
    if (!this.ctx) return
    const v = this.vol, q = (x: number) => x * x
    this.vers(this.n.general.gain, q(v.general)); this.vers(this.n.v_musique.gain, q(v.musique)); this.vers(this.n.v_voix.gain, q(v.voix))
    for (const b of ['effets', 'fondEffets', 'impG', 'dedansG']) this.vers(this.n[b].gain, q(v.effets) * (b === 'impG' ? mel(1, 0.92, this.etat.casque) : 1))
    this.vers(this.bus.direct.gain, q(v.effets))
  }

  // ------------------------------------------------------------------ jouer un bruit
  /** Vitesse de lecture sous ralenti. Les chocs gardent davantage de mordant que le reste. */
  private tempo(part = 1) { const k = this.etat.k; return k >= 0.995 ? 1 : Math.max(0.26, Math.pow(k, 0.55 * part)) }
  private distance(p: V3) { return Math.hypot(p[0] - this.oreille[0], p[1] - this.oreille[1], p[2] - this.oreille[2]) }

  private jouer(nom: string, o: Jeu = {}): Voix | null {
    const ctx = this.ctx
    if (!ctx) return null
    const synth = this.tampons[nom]
    let pret: Pret | undefined
    if (!synth) { pret = this.banque.pret(nom); if (!pret) { if (this.banque.existe(nom)) void this.banque.charger(ctx, nom); return null } }
    const tampon = synth ?? pret!.tampon, t = ctx.currentTime + (o.retard ?? 0)
    let debut = 0, duree = tampon.duration
    if (pret) {
      const v = pret.fiche.v
      let i = o.v ?? Math.floor(Math.random() * v.length)
      if (o.v === undefined && v.length > 1 && i === this.derniere.get(nom)) i = (i + 1 + Math.floor(Math.random() * (v.length - 1))) % v.length
      this.derniere.set(nom, i); i = Math.min(i, v.length - 1)
      debut = Math.max(0, v[i][0] + pret.decal); duree = v[i][1]
    }
    const d = o.pos ? this.distance(o.pos) : 0, ref = o.ref ?? 2.5
    let g = niveau(nom) * (o.gain ?? 1) * (o.fixe ? 1 : lin((Math.random() - 0.5) * 2.4))
    if (o.pos && d > 90) return null
    const prio = (o.prio ?? 1) - (o.pos ? Math.min(0.9, d / 90) : 0)
    if (!this.place(prio)) return null
    const temps = o.temps ?? 1, base = (o.taux ?? 1) * (o.fixe ? 1 : 1 + (Math.random() - 0.5) * 0.07)
    const src = ctx.createBufferSource(); src.buffer = tampon; src.playbackRate.value = base * this.tempo(temps)
    const gn = ctx.createGain(); gn.gain.value = g; src.connect(gn)
    let queue: AudioNode = gn, hrtf = false
    if (o.pos) {
      if (d > 9) { const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = Math.max(1800, 19000 * Math.exp(-(d - 9) / 38)); air.Q.value = 0.3; queue.connect(air); queue = air }
      const p = ctx.createPanner()
      hrtf = d < 28 && this.voix.reduce((s, v) => s + (v.hrtf ? 1 : 0), 0) < MAX_HRTF
      p.panningModel = hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1
      p.positionX.value = o.pos[0]; p.positionY.value = o.pos[1]; p.positionZ.value = o.pos[2]
      queue.connect(p); queue = p
    }
    queue.connect(this.bus[o.bus ?? 'proche'])
    const envoi = o.envoi ?? 0
    if (envoi > 0) { const e = ctx.createGain(); e.gain.value = envoi * (o.pos ? Math.min(1, Math.sqrt(ref / Math.max(ref, d)) ) : 1); gn.connect(e); e.connect(this.reverb) }
    src.start(t, debut, duree)
    const voix: Voix = { src, g: gn, base, temps, prio, t0: t, fin: t + duree / src.playbackRate.value, hrtf }
    this.voix.push(voix)
    src.onended = () => { const i = this.voix.indexOf(voix); if (i >= 0) this.voix.splice(i, 1); gn.disconnect(); queue.disconnect() }
    return voix
  }
  /** Libère une place si besoin ; refuse le son s'il est le moins important. */
  private place(prio: number): boolean {
    const t = this.ctx!.currentTime
    if (this.voix.length >= MAX_VOIX) this.voix = this.voix.filter(v => v.fin > t - 0.1)
    if (this.voix.length < MAX_VOIX) return true
    let pire = this.voix[0]
    for (const v of this.voix) if (v.prio < pire.prio || (v.prio === pire.prio && v.t0 < pire.t0)) pire = v
    if (pire.prio > prio) return false
    this.couper(pire, 0.02); return true
  }
  private couper(v: Voix, tc = 0.03) {
    const t = this.ctx!.currentTime
    v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, tc)
    try { v.src.stop(t + tc * 6) } catch { /* déjà finie */ }
    const i = this.voix.indexOf(v); if (i >= 0) this.voix.splice(i, 1)
  }

  // ------------------------------------------------------------------ bruits continus
  private boucle(id: string, nom: string, cible: number, o: { bus?: Bus; tc?: number; taux?: number; temps?: number; pos?: V3; ref?: number; vers?: AudioNode } = {}) {
    const ctx = this.ctx
    if (!ctx) return
    let b = this.boucles.get(id)
    if (b && b.nom !== nom) { this.eteindre(id, 0.4); b = undefined }
    if (!b) {
      if (cible <= 0.0005) return
      const g = ctx.createGain(); g.gain.value = 0
      let sortie: AudioNode = g, pan: PannerNode | undefined
      if (o.pos) { pan = ctx.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = o.ref ?? 3; g.connect(pan); sortie = pan }
      sortie.connect(o.vers ?? this.bus[o.bus ?? 'decor'])
      b = { nom, src: null, g, sortie, pan, taux: o.taux ?? 1, temps: o.temps ?? 1, cible: 0, arret: 0 }
      this.boucles.set(id, b)
      const moi = b
      const demarre = (p: Pret) => {
        if (this.boucles.get(id) !== moi) return
        const src = ctx.createBufferSource(); src.buffer = p.tampon; src.loop = true
        const [a, z] = p.fiche.b ?? [p.fiche.v[0][0], p.fiche.v[0][0] + p.fiche.v[0][1]]
        src.loopStart = a; src.loopEnd = z; src.playbackRate.value = moi.taux * this.tempo(moi.temps); src.connect(g)
        src.start(ctx.currentTime, a + (nom.startsWith('mus-') ? 0 : Math.random() * (z - a) * 0.9)); moi.src = src
        g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(moi.cible * niveau(nom), ctx.currentTime, o.tc ?? 0.15)
      }
      const p = this.banque.pret(nom)
      if (p) demarre(p); else void this.banque.charger(ctx, nom).then(q => { if (q) demarre(q); else this.boucles.delete(id) })
    }
    if (o.pos && b.pan) { this.vers(b.pan.positionX, o.pos[0], 0.02); this.vers(b.pan.positionY, o.pos[1], 0.02); this.vers(b.pan.positionZ, o.pos[2], 0.02) }
    if (o.taux !== undefined && Math.abs(o.taux - b.taux) > 0.004) { b.taux = o.taux; if (b.src) this.vers(b.src.playbackRate, b.taux * this.tempo(b.temps), 0.08) }
    if (Math.abs(cible - b.cible) > 0.004 || (cible === 0 && b.cible !== 0)) { b.cible = cible; if (b.src) this.vers(b.g.gain, cible * niveau(nom), o.tc ?? 0.15) }
    b.arret = cible > 0 ? 0 : b.arret || ctx.currentTime + (o.tc ?? 0.15) * 7
  }
  private eteindre(id: string, tc = 0.3) {
    const b = this.boucles.get(id), ctx = this.ctx
    if (!b || !ctx) return
    this.boucles.delete(id)
    const t = ctx.currentTime
    b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0, t, tc)
    if (b.src) { b.src.onended = () => { b.g.disconnect(); b.sortie.disconnect() }; b.src.stop(t + tc * 7) } else { b.g.disconnect(); b.sortie.disconnect() }
  }

  // ------------------------------------------------------------------ écoute, casque, ralenti, étourdissement
  auditeur(pos: V3, avant: V3, haut: V3) {
    this.oreille = [pos[0], pos[1], pos[2]]
    const c = this.ctx
    if (!c) return
    const l = c.listener, t = c.currentTime
    if (l.positionX) {
      const p: [AudioParam, number][] = [[l.positionX, pos[0]], [l.positionY, pos[1]], [l.positionZ, pos[2]], [l.forwardX, avant[0]], [l.forwardY, avant[1]], [l.forwardZ, avant[2]], [l.upX, haut[0]], [l.upY, haut[1]], [l.upZ, haut[2]]]
      for (const [q, v] of p) q.setTargetAtTime(v, t, 0.012)
    } else { l.setPosition(...pos); l.setOrientation(...avant, ...haut) }
  }
  casque(n: number) {
    n = borne(n)
    const e = this.etat, avant = e.casque
    if (Math.abs(n - avant) < 0.002) return
    if (this.ctx) {
      if (avant < 0.97 && n >= 0.97) this.geste('visiere-ferme')
      else if (avant >= 0.97 && n < 0.97) this.geste('visiere-ouvre')
    }
    e.casque = n
    this.poserCasque(0.05)
  }
  private poserCasque(tc: number) {
    if (!this.ctx) return
    const n = this.etat.casque, { f, n: g } = this, v = (p: AudioParam, x: number) => this.vers(p, x, Math.max(0.005, tc))
    const coupe = (min: number) => 20000 * Math.pow(min / 20000, n)
    v(f.c1.frequency, coupe(2300)); v(f.c2.frequency, coupe(5200)); v(f.p1.gain, 6 * n); v(f.p2.gain, 5 * n); v(f.b1.gain, -5 * n)
    v(g.dehorsG.gain, mel(1, 0.62, n)); v(g.fente.gain, 0.2 * n); v(g.cavDehors.gain, 0.3 * n); v(g.cavDedans.gain, mel(0.03, 0.42, n))
    v(f.i1.frequency, coupe(14000)); v(f.i2.gain, 4 * n); v(g.cavImp.gain, 0.34 * n)
    v(f.voix.frequency, coupe(3600)); v(f.voix2.gain, 4 * n); v(g.cavVoix.gain, 0.16 * n)
  }
  ralenti(k: number) {
    k = borne(k, 0.03, 1)
    const e = this.etat, avant = e.k
    if (Math.abs(k - avant) < 0.004 && !(k === 1 && avant !== 1)) return
    e.k = k
    if (!this.ctx) return
    if (avant > 0.7 && k <= 0.7) this.jouer('ralenti-entre', { bus: 'impact', fixe: true, prio: 3, temps: 0 })
    if (avant < 0.6 && k >= 0.6) this.jouer('ralenti-sort', { bus: 'impact', fixe: true, prio: 3, temps: 0 })
    const u = 1 - k
    this.vers(this.f.temps.frequency, 20000 * Math.pow(0.17, u * u), 0.05)
    this.vers(this.n.champ.gain, 0.9 + 1.1 * u, 0.1)
    this.vers(this.f.musique.frequency, 20000 * Math.pow(0.045, u), 0.08)
    this.boucle('ralenti', 'ralenti-nappe', k > 0.9 ? 0 : u, { bus: 'decor', tc: 0.18, temps: 0 }) // se tait, elle aussi, avant le choc
    for (const v of this.voix) if (v.temps) this.vers(v.src.playbackRate, v.base * this.tempo(v.temps), 0.05)
    for (const b of this.boucles.values()) if (b.temps && b.src) this.vers(b.src.playbackRate, b.taux * this.tempo(b.temps), 0.05)
  }
  sonne(n: number) { const e = this.etat; e.sonne = borne(n); e.sonneVu = this.ctx?.currentTime ?? 0; this.poserSonne() }
  private poserSonne() {
    const ctx = this.ctx
    if (!ctx) return
    const n = this.etat.sonne
    this.vers(this.f.sourd.frequency, 20000 * Math.pow(420 / 20000, Math.pow(n, 0.6)), n > 0.5 ? 0.015 : 0.12)
    this.vers(this.n.sourd.gain, mel(1, 0.42, n), 0.03)
    if (n > 0.01 && !this.acouphene) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.bus.direct)
      const o = [[3120, 0.5], [3127.5, 0.32], [4690, 0.2], [6240, 0.1]].map(([fr, a]) => { const x = ctx.createOscillator(), h = ctx.createGain(); x.frequency.value = fr; h.gain.value = a; x.connect(h); h.connect(g); x.start(); return x })
      this.acouphene = { g, o }
    }
    if (this.acouphene) {
      this.vers(this.acouphene.g.gain, 0.055 * Math.pow(n, 1.3), n > 0.5 ? 0.12 : 0.3)
      if (n <= 0.01) { const { g, o } = this.acouphene, t = ctx.currentTime; this.acouphene = null; for (const x of o) x.stop(t + 1.5); o[0].onended = () => g.disconnect() }
    }
  }

  // ------------------------------------------------------------------ montures
  sabot(pos: V3, force: number, sol: Sol, poids: number) {
    const kg = poids <= 3 ? poids * 600 : poids, f = borne(force), d = this.distance(pos)
    const lourd = kg > 350, taux = borne(Math.pow((lourd ? 620 : 260) / Math.max(60, kg), 0.28), 0.72, 1.35)
    this.jouer(`sabot-${sol}-${lourd ? 'lourd' : 'leger'}`, { pos, gain: mel(0.25, 1, f), taux: taux * mel(1.06, 0.97, f), ref: 3, envoi: 0.07 * f, prio: d < 4 ? 1.8 : 1.2 })
    if (d < 3.4 && !this.etat.silence) { // notre monture : le coup remonte par la selle
      this.jouer('corps', { bus: 'dedans', gain: f * f * borne(kg / 600, 0.5, 1.4), taux: taux * mel(1.1, 0.95, Math.random()), prio: 1.5 })
      const a = this.allures.get('joueur'), t = this.ctx?.currentTime ?? 0
      if (a) { if (t - a.dernier > 0.2) a.phase = 0; a.dernier = t; if (Math.random() < 0.75) this.ferraille(a, 'joueur', f) }
    }
  }
  /** Ce qui brinquebale à chaque foulée. */
  private ferraille(a: Allure, qui: string, f: number) {
    const moi = qui === 'joueur', o: Jeu = moi ? { bus: 'dedans', prio: 0.9 } : { pos: a.pos, prio: 0.6, ref: 2.2 }
    const v = borne(a.v / 14), g = mel(0.25, 1, v) * mel(0.5, 1, f)
    if (Math.random() < 0.8) this.jouer('plaques', { ...o, gain: g * mel(0.4, 1, Math.random()), taux: mel(0.92, 1.12, Math.random()), retard: Math.random() * 0.05 })
    if (Math.random() < 0.55) this.jouer('mailles', { ...o, gain: g, retard: 0.02 + Math.random() * 0.06 })
    if (Math.random() < 0.4) this.jouer('harnais', { ...o, gain: g, retard: Math.random() * 0.09 })
    if (moi && Math.random() < 0.28) this.jouer('cuir', { ...o, gain: mel(1, 0.6, v), retard: 0.05 + Math.random() * 0.1 })
  }
  allure(qui: 'joueur' | 'adversaire', pos: V3, vitesse: number, espece: Espece, effort: number) {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime, d = this.distance(pos)
    let a = this.allures.get(qui)
    if (!a) { a = { pos, v: 0, espece, effort, vu: t, phase: 0, dernier: -9, souffle: t + 0.2, dist: d, appr: 0, tDist: t }; this.allures.set(qui, a) }
    const dt = Math.min(0.2, t - a.vu)
    a.pos = [pos[0], pos[1], pos[2]]; a.v = Math.abs(vitesse); a.espece = espece; a.effort = borne(effort); a.vu = t
    const galop = borne((a.v - 3) / 9)

    if (qui === 'joueur') {
      this.etat.vent = a.v
      this.boucle('vent', 'vent-fente', borne(Math.pow(a.v / 15, 1.7), 0, 1.3) * mel(0.35, 1, this.etat.casque), { bus: 'dedans', tc: 0.3, taux: mel(0.82, 1.14, borne(a.v / 16)) })
    } else {
      // Vitesse de rapprochement mesurée sur l'oreille : c'est elle qui annonce le choc.
      if (t - a.tDist > 0.03) { const vr = (a.dist - d) / (t - a.tDist); a.appr = mel(a.appr, vr, 0.4); a.dist = d; a.tDist = t }
      const e = this.etat, lent = Math.max(0.25, e.k)
      if (!e.silence && a.appr > 6 * lent && d > 2 && (d - 2.8) / a.appr < 0.24 && t > e.silencePret) this.avantImpact()
    }

    // Le souffle suit la foulée : au galop, un cheval expire à chaque fois qu'il retombe.
    if (t >= a.souffle) {
      const foulee = espece === 'poney' ? 2.6 : espece === 'cheval' ? 2.05 : 1.7
      const periode = galop > 0.35 ? 1 / foulee : mel(3.4, 1.1, borne(a.effort * 0.7 + galop))
      const nom = espece === 'vache' ? 'vache-souffle' : espece === 'taureau' ? 'taureau-souffle' : 'cheval-souffle'
      const g = mel(0.18, 1, borne(a.effort * 0.6 + galop * 0.55)) * (qui === 'joueur' ? 0.75 : 1)
      const tete: V3 = qui === 'joueur' ? this.devant(1.1, -0.35) : a.pos
      this.jouer(nom, { pos: tete, gain: g, taux: espece === 'poney' ? 1.28 : 1, ref: 2, envoi: 0.03, prio: 0.8 })
      a.souffle = t + (periode / Math.max(0.12, this.etat.k)) * mel(0.94, 1.08, Math.random())
    }
    // Le harnais du joueur suit ses propres sabots ; celui de l'adversaire, ou d'un joueur sans appel à sabot(), garde sa cadence.
    if (a.v > 1.2 && d < 30 && (qui === 'adversaire' || t - a.dernier > 0.6)) {
      a.phase += dt * mel(1.2, 2.1, galop) * this.etat.k
      if (a.phase >= 1) { a.phase -= 1; this.ferraille(a, qui, mel(0.3, 0.8, galop)) }
    }
  }
  private devant(m: number, h: number): V3 {
    const l = this.ctx?.listener, fx = l?.forwardX?.value ?? 0, fz = l?.forwardZ?.value ?? -1
    return [this.oreille[0] + fx * m, this.oreille[1] + h, this.oreille[2] + fz * m]
  }
  cri(pos: V3, espece: Espece) {
    const nom = espece === 'vache' ? 'vache-meugle' : espece === 'taureau' ? 'taureau-mugit' : espece === 'poney' ? 'poney-hennit' : Math.random() < 0.4 ? 'cheval-ebroue' : 'cheval-hennit'
    this.jouer(nom, { pos, ref: 5, envoi: 0.22, prio: 2.2 })
  }

  // ------------------------------------------------------------------ chocs
  /** Le trou : il ne reste que le cœur. */
  private faireSilence(silence: number, tcS: number) {
    for (const [b, x] of [['s_proche', 1], ['s_foule', 0.8], ['s_decor', 1], ['s_musique', 0.6], ['s_dedans', 2]] as const) this.vers(this.n[b].gain, silence * x, tcS)
  }
  avantImpact() {
    const ctx = this.ctx, e = this.etat
    if (!ctx || e.silence) return
    const t = ctx.currentTime
    e.silence = true; e.silenceFin = t + 0.75 / Math.max(0.12, e.k)
    for (const b of SOURDINES) this.n[b].gain.cancelScheduledValues(t)
    this.faireSilence(0.03, 0.028)
    this.boucle('souffle-calme', 'homme-calme', 0, { bus: 'dedans', tc: 0.04 }); this.boucle('souffle-fort', 'homme-fort', 0, { bus: 'dedans', tc: 0.04 })
    this.boucle('vent', 'vent-fente', 0.25, { bus: 'dedans', tc: 0.04 })
    e.reprise = Math.max(e.reprise, t + 0.5)
    this.jouer('coeur', { bus: 'impact', gain: 1.5, fixe: true, prio: 3, temps: 0 }); this.prochainCoeur = t + 0.6
  }
  private rendreSon(vite: boolean) {
    const ctx = this.ctx!, e = this.etat, t = ctx.currentTime
    e.silence = false; e.silencePret = t + 1.2
    for (const b of SOURDINES) this.n[b].gain.cancelScheduledValues(t)
    this.vers(this.n.s_proche.gain, 1, vite ? 0.05 : 0.02); this.vers(this.n.s_dedans.gain, 1, 0.02)
    this.vers(this.n.s_foule.gain, 1, vite ? 0.12 : 0.3, vite ? 0 : t + 0.16)
    this.vers(this.n.s_decor.gain, 1, vite ? 0.15 : 0.6, vite ? 0 : t + 0.3)
    this.vers(this.n.s_musique.gain, 1, vite ? 0.3 : 0.9, vite ? 0 : t + 0.7)
  }
  impact(pos: V3, o: { force: number; sur: Surface; glisse: boolean; brise: boolean; arme: string }) {
    const ctx = this.ctx
    if (!ctx) return
    const e = this.etat, t = ctx.currentTime, f = borne(o.force), d = this.distance(pos), moi = d < 1.6
    const lance = o.arme === 'lance' || !o.arme, gros = lance && f > 0.3
    if (gros && !e.silence) { // personne n'a prévenu : on creuse le trou au moment même, le choc prend toute la place
      for (const b of ['s_foule', 's_decor', 's_musique']) { this.n[b].gain.cancelScheduledValues(t); this.vers(this.n[b].gain, 0.05, 0.008) }
      e.silence = true
    }
    if (e.silence) this.rendreSon(false)
    e.choc = t
    const B: Jeu = { pos, bus: 'impact', ref: 4.5, prio: 4, temps: 0.62 }, g = mel(0.3, 1, Math.pow(f, 0.8)), appui = o.glisse ? 0.55 : 1

    // 1. la matière touchée
    const mat = { ecu: 'choc-ecu', plastron: 'choc-plastron', casque: 'choc-casque', monture: 'choc-chair', barriere: 'choc-barriere' }[o.sur]
    this.jouer(mat, { ...B, gain: g * appui, taux: mel(1.12, 0.92, f), envoi: 0.3 * f })
    // Sur le plastron ou l'écu, le corps derrière encaisse ; un choc n'est jamais un seul matériau.
    if (o.sur === 'ecu' && f > 0.45) this.jouer('choc-plastron', { ...B, gain: g * 0.4 * appui, taux: 0.86, retard: 0.004, prio: 3 })
    if (o.sur === 'plastron' && f > 0.45) this.jouer('choc-chair', { ...B, gain: g * 0.6 * appui, retard: 0.003, prio: 3 })
    // 2. l'arme
    if (lance) {
      if (!o.brise) this.jouer('bris-court', { ...B, gain: g * 0.38, taux: 0.84, retard: 0.002, prio: 3 })
    } else {
      const a = { epee: 'epee-choc', masse: 'masse-choc', marteau: 'marteau-choc', fleau: 'fleau-choc' }[o.arme] ?? 'epee-choc'
      if (o.sur !== 'monture') this.jouer(a, { ...B, gain: g * appui, envoi: 0.16 * f, retard: 0.001 })
    }
    // 3. le bois qui éclate, puis ses morceaux qui retombent
    if (o.brise) {
      this.jouer('bris-long', { ...B, gain: mel(0.6, 1, f), taux: mel(1.06, 0.94, f), retard: 0.006, envoi: 0.34, prio: 4 })
      this.jouer('bris-court', { ...B, gain: 0.85, retard: 0.001, envoi: 0.2, prio: 4 })
      const k = Math.max(0.2, this.tempo())
      for (let i = 0; i < 3; i++) this.jouer('eclats', { pos: [pos[0] + (Math.random() - 0.5) * 5, 0.1, pos[2] + (Math.random() - 0.5) * 5], ref: 3.5, gain: mel(1, 0.5, i / 2), retard: (0.42 + i * 0.27 + Math.random() * 0.12) / k, taux: mel(0.9, 1.15, Math.random()), envoi: 0.08, prio: 1.6 })
    }
    // 4. l'acier qui dérape
    if (o.glisse) this.jouer('glisse-metal', { ...B, gain: mel(0.5, 1, f), retard: 0.012, envoi: 0.14, prio: 3 })
    // 5. le coup dans le corps
    if (d < 6) {
      this.jouer('sourd', { bus: 'impact', gain: g * appui * borne(1.25 - d / 6), taux: mel(1.25, 0.9, f), fixe: true, prio: 4, temps: 0.5 })
      if (f > 0.55 && !o.glisse) this.jouer('boom', { bus: 'impact', gain: (f - 0.35) * borne(1.2 - d / 6), fixe: true, prio: 3, temps: 0.4 })
      for (let i = 0; i < 3; i++) this.jouer('plaques', { bus: 'dedans', gain: g * mel(4.5, 2, i / 2), retard: 0.05 + i * 0.09 + Math.random() * 0.04, prio: 1.4 })
    }
    if (moi && o.sur === 'casque') this.jouer('choc-casque', { bus: 'dedans', gain: g * 0.9, taux: 0.8, fixe: true, retard: 0.004, prio: 4, temps: 0.6 })
  }
  chute(pos: V3, energie: number) {
    const f = borne(energie), k = Math.max(0.2, this.tempo())
    this.jouer('chute', { pos, bus: 'impact', ref: 4, gain: mel(0.4, 1, f), taux: mel(1.08, 0.94, f), envoi: 0.18, prio: 3.5, temps: 0.7 })
    if (this.distance(pos) < 5) this.jouer('sourd', { bus: 'impact', gain: mel(0.2, 0.85, f), taux: 0.95, prio: 3, temps: 0.5 })
    if (f > 0.35) this.jouer('roule', { pos, ref: 3.5, gain: f, retard: (0.28 + Math.random() * 0.1) / k, prio: 2 })
    this.jouer('mailles', { pos, gain: 3.5 * f, retard: 0.12 / k, prio: 1.5 })
  }
  frottement(pos: V3, vitesse: number) {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    let q = this.traine.find(x => Math.hypot(x.pos[0] - pos[0], x.pos[2] - pos[2]) < 2.5)
    if (!q) { if (this.traine.length >= 3) return; q = { pos, vu: t, id: 'traine-' + Math.random().toString(36).slice(2, 7) }; this.traine.push(q) }
    q.pos = [pos[0], pos[1], pos[2]]; q.vu = t
    this.boucle(q.id, 'frottement', borne(Math.pow(Math.abs(vitesse) / 7, 1.1)), { bus: 'proche', pos, ref: 3, tc: 0.06, taux: mel(0.72, 1.15, borne(Math.abs(vitesse) / 9)) })
  }
  sifflement(pos: V3, arme: string, force: number) {
    const nom = arme === 'fleau' ? 'fleau-siffle' : arme === 'epee' ? 'epee-siffle' : 'masse-siffle', f = borne(force)
    this.jouer(nom, { pos, gain: mel(0.3, 1, f), taux: mel(0.88, 1.14, f), ref: 2.5, prio: 1.6 })
  }
  lame(pos: V3, quoi: 'lames' | 'chair' | 'degaine' | 'pas' | 'heurt', force: number) {
    const f = borne(force), B: Jeu = { pos, bus: 'impact', ref: 3.5, prio: 3.5 }, al = 0.94 + Math.random() * 0.12
    if (quoi === 'lames') { this.jouer('epee-choc', { ...B, gain: mel(0.45, 1, f), taux: 1.14 * al, envoi: 0.2 * f }); this.jouer('glisse-metal', { ...B, gain: 0.25 + 0.4 * f, taux: 1.2 * al, retard: 0.02, envoi: 0.12, prio: 2.5 }) }
    if (quoi === 'chair') { this.jouer('choc-chair', { ...B, gain: mel(0.5, 1, f), taux: 1.05 * al, envoi: 0.08 }); if (this.distance(pos) < 4) this.jouer('sourd', { bus: 'impact', gain: 0.5 * f, taux: 1.1, prio: 3 }) }
    if (quoi === 'degaine') this.jouer('glisse-metal', { ...B, gain: 0.75, taux: 1.32, envoi: 0.2 })
    if (quoi === 'pas') { this.jouer('plaques', { pos, ref: 2.5, gain: mel(2.2, 4.5, f), taux: al, prio: 1.2 }); this.jouer('sabot-sable-leger', { pos, ref: 2.2, gain: 0.22 * mel(0.7, 1.3, f), taux: 0.72 * al, prio: 1.1 }) }
    if (quoi === 'heurt') { this.jouer('choc-ecu', { ...B, gain: mel(0.5, 0.9, f), taux: 0.86 * al }); this.jouer('choc-plastron', { ...B, gain: 0.5 * f, taux: 0.8 * al, retard: 0.004 }); if (this.distance(pos) < 4) this.jouer('sourd', { bus: 'impact', gain: 0.6 * f, prio: 3 }) }
  }
  effort(pos: V3, soi: boolean, force: number) { const f = borne(force); this.jouer('homme-coupe', { ...(soi ? { bus: 'dedans' as Bus } : { pos, ref: 2.2 }), v: [1, 3, 4][Math.floor(Math.random() * 3)], gain: (soi ? .32 : .6) * mel(.5, 1, f), taux: (soi ? 1.06 : 1) * (1.04 + Math.random() * .16), prio: 1.8, retard: .07 }) }
  souffle(pos: V3, soi: boolean, force: number) { const f = borne(force); if (soi || f < .3) return; this.jouer('homme-coupe', { pos, ref: 2.6, v: Math.random() < .5 ? 0 : 2, gain: mel(.45, 1, f), taux: .84 + Math.random() * .14, prio: 2.4, retard: .03 }) }
  geste(g: Geste) { this.jouer(g, { bus: 'dedans', prio: 2, envoi: 0 }) }

  // ------------------------------------------------------------------ l'homme
  respiration(effort: number, choc = false) {
    const e = this.etat, t = this.ctx?.currentTime ?? 0
    if (effort < 0) { e.respire = false; return }
    e.respire = true; e.effort = borne(effort)
    if (choc && this.ctx && t > e.reprise - 0.6) {
      this.jouer('homme-coupe', { bus: 'dedans', prio: 3.5, retard: 0.05, temps: 0.5 })
      const apnee = 1.15 / Math.max(0.3, this.tempo())
      this.jouer('homme-reprise', { bus: 'dedans', prio: 3.5, retard: apnee, temps: 0.5 })
      e.reprise = t + apnee + 3.6
      this.boucle('souffle-calme', 'homme-calme', 0, { bus: 'dedans', tc: 0.05 }); this.boucle('souffle-fort', 'homme-fort', 0, { bus: 'dedans', tc: 0.05 })
    }
  }

  // ------------------------------------------------------------------ foule, cour, musique
  foule(excitation: number) { this.etat.foule = borne(excitation); this.etat.foulePose = true; this.poserFoule() }
  private poserFoule() {
    const x = this.etat.foule, pic = (c: number, l: number) => borne(1 - Math.abs(x - c) / l), o = { bus: 'foule' as Bus, tc: 0.5, temps: 0.8 }
    this.boucle('foule-calme', 'foule-calme', x <= 0 ? 0 : borne(x / 0.12) * mel(1, 0.25, borne((x - 0.3) / 0.5)), o)
    this.boucle('foule-attente', 'foule-attente', Math.sqrt(x < 0.55 ? pic(0.55, 0.38) : pic(0.55, 0.75)), o)
    this.boucle('foule-clameur', 'foule-clameur', Math.pow(borne((x - 0.52) / 0.44), 0.8), o)
  }
  tribunes(a: V3, b: V3) {
    this.places = [a, b]
    if (!this.ctx) return
    ;[a, b].forEach((p, i) => { const g = this.gradins[i]; g.positionX.value = p[0]; g.positionY.value = p[1]; g.positionZ.value = p[2] })
    this.vers(this.n.diffus.gain, 0.42, 0.2); this.vers(this.n.gradins.gain, 1.05, 0.2)
  }
  reaction(r: Reaction) {
    const seq = this.etat.choc, t = this.ctx?.currentTime ?? 0, apres = t - seq < 0.5
    // La stupeur vient un tiers de seconde après le coup : le temps que le bruit traverse la lice.
    let retard = apres ? (r === 'choc' ? 0.26 : 0.7) / Math.max(0.3, this.tempo()) : 0
    if (r === 'rires' && this.finAnnonce > t) retard = Math.max(retard, this.finAnnonce - t - 0.25) // on rit après la chute de la blague
    this.jouer('react-' + r, { bus: 'foule', envoi: 0.12, prio: 3, retard, temps: 0.8 })
  }
  trompettes(victoire = false) { const v = this.jouer(victoire ? 'fanfare' : 'trompettes', { bus: 'voix', envoi: 0.35, prio: 3.5, fixe: true }); if (v) this.baisser(victoire ? 8 : 4) }
  tambours(on: boolean) {
    const t = this.ctx?.currentTime ?? 0
    if (on === this.tamb.on) return
    this.tamb = { on, t: t + 0.08, pas: 0, debut: t }
  }
  /** Pose l'horloge des tambours un peu en avance : le rythme ne dépend pas des images. */
  private battreTambours(t: number) {
    const m = this.tamb
    if (!m.on) return
    while (m.t < t + 0.16) {
      const x = borne((m.t - m.debut) / 22), bpm = mel(66, 128, x * x), pas = m.pas % 8, r = m.t - t
      const G = (g: number, taux = 1) => this.jouer('tambour-grave', { bus: 'foule', gain: g * mel(0.6, 1, x), taux, retard: r, envoi: 0.3, prio: 2.6 })
      const C = (g: number) => this.jouer('tambour-caisse', { bus: 'foule', gain: g * mel(0.2, 1, x), retard: r + Math.random() * 0.006, envoi: 0.2, prio: 1.6 })
      if (pas === 0) G(1, 0.94); else if (pas === 3) G(0.5, 1.02); else if (pas === 4) G(0.72)
      if (x > 0.25 && (pas === 2 || pas === 6)) C(0.7)
      if (x > 0.6) C(pas % 2 ? 0.35 : 0.5)
      m.pas++; m.t += 30 / bpm
    }
  }
  private baisser(duree: number) {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    for (const [b, v] of [['d_musique', 0.32], ['d_foule', 0.45]] as const) { const p = this.n[b].gain; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.07); p.setTargetAtTime(1, t + duree, 0.45) }
  }
  annonce(cle: string): number {
    const ctx = this.ctx, b = this.banque
    let nom = crieur() + cle
    if (!b.existe(nom)) { const groupe = Object.keys(b.fiches).filter(k => k.startsWith(nom + '-')); if (!groupe.length) return 0; nom = groupe[Math.floor(Math.random() * groupe.length)] }
    const n = b.fiches[nom].v.length, v = n > 1 ? Math.floor(Math.random() * n) : 0, duree = b.duree(nom, v)
    if (!ctx) return duree
    const t = ctx.currentTime, reste = this.finAnnonce - t
    let attente = 0
    if (reste > 0) { if (reste < 1.1) attente = reste + 0.12; else if (this.annonceEnCours) this.couper(this.annonceEnCours, 0.025) }
    // Juste après un choc, le héraut laisse d'abord passer le fracas.
    attente = Math.max(attente, this.etat.choc + 0.75 - t)
    this.finAnnonce = t + attente + duree
    const lance = () => {
      const r = Math.max(0, t + attente - ctx.currentTime)
      this.annonceEnCours = this.jouer(nom, { bus: 'voix', envoi: 0.3, prio: 5, fixe: true, temps: 0.3, v, retard: r, gain: niveau('heraut') / niveau(nom) })
      this.baisser(r + duree)
    }
    if (b.pret(nom)) lance(); else void b.charger(ctx, nom).then(p => { if (p && ctx.currentTime - t < 0.6) lance() })
    return attente + duree
  }
  musique(piste: Piste | null, fondu = 2) {
    if (piste === this.musiqueVoulue) return
    const avant = this.musiqueVoulue; this.musiqueVoulue = piste
    if (!this.ctx) return
    if (avant) { this.eteindre('musique-' + avant, fondu / 4); if (this.finale) { this.couper(this.finale, fondu / 4); this.finale = null } setTimeout(() => { if (this.musiqueVoulue !== avant) this.banque.oublier('mus-' + avant) }, fondu * 2000 + 500) }
    if (!piste) return
    if (piste === 'menu' || piste === 'tension') this.boucle('musique-' + piste, 'mus-' + piste, 1, { bus: 'musique', tc: Math.max(0.05, fondu / 4), temps: 0 })
    else {
      const joue = () => { if (this.musiqueVoulue === piste) this.finale = this.jouer('mus-' + piste, { bus: 'musique', fixe: true, prio: 6, temps: 0 }) }
      if (this.banque.pret('mus-' + piste)) joue(); else void this.banque.charger(this.ctx, 'mus-' + piste).then(p => { if (p) joue() })
    }
  }
  private finale: Voix | null = null
  ambiance(a: Ambiance) {
    if (a === this.ambianceVoulue) return
    const avant = this.ambianceVoulue; this.ambianceVoulue = a
    if (!this.ctx) return
    if (avant) { this.eteindre('ambiance', 0.8); this.eteindre('ambiance-casque', 0.8); setTimeout(() => { if (this.ambianceVoulue !== avant) this.banque.oublier('amb-' + avant) }, 7000) }
    this.boucle('ambiance', 'amb-' + a, 1, { bus: 'decor', tc: 0.8, temps: 0.8 })
  }
  emetteur(id: string, nom: Emetteur, pos: V3 | null, volume = 1) {
    if (!pos) { this.emetteurs.delete(id); this.eteindre('emet-' + id, 0.4); return }
    this.emetteurs.set(id, { nom, pos, vol: volume })
    if (this.ctx) this.boucle('emet-' + id, nom === 'foule' ? 'foule-calme' : nom, volume, { bus: 'decor', pos, ref: 4, tc: 0.4 })
  }
  interface(nom: 'survol' | 'valide' | 'retour' | 'forge') { this.jouer('ui-' + nom, { bus: 'direct', prio: 5, temps: 0, envoi: nom === 'forge' ? 0.1 : 0 }) }
  repos() {
    const e = this.etat
    this.allures.clear(); this.traine = []; e.respire = false; e.vent = 0
    for (const id of [...this.boucles.keys()]) if (id === 'vent' || id.startsWith('souffle-') || id.startsWith('traine-')) this.eteindre(id, 0.2)
    this.tambours(false); this.ralenti(1); this.sonne(0)
    if (e.silence && this.ctx) this.rendreSon(true)
  }

  // ------------------------------------------------------------------ battement régulier (25 fois par seconde)
  avance() {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime, e = this.etat, dt = Math.min(0.3, t - this.tic); this.tic = t
    // Le choc annoncé n'est pas venu : la lance est passée à côté.
    if (e.silence && t > e.silenceFin) {
      this.rendreSon(true)
      const a = this.allures.get('adversaire')
      if (a) this.jouer('passage', { pos: a.pos, ref: 4, prio: 2 })
    }
    for (const [qui, a] of this.allures) if (t - a.vu > 0.35) { this.allures.delete(qui); if (qui === 'joueur') this.boucle('vent', 'vent-fente', 0, { bus: 'dedans', tc: 0.3 }) }
    this.traine = this.traine.filter(q => { if (t - q.vu < 0.16) return true; this.eteindre(q.id, 0.08); return false })
    for (const [id, b] of this.boucles) if (b.arret && t > b.arret) this.eteindre(id, 0.05)

    // Souffle de l'homme : deux boucles fondues selon l'effort, coupées net par un choc.
    if (e.respire && t > e.reprise && !e.silence) {
      const x = e.effort, c = mel(0.55, 1, e.casque)
      this.boucle('souffle-calme', 'homme-calme', c * Math.sqrt(borne(1 - (x - 0.25) / 0.35)) * mel(0.6, 1, borne(x * 3)), { bus: 'dedans', tc: 0.5, taux: mel(0.94, 1.1, x), temps: 0.7 })
      this.boucle('souffle-fort', 'homme-fort', c * Math.sqrt(borne((x - 0.25) / 0.35)) * mel(0.55, 1, x), { bus: 'dedans', tc: 0.5, taux: mel(0.88, 1.1, x), temps: 0.7 })
    } else if (!e.respire) for (const id of ['souffle-calme', 'souffle-fort']) if (this.boucles.has(id)) this.eteindre(id, 0.2)

    // Cœur : il n'existe que dans l'effort, le ralenti ou l'étourdissement.
    const peur = Math.max(e.respire ? borne((e.effort - 0.45) / 0.55) * 0.55 : 0, e.sonne * 0.9, e.k < 0.8 ? 1 - e.k : 0)
    if (peur > 0.04 && t > this.prochainCoeur && !e.silence) {
      this.jouer('coeur', { bus: 'dedans', gain: peur, taux: mel(1, 1.12, e.effort), prio: 2.5, temps: 0.25 })
      this.prochainCoeur = t + (e.k < 0.8 ? 1.05 : 60 / mel(86, 158, e.effort))
    }
    // Acouphène : si personne n'entretient la valeur, elle s'éteint d'elle-même.
    if (e.sonne > 0 && t - e.sonneVu > 0.25) { e.sonne = e.sonne < 0.02 ? 0 : e.sonne * Math.exp(-dt / 1.7); this.poserSonne() }
    this.battreTambours(t)
    if (this.ambianceVoulue === 'pluie') this.boucle('ambiance-casque', 'pluie-casque', e.casque, { bus: 'dedans', tc: 0.4 })
    if ((this.ambianceVoulue === 'aube' || this.ambianceVoulue === 'neige') && t > this.prochainOiseau) {
      if (this.prochainOiseau) { const a = Math.random() * 6.283, r = 25 + Math.random() * 25; this.jouer('oiseau', { pos: [this.oreille[0] + Math.cos(a) * r, 12, this.oreille[2] + Math.sin(a) * r], bus: 'decor', ref: 25, envoi: 0.2, prio: 0.5 }) }
      this.prochainOiseau = t + 6 + Math.random() * 14
    }
  }
  /** Pour la page d'essai. */
  mesures() { return { voix: this.voix.length, boucles: [...this.boucles.keys()], etat: { ...this.etat }, temps: this.ctx?.currentTime ?? 0 } }
  fermer() { clearInterval(this.horloge); if (this.ctx instanceof AudioContext) void this.ctx.close() }
}
