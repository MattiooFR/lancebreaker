// Corps poilu d'une monture : la peau, puis des couches de poil au plus près de la caméra (de moins en moins avec la distance), et les yeux.
import { BufferAttribute, Group, SkinnedMesh, Vector3, type BufferGeometry, type InstancedBufferGeometry } from 'three/webgpu'
import type { Cote } from '../sim/joute'
import type { Look } from './apparence'
import type { Monture } from './monture'
import * as H from './harnais'
import { geometrieCoques, geometriePelage } from './pelage-geo'
import { robe, type Robe } from './pelage-robe'
import { racines } from './pelage-fixes'
import { Yeux } from './pelage-yeux'
import { U } from './arene/etat'
import { cede } from '../cede'
/** nombre de couches selon la distance de la caméra (m) et la qualité ; au-delà de 6 m le duvet fait moins d'un point d'image */
const PALIERS: Record<string, [number, number][]> = { ultra: [[1.5, 20], [2.5, 14], [4, 9], [6, 5], [9, 3]], cinema: [[1.5, 9], [2.5, 6], [4, 4], [6, 2]], haute: [[1.5, 7], [3, 4], [5, 2]], fluide: [[2, 3]], sans: [] }
/** triangles visibles : sans la peau écrasée sous le cuir de la selle */
function visibles(l: Look, g: BufferGeometry, I: ArrayLike<number> = g.index!.array) { const f = H.sousSelle, P = g.attributes.position.array as Float32Array; const n = P.length / 3, c = new Uint8Array(n); for (let i = 0; i < n; i++) if (Math.abs(P[i * 3]) > .10 && f(l, P[i * 3 + 1], P[i * 3 + 2])) c[i] = 1; const o = new Uint32Array(I.length); let k = 0; for (let i = 0; i < I.length; i += 3) if (!(c[I[i]] && c[I[i + 1]] && c[I[i + 2]])) { o[k++] = I[i]; o[k++] = I[i + 1]; o[k++] = I[i + 2] } return new BufferAttribute(o.slice(0, k), 1) }
/** banc d'essai : sueur=0..1 et boue=0..1 dans l'adresse */
const ESSAI = (() => { const q = new URLSearchParams(location.search), n = (k: string) => q.has(k) ? +q.get(k)! : undefined; return { sueur: n('sueur'), boue: n('boue') } })()
export class Pelage {
  groupe = new Group(); robe!: Robe; maille!: SkinnedMesh; coques!: SkinnedMesh; yeux!: Yeux; static qualite: 'ultra' | 'cinema' | 'haute' | 'fluide' | 'sans' = (new URLSearchParams(location.search).get('poil') ?? 'cinema') as 'cinema'
  static async cree(mo: Monture, l: Look, g: BufferGeometry) {
    const p = new Pelage(), r = p.robe = await robe(l.espece, l.espece === 'vache' || l.espece === 'taureau', l.motif); r.regle(l); r.coque.maskNode = H.masqueSelle(l).lessThan(.5); const gp = geometriePelage(g).clone(), ix = visibles(l, g); for (const k in gp.attributes) gp.setAttribute(k, geometriePelage(g).attributes[k]); gp.setIndex(ix); p.maille = mo.sk.maille(gp, r.mat); p.groupe.add(p.maille)
    await cede(); const gc = geometrieCoques(g); gc.setIndex(visibles(l, g, (await racines(l.espece)).duvet)); const c = p.coques = mo.sk.maille(gc, r.coque); c.castShadow = false; c.renderOrder = 1; p.groupe.add(c); const v = new Vector3(), i = mo.noms.indexOf('garrot'), t = mo.noms.indexOf('tete')
    // la distance se mesure au plus proche de l'encolure, de la tête et du dos
    c.onBeforeRender = (_r, _s, cam) => { cam.getWorldPosition(v); let d = 99; for (const k of [i, t, 0]) if (mo.p[k]) d = Math.min(d, Math.hypot(v.x - mo.p[k][0], v.y - mo.p[k][1], v.z - mo.p[k][2])); d -= .35; const n = PALIERS[Pelage.qualite].find(q => d < q[0])?.[1] ?? 0; (gc as InstancedBufferGeometry).instanceCount = n; r.couches.value = Math.max(1, n) }; p.yeux = new Yeux(mo, l, await racines(l.espece)); p.groupe.add(p.yeux.groupe); void SkinnedMesh
    return p
  }
  private effort = .10; private crotte = .06
  /** la bête chauffe et se crotte au fil de la course ; elle ne sèche que lentement */
  maj(mo: Monture, c: Cote, dt: number) {
    const v = Math.min(1, c.vit / 9), mouille = Math.max(0, Math.min(1, U.sol.value.w)); this.effort += ((v > .3 ? .35 + .5 * v : .12) - this.effort) * dt * (v > .3 ? .09 : .02); this.crotte = Math.min(.18 + .55 * mouille, this.crotte + dt * v * (.004 + .035 * mouille))
    this.robe.sueur.value = ESSAI.sueur ?? this.effort; this.robe.boue.value = ESSAI.boue ?? this.crotte; this.yeux.maj(mo, c.vit, dt)
  }
}
