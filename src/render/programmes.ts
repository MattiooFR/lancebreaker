// Les programmes de la carte graphique. three les demande un par un, au premier dessin de chaque matière : la carte les fabrique à la file et l'image attend derrière.
// À la toute première visite, rien n'est en réserve dans le système : 170 programmes, 41 s avant une image sans gel (31/12/2026). Demandés ensemble, ils se fabriquent en parallèle : 7 s.
import type { LOD, Object3D, WebGPURenderer } from 'three/webgpu'
/** au-delà, si plus rien n'avance, on n'attend plus : ce qui manque apparaîtra dès qu'il sera prêt */
const PATIENCE = 20000
/** Firefox fabrique les programmes un par un, là même où il affiche la page : tous demandés d'un coup, la jauge reste figée 23 à 35 s. Trois à la fois, elle avance et le total ne change pas (01/01/2027). */
const ENSEMBLE = /Firefox\//.test(globalThis.navigator?.userAgent ?? '') ? 3 : Infinity
/** le navigateur fabrique les programmes pendant que la page reste fluide : ce qui n'est pas pour tout de suite peut attendre le menu */
export const ENSEMBLE_SANS_GEL = ENSEMBLE === Infinity
/** un dessin à blanc est en cours, avec tout le décor montré */
export let toutMontre = false
/** Le temps de quelques images, un programme qui manque est demandé sans attendre : sa pièce apparaît quand il est prêt, au lieu de figer l'image. Pour ce qui entre hors champ ou dans le noir. */
export function sansGel(r: WebGPURenderer) { const B = (r as any).backend, fait = B.createRenderPipeline; B.createRenderPipeline = (o: any, p: Promise<void>[] | null) => fait.call(B, o, p ?? []); setTimeout(() => { delete B.createRenderPipeline }, 1000) }
export class Programmes {
  private L: Promise<void>[] = []; private prets = 0; /** dernière avancée */ private t = 0
  /** appelé à chaque programme prêt, avec la part faite de ce qui est demandé, de 0 à 1 */ suivi: (k: number) => void = () => { }
  private file: (() => Promise<unknown>)[] = []; private cours = 0
  constructor(private r: WebGPURenderer, private ensemble = ENSEMBLE) {
    const D = (r as any).backend.device as GPUDevice | undefined, fait = D?.createRenderPipelineAsync; if (!D || !fait || ensemble === Infinity) return
    D.createRenderPipelineAsync = x => { const d = { ...x, multisample: { ...x.multisample } } /* three réutilise ces deux objets d'un programme à l'autre */; return new Promise((ok, non) => { this.file.push(() => fait.call(D, d).then(ok, non)); this.lance() }) }
  }
  private lance() { while (this.cours < this.ensemble && this.file.length) { this.cours++; void this.file.shift()!().finally(() => { this.cours--; this.lance() }) } }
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
      const q: Promise<void>[] = []; try { fait.call(B, o, q) } catch { return fait.call(B, o, p) /* refusé ensemble : à la file */ } for (const x of q) this.L.push(x.then(() => { this.prets++; this.t = performance.now(); this.suivi(this.prets / this.L.length) }))
    }
    try { dessin(); this.t = performance.now() } finally {
      /* ce qui ne se dessine qu'une fois par image (la scène, pour three) sera bien redessiné au prochain dessin */ (this.r as any)._nodes.nodeFrame.update(0)
      delete B.createRenderPipeline; toutMontre = false; for (const [o, v, c, u] of avant) { o.visible = v; o.frustumCulled = c; o.autoUpdate = u }
    }
  }
  /** rend la main quand tout ce qui a été demandé est prêt, ou quand plus rien n'avance */
  async attend() {
    const tous = Promise.all(this.L); while (this.prets < this.L.length && performance.now() - this.t < PATIENCE) await Promise.race([tous, new Promise(z => setTimeout(z, 500))])
    /* ce qui patientait encore part d'un coup, et le navigateur reprend la main */ this.ensemble = Infinity; this.lance(); delete (this.r as any).backend.device?.createRenderPipelineAsync; if (ENSEMBLE < Infinity) unParUn(this.r)
  }
}
/** la prochaine image est partie à l'écran ; onglet caché, il n'y en a pas : pas plus d'un dixième de seconde */
const uneImage = () => new Promise<void>(z => { requestAnimationFrame(() => setTimeout(z)); setTimeout(z, 100) })
/** Une fois le jeu lancé, dans Firefox : ce qu'on prépare d'avance (l'adversaire suivant et son temps) se fabrique un programme à la fois, avec une image entre deux. Demandés d'un coup, ils figeaient l'écran jusqu'à 17 s d'affilée (01/01/2027). */
export function unParUn(r: WebGPURenderer) {
  const D = (r as any).backend.device as GPUDevice | undefined, fait = D?.createRenderPipelineAsync; if (!D || !fait) return; let tour: Promise<unknown> = Promise.resolve()
  D.createRenderPipelineAsync = x => {
    const d = { ...x, multisample: { ...x.multisample } } /* three les réutilise */, avant = tour, p = avant.then(() => fait.call(D, d))
    tour = avant.then(() => Promise.race([p.catch(() => { }), new Promise(z => setTimeout(z, PATIENCE)) /* un programme qui ne vient jamais ne retient pas les autres */])).then(uneImage); return p
  }
}
