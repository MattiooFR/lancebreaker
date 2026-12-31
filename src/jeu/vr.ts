// Le jeu dans un casque de réalité virtuelle (WebXR). La vraie tête regarde, la main droite tient la lance puis l'épée, la main gauche l'écu.
// La lame garde son poids : elle suit la main avec l'élan d'un vrai fer, jamais au doigt et à l'œil.
import { BackSide, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three/webgpu'
import { clamp, smooth, type V3 } from '../sim/math'
import { enGarde, type Taille } from '../sim/duel'
import { IO } from '../sim/pose'
import { T } from '../render/matieres'
import { t } from '../langue'
import type { Partie } from './partie'
const { uniform, vec3, positionLocal, normalize, smoothstep, max, mix, abs, clamp: borne } = T, vers = (dt: number, tau: number) => 1 - Math.exp(-dt / tau), tour = (a: number) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI), Y = new Vector3(0, 1, 0)
/** casque autonome : son processeur graphique est celui d'un téléphone */
export const autonome = () => /OculusBrowser|Quest|Pico|Android.*(VR|XR)/i.test(navigator.userAgent)
/** le navigateur sait-il ouvrir une séance VR avec le moteur du jeu ? */
export const vrPossible = async () => { const x = (navigator as any).xr; if (!x || !('XRGPUBinding' in globalThis)) return false; return await x.isSessionSupported('immersive-vr').catch(() => false) as boolean }
interface Main { p: Vector3; /** lame dans le poing */ lame: Vector3; /** rayon de la manette */ rayon: Vector3; v: Vector3; b: boolean[]; axes: [number, number]; ok: boolean; av: boolean[]; g: any }
const main = (): Main => ({ p: new Vector3(), lame: new Vector3(0, 0, -1), rayon: new Vector3(0, 0, -1), v: new Vector3(), b: [], axes: [0, 0], ok: false, av: [], g: null })
/** le coup qu'annonce la place de la main, vue depuis la tête (droite, haut, arrière) */
export function coupDeMain(p: V3, lame: V3): Taille { if (lame[2] < -.86 && p[1] < -.14) return 'estoc'; if (p[1] < -.56) return 'bas'; if (p[1] > -.10 && p[0] > -.14 && p[0] < .24) return 'haut'; return p[0] < .02 ? 'gauche' : 'droite' }

