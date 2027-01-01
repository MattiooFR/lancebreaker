// Changer de qualité rend toutes les images intermédiaires de l'ancienne chaîne : une seule oubliée, et la mémoire graphique monte à chaque changement.
import { PerspectiveCamera, RenderTarget, Scene } from 'three/webgpu'
import { pass } from 'three/tsl'
import { expect, test, vi } from 'vitest'
import { Image } from '../src/render/image'
const nees: RenderTarget[] = [], P = RenderTarget.prototype as any, avant = P._setTextureOptions; P._setTextureOptions = function (...a: unknown[]) { nees.push(this); return avant.apply(this, a) }
const scene = new Scene(), cam = new PerspectiveCamera(), rien = vi.fn(), r = { getRenderTarget: () => null, setRenderTarget: rien, render: rien } as any, arene = { compose: (x: any, _d: unknown, _c: unknown, etape: (n: any) => any) => { etape(pass(new Scene(), cam)); return x } } as any
test.each([['cinema', false], ['cinema', true], ['haute', false], ['haute', true], ['fluide', false]] as const)('%s, profondeur de champ %s : rien ne reste', (q, champ) => {
  new Image(r, scene, cam, q) /* la tôle du casque, dessinée une fois, sert à toutes */; nees.length = 0; const im = new Image(r, scene, cam, q, champ, arene), toutes = [...nees], rendues = new Set<RenderTarget>(); for (const c of toutes) c.addEventListener('dispose', () => rendues.add(c))
  expect(toutes.length).toBeGreaterThan(10); im.libere(); expect(toutes.filter(c => !rendues.has(c)).map(c => c.texture?.name)).toEqual([])
})
