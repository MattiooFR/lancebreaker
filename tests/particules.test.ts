// Ce qui tombe ou flotte (pluie, neige, poussière, braises) se voit dans toutes les vues. La vue du casque n'en dessinait aucune : un groupe n'a qu'une scène, et la dernière vue construite le prenait aux autres.
import { DataTexture, PerspectiveCamera, Scene } from 'three/webgpu'
import { describe, expect, test, vi } from 'vitest'
import { Image } from '../src/render/image'
import { Particules } from '../src/render/arene/particules'
import type { NomAmbiance, Qualite } from '../src/render/arene/etat'
const rien = vi.fn(), r = { getRenderTarget: () => null, setRenderTarget: rien, render: rien } as any, cam = new PerspectiveCamera(), scene = new Scene()
const VUS: Record<NomAmbiance, string[]> = { aube: ['poussiere'], plomb: ['poussiere'], pluie: ['eclaboussures', 'gouttes', 'pluie', 'rideaux'], neige: ['neige'], nuit: ['braises'] }
/** ce que montre vraiment l'étape des particules d'une vue, et la profondeur de cette vue */
const etape = (v: Image) => (v as any).etapes.find((e: any) => e.name === 'particules'), montre = (v: Image) => etape(v).scene.children.flatMap((g: any) => g.children).filter((m: any) => m.visible).map((m: any) => m.name).sort(), profondeur = (v: Image) => (v as any).passe.getTextureNode('depth')

describe.each(['ultra', 'cinema', 'haute', 'fluide'] as Qualite[])('%s', q => {
  const P = new Particules(q, [{ x: 0, y: 2, z: 0 }] as any, new DataTexture(new Uint8Array(4), 1, 1), [{ x: 1, y: 3, z: 0 }]), sondes: unknown[] = [], arene = { compose: (x: any, d: any, c: any, e: any) => { sondes.push(d); return P.compose(x, d, c, e) } } as any
  // comme Partie.images() : la vue du casque, puis celle de cinéma sur le même dessin de la scène ; une seule vue en « fluide »
  const vues = () => { const casque = new Image(r, scene, cam, q, false, arene); return q === 'fluide' ? [casque] : [casque, new Image(r, scene, cam, q, true, arene, casque)] }
  test('chaque vue montre ce qui tombe, à chaque temps', () => { const V = vues(); for (const [a, noms] of Object.entries(VUS)) { P.regle(a as NomAmbiance); for (const v of V) expect(montre(v)).toEqual(noms) } })
  test('chaque vue cache les gouttes derrière sa propre profondeur', () => { sondes.length = 0; const V = vues(); expect(sondes).toEqual(V.map(profondeur)); expect((P as any).dessin.profondeur).toBe(profondeur(V[0])); expect(new Set(V.map(etape)).size).toBe(1) })
  test('encore là après un changement de qualité ou de temps, et rien ne reste de l’ancienne vue', () => {
    const avant = vues(), ancienne = etape(avant[0]), cible = ancienne.renderTarget, rendue = vi.fn(); cible.addEventListener('dispose', rendue); for (const v of avant) v.libere(); expect(rendue).toHaveBeenCalledTimes(1)
    const V = vues(); P.regle('neige'); for (const v of V) expect(montre(v)).toEqual(['neige']); expect(etape(V[0])).not.toBe(ancienne)
  })
})
