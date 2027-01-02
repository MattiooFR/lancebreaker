// Ce que l'acier reflète : l'arène photographiée une fois tout autour de la lice (tribunes, foule, tentes, sol, flammes la nuit),
// recalée selon l'endroit où se trouve le cavalier, plus la masse sombre de sa propre monture. Refait seulement quand le temps change.
import { CubeCamera, CubeRenderTarget, CubeTexture, Frustum, HalfFloatType, Matrix4, type Mesh, Node, NodeUpdateType, type Object3D, type PerspectiveCamera, RendererUtils, Vector3, Color, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { T } from './matieres'
import { toutMontre } from './programmes'
const { uniform, vec3, float, cubeTexture, positionWorld, max, min, dot, mix, smoothstep, length } = T
/** hauteur du point de vue : au-dessus de la lice, à hauteur d'épaule d'un cavalier */
const OEIL = new Vector3(0, 2.15, 0), vide = new CubeTexture(); (vide as any).isRenderTargetTexture = true
const _pr = new Matrix4(), _fr = new Frustum()
/** temps visé par image pour préparer les matières du décor vues dans les reflets, en ms */
const BUDGET = 30
class Photo {
  tex: Texture = vide; private cube: CubeRenderTarget | null = null; private cam: CubeCamera | null = null; private pm: any = null; private pc: any = null; private cle = ''; private attente = -1; private occupe = false; private etat: any = {}; image = -1; gain = 1
  /** face en cours (6 = il reste à flouter, 7 = fini), pièces du décor déjà préparées, nombre de pièces neuves admises par image */
  private face = 7; private connues = new WeakSet<Object3D>(); private lot = 8
  maj(r: WebGPURenderer, s: Scene, frame: number) {
    if (this.occupe || this.image === frame) return; this.image = frame; const a = s.children.find(o => o.name === 'arene'), e = s.environment; if (!e) return
    const c = e.uuid + (a ? 'a' : ''); if (c !== this.cle) { this.cle = c; this.attente = a ? 14 : -1; this.ciel(r, s); if (a) { this.face = 0; if (!toutMontre) return } } else if (this.attente > 0 && this.face === 7 && --this.attente === 0) this.face = 0 // seconde prise, quand tout le décor est arrivé
    if (toutMontre) { if (a && !this.vue) { this.vue = true; this.lot = Infinity; this.face = 5; this.etape(r, s, a); this.etape(r, s, a) } return } // une face avec tout le décor, puis le flou : tous leurs programmes
    if (a && this.face < 7) this.etape(r, s, a)
  }
  private vue = false
  neuve() { this.cle = ''; this.image = -1; this.lot = 8 }
  /** première image : le ciel seul, déjà prêt */
  private ciel(r: WebGPURenderer, s: Scene) { this.occupe = true; try { const e = s.environment as any, q = e.isPMREMTexture ? null : (this.pc = (r as any).getPMREMGenerator().fromEquirectangular(e, this.pc ?? undefined)); this.tex = q ? q.texture : e; this.gain = s.environmentIntensity } finally { this.occupe = false } }
  /** ensuite l'arène, une face par image au plus, puis le flou : aucune image ne porte tout le travail */
  private etape(r: WebGPURenderer, s: Scene, a: Object3D) {
    this.occupe = true; const gen = (r as any).getPMREMGenerator()
    try {
      if (this.face === 6) { this.pm = gen.fromCubemap(this.cube!.texture, this.pm ?? undefined); this.tex = this.pm.texture; this.gain = 1; this.face = 7; return }
      this.cube ??= new CubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: false }); const cam = this.cam ??= new CubeCamera(.3, 2500, this.cube); if (cam.coordinateSystem !== r.coordinateSystem) { cam.coordinateSystem = r.coordinateSystem; cam.updateCoordinateSystem() } cam.position.copy(OEIL); cam.updateMatrixWorld()
      const vue = cam.children[this.face] as PerspectiveCamera, neuves: Object3D[] = []; _fr.setFromProjectionMatrix(_pr.multiplyMatrices(vue.projectionMatrix, vue.matrixWorldInverse), vue.coordinateSystem)
      const cherche = (o: Object3D) => { if (!o.visible) return; const m = o as Mesh; if (m.geometry && m.material && !this.connues.has(o) && (!o.frustumCulled || _fr.intersectsObject(o))) neuves.push(o); for (const x of o.children) cherche(x) }; cherche(a)
      const caches = s.children.filter(o => o.name !== 'arene' && o.visible), calques = neuves.slice(this.lot); for (const o of caches) o.visible = false
      const gardes = calques.map(o => o.layers.mask); for (const o of calques) o.layers.mask = 0 // masque la pièce sans masquer ce qu'elle porte
      const st = RendererUtils.resetRendererState(r as any, this.etat), t = performance.now(); (r as any).toneMapping = 0
      try { r.setRenderTarget(this.cube, this.face); r.render(s, vue) } finally { RendererUtils.restoreRendererState(r as any, st); for (const o of caches) o.visible = true; calques.forEach((o, i) => { o.layers.mask = gardes[i] }) }
      for (const o of neuves.slice(0, this.lot)) this.connues.add(o); if (neuves.length) this.lot = Math.round(Math.min(14, Math.max(4, this.lot * Math.min(1.3, BUDGET / Math.max(1, performance.now() - t))))); if (!calques.length) this.face++
    } finally { this.occupe = false }
  }
  /** chaque temps verse sa lumière dans la même texture : seule la version dit que la photo est à refaire */
  private versee = -1; suit(e: Texture) { if (e.pmremVersion !== this.versee) { this.versee = e.pmremVersion; this.cle = '' } }
  /** demande d'avance, ensemble, les programmes de la prochaine photo : `s` ne porte que l'arène à venir, et rien n'est dessiné */
  prepare(r: WebGPURenderer, s: Scene, suivi: () => void): Promise<void> | undefined {
    if (!this.cube || !this.cam) return; const st = RendererUtils.resetRendererState(r as any, {} as any); (r as any).toneMapping = 0; try { r.setRenderTarget(this.cube, 0); return r.compileAsync(s, this.cam.children[0] as PerspectiveCamera, null, suivi) } finally { RendererUtils.restoreRendererState(r as any, st) }
  }
}
const photos = new WeakMap<object, Photo>()
/** la photo de l'arène est à reprendre depuis le début */
export const refaitReflets = (r: WebGPURenderer) => photos.get(r)?.neuve()
export interface Voisin { centre: { value: Vector3 }; axe: { value: Vector3 }; rayon: { value: number }; couleur: { value: Color } }
/** la monture sous le cavalier : une capsule qui cache le décor dans les reflets */
export const voisin = (): Voisin => ({ centre: uniform(new Vector3(0, -50, 0)), axe: uniform(new Vector3(0, 0, 1)), rayon: uniform(.36), couleur: uniform(new Color(.05, .03, .02)) })
export const prepareReflets = (r: WebGPURenderer, s: Scene, suivi: () => void) => photos.get(r)?.prepare(r, s, suivi)
export class Reflets extends (Node as any) {
  static get type() { return 'RefletsArene' }
  private t: any; private lod: any; private inv: any
  constructor(private v: Voisin | null = null) { super('vec3'); const S = this as any; S.updateBeforeType = NodeUpdateType.RENDER; this.t = cubeTexture(vide); this.lod = uniform(0); this.inv = uniform(1) }
  updateBefore(f: any) {
    const r = f.renderer as WebGPURenderer; let p = photos.get(r); if (!p) photos.set(r, p = new Photo()); if (!f.scene?.environment) return; if (!(r as any)._precompilationState /* rien n'est dessiné : la photo serait vide */) { p.suit(f.scene.environment); p.maj(r, f.scene, f.frameId) } if (p.tex === vide) return
    const m = (p.tex as any).mipmaps; this.t.value = p.tex; this.lod.value = (m?.length ?? 1) - 1; this.inv.value = p.gain / Math.max(1e-4, f.scene.environmentIntensity)
  }
  setup(b: any) {
    const d = b.context.getUV(this, b), l = b.context.getTextureLevel(this), diffus = l.value === 1, ech = (x: any, y: any) => this.t.sample(x).level(this.lod.mul(y).mul(float(2).sub(y))).rgb
    if (diffus) return ech(d, float(1)).mul(this.inv)
    const D = vec3(d).toVar(), p = positionWorld, q = vec3(max(D.x.abs(), 1e-4).mul(D.x.lessThan(0).select(-1, 1)), max(D.y.abs(), 1e-4).mul(D.y.lessThan(0).select(-1, 1)), max(D.z.abs(), 1e-4).mul(D.z.lessThan(0).select(-1, 1))).toVar()
    // boîte de l'arène : le sol, les tribunes de part et d'autre, les deux bouts
    const a = vec3(-9.5, 0, -62).sub(p).div(q), c = vec3(9.5, 46, 62).sub(p).div(q), h = max(a, c), k = min(h.x, min(h.y, h.z)).max(.05), but = p.add(D.mul(k)).sub(vec3(OEIL.x, OEIL.y, OEIL.z)); let x = ech(but, l)
    // vers le bas : le sol proche est dans l'ombre du cheval, des jambes et de l'écu ; terre grise, pas couleur chair
    const bas = smoothstep(.04, -.30, D.y).toVar(), gris = dot(x, vec3(.2126, .7152, .0722)); x = mix(x, vec3(gris).mul(vec3(1.03, 1, .95)), bas.mul(.72)).mul(mix(float(1), smoothstep(.6, 9, k).mul(.34).add(.20), bas))
    // épaule douce : le ciel autour du soleil ne brûle pas la tôle
    x = x.div(max(x.x, max(x.y, x.z)).mul(this.inv).sub(1.1).max(0).mul(.45).add(1))
    if (this.v) { const { centre, axe, rayon, couleur } = this.v as any, w = p.sub(centre), B = dot(D, axe), E = dot(axe, w), G = dot(D, w), s = E.sub(B.mul(G)).div(max(float(1).sub(B.mul(B)), .02)).clamp(-.95, .95), pt = centre.add(axe.mul(s)), t = max(dot(pt.sub(p), D), 0), e = length(p.add(D.mul(t)).sub(pt)), n = p.add(D.mul(t)).sub(pt).div(max(e, .01)), o = smoothstep(rayon.mul(l.mul(.6).add(1.06)), rayon.mul(float(.86).sub(l.mul(.4))), e).mul(smoothstep(0, .08, t)); const ro = mix(couleur, vec3(dot(couleur, vec3(.3, .55, .15))), .62).mul(.62); x = mix(x, ro.mul(ech(vec3(n.x, n.y.abs().add(.4), n.z), float(.9))), o) }
    return x.mul(this.inv)
  }
}
