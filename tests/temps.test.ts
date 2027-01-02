// Changer de temps entre deux duels : l'éclairage neuf est versé à la même place (une texture neuve ferait refaire tous les programmes), rien ne garde la lumière du temps d'avant, et l'adversaire n'entre qu'une fois ses programmes prêts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTexture, FloatType, PerspectiveCamera, RGBAFormat, Scene, Texture, WebGPURenderer } from 'three/webgpu'
import { pass } from 'three/tsl'

const lus: string[] = [], lentes = new Map<string, Promise<void>>(); let sansCompteur = false
vi.mock('three/addons/loaders/EXRLoader.js', () => ({ EXRLoader: class { setDataType() { } async loadAsync(u: string) { return this.createDataTexture(await (await fetch(u)).arrayBuffer()) } createDataTexture(b: ArrayBuffer) { const n = new TextDecoder().decode(b), x = new DataTexture(new Float32Array(32), 4, 2, RGBAFormat, FloatType); x.name = n; (x.image as any).temps = n; if (sansCompteur) Object.defineProperty(x, 'pmremVersion', { get: () => undefined, set() { } }); return x } } }))
vi.mock('../src/render/arene/ciel', () => ({ litCiel: async () => new Texture() }))
vi.stubGlobal('location', { search: '' })
// chaque éclairage arrive par le réseau, quel que soit le chargeur : son contenu est son nom
vi.stubGlobal('fetch', async (u: string) => { const n = u.replace(/^.*env-|\.exr$/g, ''); await lentes.get(n); lus.push(n); return new Response(n) })
const { Atmosphere } = await import('../src/render/arene/atmosphere'), { Reflets } = await import('../src/render/acier-reflets'), { Partie } = await import('../src/jeu/partie'), { sait } = await import('../src/render/image')
const ENV = { aube: .8, plomb: .7, pluie: .6, neige: .9, nuit: .9 } as const, TOURS = ['aube', 'neige', 'nuit', 'neige', 'pluie', 'plomb', 'nuit', 'aube', 'aube'] as const

describe('éclairage du temps qu’il fait', () => {
  it('reste la même texture, avec la bonne image, dans tous les ordres', async () => {
    const s = new Scene(), a = new Atmosphere(s, {} as any); let texture: any = null, v = -1, p = -1
    for (const n of TOURS) {
      expect(await a.applique(n, ENV[n], Promise.resolve())).toBe(true); const e = s.environment as any; texture ??= e
      expect(e).toBe(texture); expect(e.image.temps).toBe(n); expect(s.environmentIntensity).toBe(ENV[n])
      // neige et nuit éclairent aussi fort : sans ces deux compteurs, three garderait les reflets de l'une pour l'autre
      if (v >= 0) { expect(e.version).toBeGreaterThan(v); expect(e.pmremVersion).toBeGreaterThan(p) } v = e.version; p = e.pmremVersion
    }
  })
  it('une demande dépassée ne verse rien', async () => {
    const s = new Scene(), a = new Atmosphere(s, {} as any); await a.applique('aube', .8, Promise.resolve()); let ouvre = () => { }; lentes.set('nuit', new Promise(r => ouvre = r))
    const lente = a.applique('nuit', .9, Promise.resolve()); expect(await a.applique('pluie', .6, Promise.resolve())).toBe(true); const v = (s.environment as any).version; ouvre(); lentes.clear()
    expect(await lente).toBe(false); expect((s.environment as any).image.temps).toBe('pluie'); expect((s.environment as any).version).toBe(v); expect(s.environmentIntensity).toBe(.6)
  })
})

describe('reflets de l’acier', () => {
  it('se refont à chaque temps, jamais pendant une préparation', async () => {
    const s = new Scene(), a = new Atmosphere(s, {} as any), vus: string[] = [], r: any = { _precompilationState: null, getPMREMGenerator: () => ({ fromEquirectangular: (e: any) => { vus.push(e.image.temps); return { texture: new Texture() } } }) }, n = new Reflets() as any; let frameId = 0; const dessine = () => n.updateBefore({ renderer: r, scene: s, frameId: ++frameId })
    for (const t of TOURS) { await a.applique(t, ENV[t], Promise.resolve()); const n = vus.length; r._precompilationState = {}; dessine(); expect(vus.length).toBe(n); r._precompilationState = null; dessine(); dessine() }
    expect(vus).toEqual([...TOURS])
  })
})

