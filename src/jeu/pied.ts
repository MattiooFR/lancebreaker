// Le joueur à pied : la souris tourne la tête et choisit le sens du coup, le corps suit. Une aide discrète tient l'adversaire en face.
import type { Cote, Joute } from '../sim/joute'
import { enGarde, type Taille } from '../sim/duel'
import { IO } from '../sim/pose'
import { clamp, type V3 } from '../sim/math'
const tour = (a: number) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI)
export class Pied {
  lacet = 0; tang = -.06; private sens: [number, number] = [0, 0]; private cote = 1; private clic = 0; private avant = false; coup: Taille = 'droite'; private pret = false; private bond = false; private heurt = false
  neuf() { this.pret = false; this.sens = [0, 0]; this.clic = 0; this.bond = this.heurt = false }
  /** la souris a bougé (déjà multipliée par la sensibilité) */
  souris(dx: number, dy: number) { this.lacet -= dx * 2.1; this.tang = clamp(this.tang - dy * 1.9, -1.15, .95); this.sens[0] += dx; this.sens[1] -= dy }
  esquive() { this.bond = true } pousse() { this.heurt = true }
  /** sans joueur (essais) : le regard suit l'adversaire */
  suit(j: Joute, c: Cote, a: Cote, dt: number) { const o = j.P(c.corps[IO.tete]), q = j.P(a.corps[2]), dx = q[0] - o[0], dz = q[2] - o[2], k = 1 - Math.exp(-dt * 6); this.lacet += tour(Math.atan2(-dx, -dz) - this.lacet) * k; this.tang += (clamp(Math.atan2(q[1] - .1 - o[1], Math.hypot(dx, dz)), -.6, .4) - this.tang) * k; this.coup = c.cmd.pied.coup || this.coup }
  /** ordres de cet instant ; `aide` : visée guidée */
  ordonne(j: Joute, c: Cote, a: Cote, T: Set<string>, couche: boolean, garde: boolean, dt: number, aide: boolean, manche: [number, number]) {
    const k = c.cmd.pied, D = c.duel, X = a.duel, debout = enGarde(c), o = j.P(c.corps[IO.tete]), q = j.P(a.corps[2]), dx = q[0] - o[0], dz = q[2] - o[2], l = Math.hypot(dx, dz), vers = Math.atan2(-dx, -dz)
    if (debout && !this.pret) { this.pret = true; this.lacet = c.sens ? Math.atan2(-c.sens[0], -c.sens[2]) : vers; const e = tour(vers - this.lacet); if (Math.abs(e) < 1.9) this.lacet += e * .6; this.tang = -.05 } if (!debout) this.pret = false
    // l'aide ramène doucement le regard sur un adversaire proche
    if (debout && aide && !X.mort) { const e = tour(vers - this.lacet), p = a.etat === 'selle' ? .16 : l < 3.6 ? 1 : .25; if (Math.abs(e) < .9 && l < 16) this.lacet += e * (1 - Math.exp(-dt * 3.2 * p)) }
    const f = Math.exp(-dt / .11); this.sens[0] *= f; this.sens[1] *= f; const [sx, sy] = this.sens, fort = Math.hypot(sx, sy) > .016
    if (couche && !this.avant) { this.clic = .20; this.cote = -this.cote; this.coup = this.cote > 0 ? 'droite' : 'gauche' } this.avant = couche; if ((couche || this.clic > 0) && fort && (D.phase !== 'arme' || D.t < .30)) this.coup = Math.abs(sx) > Math.abs(sy) * 1.1 ? sx > 0 ? 'droite' : 'gauche' : sy > 0 ? 'haut' : 'estoc'
    this.clic = Math.max(0, this.clic - dt); const bas = this.tang < -.42 && a.etat !== 'selle' && (this.coup === 'droite' || this.coup === 'gauche'); k.coup = bas ? 'bas' : this.coup; k.arme = debout && (couche || this.clic > 0); k.cap = this.lacet
    const av = (T.has('KeyW') || T.has('ArrowUp') ? 1 : 0) - (T.has('KeyS') || T.has('ArrowDown') ? 1 : 0), co = (T.has('KeyD') || T.has('ArrowRight') ? 1 : 0) - (T.has('KeyA') || T.has('ArrowLeft') ? 1 : 0), m = [manche[0] || co, manche[1] || av], n = Math.max(1, Math.hypot(m[0], m[1])); k.marche = [m[1] / n, m[0] / n]
    k.garde = garde && !k.arme; const menace: string = X.phase === 'arme' || X.phase === 'frappe' ? X.type : '', h = menace === 'haut' ? .9 : menace === 'bas' ? -.8 : .25, s = menace === 'droite' ? -.5 : menace === 'gauche' ? .5 : 0; k.haut = clamp((this.tang + .08) * 2.4 + (aide ? h : 0), -1, 1); k.cote = aide ? s : 0
    k.bond = this.bond; k.heurt = this.heurt; this.bond = this.heurt = false
    // la lame va là où l'on regarde, sur le corps d'en face
    const y = clamp(o[1] + Math.tan(this.tang) * Math.max(.4, l), .46, a.etat === 'selle' ? q[1] + .5 : j.P(a.corps[IO.tete])[1] + .10), e = tour(vers - this.lacet), but: V3 = [q[0], y, q[2]]; k.but = Math.abs(e) < 1.1 && l < 5 ? but : [o[0] - Math.sin(this.lacet) * 1.5, y, o[2] - Math.cos(this.lacet) * 1.5]
  }
}
