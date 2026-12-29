/** Ce que le combat à outrance ajoute à la lice : contreforts de part et d'autre du passage, râteliers de lances au bout de la barrière. */
import type { Charpente } from './charpente'
import { PASSAGE } from '../../sim/modele'
import { RATELIER } from '../../sim/piste'
export function passage(c: Charpente): void {
  for (const s of [-1, 1]) {
    // la barrière finit sur un poteau d'origine : il suffit de l'épauler
    const z = s * (PASSAGE - .06); for (const q of [-1, 1]) c.piece([q * .62, -.12, z + s * .10], [q * .09, 1.05, z + s * .04], .10, .10, { aoBas: .5, teinte: .8, usure: 1 })
    // râtelier : deux chevalets, une traverse crantée, des lances debout
    const Z = s * (RATELIER + .34); for (const x of [-.95, .95]) { c.piece([x, -.35, Z], [x, 1.62, Z], .12, .12, { aoBas: .45, teinte: .8, usure: 1 }); c.piece([x, -.1, Z + s * .75], [x, 1.25, Z + s * .03], .085, .085, { aoBas: .45, teinte: .85, usure: 1 }) }
    for (const y of [.42, 1.46]) c.piece([-1.1, y, Z - s * .02], [1.1, y, Z - s * .02], .10, .085, { teinte: .95, usure: 1.1 })
    for (const x of [-.62, -.22, .22, .62]) c.piece([x, .02, Z - s * .16], [x + (x > 0 ? .02 : -.02), 3.35, Z - s * .02], .052, .052, { teinte: 1.15, usure: .4 })
  }
}
