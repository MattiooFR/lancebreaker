// Les programmes de la carte graphique. three les demande un par un, au premier dessin de chaque matière : la carte les fabrique à la file et l'image attend derrière.
// À la toute première visite, rien n'est en réserve dans le système : 170 programmes, 41 s avant une image sans gel (31/12/2026). Demandés ensemble, ils se fabriquent en parallèle : 7 s.
import type { LOD, Object3D, WebGPURenderer } from 'three/webgpu'
/** au-delà, si plus rien n'avance, on n'attend plus : ce qui manque apparaîtra dès qu'il sera prêt */
const PATIENCE = 20000
/** un dessin à blanc est en cours, avec tout le décor montré */
export let toutMontre = false
export class Programmes {
  private L: Promise<void>[] = []; private prets = 0; /** dernière avancée */ private t = 0
  constructor(private r: WebGPURenderer) { }
  /** tout repose sur trois pièces internes de three : si l'une manque ou a changé, le jeu démarre sans dessin à blanc, comme avant (tests/programmes.test.ts échoue quand three change de version) */
  static possible(r: WebGPURenderer) { const x = r as any, f = (g: unknown, n: number) => typeof g === 'function' && g.length === n; return f(x.backend?.createRenderPipeline, 2) && f(x._pipelines?.isReady, 1) && f(x._nodes?.nodeFrame?.update, 1) }
  /**
   * Dessine à blanc : chaque programme nouveau est demandé sans attendre, et ce qui n'a pas encore le sien n'est pas dessiné. Rien à lister : une matière ajoutée plus tard est prise avec les autres.
   * `scene` : tout ce qu'elle porte est montré le temps du dessin, même caché ou hors champ, pour que rien ne se fabrique en plein jeu (épée, éclats, sang…).
   * Tout le reste est vrai (images envoyées, tissus lancés) : ce qui ne se dessine qu'une fois doit être redemandé ensuite. Les reflets du ciel, eux, sont fabriqués tout de suite.
   */
  blanc(dessin: () => void, scene?: Object3D) {
    const B = (this.r as any).backend, fait = B.createRenderPipeline, avant: [LOD, boolean, boolean, boolean][] = []
    /* une lampe éteinte le reste : allumée, elle changerait tous les programmes */ scene?.traverse(x => { const o = x as LOD; if ((x as any).isLight) return; avant.push([o, o.visible, o.frustumCulled, o.autoUpdate]); o.visible = true; o.frustumCulled = o.autoUpdate = false }); toutMontre = !!scene
    B.createRenderPipeline = (o: any, p: Promise<void>[] | null) => {
      if (p || /^PMREM/.test(o.material.name)) return fait.call(B, o, p)
      const q: Promise<void>[] = []; try { fait.call(B, o, q) } catch { return fait.call(B, o, p) /* refusé ensemble : à la file */ } for (const x of q) this.L.push(x.then(() => { this.prets++ }))
    }
    try { dessin(); this.t = performance.now() } finally {
      /* ce qui ne se dessine qu'une fois par image (la scène, pour three) sera bien redessiné au prochain dessin */ (this.r as any)._nodes.nodeFrame.update(0)
      delete B.createRenderPipeline; toutMontre = false; for (const [o, v, c, u] of avant) { o.visible = v; o.frustumCulled = c; o.autoUpdate = u }
    }
  }
  /** rend la main quand tout ce qui a été demandé est prêt ; `dit` reçoit la part faite, de 0 à 1 */
  async attend(dit: (k: number) => void = () => { }) {
    while (this.prets < this.L.length) { const vu = this.prets; dit(vu / this.L.length); await Promise.race([new Promise(z => setTimeout(z, 100)), Promise.all(this.L)]); if (this.prets > vu) this.t = performance.now(); else if (performance.now() - this.t > PATIENCE) break }
    this.L = []; this.prets = 0
  }
}
