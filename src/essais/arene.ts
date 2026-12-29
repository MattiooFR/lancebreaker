/** Page d'essai du décor : ?vue=joueur|adversaire|tribune|loge|large|sol&ambiance=aube&foule=0.8&qualite=haute&z=48 */
import { AgXToneMapping, BlendMode, Color, MaterialBlending, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, RenderPipeline, Scene, SphereGeometry, Vector3, WebGPURenderer, CapsuleGeometry } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { creerArene, type NomAmbiance, type Qualite } from '../render/arene'
import { pixelsGardes } from '../render/arene/outils'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { pass, mrt, output, normalView, velocity, vec4, vec3, packNormalToRGB, unpackRGBToNormal, sample, renderOutput, uniform, mix, smoothstep } = TSL as any
const P = new URLSearchParams(location.search), lit = (k: string, d: string) => P.get(k) ?? d
const etiquette = document.getElementById('i')!
const vue = lit('vue', 'joueur'), foule = Number(lit('foule', '0.25')), anime = lit('anime', '1') === '1'

const VUES: Record<string, { o: [number, number, number]; c: [number, number, number]; f: number; foyer?: [number, number, number] }> = {
  joueur: { o: [0.95, 2.6, 30], c: [0.2, 2.1, -20], f: 62, foyer: [0, 1, 25] }, depart: { o: [0.95, 2.6, 48], c: [0.3, 2.2, -20], f: 62, foyer: [0, 1, 43] },
  adversaire: { o: [-0.95, 2.6, -30], c: [-0.2, 2.1, 20], f: 62, foyer: [0, 1, -25] },
  tribune: { o: [4.6, 2.2, 18], c: [11, 2.7, 13], f: 48, foyer: [9, 1, 14] }, gauche: { o: [-3.2, 2.2, 6], c: [-11, 2.6, 0], f: 50, foyer: [-8, 1, 2] },
  loge: { o: [-3.4, 2.6, 4.5], c: [10, 4.0, 0], f: 46, foyer: [6, 1, 1] }, large: { o: [-26, 17, 62], c: [2, 0, -8], f: 48 },
  sol: { o: [2.6, 0.55, 12], c: [0.4, 0.15, 4], f: 50, foyer: [1, 0, 8] }, dessus: { o: [1.6, 2.6, 10], c: [1, 0, 6.6], f: 55, foyer: [1, 0, 7] },
  chateau: { o: [0.95, 2.6, 0], c: [12, 4, -70], f: 34 }, tentes: { o: [3, 2.2, 47], c: [10, 2.6, 66], f: 55, foyer: [8, 1, 60] }, dos: { o: [18.5, 6.2, 20], c: [0, 0.8, -6], f: 50 },
}

const renderer = new WebGPURenderer({ antialias: false })
renderer.toneMapping = AgXToneMapping; renderer.setPixelRatio(Number(lit('dpr', '1'))); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true
document.body.appendChild(renderer.domElement)
const err = (e: unknown) => { etiquette.textContent = 'ERREUR ' + (e instanceof Error ? e.stack : String(e)); (window as never as { pret: string }).pret = 'erreur' }
addEventListener('error', (e) => err(e.error ?? e.message)); addEventListener('unhandledrejection', (e) => err(e.reason))

const v = VUES[vue] ?? VUES.joueur, scene = new Scene(), camera = new PerspectiveCamera(Number(lit('fov', String(v.f))), innerWidth / innerHeight, 0.08, 3000)
const nb = (k: string, d: number[]) => (P.get(k) ? P.get(k)!.split(',').map(Number) : d) as [number, number, number]
camera.position.set(...nb('oeil', v.o)); const cible = new Vector3(...nb('cible', v.c)); camera.lookAt(cible)
const foyer = new Vector3(...(P.get('oeil') ? [camera.position.x * 0.6 + cible.x * 0.4, 1, camera.position.z * 0.6 + cible.z * 0.4] : v.foyer ?? [0, 1, 0]) as [number, number, number])

