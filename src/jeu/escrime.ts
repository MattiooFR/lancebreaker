// L'adversaire à pied : il tient sa distance, tourne, feinte, entre d'un pas pour deux ou trois coups liés, puis rompt et souffle ; il se couvre, et esquive un cheval lancé.
import { bruit, type Cote, type Joute } from '../sim/joute'
import { coupe, enGarde, type Taille, type Zone } from '../sim/duel'
import { COUPS } from '../sim/coups'
import { LICE, PASSAGE } from '../sim/modele'
import { clamp, tirage, type V3 } from '../sim/math'
import type { Caractere } from './ia'
const HAUTEUR: Record<Zone, number> = { tete: .10, cou: .02, tronc: -.18, brasD: -.22, brasG: -.22, jambeD: -.57, jambeG: -.57 }
/** le coup qui suit naturellement : la lame repart d'où elle a fini */
const SUITE: Record<Taille, Taille[]> = { droite: ['gauche', 'gauche', 'haut'], gauche: ['droite', 'droite', 'haut', 'estoc'], haut: ['bas', 'gauche', 'droite'], bas: ['haut', 'gauche'], estoc: ['droite', 'haut'] }, TAILLES: Taille[] = ['droite', 'gauche', 'haut', 'bas', 'estoc']
export class Escrimeur {
  private r: () => number; private prochain = 0; private fin = 0; private coup: Taille = 'droite'; private zone: Zone = 'tronc'; private cote = 1; private tCote = 0; private vu = 0; private garde = 0; private leurre = 0; /** a-t-il lu ce coup-là, cette ouverture-là ? tiré au sort une fois par coup, selon son adresse */ private lit = true; private flaire = true; private etaitOuvert = false; private bondi = -9; /** coups encore à donner dans cet assaut, feinte prévue, moment où il rompt, geste adverse tel qu'il l'a lu */ private suite = 0; private feinte: Taille | '' = ''; private lance = false; private rompt = 0; private lu: Taille = 'droite'; private vuType: Taille = 'droite'; private tType = 0; private touche0 = 0
  constructor(readonly c: Caractere, graine: number) { this.r = tirage(graine * 53 + 11) }
  maj(j: Joute, c: Cote, a: Cote) {
    const k = c.cmd.pied, D = c.duel, X = a.duel, t = j.t, r = this.r, p = j.P(c.corps[0]), monte = a.etat === 'selle', q = monte ? j.P(a.tronc) : j.P(a.tige[2]), n = this.c, vif = lerpe(.55, 1, n.adresse); k.fil = lerpe(.56, 1.06, n.adresse); k.bond = k.heurt = false; k.garde = false; k.marche = [0, 0]; k.cote = 0
    if (!enGarde(c)) { k.arme = false; k.coup = ''; this.fin = 0; this.prochain = t + .5; return }
    let but: V3 = [q[0], q[1], q[2]], dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz); const va = (x: number, z: number, f = 1) => { const ex = x - p[0], ez = z - p[2], m = Math.hypot(ex, ez), s = Math.sin(k.cap), o = Math.cos(k.cap); if (m > .08) { const g = f * Math.min(1, m / .3); k.marche = [clamp((-ex * s - ez * o) / m * g, -1, 1), clamp((ex * o - ez * s) / m * g, -1, 1)] } }
    k.cap = Math.atan2(-dx, -dz)
    if (monte) { // un cheval arrive : sortir de sa ligne au dernier moment, et tailler le cavalier au passage
      const d = a.boucle >= 0 ? 99 : j.devant(a, c), v = Math.max(.5, a.vit), tt = (d - .9) / v; k.but = j.P(a.corps[2]); k.garde = d > 0 && d < 14 && D.ecuPv > 0 && tt > .55; k.haut = .7; const s = Math.sign(p[0]) || 1; if (d > 0 && d < 40) { if (tt < .72 && tt > .1 && t - this.bondi > 2 && r() < .16 * vif) { this.bondi = t; k.marche = [0, Math.sign(-s * Math.cos(k.cap))]; k.bond = true } /* vers la barrière, sous la lance */ else if (tt > 1.4 && Math.abs(Math.abs(p[0]) - 2) > .4) va(s * 2, p[2], .7) }
      k.coup = 'droite'; k.arme = d > 0 && tt < 1.5 && tt > .15; if (tt < .75 && d > -.3 && t - this.bondi > .28) { const ec = Math.abs(p[0] - q[0]); if (ec > 1.12) k.marche = [0, Math.sign((q[0] - p[0]) * Math.cos(k.cap))]; else if (ec < .95) k.marche = [-.6, 0] } if (k.arme) k.garde = false; if (d < -1 || d > 30) { k.arme = false; if (d < -1 && Math.abs(p[0]) > 1.4) va(s * 1.1, clamp(p[2], -20, 20), .6) } return }
    // la barrière est entre nous : passer par la brèche, ou par le bout de la lice s'il est plus près
    const bout = LICE + 1, o = [0, bout, -bout].reduce((m, x) => Math.abs(p[2] - x) + Math.abs(q[2] - x) < Math.abs(p[2] - m) + Math.abs(q[2] - m) ? x : m); if (o && Math.sign(p[0]) !== Math.sign(q[0]) && Math.min(Math.abs(p[2]), Math.abs(q[2])) < LICE + .5) { const s = Math.sign(p[0]) || 1, dehors = p[2] * Math.sign(o) > LICE + .62; but = dehors ? [Math.abs(q[2]) > LICE + .5 ? q[0] : -s * 1.2, 0, o] : [s * .95, 0, o + Math.sign(o) * .3]; if (l > 2.6) k.cap = Math.atan2(-(but[0] - p[0]), -(but[2] - p[2])); va(but[0], but[2], .95); k.garde = l < 3; k.haut = .2; return }
    if (!o && Math.sign(p[0]) !== Math.sign(q[0]) && Math.max(Math.abs(p[2]), Math.abs(q[2])) > PASSAGE - .5) { const s = Math.sign(p[0]) || 1, dedans = Math.abs(p[2]) < PASSAGE - .55; but = dedans ? [Math.abs(q[2]) < PASSAGE ? q[0] : -s * 1.2, 0, clamp(q[2], -1.5, 1.5)] : [s * .95, 0, Math.sign(p[2]) * 1.3]; if (l > 2.6) k.cap = Math.atan2(-(but[0] - p[0]), -(but[2] - p[2])); va(but[0], but[2], .95); k.garde = l < 3; k.haut = .2; return }
    const b: V3 = j.P(a.corps[2]); k.but = [b[0], b[1] + HAUTEUR[this.zone] + (1 - n.adresse) * .30 * bruit(t * 1.3, c.graine), b[2]]; const offert = X.ouvert > 0 || X.phase === 'retour' || !enGarde(a); if (offert && !this.etaitOuvert) this.flaire = r() < lerpe(.05, 1, n.adresse); this.etaitOuvert = offert; const ouvert = offert && this.flaire, menace = X.phase === 'arme' || X.phase === 'frappe'
    if (t > this.tCote) { this.tCote = t + 1 + 2 * r(); this.cote = r() < .5 ? -1 : 1 } // il tourne autour
    // se couvrir : il voit partir le coup avec le retard de ses nerfs
    if (X.type !== this.vuType) { this.vuType = X.type; this.tType = t } if (t - this.tType > lerpe(.30, .10, n.adresse)) this.lu = X.type
    if (menace && l < 2.7) { if (!this.vu) this.lit = r() < lerpe(.12, 1, n.adresse); this.vu += 1 / 60 } else this.vu = 0; if (this.lit && this.vu > lerpe(.36, .12, n.adresse) && D.phase !== 'arme' && D.phase !== 'frappe') this.garde = t + .30
    if (t < this.garde) { const g = this.lu; k.garde = true; k.haut = (g === 'haut' ? 1 : g === 'bas' ? -.9 : .35) + (1 - n.adresse) * bruit(t * 2, c.graine + 3) * .8; k.cote = g === 'droite' ? -.6 : g === 'gauche' ? .6 : 0; if (X.phase === 'frappe' && l < 2.1 && D.vigueur > .35 && r() < .03 * n.nerfs) k.bond = true }
    // touché : il rompt, sauf s'il est du genre à répondre
    if (D.fl && D.fl.t < .05 && t - this.touche0 > .5) { this.touche0 = t; if (r() > n.fougue * .6) { this.rompt = t + .5 + .4 * r(); this.fin = 0; this.suite = 0 } }
    const fatigue = D.vigueur < .28, assaut = this.fin > t || D.phase === 'arme', C = COUPS[this.coup], but0 = fatigue ? 2.9 : this.rompt > t ? 2.6 : assaut ? C.portee + .22 : 2.18 + .16 * bruit(t * .55, c.graine + 5)
    k.marche = [clamp((l - but0) * 2.2, -1, 1), assaut || this.rompt > t ? this.cote * .15 : this.cote * (l < 3.2 ? .30 + .22 * bruit(t * .4, c.graine + 8) : 0)]; if (l > 4) k.marche = [1, 0]
    if (l < 1.55 && !fatigue && D.tHeurt > 2.5 && D.phase === 'garde' && r() < .03 * (1 + n.fougue)) k.heurt = true
    // attaquer
    if (assaut) {
      if (D.phase === 'frappe') { // le coup est parti : lier le suivant, ou rompre
        k.arme = false; k.coup = this.coup; if (this.lance) return; this.lance = true
        if (this.suite > 0 && D.vigueur > .34) { this.suite--; const S = SUITE[D.type]; this.coup = S[Math.floor(r() * S.length)]; this.fin = t + 1.4; this.leurre = .185 + (1 - n.adresse) * .22 * r(); this.feinte = '' }
        else { this.fin = 0; this.prochain = t + lerpe(1.9, .65, n.fougue) * lerpe(2.1, .8, n.adresse) * (.6 + .8 * r()) * (D.vigueur < .45 ? 1.6 : 1); if (r() < .75) this.rompt = t + .45 + .5 * r() } return }
      if (this.lance && D.ouvert > 0) { k.arme = false; k.coup = ''; this.fin = Math.min(this.fin, t + .8); if (D.ouvert > .4) this.fin = 0; return } // la lame a été arrêtée
      if (D.phase === 'arme') { this.lance = false; if (this.feinte && D.t > .17 && D.t < .32) { this.coup = this.feinte; this.feinte = ''; this.leurre = .19 } }
      k.coup = this.coup; k.arme = !(D.phase === 'arme' && (D.t > this.leurre && l < C.portee + .60 || D.t > 1.2)); return }
    k.arme = false; k.coup = ''; if (t > this.prochain && l < 2.7 && !fatigue && D.ouvert <= 0 && D.phase === 'garde' && (t > this.garde || ouvert)) { this.choisit(a, ouvert); this.fin = t + 1.8; this.rompt = 0; this.lance = false; const x = r(); this.suite = x < .30 + .45 * n.adresse * n.fougue ? x < .22 * n.adresse ? 2 : 1 : 0; this.feinte = !ouvert && r() < .42 * n.adresse ? TAILLES.filter(q => q !== this.coup)[Math.floor(r() * 4)] : ''; if (this.feinte) { const v = this.feinte; this.feinte = this.coup; this.coup = v } /* un maladroit arme longtemps : on le voit venir */ this.leurre = (ouvert ? .19 : .24 + .34 * r() * (r() < .3 ? 1.5 : 1)) + (1 - n.adresse) * .36 }
  }
  /** la zone la plus entamée attire les coups, la tête et la gorge plus que tout */
  private choisit(a: Cote, ouvert: boolean) {
    const X = a.duel, r = this.r, note = (z: Zone) => (z === 'tete' || z === 'cou' ? 1.25 : z === 'tronc' ? .8 : z.startsWith('bras') ? .7 : .6) + (1 - X.plaque[z]) * 1.6 + r() * 1.5; let m = -1; for (const z of ['tete', 'cou', 'tronc', 'brasD', 'brasG', 'jambeD', 'jambeG'] as Zone[]) { if (z !== 'tete' && z !== 'cou' && z !== 'tronc' && coupe(a, z)) continue; const v = note(z); if (v > m) { m = v; this.zone = z } }
    const z = this.zone; this.coup = z === 'cou' ? r() < .6 ? 'droite' : 'gauche' : z === 'tete' ? r() < .5 ? 'haut' : r() < .5 ? 'droite' : 'gauche' : z === 'tronc' ? r() < .45 ? 'estoc' : r() < .5 ? 'droite' : 'gauche' : z.startsWith('jambe') ? 'bas' : z === 'brasD' ? 'gauche' : 'droite'; if (X.phase === 'garde' && a.cmd.pied.garde && !ouvert && r() < this.c.adresse + .1) this.coup = a.cmd.pied.haut > .3 ? 'bas' : 'haut'
  }
}
const lerpe = (a: number, b: number, t: number) => a + (b - a) * t
