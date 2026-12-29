// Chargement des images : décodées hors du fil principal, elles ne figent plus la page au premier affichage.
import { Texture } from 'three/webgpu'
/** Même usage que TextureLoader, avec un décodage en arrière-plan. */
export class Images {
  async loadAsync(url: string): Promise<Texture> {
    const r = await fetch(url); if (!r.ok) throw new Error(`Image introuvable : ${url} (${r.status})`)
    const t = new Texture((await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })) as never); t.needsUpdate = true; return t
  }
}