export class Vr {
  actif = false; readonly socle = new Group(); private D = main(); private G = main(); private tete = { p: new Vector3(), q: new Quaternion(), lacet: 0, tang: 0 }; private lacet = 0; private oeil = new Vector3(); private neuf = true; private cran = false; private lache = 0; private lu = 0; private tMot = 0; private debout = false; private bilan = false; private ech = 0; private chauffe = 0; private caches: { visible: boolean }[] = []
  private noir = uniform(1); private bord = uniform(0); private rouge = uniform(0); private voile: Mesh; private panneau: Mesh; private toile = document.createElement('canvas'); private image: CanvasTexture; surSortie: () => void = () => { }
  constructor(private p: Partie) {
    // le voile : une bulle autour des yeux. Le bord du casque, le noir des chutes et le rouge des blessures y sont peints
    const m = new MeshBasicNodeMaterial({ side: BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false }), d = normalize(positionLocal), haut = abs(d.y.add(.06)), rim = smoothstep(.56, .66, haut.add(d.x.mul(d.x).mul(.10))), tun = smoothstep(mix(1.25, .22, this.bord), mix(1.45, .60, this.bord), d.z.add(1)); m.colorNode = mix(vec3(.004), vec3(.10, .004, .002), this.rouge.mul(borne(float1(d), 0, 1))); m.opacityNode = max(max(this.noir, rim.mul(.985)), max(tun.mul(smoothstep(0, .05, this.bord)), this.rouge.mul(smoothstep(.12, .9, d.z.add(1))).mul(.8)))
    this.voile = new Mesh(new SphereGeometry(.4, 40, 28), m); this.voile.renderOrder = 9000; this.voile.frustumCulled = false
    this.toile.width = 1024; this.toile.height = 512; this.image = new CanvasTexture(this.toile); const n = new MeshBasicNodeMaterial({ map: this.image, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, fog: false }); this.panneau = new Mesh(new PlaneGeometry(1.7, .85), n); this.panneau.renderOrder = 9001; this.panneau.visible = false; this.panneau.frustumCulled = false; this.socle.add(this.voile, this.panneau)
  }
  /** ouvre la séance ; à appeler dans le geste du joueur, sinon le navigateur refuse */
  async entre() {
    if (this.actif) return; const p = this.p, r = p.r as any, s = await (navigator as any).xr.requestSession('immersive-vr', { requiredFeatures: ['webgpu'], optionalFeatures: ['local-floor'] }); this.ech = r._samples; r._samples = 4 /* l'anticrénelage du jeu suit une seule caméra : dans le casque, c'est la carte graphique qui lisse */; r.xr.setReferenceSpaceType('local')
    s.addEventListener('end', () => this.sort()); p.scene.add(this.socle); this.socle.add(p.cam); this.neuf = true; this.bilan = false; this.chauffe = 0; this.noir.value = 1; if (autonome()) { r.xr.setFoveation(1); for (const n of ['herbe', 'debris']) { const x = p.scene.getObjectByName(n); if (x?.visible) { x.visible = false; this.caches.push(x) } } } this.lu = p.j.evts.length
    try { await r.xr.setSession(s) } catch (e) { await s.end().catch(() => { }); this.sort(); throw e } this.actif = true
  }
  async quitte() { await (this.p.r as any).xr.getSession()?.end().catch(() => { }) }
  private sort() { const p = this.p; if (this.socle.parent) { p.scene.remove(this.socle); this.socle.remove(p.cam) } const la = this.actif; this.actif = false; (p.r as any)._samples = this.ech; for (const x of this.caches) x.visible = true; this.caches = []; p.touches.clear(); p.couche = p.garde = false; p.taille(); for (const c of p.j.cotes) c.cmd.pied.main = undefined; if (la) this.surSortie() }
  /** un mot devant les yeux, `s` secondes ; 0 : jusqu'au suivant */
  dit(gros: string, petit = '', s = 2.4) {
    const c = this.toile.getContext('2d')!, W = 1024, H = 512; c.clearRect(0, 0, W, H); if (!gros) { this.panneau.visible = false; return } const g = c.createLinearGradient(0, 0, W, 0); for (const [x, a] of [[0, 0], [.12, .86], [.88, .86], [1, 0]]) g.addColorStop(x, `rgba(11,9,8,${a})`); c.fillStyle = g; c.fillRect(0, 100, W, 312); c.textAlign = 'center'; c.fillStyle = '#f3e6c8'
    const police = (n: number, m: string, max: number, gras = '700') => { do c.font = `${gras} ${n}px Georgia, serif`; while (c.measureText(m).width > max && (n -= 3) > 18) }; police(92, gros, 820); c.fillText(gros, W / 2, petit ? 236 : 290); const L: string[] = []; if (petit) { c.font = '500 40px Georgia, serif'; for (const m of petit.split(' ')) { const l = L.at(-1); if (l !== undefined && c.measureText(l + ' ' + m).width < 800) L[L.length - 1] = l + ' ' + m; else L.push(m) } L.slice(0, 3).forEach((l, i) => c.fillText(l, W / 2, 306 + i * 48)) }
    this.image.needsUpdate = true; this.panneau.visible = true; this.tMot = s > 0 ? s : 1e9; const a = this.tete.lacet; this.panneau.position.set(this.tete.p.x - Math.sin(a) * 2.1, this.tete.p.y + .12, this.tete.p.z - Math.cos(a) * 2.1); this.panneau.rotation.set(0, a, 0)
  }
  /** la tête et les mains, dans le repère du joueur */
  private lit(dt: number) {
    const x = (this.p.r as any).xr, f = x.getFrame(), ref = x.getReferenceSpace(), s = x.getSession(); if (!f || !ref || !s) return; const v = f.getViewerPose(ref), H = this.tete; if (v) { const { position: a, orientation: o } = v.transform; H.p.set(a.x, a.y, a.z); H.q.set(o.x, o.y, o.z, o.w); const d = new Vector3(0, 0, -1).applyQuaternion(H.q); if (Math.hypot(d.x, d.z) > .25) H.lacet = Math.atan2(-d.x, -d.z); H.tang = Math.asin(clamp(d.y, -1, 1)) }
    this.D.ok = this.G.ok = false; for (const e of s.inputSources) { const M = e.handedness === 'left' ? this.G : e.handedness === 'right' ? this.D : null; if (!M) continue; const g = e.gripSpace && f.getPose(e.gripSpace, ref), r = f.getPose(e.targetRaySpace, ref); if (!g && !r) continue; const a = (g ?? r).transform, b = (r ?? g).transform, q = new Quaternion(), n = new Vector3(a.position.x, a.position.y, a.position.z); if (dt > 0) M.v.lerp(n.clone().sub(M.p).divideScalar(dt), vers(dt, .03)); M.p.copy(n); M.lame.set(0, 0, -1).applyQuaternion(q.set(a.orientation.x, a.orientation.y, a.orientation.z, a.orientation.w)); M.rayon.set(0, 0, -1).applyQuaternion(q.set(b.orientation.x, b.orientation.y, b.orientation.z, b.orientation.w)); M.av = M.b; M.g = e.gamepad; M.b = e.gamepad ? [...e.gamepad.buttons].map((z: any) => z.pressed || z.value > .5) : []; const X = e.gamepad?.axes ?? [], z = (w: number) => Math.abs(w) < .18 ? 0 : w; M.axes = [z(X[2] ?? X[0] ?? 0), z(X[3] ?? X[1] ?? 0)]; M.ok = true }
  }
  private presse(M: Main, i: number) { return !!M.b[i] && !M.av[i] }
  /** les ordres du joueur, avant ceux du jeu */
  commande(dt: number) {
    this.lit(dt); const p = this.p, A = p.j.cotes[0], { D, G, tete: H } = this, k = A.cmd.pied, garde = enGarde(A), T = p.touches, tient = (c: string, on: boolean) => on ? T.add(c) : T.delete(c); if (p.phase !== 'attente' && p.phase !== 'course') { p.couche = p.garde = false; k.main = undefined; if (p.phase === 'bilan') this.fin(); return } this.bilan = false
    const ga = !!G.b[0] || !!G.b[1] || G.ok && G.p.y - H.p.y > -.34 && Math.hypot(G.p.x - H.p.x, G.p.z - H.p.z) > .22; p.garde = ga
    if (A.etat === 'selle') {
      k.main = undefined; p.couche = !!D.b[0]; tient('KeyW', G.axes[1] < -.4 || !!D.b[1]); tient('KeyS', G.axes[1] > .5); tient('KeyD', G.axes[0] > .5); tient('KeyA', G.axes[0] < -.5); if (this.presse(D, 5)) p.descend()
      // la lance pointe où pointe la manette
      if (D.ok) { const r = D.rayon, f = vers(dt, .09); p.vise[0] += (clamp(Math.atan2(r.x, -r.z) * 1.05, -.45, .45) - p.vise[0]) * f; p.vise[1] += (clamp(Math.asin(clamp(r.y, -1, 1)) * 1.05 + .12, -.12, .58) - p.vise[1]) * f } return
    }
    for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) T.delete(c); p.axes = [G.axes[0], -G.axes[1]]; if (this.presse(D, 4)) p.pied.esquive(); if (this.presse(D, 5) || this.presse(G, 4)) p.pied.pousse()
    // pivoter par crans : une rotation continue rend malade
    if (Math.abs(D.axes[0]) > .6 && !this.cran) { this.cran = true; this.pivote(-Math.sign(D.axes[0]) * Math.PI / 6) } else if (Math.abs(D.axes[0]) < .3) this.cran = false
    p.pied.lacet = this.lacet + H.lacet; p.pied.tang = H.tang; if (!garde || !D.ok) { p.couche = false; k.main = undefined; return }
    // la main vue de la tête, le regard droit devant : c'est elle qui choisit le coup ; le geste vers l'avant, ou la gâchette lâchée, le fait partir
    const loc = (v: Vector3): V3 => { const a = v.clone().applyAxisAngle(Y, -H.lacet); return [a.x, a.y, a.z] }, monde = (v: Vector3): V3 => { const a = v.clone().applyAxisAngle(Y, this.lacet); return [a.x, a.y, a.z] }, r = loc(D.p.clone().sub(H.p)), l = loc(D.lame), v = loc(D.v), ph = A.duel.phase; k.main = { r: monde(D.p.clone().sub(H.p)), d: monde(D.lame) }; this.lache = Math.max(0, this.lache - dt)
    if (!D.b[0]) this.lache = 0; const vite = Math.hypot(...v), elan = ph === 'arme' && vite > 1.25 && (v[2] < -.6 || v[1] < -.9 || Math.abs(v[0]) > 1.1); if (elan && A.duel.t > .30) this.lache = .5; p.couche = !!D.b[0] && this.lache <= 0; if (p.couche && (ph !== 'arme' || A.duel.t < .42)) p.pied.coup = coupDeMain(r, l)
    // l'écu suit la main gauche
    if (ga && G.ok) { const e = loc(G.p.clone().sub(H.p)); this.ecu = [clamp((e[1] + .34) / .26, -1, 1), clamp((e[0] + .12) / .22, -1, 1)] } else this.ecu = null
  }
  /** hauteur et côté de l'écu voulus par la main gauche */ ecu: [number, number] | null = null
  /** après `Pied.ordonne` : ce que les mains imposent */
  corrige() { const j = this.p.j, [A, B] = j.cotes, k = A.cmd.pied, a = j.P(A.corps[IO.tete]), b = j.P(B.corps[2]), e = tour(Math.atan2(a[0] - b[0], a[2] - b[2]) - this.p.pied.lacet); /* le corps fait face à l'adversaire proche ; la vue, elle, ne tourne jamais toute seule */ if (!this.p.reg.realiste && Math.abs(e) < .7 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 5) k.cap = this.p.pied.lacet + e; if (k.arme) k.coup = this.p.pied.coup; if (k.garde && this.ecu) { k.haut = clamp(this.ecu[0] * .75 + k.haut * .35, -1, 1); k.cote = clamp(this.ecu[1] * .75 + (k.cote ?? 0) * .5, -1, 1) } }
  /** tourne le joueur sur place, autour de sa tête */
  private pivote(a: number) { this.lacet = tour(this.lacet + a); this.noir.value = Math.max(this.noir.value as number, .55) }
  /** la fin du combat : A rejoue, B revient à l'atelier. Les boutons sont ceux de l'écran */
  private fin() { const B = [...document.querySelectorAll<HTMLButtonElement>('.bilan.vu .actions button')]; if (!B.length) return; const g = B.find(b => b.className === 'grand') ?? B[0], q = B.find(b => b !== g && b.textContent === t('Atelier')); if (!this.bilan) { this.bilan = true; this.dit(document.querySelector('.bilan h2')?.textContent ?? '', `A : ${g.textContent}` + (q ? `   ·   B : ${q.textContent}` : ''), 0) } if (this.presse(this.D, 4) || this.presse(this.D, 0)) { this.dit(''); this.bilan = false; g.click() } else if (q && this.presse(this.D, 5)) { this.dit(''); void this.quitte(); q.click() } }
  /** place le joueur dans le corps du chevalier ; `o` : ses yeux ; appelé à chaque image, après la caméra du jeu */
  place(o: V3, dt: number) {
    const p = this.p, A = p.j.cotes[0], B = p.j.cotes[1], H = this.tete, garde = enGarde(A), selle = A.etat === 'selle', im = p.im, vue = this.oeil, saut = this.neuf || Math.hypot(o[0] - vue.x, o[2] - vue.z) > 2.5, face = () => { const q = p.j.P(B.corps[2]); return Math.atan2(-(q[0] - o[0]), -(q[2] - o[2])) }
    // sur la monture, le monde tourne avec elle ; à pied, il ne tourne que sur ordre. Debout après une chute, on se retrouve face à l'autre
    if (selle) this.lacet = this.neuf ? A.cap : this.lacet + tour(A.cap - this.lacet) * vers(dt, .10); else if (garde && !this.debout) { this.lacet = tour(face() - H.lacet); this.noir.value = 1 } this.debout = garde; if (saut) { vue.set(...o); this.noir.value = 1; this.neuf = false }
    // la tête du corps danse au galop : on n'en garde qu'une part, surtout de haut en bas
    const f = selle ? .13 : garde ? .055 : .16; vue.x += (o[0] - vue.x) * vers(dt, selle ? .012 : f); vue.z += (o[2] - vue.z) * vers(dt, selle ? .012 : f); vue.y += (Math.max(.35, o[1]) - vue.y) * vers(dt, f); this.socle.position.copy(vue); this.socle.rotation.set(0, this.lacet, 0); p.cam.position.copy(H.p); p.cam.quaternion.copy(H.q); this.socle.updateMatrixWorld(true)
    this.voile.position.copy(H.p); this.voile.quaternion.copy(H.q); const tombe = !selle && !garde && !A.duel.mort, tourne = selle && A.boucle >= 0 ? .55 : 0, bute = Math.max(tombe ? .82 : 0, p.phase === 'atelier' ? 0 : im.noir.value as number); this.noir.value += (bute - (this.noir.value as number)) * vers(dt, bute > (this.noir.value as number) ? .06 : .30); this.bord.value += ((tombe ? 1 : tourne) - (this.bord.value as number)) * vers(dt, .25); this.rouge.value = clamp((im.rouge.value as number) * 1.1 + smooth(0, 1, A.sonne) * .3, 0, .9)
    if (this.panneau.visible && (this.tMot -= dt) < 0) this.panneau.visible = false; this.vibre()
  }
  /** le fer qui cogne se sent dans la main qui le tient */
  private vibre() { const E = this.p.j.evts; if (this.lu > E.length) this.lu = 0; for (; this.lu < E.length; this.lu++) { const e = E[this.lu], f = e.force ?? 0, sur = e.cible ?? 1 - e.qui, bat = (M: Main, k: number, ms: number) => { const a = M.g?.hapticActuators?.[0] ?? M.g?.vibrationActuator; void a?.pulse?.(clamp(k, 0, 1), ms) }; if (e.type === 'lames') bat(this.D, .5 + .5 * f, 90); else if (e.type === 'taille' || e.type === 'pare') { if (e.qui === 0) bat(this.D, .35 + .6 * f, 120); if (sur === 0) { bat(this.G, .4 + .6 * f, 160); if (e.type === 'taille') bat(this.D, .3 + .4 * f, 120) } } else if (e.type === 'touche' || e.type === 'brise') { if (e.qui === 0) bat(this.D, 1, 240); else bat(this.G, 1, 240) } else if (e.type === 'heurt') bat(this.G, .7, 130) } }
  /** la tête du joueur dans le monde, pour le son */
  ecoute(): [Vector3, Quaternion] { return [this.tete.p.clone().applyMatrix4(this.socle.matrixWorld), new Quaternion().setFromAxisAngle(Y, this.lacet).multiply(this.tete.q)] }
  /** tant que les matières du casque ne sont pas prêtes, on ne montre que le mot d'accueil : l'image ne gèle pas devant les yeux */
  get pret() { return this.chauffe >= 4 }
  rend() {
    const { r, scene, cam } = this.p; r.setMRT(null); r.setRenderTarget(null); if (this.pret) { r.render(scene, cam); return }
    if (this.chauffe < 3) this.chauffe++; if (this.chauffe === 3) { this.chauffe = 3.5; void Promise.race([r.compileAsync(scene, cam).catch(() => { }), new Promise(z => setTimeout(z, 45000)) /* jamais coincé à l'accueil */]).then(() => { if (this.chauffe === 3.5) { this.chauffe = 4; this.noir.value = 1 } }) } this.panneau.visible = true; r.render(this.socle, cam)
  }
}
/** plus rouge sur les bords qu'au centre */ function float1(d: any) { return d.z.add(1) }
