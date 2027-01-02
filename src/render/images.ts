// Chargement des images : décodées hors du fil principal, elles ne figent plus la page au premier affichage.
import { Texture } from 'three/webgpu'
import { prends } from '../fichiers'
/** Même usage que TextureLoader, avec un décodage en arrière-plan. */
export class Images {
  async loadAsync(url: string): Promise<Texture> {
    const t = new Texture((await createImageBitmap(await (await prends(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })) as never); t.needsUpdate = true; return t
  }
}
