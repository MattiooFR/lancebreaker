// Banc des aciers et des armes, sans physique : objets posés dans l'arène ou en studio, vus de près. Paramètres :
//   objet=armure|casque|lance|ecu|armes|metaux|cavaliers (les deux, sans monture ; window.gpu() = coût avec eux moins coût sans eux) ; A={...} morceau de Look ; decor=1 arène ; ambiance ; oeil, cible (mètres, objet à l'origine, à 1,6 m du sol) ; fov ; dpr
//   casse=0.9 lance brisée à cette longueur ; flex=x,y flexion ; mouille=0..1 ; boue=0..1 ; tour=degrés
import { Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGPURenderer, Matrix4 } from 'three/webgpu'
import loadMujoco from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'
import { Joute } from '../sim/joute'
import { Pilote } from '../jeu/ia'
import { Cavalier } from '../render/cavalier'
import { brancheEtoffes } from '../render/tissu-moteur'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { creerArene, type NomAmbiance } from '../render/arene'
import { ADVERSAIRE, JOUEUR, type Look, type Metal } from '../render/apparence'
import { acier } from '../render/acier'
import * as ACIER from '../render/acier'
import { EcuVue } from '../render/acier-ecu'
import { tete } from '../render/acier-corps'
import { LanceVue } from '../render/acier-lances'
import { geometrie, pose, Squelette } from '../render/modeles'
import { Image } from '../render/image'
import { NOMS, PAR_NOM as te, TETES } from '../render/acier-os'
import type { V3 } from '../sim/math'
const P = new URLSearchParams(location.search), g = (k: string, d: string) => P.get(k) ?? d, num = (k: string, d: number[]) => (P.get(k) ? P.get(k)!.split(',').map(Number) : d) as V3, lab = document.getElementById('i')!, W = window as any
const err = (e: unknown) => { lab.textContent = 'ERREUR ' + (e instanceof Error ? e.stack : String(e)); W.pret = 'erreur' }; addEventListener('error', e => err(e.error ?? e.message)); addEventListener('unhandledrejection', e => err(e.reason))
const L: Look = { ...(g('qui', 'A') === 'A' ? JOUEUR : ADVERSAIRE), ...JSON.parse(g('A', '{}')) }, objet = g('objet', 'armure'), X = .95, Y = objet === 'armure' ? .75 : 1.6
const r = new WebGPURenderer({ antialias: false }); r.setPixelRatio(+g('dpr', '1')); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; document.body.append(r.domElement); await r.init()
const scene = new Scene(), cam = new PerspectiveCamera(+g('fov', '30'), innerWidth / innerHeight, .03, 3000); let arene: Awaited<ReturnType<typeof creerArene>> | null = null
if (g('decor', '0') === '1') { arene = await creerArene(r, scene, g('ambiance', 'aube') as NomAmbiance, g('qualite', 'cinema') as any); arene.exciter(.5) } else { scene.background = new Color(0x8b9096); const pm = new PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .55; const s = new DirectionalLight(0xfff1dc, 3.2); s.position.set(X + 3, 7, 4); s.target.position.set(X, 1.4, 0); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 20 }); s.shadow.normalBias = .01; scene.add(s, s.target, new HemisphereLight(0xcfe0ff, 0x6b5a45, .5)); const so = new Mesh(new PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new MeshStandardNodeMaterial({ color: 0x8a7d69, roughness: 1 })); so.receiveShadow = true; scene.add(so) }
const G = new Group(); G.name = 'objets'; G.position.set(X, Y, 0); G.rotation.y = +g('tour', '0') * Math.PI / 180; scene.add(G); if ((ACIER as any).mouille) (ACIER as any).mouille.value = +g('mouille', '0')
const casque = async (l: Look) => { const [q, a] = await Promise.all([geometrie(l.casque), acier(l.casque)]); a.regle(l); a.boue.value = +g('boue', '0'); const m = new Mesh(q, a.mat); m.castShadow = m.receiveShadow = true; m.position.y = -1.69; m.add(tete(l.casque)); return m }
if (objet === 'armure') { const [q, a] = await Promise.all([geometrie(L.armure, te), acier(L.armure)]); a.regle(L); a.boue.value = +g('boue', '0'); const s = new Squelette(NOMS, TETES, q.userData.os); s.os.forEach(b => { const t = te[b.name] ?? [0, 0, 0]; pose(b.matrixWorld, [t[0] + X, t[1] + Y, t[2]], [1, 0, 0, 0]) }); const m = s.maille(q, a.mat); scene.add(m); void new Matrix4() }
else if (objet === 'casque') { if (P.get('tous')) for (const [i, k] of (['crapaud', 'heaume', 'bassinet', 'armet'] as const).entries()) { const m = await casque({ ...L, casque: k }); m.position.x = (i % 2 - .5) * .36; m.position.y += i < 2 ? .19 : -.19; G.add(m) } else G.add(await casque(L)) }
else if (objet === 'metaux') { const M: Metal[] = ['poli', 'brosse', 'noirci', 'bleui', 'dore', 'cuivre', 'rouille', 'peint']; for (const [i, k] of M.entries()) { const m = await casque({ ...L, metal: k }); m.position.x = (i % 4 - 1.5) * .42; m.position.y += (i < 4 ? .24 : -.24); G.add(m) } }
else if (objet === 'lance' || objet === 'armes') { const T = objet === 'armes' ? ['courtoisie', 'guerre', 'legere', 'acier', 'masse', 'marteau', 'epee', 'balai', 'baguette'] : [L.lance]; T.forEach((k, i) => { const v = new LanceVue({ ...L, lance: k as any }); if (P.get('casse') && i < 3) v.coupeA(+g('casse', '1')); if (P.get('flex')) { const f = num('flex', [0, 0]); v.flexion.value.set(f[0], f[1], 0, 0) } v.groupe.matrix.makeTranslation((i - (T.length - 1) / 2) * .30, 0, +g('recul', '0')); G.add(v.groupe) }) }
else if (objet === 'ecu') { const T = P.get('tous') ? ['targe', 'ecu', 'rondache', 'pavois'] : [L.ecu]; for (const [i, k] of T.entries()) { const v = await EcuVue.cree({ ...L, ecu: k as any }); v.groupe.matrix.makeTranslation((i - (T.length - 1) / 2) * .62, 0, 0); G.add(v.groupe) } }
const duo: { c: Cavalier; k: Joute['cotes'][0] }[] = []; let joute: Joute | null = null
if (objet === 'cavaliers') { brancheEtoffes(r); const mj = await loadMujoco({ locateFile: () => wasm } as any), LB: Look = { ...ADVERSAIRE, ...JSON.parse(g('B', '{}')) }, eq = (l: Look) => ({ espece: l.espece, taille: l.taille, lance: l.lance, poids: l.poids }); joute = new Joute(mj, [eq(L), eq(LB)], +g('graine', '3'), +g('depart', '3')); const q = await Promise.all([Cavalier.cree(L), Cavalier.cree(LB)]); q.forEach((c, i) => { c.boue = +g('boue', '0'); duo.push({ c, k: joute!.cotes[i] }); scene.add(c.groupe) })
  // t=… : joue la joute jusque-là avec deux pilotes hardis (scripts/chute.ts), pour voir les armures pendant une chute ; suit=0|1|milieu
  if (P.get('t')) { const [a, b] = joute.cotes, k = { adresse: .9, nerfs: .9, cible: [0, 1, 1] as V3, fougue: 1, garde: 0 }, pi = [new Pilote(k, 5), new Pilote(k, 6)], fin = +g('t', '0'); for (let i = 0; joute.t < fin && i < 1200; i++) { pi[0].maj(joute, a, b, i > 20); pi[1].maj(joute, b, a, i > 20); joute.avance(1 / 60); if (joute.t > fin - .6) for (const d of duo) d.c.maj(joute, d.k, 1 / 60) } }
}
const vise = (): V3 => { if (!joute) return [X, Y, 0]; const [a, b] = joute.cotes.map(c => joute!.P(c.corps[0])), p = g('suit', '0') === 'milieu' ? a.map((v, i) => (v + b[i]) / 2) as V3 : g('suit', '0') === '1' ? b : a; return [p[0], Math.max(p[1], .3), p[2]] }
/** ce que pèse chaque pièce des deux cavaliers, en milliers de triangles (o : porte une ombre) */
const bilan = () => { const L: string[] = []; for (const d of duo) d.c.groupe.traverse((o: any) => { if (!o.isMesh) return; const G = o.geometry, n = (G.index?.count ?? G.attributes.position?.count ?? 0) / 3e3; L.push(n.toFixed(1) + (o.castShadow ? 'o' : '') + (o.visible ? '' : ' caché')) }); return L.join(' ') }
const pose1 = () => { const a = performance.now(); for (let i = 0; i < 200; i++) for (const d of duo) d.c.maj(joute!, d.k, 1 / 600); return ((performance.now() - a) / 200).toFixed(2) }
const im = new Image(r, scene, cam, g('qualite', 'cinema') as any, false, arene); if (arene) im.regle(arene); else r.toneMappingExposure = 1
const o = num('oeil', [.8, .2, -1.2]), c = num('cible', [0, 0, 0]), B0 = vise(); cam.position.set(B0[0] + o[0], B0[1] + o[1], B0[2] + o[2]); cam.lookAt(B0[0] + c[0], B0[1] + c[1], B0[2] + c[2]); cam.updateMatrixWorld()
const dessine = (dt: number, vus = true) => { for (const d of duo) { d.c.groupe.visible = vus; if (vus) d.c.maj(joute!, d.k, dt) } arene?.maj(dt, 3, cam, new Vector3(X, 1, 0)); im.rend() }; let n = 0
r.setAnimationLoop(() => { dessine(1 / 600); if (++n > 40) W.pret = true })
Object.assign(W, { scene, cam, r, im, arene, G, duo, dessine, gpu: async (n = 24) => {
  const cpu: number[][] = [[], []], q = (r.backend as any).device?.queue, serie = async (vus: boolean) => { for (let i = 0; i < 4; i++) { r.updateFrame(1 / 60); dessine(1 / 600, vus) } await q?.onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < n; i++) { r.updateFrame(1 / 60); dessine(1 / 600, vus) } cpu[+vus].push((performance.now() - a) / n); await q?.onSubmittedWorkDone(); return (performance.now() - a) / n }, med = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 1], bas = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 2]
  r.setAnimationLoop(null); await q?.onSubmittedWorkDone(); if (!duo.length) return +(await serie(true)).toFixed(2); const A: number[] = [], S: number[] = []; for (let i = 0; i < 16; i++) { A.push(await serie(true)); S.push(await serie(false)) } return `avec ${A.map(x => x.toFixed(1)).join(' ')} | sans ${S.map(x => x.toFixed(1)).join(' ')} | médianes ${med(A).toFixed(2)} - ${med(S).toFixed(2)} = ${(med(A) - med(S)).toFixed(2)} (meilleur quart ${(bas(A) - bas(S)).toFixed(2)}) | dont processeur ${(med(cpu[1]) - med(cpu[0])).toFixed(2)} (meilleur quart ${(bas(cpu[1]) - bas(cpu[0])).toFixed(2)}) (pose des os et des pièces ${pose1()}) | ${bilan()}`
} })
