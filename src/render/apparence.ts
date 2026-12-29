// Tout ce qui se personnalise, et ses valeurs. Tout est débloqué dès le départ.
import type { Espece } from '../sim/allure'
import type { TypeLance } from '../sim/modele'
export type Armure = 'gothique' | 'milanaise' | 'mailles'
export type Casque = 'crapaud' | 'heaume' | 'bassinet' | 'armet'
export type Metal = 'poli' | 'brosse' | 'noirci' | 'bleui' | 'dore' | 'cuivre' | 'rouille' | 'peint'
export type Partition = 'plein' | 'parti' | 'coupe' | 'ecartele' | 'tranche' | 'bande' | 'fasce' | 'pal' | 'chevron' | 'echiquete' | 'losange' | 'burele'
export const MEUBLES = ['lion', 'aigle', 'lys', 'cerf', 'sanglier', 'tour', 'loup', 'griffon', 'licorne', 'croix', 'rose', 'corbeau', 'aucun'] as const
export type Meuble = (typeof MEUBLES)[number]
export type Cimier = 'aucun' | 'plumes' | 'panache' | 'cornes' | 'ailes' | 'couronne' | 'canard' | 'etendard'
export type Motif = 'uni' | 'pie' | 'pommele' | 'zebre' | 'leopard' | 'balzanes' | 'galaxie'
export interface Look {
  nom: string; espece: Espece; taille: number; robe: string; crins: string; bas: string; motif: Motif; tache: string; capar: 'aucun' | 'complet' | 'croupe'; chanfrein: boolean; corne: boolean
  armure: Armure; metal: Metal; teinte: string; casque: Casque; cimier: Cimier; surcot: boolean
  lance: TypeLance; spirale: boolean; ecu: 'targe' | 'ecu' | 'rondache' | 'pavois'; partition: Partition; meuble: Meuble; c1: string; c2: string; c3: string; poids: number
}
export const EMAUX: [string, string][] = [['Gueules', '#a11d1b'], ['Azur', '#1f3f86'], ['Sable', '#17161a'], ['Sinople', '#1f5b34'], ['Pourpre', '#5b2160'], ['Or', '#d9a227'], ['Argent', '#e6e3da'], ['Orangé', '#c4591a'], ['Rose', '#d65a8e'], ['Turquoise', '#1d8f94']]
export const ROBES: [string, string, string, string][] = [['Bai', '#6b3a1c', '#15100d', '#17110e'], ['Alezan', '#8a4a20', '#a2612e', '#8a4a20'], ['Noir', '#17140f', '#0d0c0b', '#120f0d'], ['Gris', '#a9a7a2', '#d8d5cd', '#6b6a68'], ['Blanc', '#e2ddd2', '#efeae0', '#d8d2c6'], ['Palomino', '#c08a45', '#efe2c4', '#c99a5a'], ['Souris', '#7d7468', '#2a2521', '#3a332d'], ['Isabelle', '#b98d58', '#1b1612', '#241c16'], ['Rouan', '#8a6a62', '#2e2320', '#2f2522'], ['Fraise', '#c4456a', '#ffd3e2', '#7d2944']]
export const JOUEUR: Look = { nom: 'Vous', espece: 'cheval', taille: 1, robe: '#6b3a1c', crins: '#15100d', bas: '#17110e', motif: 'uni', tache: '#e8e2d6', capar: 'complet', chanfrein: true, corne: false, armure: 'gothique', metal: 'poli', teinte: '#a11d1b', casque: 'crapaud', cimier: 'plumes', surcot: false, lance: 'guerre', spirale: true, ecu: 'targe', partition: 'parti', meuble: 'lion', c1: '#a11d1b', c2: '#17161a', c3: '#d9a227', poids: 1 }
export const ADVERSAIRE: Look = { ...JOUEUR, nom: 'Le Chevalier d’Azur', robe: '#17140f', crins: '#0d0c0b', bas: '#120f0d', armure: 'milanaise', metal: 'brosse', casque: 'armet', cimier: 'panache', partition: 'ecartele', meuble: 'aigle', c1: '#1f3f86', c2: '#e6e3da', c3: '#d9a227' }
const clarte = (h: string) => { const n = parseInt(h.slice(1), 16), c = (d: number) => ((n >> d & 255) / 255) ** 2.2; return .2126 * c(16) + .7152 * c(8) + .0722 * c(0) }
/** Couleur de taches qui se voit toujours sur la robe : garde celle du joueur si elle tranche assez. */
export function tacheVisible(robe: string, tache: string, motif: Motif): string {
  const r = clarte(robe), t = clarte(tache), ecart = (Math.max(r, t) + .05) / (Math.min(r, t) + .05); if (motif === 'leopard' && r > .06 && t > r) return '#1b1714' // rosettes sombres
  return ecart > 1.9 ? tache : r > .18 ? '#1b1714' : '#e8e2d6'
}
