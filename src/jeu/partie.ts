// Le jeu : chargement, boucle, caméra dans le casque, ralenti, rejeu, points.
import { Frustum, Matrix4, type Object3D, PerspectiveCamera, Quaternion, Scene, Sphere, Vector2, Vector3, WebGPURenderer } from 'three/webgpu'
import loadMujoco from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'
import { libre, lus, prends } from '../fichiers'
import { cadence, cede } from '../cede'
import { Joute, type Cote, type Evt } from '../sim/joute'
import { MONTURES } from '../sim/allure'
import { IO } from '../sim/pose'
import { add, clamp, dot, mul, smooth, type V3 } from '../sim/math'
import { QUALITES, belle, creerArene, type Arene, type NomAmbiance, type Qualite } from '../render/arene'
import { Caparacon } from '../render/tissu'
import { prepareReflets } from '../render/acier-reflets'
import { Cavalier, priseRenes } from '../render/cavalier'
import { Monture } from '../render/monture'
import { Effets } from '../render/effets'
import { FENTE, Image } from '../render/image'
import { brancheEtoffes } from '../render/tissu-moteur'
import { mouille } from '../render/acier'
import { refaitReflets } from '../render/acier-reflets'
import { ENSEMBLE_SANS_GEL, Programmes, sansGel } from '../render/programmes'
import type { Look } from '../render/apparence'
import { Definition } from './definition'
import { Pelage } from '../render/pelage'
import { coupFranc } from './regles'
import { creerSon, type Son, type Surface } from '../audio'
import { Memoire, Rejeu } from './memoire'
import { Pied } from './pied'
import { enGarde } from '../sim/duel'
import { LISTE, type Morceau } from '../sim/modele'
import { Moignons, Sang } from '../render/sang'
import { Pilote, type Caractere } from './ia'
import type { Ligne } from '../net/ligne'
import { autonome, Vr } from './vr'
export type Phase = 'atelier' | 'attente' | 'course' | 'rejeu' | 'bilan'
/** qui est tombé, qui est mort et de quoi, en combien de passes et de secondes */
export interface Bilan { chute: [boolean, boolean]; mort: [boolean, boolean]; cause?: string; passes?: number; duree?: number }
export interface Reglages { qualite: Qualite; /** choisie à la main : ne baisse plus toute seule */ choisie?: boolean; realiste: boolean; volume: number; sensibilite: number; ralenti: boolean; sang: boolean }
interface Plan { a: number; b: number; k: number; cam: (t: number) => void }
/** à la première visite, l'adversaire n'a d'abord que sa tenue (`look`) : `c` et `m` viennent après le menu */
interface Camp { c: Cavalier; m: Monture; look: Look }
const OS_NUM: Record<string, number> = IO, MOIGNON: Record<Morceau, string> = { tete: 'cou', brasD: 'brasD', brasG: 'brasG', jambeD: 'cuisseD', jambeG: 'cuisseG' }
const vers = (dt: number, t: number) => 1 - Math.exp(-dt / t), POSE = 3
/** tout ce que porte `s`, montré le temps de demander ses programmes ; rend de quoi tout remettre */
function montre(s: Object3D) {
  const avant: [Object3D, boolean, boolean][] = []; s.traverse((o: any) => {
    avant.push([o, o.visible, o.frustumCulled]); o.frustumCulled = false; if (!o.isMesh) return
    if (!o.geometry.isInstancedBufferGeometry /* pluie, neige, braises : selon le temps */) o.visible = true // trop loin d'ici, ou pas encore cassé
    const i = o.geometry.attributes.skinIndex; if (i?.array instanceof Uint16Array && !i.data) i.array = new Uint32Array(i.array) // three le fera au premier dessin, et ne reconnaîtrait plus la pièce
  }); return () => { for (const [o, v, f] of avant) { o.visible = v; o.frustumCulled = f } }
}
export class Partie {
  r!: WebGPURenderer; scene = new Scene(); cam = new PerspectiveCamera(66, 1, .045, 3000); arene!: Arene; son!: Son; mj!: Awaited<ReturnType<typeof loadMujoco>>; j!: Joute; camps: [Camp, Camp] = [] as any; im!: Image; imCine!: Image; fx!: Effets; sg!: Sang; phase: Phase = 'atelier'; mem!: Memoire; private rejeu: Rejeu | null = null
  touches = new Set<string>(); vise: [number, number] = [0, .05]; couche = false; garde = false; visiere = true; pilote: Pilote | null = null; reg: Reglages; t = 0; private k = 1; private kv = 1; parti = false; private tFin = 0; private tImpact = -1; private bloque = 0; bilan: Bilan = this.vierge(); private lu = 0; private lacet = .12; private tang = 0; private qv = new Quaternion(); private yv = 0; private sec = 0; private rv = { t: 0, plan: 0, plans: [] as Plan[], lu: 0 }
  orbite = { a: 0, h: .12, d: 5.2, cible: 0 }; private oa = .8; private ot = 0; private fAv = ''; decale = 0; focus: 'monture' | 'armure' | 'casque' | 'arme' | 'ecu' = 'monture'; private oc = new Vector3(0, 1.3, 0); private od = 5.2; surFin: (b: Bilan) => void = () => { }; surPhase: (p: Phase) => void = () => { }; ms = 16; private hist: number[] = []; private occupe = false; auto = false; mire = { x: 0, y: 0, vu: false, zone: '', sur: 0 }
  /** recul au départ, en mètres depuis le milieu de la lice */ distance = 44
  /** duel en ligne : la ligne avec l'autre joueur ; nulle dans une partie seul */ ligne: Ligne | null = null
  readonly pied = new Pied(); dehors = false; surFait: (f: string, qui: number) => void = () => { }; private lent = { t: -9, d: 0, k: 1 }; /** temps d'arrêt au choc (s réelles) ; dernier ralenti de duel ; balancement de la tête : lacet, tangage, roulis et leurs vitesses */ private fige = 0; private tLent = -9; private bal = [0, 0, 0, 0, 0, 0]; private recul = 0
  readonly vr = new Vr(this)
  constructor(reg: Reglages) { this.reg = reg; if (autonome() && !reg.choisie) reg.qualite = 'fluide' }
  /** la souris a bougé, en fraction d'écran corrigée par la sensibilité */
  souris(dx: number, dy: number) { const A = this.j.cotes[0]; if (A.etat !== 'selle') this.pied.souris(dx, dy); else this.vise = [clamp(this.vise[0] + dx, -.45, .45), clamp(this.vise[1] - dy, -.12, .58)] }
  /** le joueur est à pied */
  get aPied() { return this.phase === 'course' && this.j.cotes[0].etat !== 'selle' }
  private cran = 0
  /** qualité affichée : celle des réglages, ou un à deux crans plus bas si la machine n'a pas suivi */
  get qualite(): Qualite { return QUALITES[Math.min(QUALITES.length - 1, QUALITES.indexOf(this.reg.qualite) + this.cran)] }
  /** le joueur choisit sa qualité : on repart d'elle, au plus haut */
  choisit() { this.cran = 0; this.def.neuf(); this.taille(); this.images() }
  private vierge(): Bilan { return { chute: [false, false], mort: [false, false] } }
  async init(div: HTMLElement, a: Look, b: Look, amb: NomAmbiance, dit: (s: string, p?: number) => void) {
    const r = this.r = new WebGPURenderer({ antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.xr.enabled = 'xr' in navigator && 'XRGPUBinding' in globalThis /* avant l'ouverture de la carte graphique, sinon le casque la refuse */; div.append(r.domElement); this.taille(); addEventListener('resize', () => this.taille()); await r.init(); brancheEtoffes(r); dit('On dresse les tribunes', .15)
    const [arene, mj, son] = await Promise.all([creerArene(r, this.scene, amb, this.qualite), /* déjà là quand la physique le redemande */ prends(wasm).then(() => loadMujoco({ locateFile: () => wasm } as any)), creerSon()]); this.arene = arene; arene.passage(true); this.mj = mj; this.son = son; dit('On selle les montures', .55); this.fx = new Effets((x, z) => arene.hauteur(x, z)); this.sg = new Sang((x, z) => arene.hauteur(x, z)); this.sg.pret = true; this.scene.add(this.fx.groupe, this.sg.groupe); this.son.volume.general = this.reg.volume; this.son.tribunes([11, 3, 0], [-13, 3, 0])
    if (Programmes.possible(r)) await this.prepare(a, b, dit); else { await this.equipe(a, b); dit('On lace les heaumes', .85); this.images() }
    this.dessine(.016); await new Promise(z => setTimeout(z, 30)); dit('', 1); r.setAnimationLoop(() => this.image())
  }
  /** les programmes du décor se fabriquent pendant qu'on habille les cavaliers, le reste ensuite ; rien ne doit se fabriquer plus tard, en plein jeu */
  private async prepare(a: Look, b: Look, dit: (s: string, p?: number) => void) {
    const apres = ENSEMBLE_SANS_GEL; if (apres) this.camps[1] = { look: structuredClone(b) } as Camp /* la joute, les bannières et les couleurs sont déjà les siennes */; const { r, arene } = this, P = new Programmes(r), gens = this.equipe(a, apres ? null : b), souffle = (ms: number) => new Promise(z => setTimeout(z, ms)) /* la jauge se redessine */; P.suivi = k => dit('', .55 + .15 * k); let blanchi = () => { }; const blancs = new Promise<void>(ok => { blanchi = ok })
    if (apres) { this.premier = Promise.race([libre(), gens]).then(() => this.vient(b, blancs)) /* dès que la ligne est libre, sans attendre que le joueur soit habillé */; this.son.patience = this.premier.catch(() => { }) } this.images(); await souffle(20)
    this.cam.position.set(0, 2, 8); this.cam.updateMatrixWorld(); arene.maj(.016, 0, this.cam, this.oc); P.blanc(() => this.imCine.rend(), this.scene)
    await gens; dit('On lace les heaumes'); await souffle(20); /* chacun à sa place, pour que les tissus partent de là */ this.anime(this.j, .016); P.blanc(() => { for (const x of new Set([this.imCine, this.im])) x.rend() }, this.scene); blanchi(); P.suivi = k => dit('', .7 + .3 * k); await P.attend()
    /* ce que le blanc a laissé vide : l'ombre lointaine, rarement redessinée, la photo de l'arène dans l'acier, la mémoire de l'anticrénelage */ arene.passage(true); refaitReflets(r); this.imCine.oublie(); if (this.im !== this.imCine) this.im.range() /* la vue du casque ne sert qu'à la première charge */; cadence.vu = true
  }
  images() { for (const i of new Set([this.im, this.imCine])) i?.libere(this.avenir ?? this.presentation); this.im = new Image(this.r, this.scene, this.cam, this.qualite, false, this.arene); this.imCine = this.qualite === 'fluide' ? this.im : new Image(this.r, this.scene, this.cam, this.qualite, true, this.arene, this.im); this.taille(); this.teinte() }
  teinte() { this.im.regle(this.arene); this.imCine.regle(this.arene) }
  taille() { this.aPoser = POSE; const q = this.qualite, p = Math.min(devicePixelRatio, belle(q) ? 2 : q === 'haute' ? 1.35 : .9), e = this.echelle * Math.min(1, Math.sqrt((q === 'ultra' ? 8.4e6 : 3.5e6) / (innerWidth * innerHeight * p * p))); this.im?.definition(e); this.imCine?.definition(e) /* l'image garde la taille de l'écran ; la scène est calculée sur 3,5 millions de points au plus (8,4 en ultra : toute la 4K), puis reconstituée */; Pelage.qualite = q; this.r.setPixelRatio(p); this.r.setSize(innerWidth, innerHeight); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix() }
  async temps(a: NomAmbiance) { await this.arene.changer(a); if (this.arene.ambiance !== a) return /* un autre temps a été préféré : ni sa pluie ni ses bruits */; this.aPoser = POSE; this.def.calme(); mouille.value = ({ pluie: 1, neige: .35, plomb: .25 } as Record<string, number>)[a] ?? 0; this.son.ambiance(a); this.teinte() }
  /** rend la mémoire graphique des anciens personnages, sauf ce qui sert encore à l'écran (modèles partagés) */
  private vide(vieux: Object3D[]) {
    const garde = new Set<unknown>(), pieces = (o: any) => [o.geometry, o.skeleton, ...(Array.isArray(o.material) ? o.material : [o.material]), o.customDepthMaterial].filter(x => x?.dispose)
    for (const s of [this.scene, this.attendu?.c.groupe, this.attendu?.m.groupe]) s?.traverse(o => pieces(o).forEach(x => garde.add(x))); for (const g of vieux) g.traverse(o => { for (const x of pieces(o)) if (!garde.has(x)) { garde.add(x); x.dispose() } (o as any).dispatchEvent({ type: 'dispose' }) /* forme et matière partagées : sans ce signal, three garde la pièce et, par son parent, toute l'ancienne tenue, 20 Mo à chaque changement */ })
  }
  /** refait les personnages ; ne remplace les anciens qu'une fois les nouveaux prêts */
  async equipe(a: Look | null, b: Look | null) { const [A, B] = await Promise.all([a && this.habille(a), b && this.habille(b)]); await this.avenir; this.pose(A, B) }
  private async habille(l: Look): Promise<Camp> { Caparacon.finesse = this.qualite === 'fluide' ? 1 : 2; const [c, m] = await Promise.all([Cavalier.cree(l), Monture.cree(l)]); m.regle(); await cede(); c.outrance(true); return { c, m, look: structuredClone(l) } }
  /** retire un cavalier et sa monture ; rend ce qu'il reste à vider */
  private quitte(v: Camp) { v.m.capar?.libere(); v.c.surcot?.libere(); v.m.harnais?.libere(); const G = [v.c.groupe, v.m.groupe]; this.scene.remove(...G); return G }
  private pose(A: Camp | null, B: Camp | null) {
    const vieux: Object3D[] = []; if (B && this.attendu) { vieux.push(...this.quitte(this.attendu)); this.attendu = null }
    for (const [i, n] of [A, B].entries()) if (n) { const v = this.camps[i]; if (v?.c) vieux.push(...this.quitte(v)); this.camps[i] = n; this.scene.add(n.c.groupe, n.m.groupe) }
    this.vide(vieux); this.def.calme()
    this.arene.couleurs([this.camps[0].look.c1, this.camps[0].look.c3], [this.camps[1].look.c1, this.camps[1].look.c3]); this.replace()
  }
  /** l'adversaire suivant et son temps, d'un coup. Leurs programmes graphiques se fabriquent d'abord ensemble, l'ancienne scène restant à l'écran ; demandés au premier dessin ils se feraient un par un, image figée, des dizaines de secondes la première fois */
  async recoit(a: NomAmbiance, l: Look | null) {
    this.depuis = l && { ...lus, programmes: 0 }; const v = this.venue, n = l && this.habille(l), pret = Promise.resolve(n).then(c => v !== this.venue ? null : this.avenir = this.patiente(s => this.apprete(a, c, s)).finally(() => { this.avenir = null }))
    this.arene.avant = pret; const q = this.temps(a); this.arene.avant = null; await q; const c = await n; if (c) { if (v === this.venue) this.pose(null, c); else this.vide(this.quitte(c)) }
  }
  /** choisi de nouveau alors qu'il n'a pas quitté la lice : vrai, rien à charger, et celui qui se préparait n'entrera pas, ni son temps. Faux : il faut le faire venir. */
  reste(a: NomAmbiance, l: Look) { if (!this.la || this.arene.ambiance !== a || JSON.stringify(this.camps[1].look) !== JSON.stringify(l)) return false; this.venue = {}; this.arene.reste(); return true }
  /** change quand on renonce à celui qui se prépare */ private venue: object | null = null
  /** l'adversaire du premier duel : tenu quand il peut combattre. Ses fichiers et ses programmes viennent pendant qu'on est déjà à l'atelier. */ premier: Promise<void> = Promise.resolve()
  private async vient(l: Look, /** la scène où il entrera a été dessinée à blanc */ blancs: Promise<unknown>) { this.depuis = { ...lus, programmes: 0 }; const c = await this.habille(l); await blancs; await (this.presentation = this.patiente(s => this.presente(c, s))); this.presentation = null; if (this.camps[1].c) this.vide(this.quitte(c)) /* un autre est entré entre-temps */; else this.attendu = c }
  private presentation: Promise<unknown> | null = null
  /** les programmes et les images d'un cavalier pour la scène qui est à l'écran, avant qu'il y entre : le reste n'a pas changé, inutile de le reprendre */
  private async presente(n: Camp, suivi: () => void) { if (this.vr.actif || !this.im.sait) return; for (const g of [n.c.groupe, n.m.groupe]) for (const i of new Set([this.imCine, this.im])) { const rend = montre(g); let P; try { P = i.prepare(g, suivi, this.scene) } finally { rend() } await P } }
  /** prêt, mais pas encore sur la lice : il n'y entre que sa place hors champ, ou l'image au noir */ private attendu: Camp | null = null
  /** l'adversaire peut se montrer et combattre */ get la() { return !!(this.camps[1].c ?? this.attendu) }
  /** octets et programmes comptés quand l'adversaire a été demandé */ private depuis: typeof lus & { programmes: number } | null = null
  /** où en est celui qu'on attend, de 0 à 1 : ses fichiers, puis ses programmes */
  get arrivee() { const d = this.depuis; return d ? .85 * clamp((lus.recus - d.recus) / Math.max(1, lus.annonces - d.annonces), 0, 1) + .15 * (1 - Math.exp(-d.programmes / 15)) : 0 }
  private entre() { const n = this.attendu; if (!n) return; this.attendu = null; this.camps[1] = n; this.scene.add(n.c.groupe, n.m.groupe); sansGel(this.r) /* ses ombres */; this.aPoser = POSE; this.arene.passage(true) /* l'ombre lointaine se redessine */; this.def.calme() }
  /** sa place, et l'ombre longue du matin, sont hors de l'image */
  private horsChamp() { const C = this.cam, p = this.j.P(this.j.cotes[1].tronc); return !new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse), C.coordinateSystem, C.reversedDepth).intersectsSphere(new Sphere(new Vector3(...p), 15)) }
  /** attend `f`, qui donne signe de vie à chaque programme prêt ; 20 s sans rien, ou un échec : tant pis, ce qui manque apparaîtra quand il viendra */
  private async patiente(f: (suivi: () => void) => Promise<unknown>) { let t = performance.now(), fini = false; const P = f(() => { t = performance.now(); if (this.depuis) this.depuis.programmes++ }).catch(() => { }).finally(() => { fini = true }); while (!fini && performance.now() - t < 20000) await Promise.race([P, new Promise(z => setTimeout(z, 500))]) }
  private avenir: Promise<unknown> | null = null; private ebauche: Scene | null = null
  /** une ébauche de la scène à venir, jamais dessinée : three garde les programmes qu'elle demande et la vraie scène, qui demande les mêmes, les trouve faits */
  private async apprete(a: NomAmbiance, n: Camp | null, suivi: () => void) {
    if (this.vr.actif /* le casque a sa propre vue */ || !this.im.sait) return
    const { r, scene, arene, camps: [, lui] } = this, S = new Scene(); S.environment = scene.environment; S.fogNode = scene.fogNode; let P: Promise<unknown> | undefined
    await arene.essaie(a, () => {
      S.children = n ? [...scene.children.filter(o => o !== lui.c?.groupe && o !== lui.m?.groupe), n.c.groupe, n.m.groupe] : [...scene.children]
      const rend = montre(S)
      try { P = Promise.all([...[...new Set([this.imCine, this.im])].map(i => i.prepare(S, suivi)), (S.children = [arene.groupe], prepareReflets(r, S, suivi))]) } finally { rend() }
    })
    await P; S.children = []; if (this.ebauche) (r as any).lighting.getNode(this.ebauche).dispose(); this.ebauche = S // gardée jusqu'au changement suivant : elle retient ce que la vraie scène n'a pas encore demandé
  }
  /** remet tout le monde au bout de la lice */
  replace(graine = Math.floor(Math.random() * 1e6)) {
    this.aPoser = POSE; const eq = (l: Look) => ({ espece: l.espece, taille: l.taille, lance: l.lance, poids: l.poids, solide: l.armure === 'mailles' ? .72 : l.armure === 'milanaise' ? 1.06 : 1 }), v = this.j; this.j = new Joute(this.mj, [eq(this.camps[0].look), eq(this.camps[1].look)], graine, this.distance, true); this.j.demembre = this.ligne ? this.ligne.regles.sang : this.reg.sang; this.sg.vide(); this.sg.graine(graine); this.pied.neuf(); this.lent.t = this.tLent = -9; this.fige = 0; this.bal.fill(0); this.vus = [-1, -1]; for (const c of this.camps) c.c?.propre(); v?.libere(); this.mem = new Memoire(this.j); this.rejeu = null; this.lu = 0; this.fx.vide(); this.fx.graine(graine); this.parti = this.croise = false; this.tFin = 0; this.tImpact = -1; this.k = this.kv = 1; this.couche = this.garde = false; this.vise = [0, .05]; this.lacet = .10; this.tang = 0; this.yv = 0; this.sec = 0; this.salit = [0, 0]; for (let i = 0; i < 20; i++) this.j.avance(1 / 60)
  }
  va(p: Phase) { this.phase = p; if (p === 'atelier') this.calé = false; this.surPhase(p) }
  /** prépare une course ; `c` = caractère de l'adversaire, nul quand c'est un autre joueur */
  course(c: Caractere | null, graine: number, intro = 0) { if (this.def.bout && !this.reg.choisie && this.qualite !== 'fluide') { this.cran++; this.def.neuf(); this.taille(); this.images() } else if (this.def.course()) this.taille(); this.plan = intro > 0 ? 'intro' : 'pov'; this.tPlan = 0; this.dIntro = intro; this.entre(); this.replace(graine); this.pilote = c && new Pilote(c, graine); this.pil2 = null; this.bilan = this.vierge(); this.bloque = 1.1; this.im.fermee.value = 0; this.im.noir.value = 1; this.imCine.noir.value = 1; this.va('attente') }
  plan: 'pov' | 'intro' = 'pov'; private tPlan = 0; private dIntro = 0
  finIntro() { if (this.plan === 'intro') { this.plan = 'pov'; this.bloque = .5; this.im.noir.value = 1 } }
  depart() { if (this.phase !== 'attente') return; this.parti = true; this.va('course') }
  /** le joueur met pied à terre, même avant le signal ; redemandé avant l'arrêt, il se ravise */
  descend() { const A = this.j.cotes[0]; if (this.phase === 'attente' && !this.ligne) { this.finIntro(); this.depart() } if (this.phase !== 'course' || A.etat !== 'selle' || A.duel.mort) return; A.cmd.descend = !A.cmd.descend; if (A.cmd.descend) this.couche = false; this.surFait(A.cmd.descend ? 'retient' : 'repart', 0) }
  /** les deux se sont croisés à cheval au moins une fois */ private croise = false
  private manette(dt: number) { const g = navigator.getGamepads?.().find(x => x?.connected); if (!g) return; const z = (v: number) => Math.abs(v) < .14 ? 0 : v, b = (i: number) => g.buttons[i]?.value > .35; this.vise[0] = clamp(this.vise[0] + z(g.axes[2] ?? 0) * dt * .55, -.45, .45); this.vise[1] = clamp(this.vise[1] - z(g.axes[3] ?? 0) * dt * .55, -.12, .58); const m = (i: number, c: string) => { const on = b(i); if (on !== this.bm[i]) { this.bm[i] = on; if (on) this.touches.add(c); else this.touches.delete(c) } }; m(0, 'Space'); if (b(1) && !this.bm[81]) this.descend(); this.bm[81] = b(1); this.axes = [z(g.axes[0] ?? 0), -z(g.axes[1] ?? 0)]; if (this.aPied) { this.pied.souris(z(g.axes[2] ?? 0) * dt * 1.5, z(g.axes[3] ?? 0) * dt * 1.1); if (b(0) && !this.bm[80]) this.pied.esquive(); this.bm[80] = b(0); if (b(2) && !this.bm[82]) this.pied.pousse(); this.bm[82] = b(2) } if (b(7) !== this.bm[7]) { this.bm[7] = b(7); this.couche = b(7) } if (b(6) !== this.bm[6]) { this.bm[6] = b(6); this.garde = b(6) } const x = z(g.axes[0] ?? 0); for (const [c, on] of [['ArrowRight', x > .4], ['ArrowLeft', x < -.4]] as const) if (on !== this.bm[c === 'ArrowRight' ? 90 : 91]) { this.bm[c === 'ArrowRight' ? 90 : 91] = on; if (on) this.touches.add(c); else this.touches.delete(c) } }
  private bm: Record<number, boolean> = {}; axes: [number, number] = [0, 0]
  private commande(dt: number) {
    if (this.vr.actif) this.vr.commande(dt); else this.manette(dt)
    const [A, B] = this.j.cotes, T = this.touches, k = A.cmd, d = this.ecart(); if (this.auto) { this.pil2 ??= new Pilote({ adresse: .9, nerfs: .9, cible: [1, 2, 1], fougue: 1, garde: 1 }, this.graineAuto++); this.pil2.maj(this.j, A, B, this.parti); this.pied.suit(this.j, A, B, dt) } else { const ep = T.has('Space') || T.has('ArrowUp') || T.has('KeyW'); k.allure = this.parti ? (ep ? 1.06 : .62) : 0; if (T.has('KeyS') || T.has('ArrowDown')) k.allure *= .55; k.couche = this.couche && A.dernier < 0 && !k.descend; k.garde = this.garde; k.penche = (T.has('KeyD') || T.has('ArrowRight') ? 1 : 0) - (T.has('KeyA') || T.has('ArrowLeft') ? 1 : 0); k.vise = this.reg.realiste ? [this.vise[0] * .9 - .035, this.vise[1] * .5] : [clamp(this.vise[0], -.42, .42), clamp(this.vise[1], -.10, .56)]; k.libre = this.reg.realiste; k.regard = [this.lacet, this.tang]; if (A.boucle >= 0) k.couche = false; if (A.etat !== 'selle') this.pied.ordonne(this.j, A, B, T, this.couche, this.garde, dt, !this.reg.realiste, this.axes); if (this.vr.actif) this.vr.corrige() }
    this.pilote?.maj(this.j, B, A, this.parti); if (this.phase === 'atelier') { A.cmd.allure = B.cmd.allure = 0; A.cmd.couche = false } void d; void dt
  }
  private pil2: Pilote | null = null; private graineAuto = 1 // joueur automatique des essais
  private ecart() { const [A, B] = this.j.cotes; return (A.boucle >= 0 || B.boucle >= 0) ? 60 : -this.j.devant(A.etat === 'selle' || B.etat !== 'selle' ? A : B, A.etat === 'selle' || B.etat !== 'selle' ? B : A) } // négatif avant le croisement
  private lit(E: Evt[], de: number, rejoue: boolean) { let i = de; for (; i < E.length; i++) { const e = E[i]; if (rejoue && e.t > this.rejeu!.t) break; this.evenement(e, rejoue) } return i }
  private evenement(e: Evt, rejoue: boolean) {
    const j = this.j, c = j.cotes[e.qui], L = this.camps[e.qui].look, moi = e.qui === 0, S = this.son, prof = e.dir ? [e.dir[0], e.dir[1], e.dir[2]] as V3 : [0, 0, -1] as V3, n = e.n ?? [0, 0, 1] as V3
    if (e.type === 'pose') return; const k = clamp((e.force ?? 0) / 6500, .1, 1.3), porte: V3 = [-Math.sin(c.cap) * 4, 0, -Math.cos(c.cap) * 4]; if (this.lame(e, rejoue)) return
    if (e.type === 'touche') { const sur: Surface = e.zone === 'casque' ? 'casque' : e.zone === 'ecu' ? 'ecu' : e.zone === 'monture' ? 'monture' : e.zone === 'lice' ? 'barriere' : 'plastron'; S.impact(e.pos, { force: k, sur, glisse: false, brise: false, arme: L.lance }); if (sur !== 'monture') this.fx.etincelles(e.pos, prof, n, k); if (!rejoue) { if (this.tImpact < 0) this.tImpact = e.t; if (!moi) { this.sec = Math.min(1.4, this.sec + k); S.sonne(e.zone === 'casque' ? .9 : k * .4); S.respiration(1, true) } if (e.zone === 'monture' && this.neuf(e.qui)) { this.surFait('monture', e.qui); S.cri(e.pos, this.camps[1 - e.qui].look.espece) } } }
    if (e.type === 'brise') { S.impact(e.pos, { force: k, sur: e.zone === 'casque' ? 'casque' : e.zone === 'ecu' ? 'ecu' : 'plastron', glisse: false, brise: true, arme: L.lance }); this.fx.brise(e.pos, prof, n, e.force ?? 4000, L.c1, L.c3, porte); if (!rejoue && e.zone !== 'monture') { this.surFait(e.zone === 'casque' ? 'casque' : 'brise', e.qui); S.reaction('clameur') } }
    if (e.type === 'glisse') { if (!rejoue && coupFranc(L.lance, e) && this.neuf(e.qui)) this.surFait(e.zone === 'casque' ? 'casque' : 'franc', e.qui); S.impact(e.pos, { force: k * .6, sur: 'plastron', glisse: true, brise: false, arme: L.lance }); this.fx.etincelles(e.pos, prof, n, k * .6) }
    if (e.type === 'sauve' && !rejoue) S.reaction(moi ? 'clameur' : 'choc')
    if ((e.type === 'cabre' || e.type === 'ecart') && !rejoue) S.cri(e.pos, L.espece)
    if (e.type === 'sol') { this.fx.chute(e.pos, clamp((e.vitesse ?? 5) / 8, .3, 1.3)); S.chute(e.pos, clamp((e.vitesse ?? 5) / 9, .3, 1.2)); this.salit[e.qui] = clamp(.25 + (e.vitesse ?? 5) * .035, .3, .6); if (!rejoue && moi) this.sec = 1.4 }
  }
  /** ce que fait l'épée : bruits, étincelles, sang, ralentis. Rend vrai quand tout est dit. */
  private lame(e: Evt, rejoue: boolean): boolean {
    const j = this.j, S = this.son, f = e.force ?? 0, ci = e.cible ?? 1 - e.qui, v = this.camps[ci], vc = j.cotes[ci], d = (e.dir ?? [0, 0, -1]) as V3, n = (e.n ?? [0, 1, 0]) as V3, sang = this.reg.sang, L = v.look, fait = (x: string) => { if (!rejoue) this.surFait(x, e.qui) }, secoue = (k: number) => { if (!rejoue && ci === 0) this.sec = Math.min(1.4, this.sec + k) }
    // le choc : un temps d'arrêt de quelques centièmes, la tête part avec le coup, et sur un coup décisif le temps s'étire
    const choc = (k: number, tete = 1) => { if (rejoue) return; if (j.cotes[0].etat !== 'selle' && j.cotes[1].etat !== 'selle') this.fige = Math.max(this.fige, clamp(.075 * k, 0, .11)); const y = this.pied.lacet, dx = d[0] * Math.cos(y) - d[2] * Math.sin(y), dz = -(d[0] * Math.sin(y) + d[2] * Math.cos(y)), B = this.bal, m = (ci === 0 ? 1 : -.35) * k * tete; B[3] -= dx * 1.9 * m; B[4] += (dz * .9 - d[1] * -1.6) * m; B[5] -= dx * 1.5 * m }, etire = (d: number, k: number, repos: number) => { if (!rejoue && j.t - this.tLent > repos && j.t > this.lent.t + this.lent.d) { this.tLent = j.t; this.lent = { t: j.t, d, k } } }
    switch (e.type) {
      case 'droit': if (!rejoue) { this.tImpact = -1 } return true
      case 'volte': case 'reprend': case 'garde': return true
      case 'pas': S.lame(e.pos, 'pas', .5 + .2 * f); return true
      case 'siffle': S.sifflement(e.pos, 'epee', .5 + .5 * f); if (j.cotes[e.qui].etat !== 'selle' && f > .3) S.effort(e.pos, e.qui === 0, f); return true
      case 'degaine': S.lame(e.pos, 'degaine', 1); if (!e.qui) fait('degaine'); return true
      case 'lames': S.lame(e.pos, 'lames', f); this.fx.etincelles(e.pos, d, n, .5 + f * .7); choc(.55 * f, .6); if (!rejoue) this.sec = Math.min(1.2, this.sec + .12 * f); return true
      case 'pare': S.impact(e.pos, { force: .25 + .5 * f, sur: 'ecu', glisse: false, brise: false, arme: 'epee' }); this.fx.copeaux(e.pos, d, n, f, L.c1); secoue(.25 * f); choc((e.fort ? .9 : .6) * f, .7); if (e.fort) { this.fx.etincelles(e.pos, d, n, .8); etire(.16, .32, 3); fait('juste') } return true
      case 'heurt': S.lame(e.pos, 'heurt', f); if (e.qui !== ci && j.cotes[e.qui].etat === 'selle') { this.fx.chute(e.pos, .5); secoue(1) } else { secoue(.7 * f); choc(.8 * f) } return true
      case 'ecuBrise': S.impact(e.pos, { force: .9, sur: 'ecu', glisse: false, brise: true, arme: 'epee' }); this.fx.fend(e.pos, d, n, L.c1, L.c3); if (!rejoue) this.surFait('ecuBrise', ci); return true
      case 'taille': { const os = OS_NUM[e.os ?? ''] ?? 2, g = e.sang ?? 0; if (e.zone === 'monture') { S.lame(e.pos, 'chair', f); if (!rejoue) S.cri(e.pos, L.espece); if (sang) this.sg.gerbe(e.pos, d, n, .25 + .4 * f); this.camps[e.qui].c.rougit(.2); return true }
        S.impact(e.pos, { force: .2 + .6 * f, sur: e.zone === 'casque' ? 'casque' : 'plastron', glisse: false, brise: false, arme: 'epee' }); this.fx.etincelles(e.pos, d, n, clamp(f * (1 - g), .1, 1)); if (g > .12) { S.lame(e.pos, 'chair', .4 + g); if (sang) { this.sg.gerbe(e.pos, d, n, Math.min(1, g)); v.c.plaie(j, vc, e.pos, os, .030 + .055 * Math.min(1.2, g)); this.camps[e.qui].c.rougit(.10 + .22 * g) } } secoue((e.zone === 'casque' ? 1 : .5) * f); choc(f * (e.zone === 'casque' ? 1.15 : .9)); S.souffle(e.pos, ci === 0, f); if (f > 1.15 && (e.zone === 'casque' || g > .3)) etire(.20, .28, 6); if (!rejoue && ci === 0) { S.respiration(.8, f > .7); if (e.zone === 'casque') S.sonne(.6 * f) } return true }
      case 'tranche': S.lame(e.pos, 'chair', 1.3); S.impact(e.pos, { force: .9, sur: 'plastron', glisse: false, brise: false, arme: 'epee' }); if (sang) { this.sg.gerbe(e.pos, d, n, 1.5); const s = Moignons.source(j, vc, e.morceau!), o = OS_NUM[MOIGNON[e.morceau!]]; v.c.plaie(j, vc, s.p, o, .15); this.camps[e.qui].c.rougit(.6) } choc(1.4); if (!rejoue) { this.sec = Math.min(1.4, this.sec + .5); this.lent = { t: j.t, d: e.morceau === 'tete' ? .50 : .36, k: e.morceau === 'tete' ? .20 : .30 }; S.reaction(e.morceau === 'tete' ? 'clameur' : 'choc') } fait('tranche-' + e.morceau); return true
      case 'mort': if (!rejoue) { this.bilan.mort[ci] = true; this.bilan.cause = e.os; this.bilan.duree = j.t; this.tImpact = j.t; if (e.os !== 'tete') this.lent = { t: j.t, d: .60, k: e.os === 'sang' ? .6 : .32 }; S.tambours(false); S.reaction('clameur'); this.surFait('mort-' + e.os, 1 - ci) } return true
      case 'descend': S.lame(e.pos, 'pas', .6); if (!rejoue) this.surFait('descend', e.qui); return true
      case 'atterrit': S.lame(e.pos, 'pas', 1.3); this.fx.chute(e.pos, .12); return true
      case 'desarconne': if (!rejoue) { this.bilan.chute[e.qui] = true; S.reaction('choc'); this.surFait('chute', 1 - e.qui) } return true
      case 'touche': if (!rejoue && e.zone !== 'monture' && this.j.cotes[1 - e.qui].etat !== 'selle' && sang) this.sg.gerbe(e.pos, d, n, .3) } return false
  }
  /** une seule annonce par passe et par cavalier pour un coup qui peut toucher plusieurs fois */
  private vus = [-1, -1]; private neuf(q: number) { const n = this.j.cotes[q].passes; if (this.vus[q] === n) return false; this.vus[q] = n; return true }
  /** le sang continue de couler des membres tranchés, au rythme du cœur */
  private saigne(j: { cotes: [Cote, Cote]; P: Joute['P']; O: Joute['O'] }, h: number) { if (!this.reg.sang || h <= 0) return; for (const c of j.cotes) { const D = c.duel; if (!D.coupe) continue; LISTE.forEach((m, i) => { if (!(D.coupe & 1 << i)) return; const p = Math.min(1, D.saigne * (m === 'tete' ? 1 : 8)), s = Moignons.source(j as Joute, c, m); if (p > .03) this.sg.jet(s.p, s.d, p * (.45 + .55 * Math.max(0, Math.sin((j as any).t * 9.5)) ** 2), h) }) } }
  private image() {
    if (this.occupe) return; if (this.enPause || this.immobile) { this.der = 0; return } const n = performance.now(), dt = clamp((n - (this.der || n - 16)) / 1000, .001, .05); this.der = n; this.aPoser -= Math.min(dt, 1 / 60) /* sur une machine lente, autant d'images qu'ailleurs, en plus de temps */; this.hist.push(dt * 1000); if (this.hist.length > 60) this.hist.shift(); this.ms = this.hist.reduce((a, b) => a + b, 0) / this.hist.length; if (this.def.image(dt * 1000, this.k > .9 && !document.hidden)) this.taille(); this.pasDeJeu(dt)
  }
  private der = 0; readonly def = new Definition(); get echelle() { return this.def.echelle }
  /** une image de jeu ; exposé pour les essais automatiques */
  pasDeJeu(dt: number) {
    this.t += dt; const j = this.j, [A, B] = j.cotes; if (this.phase === 'rejeu') { this.joueRejeu(dt); return }
    if (this.phase === 'attente') { this.bloque -= dt }
    this.commande(dt); const e = this.ecart(), pr = this.phase === 'course'; if (pr && e > 0 && A.etat === 'selle' && B.etat === 'selle') this.croise = true; let but = 1; if (pr && this.ralentit && A.etat === 'selle' && B.etat === 'selle' && this.tImpact < 0 && e < 0 && e > -7.5 && (A.abaisse > .5 || B.abaisse > .5)) but = .38; if (this.tImpact >= 0 && this.ralentit) { const u = j.t - this.tImpact; but = A.etat !== 'selle' && B.etat !== 'selle' ? u < .05 ? .12 : u < .45 ? .26 : 1 : u < .10 ? .10 : u < .7 ? .24 : 1 } but = Math.min(but, this.ralentiDuel()); this.kv = but; this.k += (this.kv - this.k) * vers(dt, this.kv < this.k ? .05 : .25); let h = dt * this.k * (this.fige > 0 ? .05 : 1); this.fige = Math.max(0, this.fige - dt); const L = this.ligne, vit = this.phase !== 'bilan' || j.t < this.tFin + 14
    /* en ligne, un seul ordinateur calcule : l'autre reçoit le combat, son départ et ses ralentis */ if (L) { h = L.avance(j, vit ? h : 0, dt, this.k, this.parti); if (!L.hote) { this.k = L.k; if (L.parti && this.phase === 'attente') { this.finIntro(); this.depart() } } } else if (vit) j.avance(h); this.son.ralenti(this.k); if (pr) this.mem.note(); this.lu = this.lit(j.evts, this.lu, false); this.pieds(h, j)
    this.saigne(j, h); this.sg.maj(h); const duel = pr && A.etat !== 'selle' && B.etat !== 'selle'; const ex = Math.max(duel ? .55 : 0, clamp(1 - Math.abs(e) / 60, 0, .55) * (this.parti ? 1 : .3), this.tImpact >= 0 && j.t - this.tImpact < 5 ? 1 : 0); this.arene.exciter(ex); this.son.foule(ex)
    if (pr && !this.tFin) { const m = [A, B].find(c => c.duel.mort); if (m && m.duel.tMort > 3) { this.tFin = j.t; this.bilan.passes = Math.max(A.passes, B.passes) + (this.croise ? 1 : 0) } }
    if (pr && this.tFin) { if (this.ligne) this.ligne.fini = true; this.va('bilan'); this.surFin(this.bilan) }
    this.dessine(h || 1e-4, dt)
  }
  private bassin: (V3 | null)[] = [null, null]
  private pieds(h: number, j: { os: Joute['os']; cotes: [Cote, Cote] }) { // sabots : son, mottes, poussière
    const am = this.arene.ambiance, sol = am === 'neige' ? 'neige' : am === 'pluie' || am === 'plomb' ? 'boue' : 'sable', mo = am === 'pluie' || am === 'neige' ? 1 : am === 'plomb' ? .7 : .15
    j.cotes.forEach((c, i) => { const m = this.camps[i].m, p = c.pattes as any, ap = p.appui as Map<string, number> | Record<string, number> | number[]; if (m && c.vit > .4 && h > 0) { const lst: [string, number][] = ap instanceof Map ? [...ap] : Object.entries(ap); for (const [q, v] of lst) if (v === 2) { const nom = ['sabotD', 'sabotG', 'sabotAD', 'sabotAG'], n = isNaN(+q) ? 'sabot' + q : nom[+q], k = m.noms.indexOf(n); if (k < 0) continue; const x = m.p[k]; if (!x) continue; this.fx.sabot(x, c.vit, [-Math.sin(c.cap), -Math.cos(c.cap)], mo); this.son.sabot(x, clamp(c.vit / 9, .2, 1), sol, MONTURES[c.eq.espece].masse * c.eq.taille ** 3) } } const K = j as unknown as Joute, P = K.P(c.tronc); this.son.allure(i ? 'adversaire' : 'joueur', P, c.vit, c.eq.espece, clamp(c.vit / 10, 0, 1)); const B = K.P(c.corps[0]), av = this.bassin[i], g = av && h > 0 ? Math.hypot(B[0] - av[0], B[2] - av[2]) / h : 0; this.bassin[i] = [B[0], B[1], B[2]]; if (c.etat !== 'selle' && B[1] < .5 && g > .8 && g < 20) this.son.frottement(B, g) })
  }
  private anime(j: Joute | Rejeu, h: number) { const J = j as Joute; this.camps.forEach((c, i) => { if (c.c) c.c.boue += (this.salit[i] - c.c.boue) * (this.salit[i] ? .2 : 1) }); J.cotes.forEach((c, i) => { const v = this.camps[i]; if (!v?.c) return; const gd = priseRenes(J, c); v.m.maj(J, c, h, gd, [J.P(c.corps[IO.piedD]), J.P(c.corps[IO.piedG])]); v.c.maj(J, c, h) }) }
  private dessine(h: number, dt = h) {
    if (this.attendu && (this.phase !== 'atelier' || this.horsChamp())) this.entre(); this.anime(this.j, h); this.fx.maj(h); if (this.vr.actif) { this.plan = 'pov'; const c = this.camps[0].c; c.casque.visible = c.col.visible = false; this.pov(dt, h); this.vr.place(c.oeil(this.j, this.j.cotes[0]).p, dt); this.fini(this.im, dt, h, this.camP()); return } if (this.plan === 'intro' && this.phase === 'attente') { this.tPlan += dt; if (this.tPlan > this.dIntro) this.finIntro() } const film = this.phase !== 'atelier' && this.plan !== 'pov', fin = this.phase === 'bilan', dehors = this.dehors && this.aPied && !this.j.cotes[0].duel.mort, pov = this.phase !== 'atelier' && !film && !fin && !dehors, c = this.camps[0].c; c.casque.visible = c.col.visible = !pov; const im = pov ? this.im : this.imCine; if (fin) { this.son.respiration(-1); this.veille(dt) } else if (dehors) this.epaule(dt, h); else if (pov) this.pov(dt, h); else { this.son.respiration(-1); if (film) this.film(dt); else this.vueAtelier(dt) } this.fini(im, dt, h, pov ? this.camP() : this.oc)
  }
  private fini(im: Image, dt: number, h: number, foyer: Vector3) { this.cam.updateMatrixWorld(); const [p, q] = this.vr.actif ? this.vr.ecoute() : [this.cam.position, this.cam.quaternion], a = new Vector3(0, 0, -1).applyQuaternion(q), u = new Vector3(0, 1, 0).applyQuaternion(q); this.son.auditeur([p.x, p.y, p.z], [a.x, a.y, a.z], [u.x, u.y, u.z]); this.arene.maj(h, this.t, this.cam, foyer); im.flou.value = clamp(.5 * .0166 / Math.max(.004, dt), .2, .7); if (this.vr.actif) this.vr.rend(); else im.rend() }
  private fo = new Vector3()
  private camP() { const d = this.j.cotes[0].etat !== 'selle' ? 1.2 : Math.min(8, Math.abs(this.ecart()) * .5), c = this.j.cotes[0].etat === 'selle' ? this.j.cotes[0].cap : this.pied.lacet; return this.fo.set(this.cam.position.x - Math.sin(c) * d, 1, this.cam.position.z - Math.cos(c) * d) }
  /** la tête du joueur : on voit ce que voit le corps physique, un peu stabilisé, complètement secoué au choc */
  presse = false; private oeilAr = 0
  private pov(dt: number, h: number) {
    const j = this.j, [A, B] = j.cotes, o = this.camps[0].c.oeil(j, A), e = this.ecart(), d = Math.max(1.2, -e), cible = j.P(B.corps[2]), dr: V3 = [Math.cos(A.cap), 0, -Math.sin(A.cap)], dx = dot([cible[0] - o.p[0], 0, cible[2] - o.p[2]], dr), garde = enGarde(A), P = this.pied; let l = .02, t = -.03; if (A.boucle >= 0) l = clamp(A.tour * .42, -.6, .6); else if (this.parti && e < -1 && A.etat === 'selle') { l = clamp(Math.atan2(-dx, d), 0, .62) * clamp(1.25 - d / 70, .35, 1); t = clamp(Math.atan2(cible[1] + .1 - o.p[1], d), -.2, .1) } const s = this.reg.realiste ? 1 : clamp(5 / d, .05, .45); l -= this.vise[0] * s * (this.reg.realiste ? 1 : .8); t += this.vise[1] * s * (this.reg.realiste ? 1 : .5); this.lacet += (l - this.lacet) * vers(dt, e > -1 ? .35 : .10); this.tang += (t - this.tang) * vers(dt, .10)
    const q = new Quaternion(o.q[1], o.q[2], o.q[3], o.q[0]), st = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), garde ? P.lacet : A.cap + this.lacet).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), garde ? P.tang : this.tang)), desc = A.geste === 'descend', tom = A.etat !== 'selle' && !garde && !desc; this.sec = Math.max(0, this.sec - h * .55); this.recul += ((tom ? 1 : desc ? .62 : garde ? clamp(.05 + A.choc * .35 + this.sec * .22, 0, .7) : clamp(.16 + A.choc * .75 + this.sec * .3, 0, .92)) - this.recul) * vers(dt, tom && this.recul < .95 ? .10 : garde ? .22 : .04); const k = this.recul; st.slerp(q, k); this.qv.slerp(st, tom ? 1 : vers(dt, garde ? .012 : desc ? .06 : .022)); this.cam.quaternion.copy(this.qv)
    // à pied, le regard accompagne un peu la torsion du corps : il s'ouvre quand on arme, bascule avec la frappe
    const Bz = this.bal, S = A.duel.ici, but = garde ? [.13 * S.tors, -.10 * (S.pen - .15), .055 * S.tors - .10 * S.roul] : [0, 0, 0]; this.balance(dt, but); if (garde) this.cam.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Bz[0])).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Bz[1])).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Bz[2]))
    /* un peu en retrait, on voit ses bras ; penché en avant, non : on verrait l'encolure vide */ this.oeilAr += ((garde ? 1 - smooth(.18, .40, S.pen + (A.duel.fl ? .15 : 0)) - .8 * smooth(-.25, -.6, P.tang) : 0) - this.oeilAr) * vers(dt, .10); const am = tom || desc ? 1 : .62; this.yv += (o.p[1] - this.yv) * (this.yv === 0 ? 1 : vers(dt, .16)); this.cam.position.set(o.p[0] + Math.sin(P.lacet) * .13 * this.oeilAr, this.yv + (o.p[1] - this.yv) * am + .03 * this.oeilAr, o.p[2] + Math.cos(P.lacet) * .13 * this.oeilAr); if (tom) this.cam.position.y = Math.max(.12, this.cam.position.y)
    const im = this.im, leve = A.etat !== 'selle' && A.tEtat > 1.2, f = garde ? 77 : 68 + clamp(A.vit - 5, 0, 6) * 1.1 - (1 - this.k) * 7; this.cam.fov += (f - this.cam.fov) * vers(dt, .15); this.cam.near = .045; this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); const eff = garde ? clamp(1.05 - A.duel.vigueur, .25, 1) : clamp((A.etat === 'selle' ? A.vit / 10 : .5) + A.fatigue * .4, 0, 1); im.casque.value = 1; im.fermee.value += ((this.visiere ? 1 : 0) - im.fermee.value) * vers(dt, .07); const [fe, ge] = FENTE[this.camps[0].look.casque] ?? [.56, 0]; /* à pied, il relève sa visière : le bord du casque reste autour du regard */ const pv = this.phase === 'attente' ? 1 : vers(dt, .16); im.fente.value += ((leve ? .90 : fe) - im.fente.value) * pv; im.milieu.value += ((leve ? .555 : .535) - im.milieu.value) * pv; im.genre.value = ge; { const w = j.W(A.corps[IO.tete]), B = im.bouge.value as Vector2, f = tom ? .010 : .006; B.x += (clamp(w[1] * f, -.05, .05) - B.x) * vers(dt, .07); B.y += (clamp(-w[0] * f + (o.p[1] - this.yv) * .35, -.05, .05) - B.y) * vers(dt, .07) } im.buee.value = im.fermee.value * eff * (leve ? .06 : .20) * (.6 + .4 * Math.sin(this.t * 3.4)); im.sonne.value = clamp(A.sonne * .9, 0, 1); im.rouge.value = this.reg.sang ? clamp(A.sonne * 1.1 + (tom ? .15 : 0) + (1 - A.duel.sang) * .7 + clamp(.45 - A.duel.vie, 0, .45), 0, .8) : 0; im.noir.value += ((this.phase === 'attente' ? clamp(this.bloque, 0, 1) : A.duel.mort ? clamp((A.duel.tMort - 1.4) / 2, 0, .9) : clamp(.35 - A.duel.sang, 0, .35)) - im.noir.value) * vers(dt, .18); im.bande.value = 0; this.son.casque(im.fermee.value * (leve ? .25 : 1)); this.son.respiration(eff); this.son.sonne(A.sonne)
    // repère de visée : le point de l'adversaire que la pointe cherche
    const M = this.mire; M.vu = this.phase === 'course' && A.boucle < 0 && B.boucle < 0 && A.etat === 'selle' && e < -2.2 && d < 60 && A.dernier < 0 && !this.reg.realiste; if (M.vu) { const v = new Vector3(cible[0] + dr[0] * A.cmd.vise[0], cible[1] + .10 + A.cmd.vise[1], cible[2] + dr[2] * A.cmd.vise[0]).project(this.cam); M.x = (v.x * .5 + .5) * innerWidth; M.y = (-v.y * .5 + .5) * innerHeight; const [x, y] = A.cmd.vise; M.zone = y > .27 ? 'casque' : x > .10 && y < .25 ? 'écu' : y < -.05 ? 'trop bas' : 'corps'; M.sur = A.abaisse * (1 - A.fatigue) } this.presse = this.phase === 'course' && A.etat === 'selle' && !this.couche && !this.auto && A.dernier < 0 && e > -58 && e < -24
  }
  /** à pied : caméra derrière l'épaule droite, touche C */
  /** ressort amorti de la tête : `but` au repos, les chocs lui donnent de la vitesse */
  private balance(dt: number, but: number[]) { const B = this.bal, n = Math.max(1, Math.ceil(dt / .008)), q = Math.min(dt, .05) / n; for (let i = 0; i < 3; i++) for (let m = 0; m < n; m++) { B[i + 3] += ((but[i] - B[i]) * 260 - B[i + 3] * 22) * q; B[i] += B[i + 3] * q } }
  private face = 0
  private epaule(dt: number, h: number) {
    const j = this.j, A = j.cotes[0], g = enGarde(A), P = this.pied, C = this.cam, im = this.imCine, t = j.P(A.corps[2]), y = P.lacet, p = g ? P.tang * .6 - .10 : -.22, a: V3 = [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)], d: V3 = [Math.cos(y), 0, -Math.sin(y)], v = this.sep; for (let i = 0; i < 3; i++) v[i] += (t[i] - v[i]) * (Math.abs(t[i] - v[i]) > 3 ? 1 : vers(dt, i === 1 ? .16 : .07)); this.sec = Math.max(0, this.sec - h * .8); const s = this.sec * .02, B = j.cotes[1], b = j.P(B.corps[2]), l = Math.hypot(b[0] - v[0], b[2] - v[2]); this.balance(dt, [0, 0, 0])
    // en duel, la caméra s'écarte et cadre les deux hommes : le sien ne cache plus l'autre
    this.face += ((g && B.etat !== 'selle' && l < 4.2 ? 1 : 0) - this.face) * vers(dt, .35); const w = this.face, o = add(add(v, mul(a, -2.35 + .30 * w)), add(mul(d, .52 + .52 * w), [Math.sin(this.t * 61) * s, .38 - .10 * w + Math.sin(this.t * 53) * s, Math.cos(this.t * 57) * s]))
    // jamais de l'autre côté de la barrière : la caméra glisse le long
    if (Math.abs(o[2]) > 2 && Math.abs(o[2]) < 48 && o[0] * v[0] < .30 * Math.abs(v[0])) { const f = clamp((Math.abs(v[0]) - .30) / Math.max(.05, Math.abs(v[0] - o[0])), .12, 1), y0 = o[1]; for (const i of [0, 2]) o[i] = v[i] + (o[i] - v[i]) * f; o[1] = y0 + (1 - f) * .55 }
    C.position.set(o[0], Math.max(o[1], this.arene.hauteur(o[0], o[2]) + .25), o[2]); { const q = this.bal, L = [0, 1, 2].map(i => { const loin = o[i] + a[i] * 9, m = v[i] * .42 + b[i] * .58 + (i === 1 ? -.12 + P.tang * .5 : 0), e = m - o[i], n = 9 / Math.max(1.5, Math.hypot(v[0] * .42 + b[0] * .58 - o[0], v[2] * .42 + b[2] * .58 - o[2])); return loin + (o[i] + e * n - loin) * .85 * w }); C.lookAt(L[0] - d[0] * q[0] * 5, L[1] + q[1] * 5, L[2] - d[2] * q[0] * 5) } C.fov += (52 - C.fov) * vers(dt, .2); C.near = .05; C.clearViewOffset(); C.updateProjectionMatrix(); this.oc.set(v[0] + a[0], 1, v[2] + a[2]); im.casque.value = im.buee.value = 0; im.net.value = 3; im.bokeh.value = 0; im.bande.value = 0; im.noir.value *= Math.exp(-dt * 6); im.sonne.value = clamp(A.sonne * .6, 0, 1); im.rouge.value = this.reg.sang ? clamp((1 - A.duel.sang) * .6 + clamp(.4 - A.duel.vie, 0, .4), 0, .7) : 0; this.mire.vu = false; this.presse = false; this.son.casque(0); this.son.respiration(clamp(1.05 - A.duel.vigueur, .25, 1)); this.son.sonne(A.sonne)
  }
  private sep: V3 = [0, 1.3, 0]
  /** après la mort : la caméra tourne lentement autour du survivant */
  private veille(dt: number) {
    const j = this.j, w = j.cotes[0].duel.mort ? j.cotes[1] : j.cotes[0], p = j.P(w.corps[2]), C = this.cam, im = this.imCine; this.tPlan += dt; const a = w.graine + this.tPlan * .10, r = w.etat === 'selle' ? 4.6 : 3.1, x = clamp(p[0] + Math.sin(a) * r, -6.4, 6.4), z = p[2] + Math.cos(a) * r; C.position.set(x, Math.max(this.arene.hauteur(x, z) + .5, p[1] * .62), z); C.lookAt(p[0], p[1] - .12, p[2]); C.fov = 38; C.near = .05; const W = innerWidth, H = innerHeight; C.setViewOffset(W, H, 0, H * .10, W, H); C.updateProjectionMatrix(); this.oc.set(p[0], 1, p[2]); im.casque.value = im.sonne.value = im.rouge.value = im.buee.value = 0; im.net.value = r; im.bokeh.value = 2.6; im.bande.value = 0; im.noir.value *= Math.exp(-dt * 4); this.son.casque(0); if (enGarde(w) && w === j.cotes[0]) { const k = w.cmd.pied; k.marche = [0, 0]; k.garde = false; k.coup = 'haut'; k.arme = true; w.duel.vigueur = Math.max(.6, w.duel.vigueur) }
  }
  /** ralentis : la lance qui arrive sur un homme à pied, un membre qui tombe, la mort */
  /** au choc, le temps s'étire : au choix du joueur, ou des deux en ligne */ private get ralentit() { return this.ligne ? this.ligne.regles.ralenti : this.reg.ralenti }
  private ralentiDuel(): number { if (!this.ralentit || this.phase !== 'course') return 1; const j = this.j, [A, B] = j.cotes, u = j.t - this.lent.t; if (u >= 0 && u < this.lent.d) return this.lent.k; const p = A.etat === 'selle' ? B : A, m = p === A ? B : A; if (m.etat === 'selle' && m.boucle < 0 && enGarde(p)) { const d = j.devant(m, p); if (d > -.8 && d < 6.2 && m.vit > 4) return .40 } return 1 }
  /** plans filmés : l'adversaire qui attend son tour */
  private film(dt: number) {
    const j = this.j, c = j.cotes[1], s = 1, t = this.tPlan, tr = j.P(c.tronc), C = this.cam, im = this.imCine; let o: V3, v: V3, fov: number
    if (t < this.dIntro * .48) { const u = t / this.dIntro; o = [tr[0] - s * (2.5 - u * .7), .62 + u * .35, tr[2] + s * (3.6 - u * .9)]; v = [tr[0], tr[1] + .30, tr[2] + s * .1]; fov = 41 } else { const u = t / this.dIntro - .48, h = j.P(c.corps[IO.tete]); o = [h[0] - s * (.62 - u * .25), h[1] - .02, h[2] + s * (1.55 - u * .2)]; v = [h[0], h[1] + .02, h[2]]; fov = 27 }
    C.position.set(o[0], Math.max(o[1], this.arene.hauteur(o[0], o[2]) + .2), o[2]); C.lookAt(...v); C.fov = fov; C.near = .05; C.clearViewOffset(); C.updateProjectionMatrix(); this.oc.set(v[0], 1, v[2]); im.casque.value = 0; im.net.value = Math.hypot(o[0] - v[0], o[1] - v[1], o[2] - v[2]); im.bokeh.value = 3.2; im.bande.value = .105; im.noir.value *= Math.exp(-dt * 4); im.sonne.value = im.rouge.value = im.buee.value = 0; this.son.casque(0); this.arene.exciter(.35)
  }
  private calé = false; private fondu = 0
  /** à l'atelier : 0 montre le joueur, 1 son adversaire, à l'autre bout de la lice */
  regarde(q: 0 | 1) { const o = this.orbite; if (q) this.entre(); if (o.cible === q) return; o.cible = q; o.a = 0; this.ot = 0; this.calé = false; this.fondu = 1; this.aPoser = POSE; this.def.calme() }
  private vueAtelier(dt: number) {
    if (!this.calé) { this.calé = true; for (let i = 0; i < 40; i++) this.vueAtelier(.2); this.imCine.noir.value = this.fondu; this.fondu = 0 }
    const lui = this.orbite.cible, f = lui ? 'monture' : this.focus, j = this.j, A = j.cotes[lui], t = f === 'monture' ? j.P(A.tronc) : f === 'arme' ? j.P(A.corps[IO.mainD]) : f === 'ecu' ? j.P(A.ecu) : f === 'casque' ? j.P(A.corps[IO.tete]) : j.P(A.corps[2]), D = { monture: 5.6, armure: 3.1, casque: 1.75, arme: 4.8, ecu: 2.3 }[f] * this.orbite.d / 5.2, o = this.orbite; if (f !== this.fAv) { this.fAv = f; o.a = 0; o.h = { monture: .10, armure: .10, casque: .04, arme: .12, ecu: .10 }[f]; this.ot = 0 } if (!this.glisse) this.ot += dt; const base = { monture: .82, armure: .42, casque: -.46 /* côté écu : la lance ne passe plus devant */, arme: .78, ecu: -.50 }[f] + Math.sin(this.ot * .22) * .20; this.oa += (base - this.oa) * vers(dt, .35); this.oc.lerp(new Vector3(t[0], t[1] + (f === 'monture' ? .12 : f === 'casque' ? .10 : f === 'arme' ? .3 : 0), t[2]), vers(dt, .25)); this.od += (D - this.od) * vers(dt, .25); const ch = Math.cos(o.h), y = Math.max(.35, this.oc.y + Math.sin(o.h) * this.od); const an = this.oa + o.a + lui * Math.PI; this.cam.position.set(this.oc.x + Math.sin(an) * ch * this.od, y, this.oc.z - Math.cos(an) * ch * this.od); this.cam.lookAt(this.oc); this.cam.fov = 34; const w = innerWidth, h = innerHeight; this.cam.setViewOffset(w, h, -this.decale / 2, 0, w, h); this.cam.updateProjectionMatrix(); const im = this.imCine; im.casque.value = 0; im.net.value = this.cam.position.distanceTo(this.oc); im.bokeh.value = 2.2; im.bande.value = 0; im.noir.value *= Math.exp(-dt * 5); im.sonne.value = im.rouge.value = im.buee.value = 0; this.son.casque(0)
  }
  glisse = false; enPause = false
  /** les réglages sont ouverts par-dessus. L'atelier s'arrête alors sur sa dernière image ; ce qui vient de changer (qualité, fenêtre, personnage, temps qu'il fait) se montre encore `POSE` secondes, le temps que l'image se pose */
  couvert = false; private aPoser = POSE; private get immobile() { return this.couvert && this.phase === 'atelier' && !this.vr.actif && this.aPoser <= 0 }
  /** le coup fatal, revu de près puis de loin ; false s'il n'y a rien à montrer */
  lanceRejeu(): boolean {
    const j = this.j, E = j.evts, im = this.imCine, C = this.cam; if (this.mem.s.length < 50 || this.vr.actif) return false; const mort = E.findLast(e => e.type === 'mort'), ci = mort?.cible ?? 1; let coup: Evt | undefined = E.findLast(e => e.type === 'tranche' && e.cible === ci && mort !== undefined && mort.t - e.t < 6) ?? E.findLast(e => (e.type === 'taille' || e.type === 'touche') && e.t <= (mort?.t ?? 0) + .01); const first = this.mem.s[0].t; if (!coup || coup.t < first + .4) coup = mort; if (!coup) return false
    const R = this.rejeu = new Rejeu(this.mem), t0 = coup.t, der = this.mem.s[this.mem.s.length - 1].t; R.va(t0); const V = R.cotes[ci], K = R.cotes[1 - ci], a = R.P(V.corps[0]), b = R.P(K.corps[0]), l = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1, d: V3 = [(a[0] - b[0]) / l, 0, (a[2] - b[2]) / l], q: V3 = [d[2], 0, -d[0]], mx = (a[0] + b[0]) / 2, cx = Math.sign(mx) || 1, /* du côté libre : la barrière ne doit pas se mettre devant */ s = q[0] * cx >= 0 ? 1 : -1, plans: Plan[] = this.rv.plans = [], vue = (o: V3, c: V3, fov: number, bok: number) => { let x = clamp(o[0], -6.5, 6.5); if (Math.abs(o[2]) > 2 && Math.abs(o[2]) < 48 && x * cx < .45) x = cx * .45; C.position.set(x, Math.max(o[1], this.arene.hauteur(x, o[2]) + .2), o[2]); C.lookAt(...c); C.fov = fov; im.net.value = Math.hypot(x - c[0], o[1] - c[1], o[2] - c[2]); im.bokeh.value = bok }
    plans.push({ a: Math.max(first, t0 - .75), b: Math.min(der, t0 + .85), k: .34, cam: t => { const A = R.P(V.corps[2]), B = R.P(K.corps[2]), m: V3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], u = t - t0; vue([m[0] + q[0] * s * (3.3 - u * .4) + d[0] * .5, m[1] + .12, m[2] + q[2] * s * (3.3 - u * .4) + d[2] * .5], [m[0], m[1] + .05, m[2]], 40, 2.2) } })
    plans.push({ a: Math.max(first, t0 - .22), b: Math.min(der, t0 + .75), k: .13, cam: t => { const c = R.P(V.tige[2]), u = t - t0; vue([c[0] - d[0] * .75 + q[0] * s * (1.55 + u * .3), c[1] + .22, c[2] - d[2] * .75 + q[2] * s * (1.55 + u * .3)], [c[0], c[1] + .22, c[2]], 39, 3.2) } })
    plans.push({ a: Math.max(first, t0 - .10), b: Math.min(der, t0 + 2.6), k: .55, cam: () => { const c = R.P(V.tige[0]); vue([a[0] - q[0] * s * 3.6 + d[0] * 1.6, .55, a[2] - q[2] * s * 3.6 + d[2] * 1.6], [c[0], Math.max(.5, c[1] + .15), c[2]], 40, 2) } })
    this.debutRejeu(); this.va('rejeu'); return true
  }
  private debutRejeu() { const v = this.rv, R = this.rejeu!; v.plan = 0; v.t = v.plans[0].a; v.lu = this.j.evts.findIndex(e => e.t >= v.t); this.salit = [0, 0]; this.fx.vide(); this.fx.graine(7); this.sg.vide(); this.sg.graine(7); R.va(v.t) }
  passe() { if (this.phase === 'rejeu') { this.rejeu = null; this.va('bilan') } }
  private joueRejeu(dt: number) {
    this.ligne?.tient(this.j); const R = this.rejeu!, v = this.rv, p = v.plans[v.plan], h = dt * p.k; v.t += h; if (v.t > p.b) { v.plan++; if (v.plan >= v.plans.length) { this.passe(); return } v.t = v.plans[v.plan].a; this.salit = [0, 0]; this.fx.vide(); this.fx.graine(7); this.sg.vide(); this.sg.graine(7); v.lu = this.j.evts.findIndex(e => e.t >= v.t); if (v.lu < 0) v.lu = 1e9 } R.va(v.t); if (v.lu >= 0) v.lu = this.lit(this.j.evts, v.lu, true); this.son.ralenti(p.k)
    this.anime(R, h); this.pieds(h, R as any); this.fx.maj(h); this.saigne(R as any, h); this.sg.maj(h); for (const c of this.camps) c.c.casque.visible = c.c.col.visible = true; v.plans[v.plan].cam(v.t); this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); const im = this.imCine; im.casque.value = 0; im.sonne.value = im.rouge.value = im.buee.value = 0; im.noir.value = 0; im.bande.value += (.105 - im.bande.value) * .2; this.son.casque(0); this.son.respiration(-1); this.fini(im, dt, h, new Vector3(...R.P(R.cotes[0].tige[0])))
  }
  private salit = [0, 0]
  boue(q: number, n: number) { this.camps[q].c.boue = n }
  async attend(f: () => Promise<void>) { this.occupe = true; try { await f() } finally { this.occupe = false } }
}
