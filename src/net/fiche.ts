// Ce que chaque joueur dit de lui à l'autre. Tout ce qui arrive par la ligne est vérifié ici : seules les valeurs que l'atelier propose passent.
import { P1, P2 } from '../jeu/adversaires'
import { JOUEUR, type Look } from '../render/apparence'
import type { NomAmbiance } from '../render/arene/etat'
import { clamp } from '../sim/math'
import { N } from '../ui/atelier'
/** un combat que l'hôte vient de lancer ; `sang` et `ralenti` : seulement si les deux joueurs le veulent */
export interface Combat { manche: number; graine: number; temps: NomAmbiance; sang: boolean; ralenti: boolean }
/** `vie` change à chaque chargement de la page ; `pret` : numéro du combat pour lequel il est prêt */
export interface Fiche { vie: string; nom: string; look: Look; sang: boolean; ralenti: boolean; manche: number; pret: number; combat: Combat | null }
export const TEMPS: NomAmbiance[] = ['aube', 'plomb', 'pluie', 'neige', 'nuit'], NOM = 24
const COULEURS = ['robe', 'crins', 'bas', 'tache', 'teinte', 'c1', 'c2', 'c3'] as const, OUI = ['chanfrein', 'corne', 'surcot', 'spirale'] as const, LISTES = Object.keys(N) as (keyof typeof N)[]
/** un nom affichable : sans caractère de commande, court */
export const propreNom = (x: unknown) => typeof x === 'string' ? x.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NOM).trim() : ''
export const nomAuHasard = (r: () => number = Math.random) => `${P1[Math.floor(r() * P1.length)]} ${P2[Math.floor(r() * P2.length)]}`.slice(0, NOM)
/** un personnage que l'atelier aurait pu faire ; ce qui n'en vient pas est remplacé par la tenue de départ */
export function propreLook(x: unknown, nom = JOUEUR.nom): Look {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, l = { ...JOUEUR, nom } as Record<string, unknown>; for (const k of LISTES) if (N[k].some(v => v[0] === o[k])) l[k] = o[k]; for (const k of COULEURS) if (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k] as string)) l[k] = o[k]; for (const k of OUI) if (typeof o[k] === 'boolean') l[k] = o[k]
  for (const [k, a, b] of [['taille', .88, 1.14], ['poids', .85, 1.25]] as const) if (typeof o[k] === 'number' && Number.isFinite(o[k])) l[k] = clamp(o[k] as number, a, b); return l as unknown as Look
}
const entier = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0
function propreCombat(x: unknown): Combat | null { if (!x || typeof x !== 'object') return null; const o = x as Record<string, unknown>, temps = TEMPS.find(t => t === o.temps), manche = entier(o.manche); return temps && manche ? { manche, graine: entier(o.graine), temps, sang: o.sang === true, ralenti: o.ralenti === true } : null }
export function propreFiche(x: unknown): Fiche | null {
  if (!x || typeof x !== 'object') return null; const o = x as Record<string, unknown>; if (typeof o.vie !== 'string' || !o.vie || o.vie.length > 40) return null; const nom = propreNom(o.nom) || 'Un inconnu'
  return { vie: o.vie, nom, look: propreLook(o.look, nom), sang: o.sang === true, ralenti: o.ralenti === true, manche: entier(o.manche), pret: entier(o.pret), combat: propreCombat(o.combat) }
}
