/** Décor de la joute : assemble ciel, sol, charpente, toiles, public, lointain et particules. Voir l'interface Arene. */
import { Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardNodeMaterial, Vector3, type Camera, type DataTexture, type Scene, type WebGPURenderer } from 'three/webgpu'
import { prends } from '../../fichiers'
import { chemin, mono, paquet, t } from './outils'
import { AMBIANCES, U, type DonneesCiel, type NomAmbiance, type Qualite } from './etat'
import { Atmosphere } from './atmosphere'
import { OmbreDeuxCadres, avanceGrain, ombreFine, ombreGrosse } from './soleil'
import { Sol } from './sol'
import { Charpente } from './charpente'
import { Tisserand, matiereToile, type JeuTissu } from './tissus'
import { bannieres } from './bannieres'
import { batir, type Plan } from './enceinte'
import { Foule } from './foule'
import { Lointain } from './lointain'
import { herbe } from './vegetation'
import { debris } from './debris'
import { Particules } from './particules'
import { Torcheres, flammes } from './torches'
import { accessoires } from './accessoires'
import { passage } from './passage'

export type { NomAmbiance, Qualite } from './etat'
export { QUALITES, belle, masqueEau } from './etat'

export interface Arene {
  groupe: Group
  soleil: DirectionalLight
  ambiance: NomAmbiance
  /** change le temps et l'heure ; se résout quand le ciel est chargé */
  changer(a: NomAmbiance): Promise<void>
  /** garde le temps en place : celui qu'on avait demandé et qui n'est pas encore là ne se montrera pas */
  reste(): void
  /** ce qui doit être fini, en plus, avant que le prochain temps demandé se montre */
  avant: Promise<unknown> | null
  /** montre ce que ce temps-là montre (torches, sol enneigé), le temps de `f` : rien n'est dessiné entre-temps */
  essaie(a: NomAmbiance, f: () => void): Promise<void>
  /** foyer = là où l'action se passe : l'ombre haute définition s'y recentre */
  maj(dt: number, t: number, camera: Camera, foyer: Vector3): void
  /** 0..1, agitation de la foule (le lissage est fait ici) */
  exciter(n: number): void
  /** à outrance : ouvre la barrière en son milieu et dresse un râtelier de lances à chaque bout */
  passage(ouvert: boolean): void
  /** altitude du sol, empreintes comprises */
  hauteur(x: number, z: number): number
  /** couleurs (CSS) des bannières et des tentes de chaque camp */
  couleurs(joueur: [string, string], adversaire: [string, string]): void
  reglages: { exposition: number; brume: number; teinte: { ombres: [number, number, number]; hautes: [number, number, number]; saturation: number; contraste: number } }
  /**
   * Pluie, neige, poussière et braises : à poser après l'antialiasing temporel, avant flou de mouvement et halo.
   * `x = arene.compose(x, passe.getTextureNode('depth'), camera)`. Sans cet appel, elles restent dans la scène principale (et le TRAA les efface presque).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  compose(image: any, profondeur: any, camera: Camera, /** reçoit la passe créée, pour la rendre plus tard */ etape?: (n: any) => any): any
  spectateurs: number
  liberer(): void
}

