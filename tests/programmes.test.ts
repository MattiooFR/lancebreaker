import { afterEach, expect, test, vi } from 'vitest'
import { Mesh, NodeFrame, PointLight, REVISION, Scene, WebGPURenderer } from 'three/webgpu'
// @ts-expect-error : pièce interne, sans types
import Pipelines from 'three/src/renderers/common/Pipelines.js'
import { Programmes, toutMontre, unParUn } from '../src/render/programmes'
/** fausse carte graphique : `dessine(nom)` demande un programme comme le fait three ; `finis` les termine */
function carte() {
  const finis: (() => void)[] = [], vus: string[] = [], proto = { createRenderPipeline(o: { material: { name: string } }, p: Promise<void>[] | null) { vus.push(o.material.name + (p ? ' ensemble' : ' à la file')); p?.push(new Promise(z => finis.push(z))) } }
  const backend = Object.create(proto) as typeof proto, r = { backend, _nodes: { nodeFrame: { n: 0, update() { this.n++ } } } }
  return { finis, vus, r: r as unknown as WebGPURenderer, dessine: (name: string) => backend.createRenderPipeline({ material: { name } }, null) }
}
afterEach(() => { vi.useRealTimers() })
test('à blanc, les programmes sont demandés ensemble, sauf les reflets du ciel ; ensuite three reprend la main', () => {
  const c = carte(), P = new Programmes(c.r); P.blanc(() => { c.dessine('acier'); c.dessine('PMREM / GGX') }); c.dessine('sang'); expect(c.vus).toEqual(['acier ensemble', 'PMREM / GGX à la file', 'sang à la file']); expect((c.r as any)._nodes.nodeFrame.n).toBe(1) /* sinon la première vraie image reprendrait le blanc */
})
test('three reprend la main même si le dessin échoue', () => { const c = carte(), P = new Programmes(c.r); expect(() => P.blanc(() => { throw new Error('raté') })).toThrow('raté'); c.dessine('sang'); expect(c.vus).toEqual(['sang à la file']) })
test('on attend tous les programmes, et la part faite avance', async () => {
  vi.useFakeTimers(); const c = carte(), P = new Programmes(c.r), parts: number[] = []; let fini = false; P.suivi = k => parts.push(k); P.blanc(() => { for (const n of 'abcd') c.dessine(n) }); void P.attend().then(() => { fini = true })
  for (const f of c.finis) { expect(fini).toBe(false); f(); await vi.advanceTimersByTimeAsync(1) } expect(fini).toBe(true); expect(parts).toEqual([.25, .5, .75, 1])
})
test('un programme qui ne vient jamais ne bloque pas le jeu', async () => { vi.useFakeTimers(); const c = carte(), P = new Programmes(c.r); let fini = false; P.blanc(() => { c.dessine('a'); c.dessine('b') }); c.finis[0](); void P.attend().then(() => { fini = true }); await vi.advanceTimersByTimeAsync(19000); expect(fini).toBe(false); await vi.advanceTimersByTimeAsync(2000); expect(fini).toBe(true) })
test('trois programmes à la fois pour Firefox, chacun avec sa propre description ; ce qui reste part à la fin', async () => {
  vi.useFakeTimers(); const finis: (() => void)[] = [], vus: string[] = [], proto = { createRenderPipelineAsync(d: { label: string, multisample: { count: number } }) { vus.push(d.label + d.multisample.count); return new Promise<void>(z => finis.push(z)) } }, device = Object.create(proto) as typeof proto, d = { label: '', multisample: { count: 0 } }
  const backend = { device, createRenderPipeline(o: { material: { name: string } }, p: Promise<void>[]) { d.label = o.material.name; d.multisample.count++; p.push(device.createRenderPipelineAsync(d)); d.label = '' } }, P = new Programmes({ backend, _nodes: { nodeFrame: { update() { } } } } as unknown as WebGPURenderer, 3)
  P.blanc(() => { for (const name of 'abcdef') (backend as any).createRenderPipeline({ material: { name } }, null) }); let fini = false; void P.attend().then(() => { fini = true }); expect(vus).toEqual(['a1', 'b2', 'c3'])
  finis[1](); await vi.advanceTimersByTimeAsync(1); expect(vus).toEqual(['a1', 'b2', 'c3', 'd4']); await vi.advanceTimersByTimeAsync(21000); expect(fini).toBe(true); expect(vus).toEqual(['a1', 'b2', 'c3', 'd4', 'e5', 'f6']); expect(Object.keys(device)).toEqual([])
})
test('en pleine partie, Firefox fabrique un programme à la fois et montre une image entre deux ; un refus ou un silence ne retient pas les autres', async () => {
  vi.useFakeTimers(); const finis: [() => void, (e: Error) => void][] = [], vus: string[] = [], images: (() => void)[] = [], prets: string[] = [], d = { label: '', multisample: { count: 1 } }; vi.stubGlobal('requestAnimationFrame', (f: () => void) => images.push(f))
  const device = { createRenderPipelineAsync(d: { label: string }) { vus.push(d.label); return new Promise<void>((ok, non) => finis.push([ok, non])) } }; unParUn({ backend: { device } } as unknown as WebGPURenderer); const passe = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  for (const l of 'abcde') { d.label = l; device.createRenderPipelineAsync(d).then(() => prets.push(l), () => prets.push(l + ' refusé')) } await passe(1); expect(vus).toEqual(['a'])
  finis[0][0](); await passe(50); expect([prets, vus]).toEqual([['a'], ['a']]) /* prêt, mais l'image n'est pas encore passée */; images.shift()!(); await passe(1); expect(vus).toEqual(['a', 'b'])
  finis[1][1](new Error('refusé')); await passe(101) /* onglet caché : aucune image ne vient */; expect([prets, vus]).toEqual([['a', 'b refusé'], ['a', 'b', 'c']])
  await passe(19000); expect(vus).toEqual(['a', 'b', 'c']); await passe(1200); expect(vus).toEqual(['a', 'b', 'c', 'd']); vi.unstubAllGlobals()
})
test('à blanc, tout ce que porte la scène est montré puis rangé comme avant ; une lampe éteinte le reste', () => {
  const c = carte(), P = new Programmes(c.r), scene = new Scene(), lame = new Mesh(), lampe = new PointLight(), vu: boolean[][] = []; lame.visible = lampe.visible = false; scene.add(lame, lampe)
  P.blanc(() => { vu.push([lame.visible, lame.frustumCulled, lampe.visible, toutMontre]) }, scene); expect(vu).toEqual([[true, false, false, true]]); expect([lame.visible, lame.frustumCulled, lampe.visible, toutMontre]).toEqual([false, true, false, false])
})
/** ce que three range dans le moteur une fois la carte graphique ouverte */
const moteur = (x: object = {}) => ({ backend: { createRenderPipeline(_o: unknown, _p: unknown) { } }, _pipelines: { isReady(_o: unknown) { } }, _nodes: { nodeFrame: { update(_d: unknown) { } } }, ...x }) as unknown as WebGPURenderer
test('sans ces pièces de three, ou avec une autre forme, pas de dessin à blanc', () => {
  expect(Programmes.possible(moteur())).toBe(true); for (const x of [{ backend: {} }, { backend: undefined }, { backend: { createRenderPipeline(_o: unknown) { } } }, { _pipelines: {} }, { _nodes: {} }, { _nodes: undefined }]) expect(Programmes.possible(moteur(x))).toBe(false)
})
test('un programme refusé ensemble est demandé à la file', () => { const vus: string[] = [], r = { backend: { createRenderPipeline(_o: unknown, p: unknown) { if (p) throw new Error('autre forme'); vus.push('à la file') } }, _nodes: { nodeFrame: { update() { } } } } as unknown as WebGPURenderer, P = new Programmes(r); P.blanc(() => { (r as any).backend.createRenderPipeline({ material: { name: 'acier' } }, null) }); expect(vus).toEqual(['à la file']) })
test('three a toujours les pièces internes dont le blanc se sert', () => {
  const f = (o: any, n: string) => [typeof o[n], o[n]?.length], b = (new WebGPURenderer({ canvas: {} as HTMLCanvasElement }) as any).backend
  expect(f(b, 'createRenderPipeline')).toEqual(['function', 2]); expect(f(Pipelines.prototype, 'isReady')).toEqual(['function', 1]); expect(f(NodeFrame.prototype, 'update')).toEqual(['function', 1])
  expect(REVISION, 'three a changé de version : lancer scripts/programmes.mjs sur le jeu construit (tout doit être prêt avant le départ), comparer une image, puis mettre ce numéro à jour').toBe('188')
})
