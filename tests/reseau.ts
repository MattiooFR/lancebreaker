// Outils des essais en ligne : deux ordinateurs reliés par une ligne imparfaite, chacun avec sa joute et son joueur automatique.
import { expect } from 'vitest'
import loadMujoco, { type MainModule } from '@mujoco/mujoco'
import { Pilote } from '../src/jeu/ia'
import { Ligne } from '../src/net/ligne'
import { Joute } from '../src/sim/joute'
import type { V3 } from '../src/sim/math'
import { tirage } from '../src/sim/math'
const mj: MainModule = await loadMujoco()
const EQ = [{ espece: 'cheval' as const, taille: 1, lance: 'courtoisie' as const, poids: 1 }, { espece: 'taureau' as const, taille: 1.1, lance: 'masse' as const, poids: 1.2 }]
const paire = (graine: number, distance: number) => [new Joute(mj, [EQ[0], EQ[1]], graine, distance, true), new Joute(mj, [EQ[1], EQ[0]], graine, distance, true)] as const
const robot = (g: number, adresse = .75) => new Pilote({ adresse, nerfs: .7, cible: [.3, .4, .3], fougue: .8, garde: .3 }, g)
export const demi = (v: V3): V3 => [-v[0], v[1], -v[2]], loin = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** `trajet` : aller simple en ms, fixe ou selon la seconde du combat ; `debit` : ce que l'hôte peut envoyer, en octets par seconde ; `retient` : on passe par le salon, trente messages par seconde et dans l'ordre, et une perte retient toute la file tant de ms */
export interface Reseau { trajet: number | ((s: number) => number); gigue: number; perte: number; debit?: number; retient?: number }
/** deux ordinateurs reliés par une ligne lente et à pertes ; chacun ne connaît que sa joute */
export function duel(graine: number, distance: number, reseau: Reseau, max: number, coupe?: (s: number) => boolean, aPied = false) {
  const [H, I] = paire(graine, distance), R = tirage(graine + 50), T = reseau.trajet, trajet = typeof T === 'number' ? () => T : T; let n = 0, libre = 0; if (aPied) { H.avance(1 / 60); for (const c of H.cotes) H.desarconne(c) } const fil: { quand: number; vers: Ligne; a: Uint8Array }[] = []
  const poste = (vers: () => Ligne) => { let dernier = 0, passe = -1e9; return (a: Uint8Array) => {
    const perdu = R() < reseau.perte; if (perdu && !reseau.retient || coupe?.(n / 1000)) return;
    if (reseau.retient) { if (n - passe <= 25) return; passe = n; dernier = Math.max(dernier, n + trajet(n / 1000) + R() * reseau.gigue + (perdu ? reseau.retient : 0)); /* en tête : le fil se vide par la fin, le plus ancien d'abord */ fil.unshift({ quand: dernier, vers: vers(), a: a.slice() }); return }
    let part = n; const d = vers() === li && reseau.debit
    /* connexion étroite : les messages font la queue ; au-delà de 30 000 octets en attente, le jeu n'envoie plus (Peer.send) */ if (d) { if ((libre - n) * d / 1000 > 30000) return; part = libre = Math.max(libre, n) + (a.length + 93) / d * 1000 }
    fil.push({ quand: part + trajet(n / 1000) + R() * reseau.gigue, vers: vers(), a: a.slice() })
  } }
  const lh: Ligne = new Ligne(true, 1, { sang: true, ralenti: true }, poste(() => li), () => n), li: Ligne = new Ligne(false, 1, { sang: true, ralenti: true }, poste(() => lh), () => n + 5e5)
  const a = robot(graine), b = robot(graine + 77), dt = 1000 / 60; let ti = 7, saut = 0, av = I.P(I.cotes[1].corps[0]), attente = 0, fige = 0, arret = 0, fixe = 0, recule = 0; const heures: [number, number][] = [], /** chaque image vue par l'invité : quand (en s), et de combien elle retarde (en ms) */ vu: { s: number; age: number }[] = []
  while (n < max * 1000) {
    n += dt; for (let i = fil.length; i--;) if (fil[i].quand <= n) { const [m] = fil.splice(i, 1); m.vers.recoit(m.a) }
    a.maj(H, H.cotes[0], H.cotes[1], n > 300); lh.avance(H, dt / 1000, dt / 1000, 1, n > 300); if (lh.attend) attente++; heures.push([H.t, n])
    if (n >= ti) {
      ti += dt; const t0 = I.t; b.maj(I, I.cotes[0], I.cotes[1], li.parti); li.avance(I, 0, dt / 1000, 1, false); const p = I.P(I.cotes[1].corps[0]); if (n > 1500) saut = Math.max(saut, loin(p, av)); av = p
      if (I.t < t0) recule++; if (n > 1500) { fige = I.t > t0 ? 0 : fige + dt; arret = Math.max(arret, fige); if (fige > 50) fixe++; while (heures.length > 1 && heures[1][0] <= I.t) heures.shift(); vu.push({ s: n / 1000, age: n - heures[0][1] }) }
    }
    if (H.cotes.some(c => c.duel.mort && c.duel.tMort > 1.5) && I.cotes.some(c => c.duel.mort && c.duel.tMort > 1)) break
  } return { H, I, lh, li, saut, attente, /** plus long arrêt de l'image chez l'invité, en ms */ arret, /** part du temps où elle est arrêtée depuis plus de trois images */ part: fixe / vu.length, /** images où le combat a reculé */ recule, vu, t: n / 1000 }
}
/** les faits d'un combat, dans l'ordre, vus par l'hôte (0) ou par l'invité (1) */
export const faits = (E: Joute['evts'], q: 0 | 1) => E.filter(e => e.type !== 'pas').map(e => `${q ? 1 - e.qui : e.qui} ${e.type} ${e.morceau ?? ''}`)
/** le même duel vu des deux côtés : un seul mort, les mêmes faits dans le même ordre, sans à-coup */
export function verifie(nom: string, graine: number, reseau: { trajet: number; gigue: number; perte: number }) {
  const { H, I, lh, saut, t } = duel(graine, 7, reseau, 90, undefined, true); const mh = H.cotes.map(c => c.duel.mort), mi = I.cotes.map(c => c.duel.mort); expect(mh.filter(Boolean).length, 'un mort').toBe(1); expect(mi).toEqual([mh[1], mh[0]])
  const heures = (E: Joute['evts']) => E.filter(e => e.type !== 'pas').map(e => e.t), fh = faits(H.evts, 0), fi = faits(I.evts, 1), th = heures(H.evts); expect(fi.length).toBeGreaterThan(8); expect(fi).toEqual(fh.slice(0, fi.length)); heures(I.evts).forEach((x, i) => expect(Math.abs(x - th[i]), 'même heure').toBeLessThan(.002)); expect(fh.length - fi.length).toBeLessThan(6)
  // l'invité s'est vraiment battu avec ses propres ordres, venus par la ligne
  expect(H.cotes[1].duel.coups, 'coups donnés par l’invité').toBeGreaterThan(0); expect(lh.aller).toBeGreaterThan(reseau.trajet * 1.6); expect(lh.aller).toBeLessThan(reseau.trajet * 2 + reseau.gigue * 2 + 25); expect(saut, 'aucun à-coup visible').toBeLessThan(.35); console.log(`${nom} : ${t.toFixed(0)} s, ${fi.length} faits, aller-retour ${lh.aller.toFixed(0)} ms, plus grand pas ${(saut * 100).toFixed(0)} cm`); H.libere(); I.libere()
}