export async function creerArene(renderer: WebGPURenderer, scene: Scene, ambiance: NomAmbiance, qualite: Qualite = 'haute'): Promise<Arene> {
  const groupe = new Group(); groupe.name = 'arene'; scene.add(groupe)
  const jeter: { dispose(): void }[] = [], garde = <T extends { dispose(): void }>(x: T): T => { jeter.push(x); return x }
  const soleil = new DirectionalLight(0xffffff, 1); soleil.castShadow = true; soleil.name = 'soleil'
  const ombre = new OmbreDeuxCadres(soleil, qualite); (soleil.shadow as unknown as { shadowNode: unknown }).shadowNode = ombre
  // lumière du ciel et rebond du sol, en plus de l'environnement : débouche les ombres comme un grand réflecteur de tournage
  const rebond = new HemisphereLight(0xffffff, 0xffffff, 0); rebond.name = 'rebond'
  groupe.add(soleil, soleil.target, rebond)

  const atmosphere = new Atmosphere(scene, renderer), charpente = new Charpente(), tisserand = new Tisserand()
  const plan: Plan = batir(charpente, tisserand)
  const fil = paquet('toile-n.webp', 'toile-h.webp', { aniso: 4 })
  const [ciels, sol, foule, lointain, boisC, boisN, herald, toileN, tapis, chaume] = await Promise.all([
    prends(chemin('ciels.json')).then((r) => r.json()) as Promise<Record<NomAmbiance, DonneesCiel>>,
    Sol.cree(qualite), Foule.cree(plan.places, qualite, fil), Lointain.cree(),
    paquet('bois-c.webp', 'bois-h.webp', { srgb: true, aniso: 8 }), paquet('bois-n.avif', null, { aniso: 4 }),
    mono('heraldique.webp', { repete: false, aniso: 8 }), fil, paquet('tapisserie.webp', null, { srgb: true, repete: false, aniso: 8 }), paquet('chaume-c.webp', 'chaume-h.webp', { srgb: true, aniso: 4 }),
  ])
  ;[boisC, boisN, herald, toileN, tapis, chaume].forEach(garde)
  groupe.add(sol.groupe, lointain.groupe, ...foule.mailles)

  const bois = garde(matiereBois(boisC, boisN, sol.bruit))
  for (const g of charpente.geometries()) { const m = new Mesh(garde(g), bois); m.receiveShadow = true; m.name = 'charpente'; groupe.add(m, ombreFine(m)) }
  const ouvert = t.uniform(0), trou = () => ouvert.lessThan(.5).or(t.positionWorld.x.abs().greaterThan(.30)).or(t.positionWorld.z.abs().greaterThan(2.13)).or(t.positionWorld.y.greaterThan(1.9)).or(t.positionWorld.y.lessThan(-.02)), mo = garde(new MeshStandardNodeMaterial()); bois.maskNode = trou(); mo.maskNode = trou()
  const portes = new Charpente(); passage(portes); const lices = new Group(); lices.name = 'passage'; lices.visible = false; for (const g of portes.geometries()) { const m = new Mesh(garde(g), bois); m.castShadow = m.receiveShadow = true; lices.add(m) } groupe.add(lices)
  const silhouette = ombreGrosse(garde(charpente.silhouette()), mo); silhouette.name = 'charpente-ombre'; groupe.add(silhouette)
  const jeu: JeuTissu = { herald, bruit: sol.bruit, toileN }
  const toile = garde(matiereToile(jeu)); toile.maskNode = trou(); const tapisserie = garde(matiereToile(jeu, 0)); tapisserie.colorNode = t.texture(tapis).sample(t.uv()).rgb.mul(0.9)
  tisserand.geometries().forEach((g, i) => { const m = new Mesh(garde(g), [...tisserandCles(tisserand)][i] === 'tapisserie' ? tapisserie : toile); m.castShadow = m.receiveShadow = true; m.name = 'toiles'; groupe.add(m) })
  groupe.add(bannieres(plan.bannieres, jeu))

  const pre = herbe(sol.bruit, sol.couleurs, qualite); jeter.push(...pre.jeter); groupe.add(pre.groupe)
  const restes = debris(sol, sol.bruit, qualite); jeter.push(...restes.jeter); groupe.add(restes.groupe)
  const particules = new Particules(qualite, plan.torches, sol.bruit, plan.gouttieres); groupe.add(particules.groupe)
  const choses = await accessoires(plan, chaume); jeter.push(...choses.jeter); groupe.add(choses.groupe)
  const feux = new Torcheres(), flamme = flammes(plan.torches, sol.bruit); jeter.push(flamme.geometry, flamme.material as MeshStandardNodeMaterial); feux.name = 'feux'; groupe.add(feux, flamme)

  const bond = new Vector3()
  let visee = 0.2, actuelle = 0.2, image = 0
  const arene: Arene = {
    groupe, soleil, ambiance, avant: null, spectateurs: foule.nombre,
    reglages: { exposition: 1, brume: 0, teinte: AMBIANCES[ambiance].teinte },
    async essaie(a, f) {
      const pose = (x: NomAmbiance) => { const A = AMBIANCES[x]; feux.visible = flamme.visible = A.torches > 0; particules.regle(x); sol.montre(A.sol[2] > 0) }
      await sol.prepare(AMBIANCES[a].sol[2] > 0); pose(a); try { f() } finally { pose(arene.ambiance) }
    },
    reste: () => atmosphere.reste(),
    async changer(a) {
      const A = AMBIANCES[a], c = ciels[a]
      if (!(await atmosphere.applique(a, A.env, Promise.all([sol.prepare(A.sol[2] > 0), arene.avant])))) return   // une autre ambiance a été demandée entre-temps
      arene.ambiance = a
      U.soleil.value.fromArray(c.soleil).normalize()
      const cs = new Color().setRGB(c.couleur[0], c.couleur[1], c.couleur[2])
      soleil.color.copy(cs); soleil.intensity = c.intensite * A.soleil
      rebond.color.setRGB(...A.rebond.ciel); rebond.groundColor.setRGB(...A.rebond.sol); rebond.intensity = 1
      soleil.position.copy(U.soleil.value).multiplyScalar(80); soleil.target.position.set(0, 0, 0); soleil.updateMatrixWorld(); soleil.target.updateMatrixWorld()
      U.couleurSoleil.value.copy(cs).multiplyScalar(c.intensite * A.soleil)
      U.cielHaut.value.setRGB(c.zenith[0], c.zenith[1], c.zenith[2]).lerp(new Color().setRGB(c.horizonOppose[0], c.horizonOppose[1], c.horizonOppose[2]), 0.5)
      U.brumeSoleil.value.setRGB(c.horizonSoleil[0] * A.dore[0], c.horizonSoleil[1] * A.dore[1], c.horizonSoleil[2] * A.dore[2]).multiplyScalar(A.brumeGain)
      U.brumeOmbre.value.setRGB(c.horizonOppose[0], c.horizonOppose[1], c.horizonOppose[2]).multiplyScalar(A.brumeOmbreGain)
      U.brume.value.fromArray(A.brume); U.sol.value.fromArray(A.sol); U.force.value = A.vent; U.disque.value = A.disque; U.nette.value = A.nette; U.torches.value = A.torches; feux.visible = flamme.visible = A.torches > 0
      arene.reglages = { exposition: A.exposition, brume: A.brume[0], teinte: A.teinte }
      particules.regle(a); sol.enneige(A.sol[2] > 0); ombre.rafraichir()
    },
    maj(dt, tps, camera, foyer) {
      U.tempsPrec.value = U.temps.value; U.temps.value = tps
      U.excitationPrec.value = actuelle; actuelle += (visee - actuelle) * (1 - Math.exp(-dt * (visee > actuelle ? 5 : 0.9))); U.excitation.value = actuelle
      U.cameraPrec.value.copy(U.camera.value); U.camera.value.setFromMatrixPosition(camera.matrixWorld)
      if (dt > 1e-4) { bond.subVectors(U.camera.value, U.cameraPrec.value).divideScalar(dt); if (bond.length() < 22) U.allure.value.lerp(bond, 1 - Math.exp(-dt * 9)) }   // un changement de plan n'est pas une vitesse
      U.foyer.value.set(foyer.x, foyer.z); foule.maj(U.camera.value, camera)
      ombre.foyer.copy(foyer); avanceGrain(image++)
      sol.maj(U.camera.value); pre.maj(U.camera.value); restes.maj(U.camera.value)
    },
    passage(o) { ouvert.value = o ? 1 : 0; lices.visible = o; ombre.rafraichir() },
    exciter(n) { visee = Math.min(1, Math.max(0, n)) },
    compose: (i, d, c, e) => particules.compose(i, d, c, e),
    hauteur: (x, z) => sol.hauteur(x, z),
    couleurs(j, a) { [...j, ...a].forEach((s, i) => (U.maisons.array[i] as Color).setStyle(s)) },
    liberer() { scene.remove(groupe); sol.libere(); foule.libere(); lointain.libere(); particules.libere(); atmosphere.libere(); ombre.dispose(); jeter.forEach((x) => x.dispose()) },
  }
  await arene.changer(ambiance)
  return arene
}

