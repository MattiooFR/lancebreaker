// Ce que raconte un combat, vu du joueur, compté une seule fois à la fin dans la liste des faits de la joute (voir src/stats.ts). Rien ici n'agit sur le jeu.
import { JOUEUR, type Look } from '../render/apparence'
import type { Evt, Zone } from '../sim/joute'
import type { TypeLance } from '../sim/modele'
import { stat } from '../stats'
import { N } from '../ui/atelier'
import { TOURNOI, type Adversaire } from './adversaires'
import type { Bilan, Partie } from './partie'
import { coupFranc } from './regles'

const NIVEAUX = ['Très facile', 'Facile', 'Moyen', 'Difficile', 'Très difficile', 'Redoutable'], IMAGE = { ultra: 'Ultra', cinema: 'Cinéma', haute: 'Haute', fluide: 'Fluide' }, TEMPS = { aube: 'Aube', plomb: 'Ciel de plomb', pluie: 'Pluie', neige: 'Neige', nuit: 'Nuit' }
const ZONES: Record<Zone, string> = { casque: 'Casque', corps: 'Corps', ecu: 'Écu', bras: 'Bras', jambe: 'Jambe', monture: 'Monture', lice: 'Barrière' }
/** le choix de l'atelier, en français quelle que soit la langue du joueur */
const choix = (k: keyof typeof N, l: Look) => N[k].find(x => x[0] === l[k])?.[1].replace(/§.*/, '')
/** l'ami d'en face n'est jamais nommé */
const rival = (a: Adversaire) => { const i = TOURNOI.indexOf(a); return i < 0 ? 'Un ami' : `${a.look.nom} (${NIVEAUX[i]})` }
const ips = (p: Partie) => Math.round(1000 / p.ms), pour = (x: number) => Math.round(Math.max(0, x) * 100)
/** la famille de carte graphique, telle que le navigateur la donne : « apple metal-3 », « nvidia lovelace » */
const carte = (p: Partie) => { const i = (p.r as unknown as { backend?: { device?: { adapterInfo?: { vendor?: string; architecture?: string } } } })?.backend?.device?.adapterInfo; return i?.vendor ? `${i.vendor} ${i.architecture ?? ''}`.trim().slice(0, 40) : undefined }
const base = (p: Partie, a: Adversaire) => ({ mode: p.ligne ? 'En ligne' : 'Tournoi', adversaire: rival(a), monture: choix('espece', p.camps[0].look), arme: choix('lance', p.camps[0].look) })

/** une statistique ratée ne gêne jamais la partie */
const sans = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { try { f(...a) } catch (e) { console.warn('statistique', e) } }

const essais = new Map<string, number>(); let tenue = '', clics = 0, lances = 0, signal = 0
/** clic gauche pendant le combat : à cheval, il couche la lance */ export const clic = (p: Partie) => { clics++; if (!p.aPied) lances++ }
/** une manette branchée ne suffit pas : beaucoup jouent quand même à la souris */ const manette = () => !clics && !!navigator.getGamepads?.().some(x => x?.connected)

export interface Passe { numero: number; resultat: string; touche: boolean; zone?: string; recu: string; vitesse?: number; chute: string }
const homme = (e: Evt) => e.zone !== 'monture' && e.zone !== 'lice', valeur = (e: Evt, a: TypeLance) => e.zone === 'lice' ? 1 : e.zone === 'monture' ? 2 : e.type === 'brise' ? 5 : coupFranc(a, e) ? 4 : 3
const RESULTATS = ['Manqué', 'Barrière touchée', 'Monture touchée', 'Touché sans briser', 'Coup franc', 'Lance brisée']
/** les passes où les deux étaient en selle : ce qu'a fait chaque lance, et qui est tombé */
export function passes(E: Evt[], armes: [TypeLance, TypeLance]): Passe[] {
  const n = [0, 0], coups: Evt[][][] = [[], []], chutes = [-1, -1]; let arret = Infinity
  for (const e of E) {
    if (e.t > arret) break
    if (e.type === 'droit') n[e.qui]++; else if (e.type === 'touche' || e.type === 'brise' || e.type === 'glisse') (coups[e.qui][n[e.qui]] ??= []).push(e)
    else if (e.type === 'descend') break; else if (e.type === 'desarconne') { chutes[e.qui] = n[e.qui]; arret = Math.min(arret, e.t + 1) /* les deux lances portent presque ensemble */ }
  }
  const L: Passe[] = []; for (let k = 0; k <= Math.max(...n); k++) {
    if (k >= Math.min(...n) && !coups[0][k] && !coups[1][k] && !chutes.includes(k)) continue
    const [a, b] = [0, 1].map(q => (coups[q][k] ?? []).reduce<Evt | undefined>((m, e) => m && valeur(m, armes[q]) >= valeur(e, armes[q]) ? m : e, undefined)), moi = chutes[0] === k, lui = chutes[1] === k
    L.push({ numero: k + 1, resultat: RESULTATS[a ? valeur(a, armes[0]) : 0], touche: !!a && homme(a), zone: a?.zone && ZONES[a.zone], recu: b?.zone ? ZONES[b.zone] : 'Manqué', vitesse: a?.vitesse && Math.round(a.vitesse * 3.6), chute: moi && lui ? 'Les deux' : moi ? 'Joueur' : lui ? 'Adversaire' : 'Personne' })
  } return L
}
const disPasses = (p: Partie, a: Adversaire) => { const c = p.camps; for (const x of passes(p.j.evts, [c[0].look.lance, c[1].look.lance]).slice(0, 8)) stat('passe', { ...base(p, a), ...x }) }
/** l'ordinateur suit-il ? relevé à la fin de chaque combat ; sous 20 images par seconde, le jeu ne mesure plus */
const disImage = (p: Partie) => stat('image', { qualite: IMAGE[p.qualite], definition: pour(p.echelle), ips: ips(p), peine: p.def.bout, choisie: !!p.reg.choisie, carte: carte(p) })

