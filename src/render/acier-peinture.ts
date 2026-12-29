// Peinture à la détrempe sur apprêt : petits éclats nets groupés là où ça frotte et là où ça tape, craquelures, coups de brosse, fines rayures.
import { T } from './matieres'
import { TFin, TPeinture } from './acier-textures'
const { texture, vec2, float, smoothstep } = T
/** `q` en mètres, `tuile` taille de la matière, `d` densité d'éclats (0,1 presque intact ; 0,45 très écaillé), `sens` rayures dans la direction des coups.
 *  nu = bois ou toile à découvert, appret = liseré blanc de l'apprêt, g = pente du bord d'écaille selon q */
export function ecaille(q: any, d: any, tuile = .30, sens: any = q) {
  const t = TPeinture(), P = texture(t, q.div(tuile)).toVar(), pas = tuile / 1024 * 1.3, bord = .022, h = (o: any) => smoothstep(d.sub(bord), d.add(bord), texture(t, q.add(o).div(tuile)).x), h0 = smoothstep(d.sub(bord), d.add(bord), P.x).toVar()
  const ep = float(.62), g = vec2(h(vec2(pas, 0)).sub(h0), h(vec2(0, pas)).sub(h0)).mul(ep).toVar(), r = texture(TFin(), sens.mul(vec2(1 / .11, 1 / .30))).w.toVar()
  return { nu: h0.oneMinus().toVar(), appret: smoothstep(d.add(.075), d.add(.03), P.x).mul(h0).toVar(), g, craq: P.y, brosse: P.z, tache: P.w, raye: r }
}
/** normale de l'œil après une pente exprimée dans le repère de l'objet */
export const penche = (n: any, g: any) => T.normalize(T.transformNormalToView(n.sub(g.sub(n.mul(T.dot(n, g))))))
