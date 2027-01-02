// Banc d'essai : une vraie joute physique filmée d'où l'on veut. Paramètres :
//   t=0.6 instant de la photo (0.6 = à l'arrêt, 5 = plein galop, ~6 = choc) ; depart=48 distance de départ ; graine
//   oeil=x,y,z et cible=x,y,z par rapport au point suivi ; suit=A|B|milieu ; os=tete (suit un os de la monture) ; fov
//   A={...} et B={...} : morceaux de Look en JSON ; decor=1 arène complète (sinon studio neutre) ; ambiance=aube|plomb|pluie|neige|nuit
//   pov=1 vue dans le casque (casque=0 sans le casque) ; qualite=cinema|haute|fluide ; dpr=1 ; champ=1 profondeur de champ ; libre=1 le temps continue
//   vise=x,y : où pointe la lance, comme la souris (-.45 à .45, -.12 à .58)
//   geste=cabre|ecart|trebuche et quand=2 : réaction de la monture A à cet instant
//   stop=1 fige tout net en plein mouvement, sans laisser l'image se stabiliser ; echelle=.8 part de la définition où la scène est calculée
//   window.ms = durée moyenne d'une image, window.gpu() = temps carte graphique mesuré (ms)
import { DirectionalLight, HemisphereLight, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGPURenderer, Color } from 'three/webgpu'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import loadMujoco from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'
import { Joute } from '../sim/joute'
import { IO } from '../sim/pose'
import { creerArene, type NomAmbiance } from '../render/arene'
import { ADVERSAIRE, JOUEUR, type Look } from '../render/apparence'
import { Monture } from '../render/monture'
import { Cavalier, priseRenes } from '../render/cavalier'
import { FENTE, Image } from '../render/image'
import { brancheEtoffes } from '../render/tissu-moteur'
import type { V3 } from '../sim/math'
const P = new URLSearchParams(location.search), g = (k: string, d: string) => P.get(k) ?? d, num = (k: string, d: number[]) => (P.get(k) ? P.get(k)!.split(',').map(Number) : d) as V3, lab = document.getElementById('i')!, W = window as any
const err = (e: unknown) => { lab.textContent = 'ERREUR ' + (e instanceof Error ? e.stack : String(e)); W.pret = 'erreur' }; addEventListener('error', e => err(e.error ?? e.message)); addEventListener('unhandledrejection', e => err(e.reason))
const LA: Look = { ...JOUEUR, ...JSON.parse(g('A', '{}')) }, LB: Look = { ...ADVERSAIRE, ...JSON.parse(g('B', '{}')) }
const r = new WebGPURenderer({ antialias: false }); r.setPixelRatio(+g('dpr', '1')); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; document.body.append(r.domElement); await r.init(); brancheEtoffes(r)
const scene = new Scene(), cam = new PerspectiveCamera(+g('fov', '40'), innerWidth / innerHeight, .05, 3000); let arene: Awaited<ReturnType<typeof creerArene>> | null = null
if (g('decor', '0') === '1') { arene = await creerArene(r, scene, g('ambiance', 'aube') as NomAmbiance, g('qualite', 'cinema') as any); arene.exciter(.5) } else { scene.background = new Color(0x8b9096); const pm = new PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .55; const s = new DirectionalLight(0xfff1dc, 3.2); s.position.set(5, 8, 4); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 }); s.shadow.normalBias = .02; scene.add(s, s.target, new HemisphereLight(0xcfe0ff, 0x6b5a45, .5)); W.soleil = s; const so = new Mesh(new PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new MeshStandardNodeMaterial({ color: 0x8a7d69, roughness: 1 })); so.receiveShadow = true; scene.add(so) }
const mj = await loadMujoco({ locateFile: () => wasm } as any), eq = (l: Look) => ({ espece: l.espece, taille: l.taille, lance: l.lance, poids: l.poids }), j = new Joute(mj, [eq(LA), eq(LB)], +g('graine', '3'), +g('depart', '48'))
const [ca, cb, ma, mb] = await Promise.all([Cavalier.cree(LA), Cavalier.cree(LB), Monture.cree(LA), Monture.cree(LB)]), V = [{ c: ca, m: ma, k: j.cotes[0] }, { c: cb, m: mb, k: j.cotes[1] }]; for (const v of V) { v.m.regle(); scene.add(v.c.groupe, v.m.groupe) } arene?.couleurs([LA.c1, LA.c3], [LB.c1, LB.c3])
const im = new Image(r, scene, cam, g('qualite', 'cinema') as any, g('champ', '0') === '1', arene); if (arene) im.regle(arene); else r.toneMappingExposure = 1; if (P.has('echelle')) im.definition(+g('echelle', '1'))
let reste = +g('quand', '2'); const pilote = () => { if (P.has('geste') && j.t >= reste) { reste = 1e9; const c = j.cotes[0]; g('geste', '') === 'cabre' ? j.cabre(c) : g('geste', '') === 'ecart' ? j.ecart(c, .7) : j.trebuche(c, 1) } for (const c of j.cotes) { const o = j.cotes[1 - c.i], d = Math.abs(j.P(c.corps[2])[2] - j.P(o.corps[2])[2]); c.cmd.allure = j.t > .5 ? +g('allure', '1') : 0; c.cmd.couche = d < 42 && c.dernier < 0; c.cmd.vise = g('vise', '-.06,.08').split(',').map(Number) as [number, number]; c.cmd.regard = [c.i ? .1 : .1, 0] } }
const main = (c: (typeof j.cotes)[0]) => priseRenes(j, c), pd = (c: (typeof j.cotes)[0]): [V3, V3] => [j.P(c.corps[IO.piedD]), j.P(c.corps[IO.piedG])]
const dessine = (dt: number) => { for (const v of V) { v.m.maj(j, v.k, dt, main(v.k), pd(v.k)); v.c.maj(j, v.k, dt) } const s = g('suit', 'A'), o = num('oeil', [3.2, 1.7, -2.2]), ci = num('cible', [0, 1.35, 0]), b = g('os', '') ? (() => { const v = V[s === 'A' ? 0 : 1], p = v.m.p[v.m.noms.indexOf(g('os', ''))]; return [p[0], 0, p[2]] as V3 })() : s === 'milieu' ? [0, 0, 0] as V3 : (() => { const c = j.cotes[s === 'A' ? 0 : 1], p = j.P(c.tronc); return [c.voie, 0, p[2]] as V3 })(), f = s === 'B' ? -1 : 1
  if (g('pov', '0') === '1') { const c = V[0], e = c.c.oeil(j, c.k); c.c.casque.visible = c.c.col.visible = false; cam.position.set(...e.p); cam.quaternion.set(e.q[1], e.q[2], e.q[3], e.q[0]); im.casque.value = +g('casque', '1'); im.genre.value = FENTE[LA.casque][1]; im.fente.value = +g('fente', String(FENTE[LA.casque][0])) } else { cam.position.set(b[0] + o[0] * f, o[1], b[2] + o[2] * f); cam.lookAt(b[0] + ci[0] * f, ci[1], b[2] + ci[2] * f) }
  cam.updateMatrixWorld(); if (W.soleil) { W.soleil.position.set(b[0] + 5, 8, b[2] + 4); W.soleil.target.position.set(b[0], 0, b[2]) } arene?.maj(dt, j.t, cam, new Vector3(b[0], 1, b[2])); im.rend() }
