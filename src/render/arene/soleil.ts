/** Soleil à deux cadres d'ombre : un petit (14 m) très fin qui suit l'action, un grand qui couvre toute la lice et se rafraîchit rarement. */
import { type BufferGeometry, DirectionalLight, type DirectionalLightShadow, type Material, Matrix4, Mesh, Object3D, OrthographicCamera, ShadowBaseNode, Vector3, type NodeBuilder } from 'three/webgpu'
import { Vector2 as V2 } from 'three/webgpu'
import { t, type Noeud } from './outils'
import type { Qualite } from './etat'

const { Fn, If, float, vec2, vec3, texture, textureLoad, ivec2, shadow, reference, renderGroup, screenCoordinate, interleavedGradientNoise, vogelDiskSample, uniform, mix, max, smoothstep, shadowPositionWorld } = t

/** Calques des ombres : ce qui n'est visible que du cadre fin, ce qui ne l'est que du grand. Le calque 0 (tout le reste) est vu des deux. */
const CALQUE_PRES = 21, CALQUE_LOIN = 22

/** L'objet ne porte plus d'ombre que dans le cadre fin : un jumeau invisible à l'œil, même forme et même matière, s'en charge. */
export function ombreFine<T extends Mesh>(m: T): T {
  const j = m.clone(false) as T; j.layers.set(CALQUE_PRES); j.castShadow = true; j.receiveShadow = false; m.castShadow = false; return j
}
/** Forme simplifiée réservée au grand cadre. */
export function ombreGrosse(g: BufferGeometry, matiere: Material): Mesh {
  const j = new Mesh(g, matiere); j.layers.set(CALQUE_LOIN); j.castShadow = true; return j
}

class Porteur extends Object3D {
  readonly target = new Object3D()
  castShadow = true
  shadow!: DirectionalLightShadow
}

/** Décalage du tramage, une valeur par image rendue : il bouge aussi pendant une pause ou un ralenti, sinon l'antialiasing laisse voir la trame. */
export const grain = uniform(0)
export const avanceGrain = (image: number): void => { grain.value = (image % 32) * 5.588238 }

/** Ombre douce dont le flou grandit avec la distance entre l'objet et son ombre. rayon = demi-ouverture du soleil (tangente), tailles en mètres. */
function filtre(cadre: { value: { x: number; y: number } }, profondeur: Noeud, ouverture: Noeud, mini: number, maxi: number, n: number): Noeud {
  return Fn(({ depthTexture, shadowCoord, shadow: s }: Noeud) => {
    const taille = reference('mapSize', 'vec2', s).setGroup(renderGroup)
    const phi = interleavedGradientNoise(screenCoordinate.xy.add(grain)).mul(Math.PI * 2).toVar()
    const cherche = vec2(maxi * 0.8).div(cadre as Noeud).toVar()
    const somme = float(0).toVar(), nb = float(0).toVar()
    t.Loop(5, ({ i }: Noeud) => {
      const uv = shadowCoord.xy.add(vogelDiskSample(i, 5, phi).mul(cherche))
      const z = textureLoad(depthTexture, ivec2(uv.mul(taille)).clamp(ivec2(0), ivec2(taille).sub(1))).r
      const devant = z.lessThan(shadowCoord.z)
      somme.addAssign(devant.select(z, 0)); nb.addAssign(devant.select(1, 0))
    })
    const r = float(1).toVar()
    If(nb.greaterThan(0), () => {
      const ecart = shadowCoord.z.sub(somme.div(nb)).mul(profondeur).max(0)
      const flou = vec2(ecart.mul(ouverture).clamp(mini, maxi)).div(cadre as Noeud).toVar()
      const a = float(0).toVar()
      t.Loop(n, ({ i }: Noeud) => { a.addAssign(texture(depthTexture, shadowCoord.xy.add(vogelDiskSample(i, n, phi).mul(flou))).compare(shadowCoord.z)) })
      r.assign(a.div(n))
    })
    return r
  })
}

const _d = new Vector3(), _c = new Vector3(), _m = new Matrix4(), _i = new Matrix4(), _h = new Vector3(0, 1, 0), _o = new Vector3(), _p = new Vector3()

export class OmbreDeuxCadres extends ShadowBaseNode {
  readonly foyer = new Vector3(0, 1.2, 0)
  readonly cote = 14
  readonly ouverture = uniform(0.012)
  private readonly pres = new Porteur()
  private readonly loin = new Porteur()
  private readonly cadrePres = uniform(vec2Js(14, 14))
  private readonly cadreLoin = uniform(vec2Js(60, 140))
  private readonly profPres = uniform(140)
  private readonly profLoin = uniform(200)
  private readonly matPres = uniform(new Matrix4())
  private nPres: Noeud; private nLoin: Noeud
  private aRafraichir = 3
  private image = 0
  private readonly pasLoin: number

