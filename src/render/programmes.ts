// Les programmes de la carte graphique. three les demande un par un, au premier dessin de chaque matière : la carte les fabrique à la file et l'image attend derrière.
// À la toute première visite, rien n'est en réserve dans le système : 170 programmes, 41 s avant une image sans gel (31/12/2026). Demandés ensemble, ils se fabriquent en parallèle : 7 s.
import type { WebGPURenderer } from 'three/webgpu'
/** au-delà, si plus rien n'avance, on n'attend plus : ce qui manque apparaîtra dès qu'il sera prêt */
const PATIENCE = 20000
export class Programmes {
  private L: Promise<void>[] = []; private prets = 0; /** dernière avancée */ private t = 0
  constructor(private r: WebGPURenderer) { }
  /**
   * Dessine à blanc : chaque programme nouveau est demandé sans attendre, et ce qui n'a pas encore le sien n'est pas dessiné. Rien à lister : une matière ajoutée plus tard est prise avec les autres.
   * Tout le reste est vrai (images envoyées, tissus lancés) : ce qui ne se dessine qu'une fois doit être redemandé ensuite. Les reflets du ciel, eux, sont fabriqués tout de suite.
   */
  blanc(dessin: () => void) {
    const B = (this.r as any).backend, fait = B.createRenderPipeline
    B.createRenderPipeline = (o: any, p: Promise<void>[] | null) => {
      if (p || /^PMREM/.test(o.material.name)) return fait.call(B, o, p)
      const q: Promise<void>[] = []; fait.call(B, o, q); for (const x of q) this.L.push(x.then(() => { this.prets++ }))
    }
    try { dessin(); this.t = performance.now() } finally {
      /* ce qui ne se dessine qu'une fois par image (la scène, pour three) sera bien redessiné au prochain dessin */ (this.r as any)._nodes.nodeFrame.update(0)
      delete B.createRenderPipeline
    }
  }
  /** rend la main quand tout ce qui a été demandé est prêt ; `dit` reçoit la part faite, de 0 à 1 */
  async attend(dit: (k: number) => void = () => { }) {
    while (this.prets < this.L.length) { const vu = this.prets; dit(vu / this.L.length); await Promise.race([new Promise(z => setTimeout(z, 100)), Promise.all(this.L)]); if (this.prets > vu) this.t = performance.now(); else if (performance.now() - this.t > PATIENCE) break }
    this.L = []; this.prets = 0
  }
}
