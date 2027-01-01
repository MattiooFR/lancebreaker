import { afterEach, expect, test, vi } from 'vitest'
import { Mesh, PointLight, Scene, type WebGPURenderer } from 'three/webgpu'
import { Programmes, toutMontre } from '../src/render/programmes'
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
  vi.useFakeTimers(); const c = carte(), P = new Programmes(c.r), parts: number[] = []; let fini = false; P.blanc(() => { for (const n of 'abcd') c.dessine(n) }); void P.attend(k => parts.push(k)).then(() => { fini = true })
  for (const f of c.finis) { expect(fini).toBe(false); f(); await vi.advanceTimersByTimeAsync(110) } expect(fini).toBe(true); expect(parts).toEqual([0, .25, .5, .75])
})
test('un programme qui ne vient jamais ne bloque pas le jeu', async () => { vi.useFakeTimers(); const c = carte(), P = new Programmes(c.r); let fini = false; P.blanc(() => { c.dessine('a'); c.dessine('b') }); c.finis[0](); void P.attend().then(() => { fini = true }); await vi.advanceTimersByTimeAsync(19000); expect(fini).toBe(false); await vi.advanceTimersByTimeAsync(2000); expect(fini).toBe(true) })
test('à blanc, tout ce que porte la scène est montré puis rangé comme avant ; une lampe éteinte le reste', () => {
  const c = carte(), P = new Programmes(c.r), scene = new Scene(), lame = new Mesh(), lampe = new PointLight(), vu: boolean[][] = []; lame.visible = lampe.visible = false; scene.add(lame, lampe)
  P.blanc(() => { vu.push([lame.visible, lame.frustumCulled, lampe.visible, toutMontre]) }, scene); expect(vu).toEqual([[true, false, false, true]]); expect([lame.visible, lame.frustumCulled, lampe.visible, toutMontre]).toEqual([false, true, false, false])
})