  constructor(readonly soleil: DirectionalLight, q: Qualite) {
    super(soleil)
    const tp = q === 'ultra' ? 8192 : q === 'cinema' ? 4096 : q === 'haute' ? 3072 : 2048, tl = q === 'fluide' ? [2048, 3072] : q === 'ultra' ? [4096, 8192] : [3072, 6144]
    this.pasLoin = q === 'ultra' ? 2 : q === 'cinema' ? 3 : q === 'haute' ? 5 : 9
    const cree = (p: Porteur, l: number, h: number, biais: number, nBiais: number, calque: number) => {
      const s = soleil.shadow.clone() as DirectionalLightShadow; s.mapSize.set(l, h); s.bias = biais; s.normalBias = nBiais; s.camera = new OrthographicCamera(-7, 7, 7, -7, 1, 200) as never; s.camera.layers.enable(calque)
      p.shadow = s; return s
    }
    cree(this.pres, tp, tp, -0.00008, 0.012, CALQUE_PRES)
    const l = cree(this.loin, tl[0], tl[1], -0.00022, 0.045, CALQUE_LOIN); l.autoUpdate = false; l.needsUpdate = true
    ;(this.pres.shadow as Noeud).filterNode = filtre(this.cadrePres as never, this.profPres, this.ouverture, 0.006, 0.32, q === 'fluide' ? 6 : q === 'ultra' ? 16 : 12)
    ;(this.loin.shadow as Noeud).filterNode = filtre(this.cadreLoin as never, this.profLoin, this.ouverture, 0.035, 0.5, q === 'fluide' ? 5 : q === 'ultra' ? 10 : 8)
    this.nPres = shadow(this.pres, this.pres.shadow); this.nLoin = shadow(this.loin, this.loin.shadow)
  }

  /** À rappeler quand la lumière ou le décor changent. */
  rafraichir(): void { this.aRafraichir = 3 }

  override build(builder: NodeBuilder): Noeud { (builder as Noeud).addSequentialNode(this); return (super.build as Noeud)(builder) }

  override setup(builder: NodeBuilder): Noeud {
    return Fn(() => {
      ;(this as Noeud).setupShadowPosition(builder)
      const p = (this.matPres as Noeud).mul(shadowPositionWorld).xyz
      const bord = max(p.x.abs(), p.y.abs()).toVar(), r = float(1).toVar()
      // chaque cadre n'est écrit qu'une fois : à deux, leurs filtres faisaient un tiers du texte de chaque programme, donc du chargement
      If(bord.lessThan(0.985), () => { r.assign(this.nPres) })
      If(bord.greaterThanEqual(0.90), () => {
        const l = float(this.nLoin).toVar()
        If(bord.lessThan(0.985), () => { r.assign(mix(r, l, smoothstep(0.90, 0.985, bord))) }).Else(() => { r.assign(l) })
      })
      return vec3(r)
    })()
  }

  private place(p: Porteur, centre: Vector3, l: number, h: number, avant: number, arriere: number): void {
    const s = p.shadow, cam = s.camera
    cam.left = -l / 2; cam.right = l / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.near = 1; cam.far = avant + arriere + 1; cam.updateProjectionMatrix()
    _c.copy(centre).applyMatrix4(_i)
    const tx = l / s.mapSize.width, ty = h / s.mapSize.height
    _c.x = Math.round(_c.x / tx) * tx; _c.y = Math.round(_c.y / ty) * ty; _c.z += avant + 1
    _c.applyMatrix4(_m)
    p.position.copy(_c); p.target.position.copy(_c).add(_d); p.updateMatrixWorld(); p.target.updateMatrixWorld()
  }

  override updateBefore(): boolean | undefined {
    const parent = this.soleil.parent
    if (!parent) return undefined
    for (const p of [this.pres, this.loin]) if (!p.parent) { parent.add(p.target); parent.add(p) }
    _d.copy(this.soleil.target.position).sub(this.soleil.position).normalize()
    _m.lookAt(_o.set(0, 0, 0), _d, _h); _i.copy(_m).invert()
    this.place(this.pres, this.foyer, this.cote, this.cote, 110, 30)
    this.profPres.value = 140
    _m.lookAt(_o.set(0, 0, 0), _d, _h)
    // passage monde -> cadre fin, en -1..1
    ;(this.matPres.value as Matrix4).copy(_i); const e = (this.matPres.value as Matrix4)
    _p.copy(this.pres.position).applyMatrix4(_i)
    e.premultiply(new Matrix4().makeTranslation(-_p.x, -_p.y, 0)).premultiply(new Matrix4().makeScale(2 / this.cote, 2 / this.cote, 1))
    // grand cadre : enveloppe de l'enceinte vue du soleil
    if (this.aRafraichir > 0) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
      for (const x of [-21, 21]) for (const y of [0, 9]) for (const z of [-74, 74]) {
        _p.set(x, y, z).applyMatrix4(_i); x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y); z0 = Math.min(z0, _p.z); z1 = Math.max(z1, _p.z)
      }
      const l = x1 - x0, h = y1 - y0
      _p.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).applyMatrix4(_m)
      this.place(this.loin, _p, l, h, (z1 - z0) / 2 + 25, (z1 - z0) / 2 + 5)
      ;(this.cadreLoin.value as { set(a: number, b: number): void }).set(l, h); this.profLoin.value = z1 - z0 + 30
    }
    this.image++
    if (this.aRafraichir > 0 || this.image % this.pasLoin === 0) { this.loin.shadow.needsUpdate = true; if (this.aRafraichir > 0) this.aRafraichir-- }
    return undefined
  }

  override dispose(): void {
    for (const p of [this.pres, this.loin]) { p.parent?.remove(p.target); p.parent?.remove(p); p.shadow.dispose() }
    super.dispose()
  }
}

function vec2Js(x: number, y: number): { x: number; y: number } { return new V2(x, y) }
