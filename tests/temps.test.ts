// Changer de temps entre deux duels : l'éclairage neuf est versé à la même place (une texture neuve ferait refaire tous les programmes), rien ne garde la lumière du temps d'avant, et l'adversaire n'entre qu'une fois ses programmes prêts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTexture, FloatType, RGBAFormat, Scene, Texture } from 'three/webgpu'

const lus: string[] = [], lentes = new Map<string, Promise<void>>()
vi.mock('three/addons/loaders/EXRLoader.js', () => ({ EXRLoader: class { setDataType() { } async loadAsync(u: string) { const n = u.replace(/^.*env-|\.exr$/g, ''); await lentes.get(n); lus.push(n); const x = new DataTexture(new Float32Array(32), 4, 2, RGBAFormat, FloatType); x.name = n; (x.image as any).temps = n; return x } } }))
vi.mock('../src/render/arene/ciel', () => ({ litCiel: async () => new Texture() }))
vi.stubGlobal('location', { search: '' })
const { Atmosphere } = await import('../src/render/arene/atmosphere'), { Reflets } = await import('../src/render/acier-reflets'), { Partie } = await import('../src/jeu/partie')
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

describe('l’adversaire suivant et son temps', () => {
  afterEach(() => { vi.useRealTimers() })
  /** la partie sans écran : seul l'ordre des choses compte */
  const scene = (prepare: (suivi: () => void) => Promise<unknown>) => { const fait: string[] = [], arene = { avant: null }; return { fait, p: Object.assign(Object.create(Partie.prototype), { arene, habille: async (l: any) => { fait.push('habillé'); return l }, apprete: async (a: string, _: unknown, suivi: () => void) => { fait.push('préparé pour ' + a); await prepare(suivi); fait.push('programmes prêts') }, temps: async (a: string) => { await arene.avant; fait.push(a) }, pose: (_: null, c: any) => { fait.push(c.nom) } }) } }
  it('n’entrent qu’une fois leurs programmes prêts, ensemble', async () => { const { p, fait } = scene(async () => { }); await p.recoit('nuit', { nom: 'Roi' }); expect(fait).toEqual(['habillé', 'préparé pour nuit', 'programmes prêts', 'nuit', 'Roi']); await p.recoit('aube', null); expect(fait.slice(5)).toEqual(['préparé pour aube', 'programmes prêts', 'aube']) })
  it('entrent quand même si la préparation échoue', async () => { const { p, fait } = scene(async () => { throw new Error('carte graphique') }); await p.recoit('nuit', { nom: 'Roi' }); expect(fait.slice(-2)).toEqual(['nuit', 'Roi']); expect(p.avenir).toBe(null) })
  it('entrent quand même si un programme ne vient jamais', async () => { vi.useFakeTimers(); const { p, fait } = scene(() => new Promise(() => { })), q = p.recoit('nuit', { nom: 'Roi' }); await vi.advanceTimersByTimeAsync(19000); expect(fait).not.toContain('nuit'); await vi.advanceTimersByTimeAsync(2000); await q; expect(fait.slice(-2)).toEqual(['nuit', 'Roi']) })
  it('attendent une machine lente tant que des programmes arrivent', async () => { vi.useFakeTimers(); const dort = (ms: number) => new Promise(z => setTimeout(z, ms)), { p, fait } = scene(async suivi => { for (let i = 0; i < 4; i++) { await dort(15000); suivi() } }), q = p.recoit('nuit', { nom: 'Roi' }); await vi.advanceTimersByTimeAsync(59000); expect(fait).not.toContain('nuit'); await vi.advanceTimersByTimeAsync(1600); await q; expect(fait).toEqual(['habillé', 'préparé pour nuit', 'programmes prêts', 'nuit', 'Roi']) })
})