/** le jeu est prêt, l'atelier s'affiche */
export const pret = sans((p: Partie, battus: number, invite: boolean) => stat('pret', { attente: Math.round(performance.now() / 100) / 10, qualite: IMAGE[p.qualite], carte: carte(p), battus, invite }))
/** le signal est donné */
export const debut = sans((p: Partie, a: Adversaire, battus: number) => {
  const l = p.camps[0].look, r = p.reg, B = base(p, a), n = (essais.get(B.adversaire) ?? 0) + 1, L = p.ligne; essais.set(B.adversaire, n); clics = lances = 0; signal = p.j.t
  stat('debut', { ...B, essai: n, battus, temps: TEMPS[p.arene.ambiance], qualite: IMAGE[p.qualite], visee: r.realiste ? 'Réaliste, sans repère' : 'Guidée', sang: r.sang, ralenti: r.ralenti, volume: pour(r.volume), sensibilite: r.sensibilite, hote: L?.hote })
  const T = JSON.stringify({ ...l, nom: '' }); if (T === tenue) return; tenue = T
  stat('tenue', { perso: T !== JSON.stringify({ ...JOUEUR, nom: '' }), monture: B.monture, robe: choix('motif', l), housse: choix('capar', l), licorne: l.corne, gabarit: pour(l.taille), armure: choix('armure', l), metal: choix('metal', l), cotte: l.surcot, carrure: pour(l.poids), casque: choix('casque', l), cimier: choix('cimier', l), arme: B.arme, ecu: choix('ecu', l), partition: choix('partition', l), figure: choix('meuble', l) })
})
/** un des deux est mort */
export const fin = sans((p: Partie, a: Adversaire, b: Bilan, direct?: boolean) => {
  const E = p.j.evts, [A, B] = p.j.cotes, B0 = base(p, a), gagne = !b.mort[0], mort = gagne ? B : A, c = b.cause, n = (type: Evt['type'], q: number, f: (e: Evt) => boolean = () => true) => E.filter(e => e.type === type && e.qui === q && f(e)).length
  const t = E.findIndex(e => e.type === 'desarconne' || e.type === 'descend'), T = E[t], deux = T?.type === 'desarconne' && E.some(e => e.type === 'desarconne' && e.qui !== T.qui && e.t - T.t < 1), selle = [A, B].map(x => x.etat === 'selle'), vie = (x: typeof A) => pour(Math.min(x.duel.vie, x.duel.sang)), mm = manette()
  stat('fin', {
    ...B0, gagne, duree: Math.round((b.duree ?? p.j.t) - signal), passes: b.passes, essai: essais.get(B0.adversaire), cause: c === 'tete' && mort.duel.coupe & 1 ? 'Décapité' : c === 'sang' ? 'Vidé de son sang' : c === 'tete' || c === 'cou' ? 'Frappé à la tête' : c === 'lance' ? 'Percé par la lance' : c === 'monture' ? 'Renversé au galop' : 'Mort sous les coups',
    a_terre: !T ? 'Personne' : deux ? 'Les deux désarçonnés' : `${T.qui ? 'Adversaire' : 'Joueur'} ${T.type === 'descend' ? 'descendu' : 'désarçonné'}`, a_cheval: selle[0] ? 'Joueur' : selle[1] ? 'Adversaire' : 'Personne', couchees: mm ? undefined : lances, manette: mm, direct: p.ligne ? direct : undefined, aller: p.ligne?.hote ? Math.round(p.ligne.aller) : undefined,
  })
  const v = E.filter(e => e.type === 'touche' && e.qui === 0 && homme(e)).map(e => (e.vitesse ?? 0) * 3.6), pare = E.filter(e => e.type === 'pare' && e.cible === 0)
  stat('combat', {
    adversaire: B0.adversaire, gagne, lances_portees: v.length, lances_recues: n('touche', 1, homme), lances_brisees: n('brise', 0), vitesse_max: v.length ? Math.round(Math.max(...v)) : undefined, coups_epee: n('siffle', 0), epee_portes: n('taille', 0) + n('tranche', 0), epee_recus: n('taille', 1) + n('tranche', 1),
    parades: pare.length, parades_justes: pare.filter(e => e.fort).length, ecu_brise: A.duel.ecuPv <= 0, tranches: n('tranche', 0), perdus: n('tranche', 1), vie: gagne ? vie(A) : undefined, vie_adverse: gagne ? undefined : vie(B),
  }); disPasses(p, a); disImage(p)
})
/** le joueur retourne à l'atelier avant la fin */
export const abandon = sans((p: Partie, a: Adversaire) => {
  if (p.phase !== 'attente' && p.phase !== 'course') return; const [A, B] = p.j.cotes, la = p.phase === 'course'
  stat('abandon', { ...base(p, a), moment: !la ? 'Avant le signal' : A.etat === 'selle' ? 'À cheval' : 'À pied', duree: la ? Math.round(p.j.t - signal) : 0, passes: Math.max(A.passes, B.passes) }); if (la) { disPasses(p, a); disImage(p) }
})
/** la qualité d'image vient de changer, toute seule ou par le joueur */
export const qualite = sans((p: Partie, avant: Partie['qualite'], seule: boolean) => { if (p.qualite !== avant) stat('qualite', { raison: seule ? 'Baisse automatique' : 'Choix du joueur', avant: IMAGE[avant], apres: IMAGE[p.qualite], ips: ips(p), carte: carte(p) }) })