const but = +g('t', '0.4'); for (let i = 0; j.t < but - +g('elan', '.3'); i++) { pilote(); j.avance(1 / 60); if (j.t > but - 1.3) for (const v of V) { v.m.maj(j, v.k, 1 / 60, main(v.k), pd(v.k)); v.c.maj(j, v.k, 1 / 60) } }
let n = 0; const ms: number[] = []; let av = performance.now(); const libre = g('libre', '0') === '1', fige = +g('fige', '24')
r.setAnimationLoop(() => { const m = performance.now(); ms.push(m - av); av = m; if (libre || j.t < but) { pilote(); j.avance(1 / 60) } dessine(libre || j.t < but ? 1 / 60 : 1 / 600); if (g('stop', '0') === '1' && j.t >= but) { r.setAnimationLoop(null); W.pret = true; return } n++; if (g('stop', '0') === '0' && n > fige + 18) { W.pret = true; W.ms = ms.slice(-30).reduce((a, b) => a + b, 0) / 30 } })
Object.assign(W, { j, V, cam, scene, r, im, arene, gpu: async (n = 40) => { const q = (r.backend as any).device?.queue; r.setAnimationLoop(null); await q?.onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < n; i++) { (r as any).updateFrame?.(1 / 60); dessine(1 / 600) } await q?.onSubmittedWorkDone(); return +((performance.now() - a) / n).toFixed(2) } })
