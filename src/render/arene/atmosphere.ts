/** Ciel (dôme HDR), éclairage d'environnement et brouillard de hauteur éclairé par le soleil. */
import { DataTexture, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, Scene, Texture, ClampToEdgeWrapping, RepeatWrapping, type WebGPURenderer } from 'three/webgpu'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { prends } from '../../fichiers'
import { allege, chemin, t, type Noeud } from './outils'
import { U, type NomAmbiance } from './etat'
import { litCiel } from './ciel'

const { Fn, vec2, vec3, vec4, float, texture, positionWorld, cameraPosition, normalWorldGeometry, atan, asin, mix, smoothstep, exp, max, min, dot, output, uniform } = t

/** Teinte de la brume dans une direction : dorée face au soleil, froide à l'opposé. */
export const couleurBrume = Fn(([dir]: Noeud[]) => {
  const c = dot(dir, U.soleil).toVar()
  const halo = c.mul(0.5).add(0.5).pow(3).mul(0.62).add(max(c, 0).pow(10).mul(0.42)).add(max(c, 0).pow(80).mul(0.5))
  return mix(U.brumeOmbre, U.brumeSoleil, halo)
})

/** Part de brume entre l'œil et un point : densité exponentielle avec l'altitude + nappe rasante. */
const epaisseur = Fn(([de, dir, dist]: Noeud[]) => {
  const part = (a: Noeud, b: Noeud): Noeud => {
    const k = dir.y.mul(b).mul(dist).toVar()
    // (1 - e^-k)/k, stable quand k est proche de 0
    const f = k.abs().lessThan(0.001).select(float(1).sub(k.mul(0.5)), float(1).sub(exp(k.negate().clamp(-60, 60))).div(k))
    return a.mul(exp(de.y.negate().mul(b).clamp(-60, 60))).mul(dist).mul(f)
  }
  return part(U.brume.x, U.brume.y).add(part(U.brume.z, float(1).div(U.brume.w)))
})

export const facteurBrume = Fn(([pos]: Noeud[]) => {
  const v = pos.sub(cameraPosition).toVar(), d = v.length().toVar(), dir = v.div(max(d, 0.001)).toVar()
  // les premiers mètres restent nets
  const e = epaisseur(cameraPosition, dir, d).mul(smoothstep(2, 30, d))
  return vec4(couleurBrume(dir), float(1).sub(exp(e.negate())).clamp(0, 1))
})

export class Atmosphere {
  readonly rotation = uniform(0)
  /** Seuls le ciel et l'éclairage affichés restent en mémoire ; les autres sont relus au changement d'ambiance (2 Mo, gardés par le navigateur). */
  private ciel: Texture | null = null
  /** La même texture toute la partie, où l'on verse l'éclairage de chaque temps : pour three, une texture neuve = tous les programmes du décor et des cavaliers à refaire, au texte près (71 à 80). */
  private eclairage: Texture | null = null
  private demande = 0
  private readonly exr = new EXRLoader()
  private noeud: Noeud = null
  private readonly gain = uniform(1)

  constructor(private readonly scene: Scene, private readonly renderer: WebGPURenderer) { this.exr.setDataType(HalfFloatType) }

  private async lit(f: string): Promise<Texture> {
    const x = this.exr.createDataTexture(await (await prends(chemin(f))).arrayBuffer()) as DataTexture
    x.minFilter = x.magFilter = LinearFilter; x.generateMipmaps = false
    x.wrapS = RepeatWrapping; x.wrapT = ClampToEdgeWrapping; x.needsUpdate = true
    return allege(x)
  }

  /** le temps en place reste : celui qui se chargeait ne se montrera pas */
  reste() { this.demande++ }

  /** Charge le ciel et l'éclairage d'une ambiance, puis les met en place d'un coup. Rend faux si une demande plus récente est passée devant. */
  async applique(nom: NomAmbiance, env: number, avec: Promise<unknown>): Promise<boolean> {
    const n = ++this.demande, [ciel, e] = await Promise.all([litCiel(nom, this.renderer), this.lit(`env-${nom}.exr`), avec])
    if (n !== this.demande) { ciel.dispose(); e.dispose(); return false }
    this.ciel?.dispose(); this.ciel = ciel
    const x = this.eclairage && allege(this.eclairage), v = x?.pmremVersion ?? 0
    if (x) { x.image = e.image; x.needsUpdate = x.needsPMREMUpdate = true }   // les reflets que three en tire sont recalculés à la même place
    // c'est ce compteur interne de three qui le lui dit : s'il ne bouge plus, une texture neuve à chaque temps, comme avant
    if (!x || !(x.pmremVersion > v)) { x?.dispose(); e.mapping = EquirectangularReflectionMapping; this.scene.environment = this.eclairage = e }
    this.scene.environmentIntensity = env
    if (this.noeud) { this.noeud.value = ciel; return true }
    this.noeud = texture(ciel)
    const tex = this.noeud
    this.scene.backgroundNode = Fn(() => {
      const d = normalWorldGeometry.normalize().toVar()
      const u = atan(d.z, d.x).div(Math.PI * 2).add(0.5)
      const v = float(90).sub(asin(d.y.clamp(-1, 1)).mul(180 / Math.PI)).div(95)
      const c = tex.sample(vec2(u, v.clamp(0.001, 0.999))).level(0).rgb.mul(this.gain)
      // même brouillard que le décor, vu à l'infini : l'horizon se raccorde tout seul aux collines
      const dir = vec3(d.x, max(d.y, 0.004), d.z)
      const f = float(1).sub(exp(epaisseur(cameraPosition, dir, min(float(2600), float(2600))).negate()))
      const b = couleurBrume(d)
      // disque du soleil adouci par la brume
      const s = max(dot(d, U.soleil), 0)
      const disque = smoothstep(0.99994, 0.999975, s).mul(16).mul(U.disque).add(s.pow(2600).mul(0.9)).add(s.pow(260).mul(0.22)).mul(U.couleurSoleil).mul(U.disque).mul(float(1).sub(f.mul(0.6)))
      return vec4(mix(c, b, f.clamp(0, 1)).add(disque.mul(0.4)), 1)
    })()
    // `output` = couleur éclairée de la matière, avant brouillard
    this.scene.fogNode = Fn(() => { const f = facteurBrume(positionWorld); return vec4(mix(output.rgb, f.rgb, f.a), output.a) })()
    return true
  }

  libere(): void {
    this.scene.backgroundNode = null; this.scene.fogNode = null; this.scene.environment = null
    this.demande++; this.ciel?.dispose(); this.eclairage?.dispose(); this.ciel = this.eclairage = null
  }
}