describe('si three change ses pièces internes, le jeu fait comme avant', () => {
  const moteur = (x: object = {}) => ({ _precompilationState: null, compileAsync(_s: unknown, _c: unknown, _t = null, _p = null) { }, lighting: { getNode(_s: unknown) { } }, ...x }), passe = (x: object = {}) => ({ _setupRenderTarget(_r: unknown) { }, getMRT() { }, ...x })
  it('three les a toujours ; sinon revoir `sait` et ce qui s’en sert', () => { expect(sait(new WebGPURenderer({ canvas: {} as HTMLCanvasElement }), pass(new Scene(), new PerspectiveCamera()))).toBe(true) })
  it('une seule manque ou change de forme : rien ne se prépare', async () => {
    expect(sait(moteur(), passe())).toBe(true); for (const x of [{ _precompilationState: undefined }, { compileAsync: undefined }, { compileAsync(_s: unknown) { } }, { lighting: undefined }, { lighting: {} }]) expect(sait(moteur(x), passe())).toBe(false)
    for (const x of [{ _setupRenderTarget: undefined }, { _setupRenderTarget() { } }, { getMRT: undefined }]) expect(sait(moteur(), passe(x))).toBe(false)
    const fait: string[] = [], p = Object.assign(Object.create(Partie.prototype), { vr: { actif: false }, im: { sait: false }, arene: { avant: null, essaie() { fait.push('préparé') } }, habille: async (l: any) => l, temps: async (a: string) => { await p.arene.avant; fait.push(a) }, pose: (_: unknown, c: any) => { fait.push(c.nom) } }); await p.recoit('nuit', { nom: 'Roi' }); expect(fait).toEqual(['nuit', 'Roi'])
  })
  it('sans le compteur de l’éclairage, une texture neuve à chaque temps, et l’acier la suit', async () => {
    sansCompteur = true; try {
      const s = new Scene(), a = new Atmosphere(s, {} as any), vues = new Set<unknown>(), photos: string[] = [], rendues: string[] = [], r: any = { _precompilationState: null, getPMREMGenerator: () => ({ fromEquirectangular: (e: any) => { photos.push(e.image.temps); return { texture: new Texture() } } }) }, n = new Reflets() as any; let frameId = 0
      for (const t of TOURS) { await a.applique(t, ENV[t], Promise.resolve()); const e = s.environment as any; expect(vues.has(e)).toBe(false); vues.add(e); expect(e.image.temps).toBe(t); e.addEventListener('dispose', () => rendues.push(t)); n.updateBefore({ renderer: r, scene: s, frameId: ++frameId }) }
      expect(photos).toEqual([...TOURS]); expect(rendues).toEqual(TOURS.slice(0, -1))
    } finally { sansCompteur = false }
  })
})

describe('l’adversaire suivant et son temps', () => {
  afterEach(() => { vi.useRealTimers() })
  /** la partie sans écran : seul l'ordre des choses compte */
  const scene = (prepare: (suivi: () => void) => Promise<unknown>) => { const fait: string[] = [], arene = { avant: null }; return { fait, p: Object.assign(Object.create(Partie.prototype), { arene, habille: async (l: any) => { fait.push('habillé'); return l }, apprete: async (a: string, _: unknown, suivi: () => void) => { fait.push('préparé pour ' + a); await prepare(suivi); fait.push('programmes prêts') }, temps: async (a: string) => { await arene.avant; fait.push(a) }, pose: (_: null, c: any) => { fait.push(c.nom) } }) } }
  it('n’entrent qu’une fois leurs programmes prêts, ensemble', async () => { const { p, fait } = scene(async () => { }); await p.recoit('nuit', { nom: 'Roi' }); expect(fait).toEqual(['habillé', 'préparé pour nuit', 'programmes prêts', 'nuit', 'Roi']); await p.recoit('aube', null); expect(fait.slice(5)).toEqual(['préparé pour aube', 'programmes prêts', 'aube']) })
  it('entrent quand même si la préparation échoue', async () => { const { p, fait } = scene(async () => { throw new Error('carte graphique') }); await p.recoit('nuit', { nom: 'Roi' }); expect(fait.slice(-2)).toEqual(['nuit', 'Roi']); expect(p.avenir).toBe(null) })
  it('entrent quand même si un programme ne vient jamais', async () => { vi.useFakeTimers(); const { p, fait } = scene(() => new Promise(() => { })), q = p.recoit('nuit', { nom: 'Roi' }); await vi.advanceTimersByTimeAsync(19000); expect(fait).not.toContain('nuit'); await vi.advanceTimersByTimeAsync(2000); await q; expect(fait.slice(-2)).toEqual(['nuit', 'Roi']) })
  it('attendent une machine lente tant que des programmes arrivent', async () => { vi.useFakeTimers(); const dort = (ms: number) => new Promise(z => setTimeout(z, ms)), { p, fait } = scene(async suivi => { for (let i = 0; i < 4; i++) { await dort(15000); suivi() } }), q = p.recoit('nuit', { nom: 'Roi' }); await vi.advanceTimersByTimeAsync(59000); expect(fait).not.toContain('nuit'); await vi.advanceTimersByTimeAsync(1600); await q; expect(fait).toEqual(['habillé', 'préparé pour nuit', 'programmes prêts', 'nuit', 'Roi']) })
})
