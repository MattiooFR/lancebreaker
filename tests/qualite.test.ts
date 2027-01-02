// Changer de qualité rend toutes les images intermédiaires de l'ancienne chaîne : une seule oubliée, et la mémoire graphique monte à chaque changement.
import { PerspectiveCamera, RenderTarget, Scene } from 'three/webgpu'
import { pass } from 'three/tsl'
import { expect, test, vi } from 'vitest'
import { Image } from '../src/render/image'
const nees: RenderTarget[] = [], P = RenderTarget.prototype as any, avant = P._setTextureOptions; P._setTextureOptions = function (...a: unknown[]) { nees.push(this); return avant.apply(this, a) }
const scene = new Scene(), cam = new PerspectiveCamera(), rien = vi.fn(), r = { getRenderTarget: () => null, setRenderTarget: rien, render: rien } as any, arene = { compose: (x: any, _d: unknown, _c: unknown, etape: (n: any) => any) => { etape(pass(new Scene(), cam)); return x } } as any
test.each([['ultra', false], ['ultra', true], ['cinema', false], ['cinema', true], ['haute', false], ['haute', true], ['fluide', false]] as const)('%s, profondeur de champ %s : rien ne reste', (q, champ) => {
  new Image(r, scene, cam, q) /* la tôle du casque, dessinée une fois, sert à toutes */; nees.length = 0; const im = new Image(r, scene, cam, q, champ, arene), toutes = [...nees], rendues = new Set<RenderTarget>(); for (const c of toutes) c.addEventListener('dispose', () => rendues.add(c))
  expect(toutes.length).toBeGreaterThan(10); im.libere(); expect(toutes.filter(c => !rendues.has(c)).map(c => c.texture?.name)).toEqual([])
})
test.each(['ultra', 'cinema', 'haute'] as const)('%s, deux vues sur le même dessin de la scène : la première rendue ne prend rien à l’autre, la dernière rend tout', q => {
  new Image(r, scene, cam, q)
  for (const ordre of [[0, 1], [1, 0]]) {
    nees.length = 0; const casque = new Image(r, scene, cam, q, false, arene), siennes = nees.length, V = [casque, new Image(r, scene, cam, q, true, arene, casque)], toutes = [...nees], rendues = new Set<RenderTarget>(), scene_ = (casque as any).passe.renderTarget as RenderTarget; for (const c of toutes) c.addEventListener('dispose', () => rendues.add(c))
    expect((V[1] as any).passe).toBe((casque as any).passe); expect(toutes.slice(siennes)).not.toContain(scene_)
    V[ordre[0]].libere(); V[ordre[0]].libere() /* deux fois : sans effet */; expect(rendues.size).toBeGreaterThan(5); expect(rendues.has(scene_)).toBe(false); for (const c of ordre[0] ? toutes.slice(0, siennes) : toutes.slice(siennes)) expect(rendues.has(c)).toBe(false)
    V[ordre[1]].libere(); expect(toutes.filter(c => !rendues.has(c)).map(c => c.texture?.name)).toEqual([])
  }
})
test.each(['ultra', 'cinema', 'haute'] as const)('%s, la vue du casque rangée avant la première charge : tout sauf le dessin partagé, puis le changement de qualité rend le reste', q => {
  new Image(r, scene, cam, q); nees.length = 0; const casque = new Image(r, scene, cam, q, false, arene), siennes = [...nees], atelier = new Image(r, scene, cam, q, true, arene, casque), toutes = [...nees], rendues = new Set<RenderTarget>(), scene_ = (casque as any).passe.renderTarget as RenderTarget; for (const c of toutes) c.addEventListener('dispose', () => rendues.add(c))
  casque.range(); expect(toutes.filter(c => rendues.has(c))).toEqual(siennes.filter(c => c !== scene_)); atelier.libere(); expect(rendues.has(scene_)).toBe(false); casque.libere(); expect(toutes.filter(c => !rendues.has(c)).map(c => c.texture?.name)).toEqual([])
})
test('la qualité change pendant qu’un adversaire se prépare : le dessin de la scène attend la fin de la préparation, le reste part tout de suite', async () => {
  new Image(r, scene, cam, 'cinema'); nees.length = 0; const casque = new Image(r, scene, cam, 'cinema', false, arene), atelier = new Image(r, scene, cam, 'cinema', true, arene, casque), toutes = [...nees], rendues = new Set<RenderTarget>(), scene_ = (casque as any).passe.renderTarget as RenderTarget; for (const c of toutes) c.addEventListener('dispose', () => rendues.add(c))
  let fini = () => { }; const avenir = new Promise<void>(z => { fini = z }); casque.libere(avenir); atelier.libere(avenir); expect(toutes.filter(c => !rendues.has(c))).toEqual([scene_]); fini(); await avenir; expect(rendues.has(scene_)).toBe(true)
})
