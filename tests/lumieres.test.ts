// Une lumière qui apparaît ou disparaît avec le temps qu'il fait change tous les programmes du décor et des cavaliers : les 90 de la première nuit figeaient Firefox 27 s (01/01/2027). Toutes restent en place, réglées à zéro quand elles sont éteintes.
import { expect, it, vi } from 'vitest'
import { Scene, type Light, type WebGPURenderer } from 'three/webgpu'
/** pièce du décor sans intérêt ici : répond à tout, ne fait rien */
const rien = vi.hoisted(() => { const r: any = new Proxy(function () { }, { get: (_, k) => k === 'then' ? undefined : k === Symbol.iterator ? () => [][Symbol.iterator]() : k === Symbol.toPrimitive ? () => 0 : r, apply: () => r, construct: () => r, set: () => true }); return r })
vi.mock('../src/render/arene/sol', () => ({ Sol: rien })); vi.mock('../src/render/arene/foule', () => ({ Foule: rien })); vi.mock('../src/render/arene/lointain', () => ({ Lointain: rien })); vi.mock('../src/render/arene/charpente', () => ({ Charpente: rien })); vi.mock('../src/render/arene/tissus', () => ({ Tisserand: rien, matiereToile: rien })); vi.mock('../src/render/arene/bannieres', () => ({ bannieres: rien }))
vi.mock('../src/render/arene/enceinte', () => ({ batir: () => ({ torches: [], places: [], bannieres: [], gouttieres: [] }) })); vi.mock('../src/render/arene/vegetation', () => ({ herbe: rien })); vi.mock('../src/render/arene/debris', () => ({ debris: rien })); vi.mock('../src/render/arene/particules', () => ({ Particules: rien })); vi.mock('../src/render/arene/accessoires', () => ({ accessoires: rien })); vi.mock('../src/render/arene/passage', () => ({ passage: rien }))
vi.mock('../src/render/arene/soleil', async o => ({ ...await o<object>(), ombreFine: rien, ombreGrosse: rien })); vi.mock('../src/render/arene/atmosphere', () => ({ Atmosphere: class { async applique(_a: string, _e: number, p: Promise<unknown>) { await p; return true } } }))
vi.mock('../src/render/arene/outils', async o => ({ ...await o<object>(), paquet: async () => rien, mono: async () => rien }))
const ciel = { soleil: [0, 1, 0], couleur: [1, 1, 1], intensite: 1, zenith: [0, 0, 0], horizonSoleil: [0, 0, 0], horizonOppose: [0, 0, 0] }
vi.mock('../src/fichiers', () => ({ prends: async () => ({ json: async () => new Proxy({}, { get: (_, k) => k === 'then' ? undefined : ciel }) }) }))
vi.stubGlobal('location', { search: '' })
const { creerArene } = await import('../src/render/arene'), { AMBIANCES, U } = await import('../src/render/arene/etat')

it('les mêmes lumières par tous les temps, montrés ou seulement préparés ; les torches, elles, ne brûlent que la nuit', async () => {
  const scene = new Scene(), temps = Object.keys(AMBIANCES) as (keyof typeof AMBIANCES)[], arene = await creerArene({} as WebGPURenderer, scene, 'aube', 'cinema'), vues = () => { const L: string[] = []; scene.traverseVisible(o => { if ((o as Light).isLight === true) L.push(o.name) }); return L.join(' ') }, jour = vues()
  expect(jour).toContain('feux'); for (const a of temps) { await arene.essaie(a, () => { expect(vues(), 'préparé : ' + a).toBe(jour) }); await arene.changer(a); expect(vues(), 'montré : ' + a).toBe(jour); expect(U.torches.value > 0, a).toBe(a === 'nuit') }
})