function* tisserandCles(w: Tisserand): Generator<string> { yield* (w as unknown as { tas: Map<string, unknown> }).tas.keys() }

function matiereBois(c: DataTexture, n: DataTexture, bruit: DataTexture): MeshStandardNodeMaterial {
  const { texture, uv, attribute, vec2, vec3, mix, smoothstep, positionWorld, normalWorldGeometry, cameraViewMatrix, varying, normalLocal, float, fwidth, dFdx, dFdy, positionView, cross, max } = t
  void fwidth; void normalWorldGeometry; void normalLocal; void varying
  const m = new MeshStandardNodeMaterial(), te = attribute('teinte', 'vec3'), s = texture(c).sample(uv()), nn = texture(n).sample(uv()), p = positionWorld
  const b = texture(bruit).sample(vec2(p.x.add(p.y.mul(0.7)).mul(0.13), p.z.add(p.y.mul(0.3)).mul(0.13)))
  // bas des pièces maculé de boue, dessus plus gris (pluie, soleil), neige posée
  const boue = smoothstep(0.75, 0.05, p.y.add(b.r.sub(0.5).mul(0.7)))
  const nG = t.normalWorldGeometry, dessus = smoothstep(0.6, 0.95, nG.y)
  let col = s.rgb.mul(vec3(te.x, te.y, te.y.mul(0.96))).mul(mix(0.78, 1.12, b.g))
  col = mix(col, col.mul(vec3(1.05, 0.92, 0.78)).mul(0.9), smoothstep(0.4, 0.8, b.r)); col = mix(col, vec3(0.075, 0.055, 0.038), boue.mul(0.72))
  // éclaboussures : projections des sabots, de plus en plus rares vers le haut
  const pr = vec2(p.z, p.y).add(p.x.mul(0.37)), g1 = texture(bruit).sample(pr.mul(1.9)).b, g2 = texture(bruit).sample(pr.mul(0.71).add(0.4)).g, gicle = smoothstep(0.60, 0.70, g1.mul(0.72).add(g2.mul(0.30)).add(smoothstep(1.35, 0.1, p.y).mul(0.30)).sub(0.14)).mul(smoothstep(1.7, 0.9, p.y)).mul(nG.y.abs().oneMinus()).mul(smoothstep(12, 8.6, p.x.abs()))
  col = mix(col, mix(vec3(0.060, 0.043, 0.028), vec3(0.135, 0.098, 0.064), g2), gicle.mul(0.85))
  // bois détrempé : les dessus tiennent une pellicule d'eau, les faces debout gardent des coulures
  const coulure = smoothstep(0.42, 0.62, texture(bruit).sample(vec2(p.x.add(p.z).mul(2.3), p.y.mul(0.16))).g.mul(0.7).add(b.b.mul(0.3)))
  const film = U.sol.w.mul(smoothstep(0.55, 0.95, nG.y)).mul(smoothstep(0.30, 0.52, b.b.mul(0.55).add(s.a.oneMinus().mul(0.45)))), mouille = U.sol.w.mul(max(smoothstep(0.1, 0.9, nG.y), coulure.mul(0.65).add(0.35))).mul(smoothstep(-0.9, -0.2, nG.y).mul(0.7).add(0.3)); col = col.mul(mix(1, 0.40, mouille))
  const neige = U.sol.z.mul(dessus).mul(smoothstep(0.25, 0.5, b.b.add(s.a.mul(0.3)))); col = mix(col, vec3(0.72, 0.75, 0.80), neige)
  m.colorNode = col; m.metalnessNode = float(0); m.aoNode = te.z
  m.roughnessNode = mix(mix(mix(nn.z.mul(0.5).add(0.45), float(0.30), mouille), float(0.15), film.mul(0.75)), float(0.7), neige)
  // repère tangent d'après les dérivées de l'écran : le fil du bois suit l'axe v
  const q0 = dFdx(positionView), q1 = dFdy(positionView), st0 = dFdx(uv()), st1 = dFdy(uv()), N = t.normalViewGeometry
  const T = cross(q1, N).mul(st0.x).add(cross(N, q0).mul(st1.x)), B = cross(q1, N).mul(st0.y).add(cross(N, q0).mul(st1.y))
  const det = T.dot(T).max(B.dot(B)), k = det.equal(0).select(0, det.inverseSqrt()), d = nn.xy.mul(2).sub(1).mul(mix(1.45, 0.3, neige).mul(gicle.mul(0.6).oneMinus()).mul(film.mul(0.50).oneMinus()))
  m.normalNode = N.add(T.mul(k).mul(d.x)).add(B.mul(k).mul(d.y.negate())).normalize()
  void cameraViewMatrix
  return m
}