await renderer.init()
const t0 = performance.now()
if (lit('sansbc', '0') === '1') renderer.hasFeature = () => false   // simule une carte graphique sans ciels compressés
const arene = await creerArene(renderer, scene, lit('ambiance', 'aube') as NomAmbiance, lit('qualite', 'haute') as Qualite)
arene.exciter(foule)
const sans = lit('sans', '').split(',').filter(Boolean); arene.groupe.traverse((o) => { if (sans.some((n) => o.name.startsWith(n))) o.visible = false })
if (lit('ombre', '1') === '0') arene.groupe.traverse((o) => { o.receiveShadow = false })
if (lit('ombre', '1') === 'jete0') arene.groupe.traverse((o) => { o.castShadow = o.name === 'soleil' })
if (lit('reperes', '0') === '1') { // silhouette de 1,8 m et boule pour juger l'échelle et la lumière
  const g = new Mesh(new CapsuleGeometry(0.28, 1.24, 6, 16), new MeshStandardNodeMaterial({ color: 0x999999, roughness: 0.6 })); g.position.set(-0.95, 0.9, foyer.z - 2); g.castShadow = g.receiveShadow = true
  const b = new Mesh(new SphereGeometry(0.35, 48, 32), new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.12, metalness: 1 })); b.position.set(0.95, 1.0, foyer.z - 3); b.castShadow = b.receiveShadow = true; scene.add(g, b)
}

const pipeline = new RenderPipeline(renderer), passe = pass(scene, camera)
// sans ces deux lignes, pluie, neige et ombres d'arbres écrasent les normales et les vitesses de ce qu'elles couvrent
passe.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }).setBlendMode('normal', new BlendMode(MaterialBlending)).setBlendMode('velocity', new BlendMode(MaterialBlending)))
const coul = passe.getTextureNode('output'), prof = passe.getTextureNode('depth'), nor = passe.getTextureNode('normal'), vit = passe.getTextureNode('velocity')
let img = coul
if (lit('ao', '1') === '1') { const a = ao(prof, sample((u: never) => unpackRGBToNormal(nor.sample(u))), camera); a.resolutionScale = 0.5; a.radius.value = 0.55; a.scale.value = 1.1; const z = passe.getViewZNode().negate(); img = vec4(coul.rgb.mul(mix(a.getTextureNode().r.mul(0.75).add(0.25), 1, smoothstep(30, 70, z))), 1) }
if (lit('taa', '1') === '1') img = traa(img, prof, vit, camera)
if (lit('grains', '1') === '1') img = arene.compose(img, prof, camera)
if (lit('sortie', '') === 'normal') img = vec4(nor.rgb, 1); if (lit('sortie', '') === 'vitesse') img = vec4(vit.xy.abs().mul(20), 0, 1)
const tOmb = uniform(new Color()), tHau = uniform(new Color()), tSC = uniform(new Vector3())
const regleTeinte = () => { const q = arene.reglages.teinte; tOmb.value.setRGB(...q.ombres); tHau.value.setRGB(...q.hautes); tSC.value.set(q.saturation, q.contraste, 0) }
if (lit('sortie', '') === '') { // même halo et même étalonnage que src/render/image.ts, pour juger le décor tel qu'il sera vu
  let k = img.rgb.add(bloom(img, 0.16, 0.7, 0.9).rgb)
  const l = k.dot(vec3(0.2126, 0.7152, 0.0722)); k = mix(vec3(l), k, tSC.x); k = k.mul(mix(vec3(tOmb), vec3(tHau), smoothstep(0.02, 0.9, l))); k = k.div(0.18).max(0).pow(tSC.y).mul(0.18)
  img = vec4(k, 1)
}
pipeline.outputColorTransform = false; pipeline.outputNode = renderOutput(img)
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })

const etat = { images: 0, ms: 0, pret: false, charge: performance.now() - t0, spectateurs: arene.spectateurs, tris: 0, appels: 0 }
let avant = performance.now(), tps = 0
const galop = Number(lit('galop', '0'))
const rend = (dt: number) => {
  if (anime) tps += dt
  if (galop) { camera.position.z -= galop * dt; if (camera.position.z < -46) camera.position.z = 48; foyer.z = camera.position.z - 4 }
  camera.updateMatrixWorld(); renderer.toneMappingExposure = arene.reglages.exposition * Number(lit('expo', '1'))
  arene.maj(dt, tps, camera, foyer); regleTeinte(); pipeline.render()
}
/** Durée d'une image, carte graphique poussée à fond : n images d'affilée, puis on attend qu'elles soient finies. */
const gpu = async (n = 60) => {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const q = (renderer.backend as any).device.queue; renderer.setAnimationLoop(null); await q.onSubmittedWorkDone()
  // plusieurs séries courtes : la meilleure et la médiane, parce que d'autres programmes se servent aussi de la carte graphique
  const L: [number, number][] = [], lot = Math.max(1, Math.round(n / 6))
  for (let k = 0; k < 7; k++) {
    const a = performance.now() // sans updateFrame, three croit être toujours dans la même image et ne refait pas les passes
    for (let i = 0; i < lot; i++) { renderer.updateFrame(1 / 60); rend(1 / 60) } const cpu = performance.now() - a; await q.onSubmittedWorkDone(); L.push([(performance.now() - a) / lot, cpu / lot])
  }
  L.sort((x, y) => x[0] - y[0]); return `${L[0][0].toFixed(2)} au mieux, ${L[3][0].toFixed(2)} en médiane (processeur ${L.map((x) => x[1]).sort((x, y) => x - y)[3].toFixed(2)})`
}
/** ?controle=1 : change dix fois d'ambiance, change les couleurs, libère et recrée le décor, et affiche ce qui reste en mémoire à chaque étape. */
const controle = async (): Promise<void> => {
  const M = () => { const i = renderer.info.memory; return `${i.geometries} formes ${i.textures} textures ${((i as unknown as { texturesSize: number }).texturesSize / 1e6).toFixed(0)} Mo` }, attend = (n: number) => new Promise<void>((ok) => { const k = etat.images + n, f = () => (etat.images >= k ? ok() : setTimeout(f, 20)); f() })
  const restes = () => [...((renderer.info as unknown as { resources: Set<{ type: string; name: string; size: number }> }).resources ?? [])].filter((x) => x.type === 'textures').sort((x, y) => y.size - x.size).slice(0, 10).map((x) => `${x.name || '?'} ${(x.size / 1e6).toFixed(0)} Mo`).join(', ')
  const L: string[] = []; await attend(20); L.push('départ ' + M() + `, pixels gardés ${(pixelsGardes() / 1e6).toFixed(0)} Mo, ${restes()}`)
  for (let t = 0; t < 2; t++) { for (const a of ['plomb', 'pluie', 'neige', 'nuit', 'aube'] as NomAmbiance[]) { const d = performance.now(); await arene.changer(a); const e = performance.now(); await attend(8); if (t) L.push(`${a} ${(e - d).toFixed(0)} ms, 8 images plus tard ${(performance.now() - d).toFixed(0)}`) } L.push(`tour ${t + 1} ` + M()) }
  arene.couleurs(['#1d6b3a', '#e8dcc0'], ['#6b1d5a', '#d9a520']); await attend(8)
  renderer.setAnimationLoop(null); arene.liberer(); await new Promise((ok) => setTimeout(ok, 300)); L.push('libéré ' + M() + `, reste dans la scène : ${scene.children.length} objet(s), ${restes()}, fond ${scene.background ? 'oui' : 'non'}, brume ${(scene as unknown as { fogNode: unknown }).fogNode ? 'oui' : 'non'}`)
  etiquette.textContent = L.join(' | '); (window as never as { pret: string }).pret = 'controle'
}
Object.assign(window, { essai: etat, gpu, arene, camera, renderer, r: renderer, scene, pipeline })
renderer.setAnimationLoop(() => {
  const m = performance.now(), dt = Math.min(0.05, (m - avant) / 1000); avant = m; rend(dt)
  etat.images++; etat.ms = etat.ms * 0.95 + dt * 1000 * 0.05; if (etat.images > Number(lit('images', '40')) && lit('controle', '0') !== '1') { etat.pret = true; (window as never as { pret: unknown }).pret = JSON.stringify(etat) }
  etat.tris = renderer.info.render.triangles; etat.appels = renderer.info.render.drawCalls
  if (etat.images % 20 === 0 && lit('texte', '0') === '1') etiquette.textContent = `${(1000 / etat.ms).toFixed(0)} i/s  ${etat.appels} appels  ${(etat.tris / 1e6).toFixed(2)} M triangles  ${etat.spectateurs} spectateurs`
})
if (lit('controle', '0') === '1') void controle()
if (lit('poids', '0') === '1') { // ?poids=1 : ce que le décor a téléchargé pour cette ambiance
  const L = performance.getEntriesByType('resource').filter((e) => e.name.includes('/decor/')).map((e) => [e.name.replace(/.*\/decor\//, ''), (e as PerformanceResourceTiming).decodedBodySize / 1e6] as const).sort((x, y) => y[1] - x[1])
  etiquette.textContent = `${L.length} fichiers, ${L.reduce((t, x) => t + x[1], 0).toFixed(1)} Mo : ` + L.map(([n, m]) => `${n} ${m.toFixed(2)}`).join(', ')
}
