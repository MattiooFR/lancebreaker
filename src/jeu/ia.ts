// L'adversaire : un tempérament, une adresse, des nerfs.
import { bruit, type Joute, type Cote } from '../sim/joute'
import { clamp, tirage } from '../sim/math'
import { enGarde } from '../sim/duel'
import { LICE } from '../sim/modele'
import { ENTREE } from '../sim/piste'
import { Escrimeur } from './escrime'
export interface Caractere { adresse: number; nerfs: number; cible: [number, number, number]; fougue: number; garde: number } // cible : poids casque / corps / écu
export class Pilote {
  private vise: [number, number] = [0, 0]; private couche = 50; private r: () => number; private leve = 0; private passe = 0; private escrime: Escrimeur
  /** l'autre a mis pied à terre de lui-même : question d'honneur, il vient descendre près de lui. Rend vrai quand c'est le moment d'arrêter sa monture. */
  private honneur(c: Cote, a: Cote, j: Joute) {
    const p = j.P(c.tronc), q = j.P(a.tige[0]), f = j.devant(c, a), l = Math.hypot(q[0] - p[0], q[2] - p[2]), frein = c.vit * c.vit / 8 + .5; if (c.boucle >= 0) return l < 9; if (Math.sign(p[0]) === Math.sign(q[0]) || Math.abs(q[2]) > LICE + 1) return f > 0 ? f < 6.5 + frein : f > -12
    // la barrière est entre eux : s'arrêter devant l'ouverture la plus proche de l'autre, la brèche ou le bout de la lice
    const s = Math.cos(c.cap) > 0 ? -1 : 1, bout = Math.sign(q[2]) * (LICE + 1), o = Math.abs(q[2]) < Math.abs(q[2] - bout) ? 0 : bout, d = (o ? Math.min(o * s, ENTREE - .5) : 0) - p[2] * s; return d > -1 ? d < frein : d > -16
  }
  constructor(readonly c: Caractere, graine: number) { this.r = tirage(graine * 31 + 7); this.escrime = new Escrimeur(c, graine); this.choisit() }
  /** à chaque passe : où viser, quand coucher la lance, lever ou non son écu */
  private choisit() { const c = this.c, r = this.r, [a, b, e] = c.cible, x = r() * (a + b + e); this.vise = x < a ? [.0, .40] : x < a + b ? [-.05, .06] : [.17, .02]; this.couche = 52 - 8 * c.nerfs + (r() - .5) * 14 * (1 - c.nerfs); this.leve = r() < c.garde ? 7 + r() * 5 : 0 }
  maj(j: Joute, c: Cote, a: Cote, parti: boolean) { const k = c.cmd, d = Math.abs(j.P(c.corps[2])[2] - j.P(a.corps[2])[2]), err = (1 - this.c.adresse) * .34 + Math.max(0, .5 - this.c.adresse) * .8, t = j.t; k.allure = parti ? .82 + .24 * this.c.fougue : 0; k.couche = parti && d < this.couche && c.dernier < 0; const s = c.graine; k.vise = [clamp(this.vise[0] + bruit(t * .8, s) * err, -.4, .4), clamp(this.vise[1] + bruit(t * .7, s + 9) * err, -.06, .55)]; k.garde = d < this.leve && c.dernier < 0; k.penche = 0; k.regard = [Math.min(.55, Math.atan2(1.46, Math.max(1, d))), 0]; if (!j.outrance) { if (j.P(c.corps[2])[2] * (c.i ? 1 : -1) > 38) k.allure = .2; return }
    if (c.etat !== 'selle') { this.escrime.maj(j, c, a); return } if (c.passes !== this.passe) { this.passe = c.passes; this.choisit() }
    const f = j.devant(c, a), libre = c.boucle < 0 && c.dernier < 0; k.couche = parti && libre && f > 0 && f < this.couche; k.garde = libre && f > 0 && f < this.leve; k.regard = [f > 0 ? Math.min(.55, Math.atan2(1.46, Math.max(1, f))) : 0, 0]; if (a.duel.mort) { k.allure = .12; k.couche = false } else if (a.descendu) { k.couche = k.garde = false; k.allure = c.boucle < 0 && Math.abs(f) > 30 ? 1.06 : k.allure; if (this.honneur(c, a, j)) k.descend = true } else if (a.etat !== 'selle') { k.vise = [err * bruit(t * .8, s), .02 + err * bruit(t * .7, s + 9)]; if (!enGarde(a) || a.duel.lame !== 'main' && a.duel.lame !== 'perdue') { k.allure = Math.min(k.allure, .34); k.couche = false } } }
}
