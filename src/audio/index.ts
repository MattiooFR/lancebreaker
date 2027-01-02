import { Moteur } from './moteur'

export type V3 = [number, number, number]
export type Sol = 'boue' | 'sable' | 'neige'
export type Espece = 'cheval' | 'poney' | 'vache' | 'taureau'
export type Surface = 'ecu' | 'plastron' | 'casque' | 'monture' | 'barriere'
export type Piste = 'menu' | 'tension' | 'victoire' | 'amere'
export type Reaction = 'clameur' | 'choc' | 'rires' | 'huees' | 'applaudissements'
export type Ambiance = 'aube' | 'plomb' | 'pluie' | 'neige' | 'nuit'
export type Geste = 'lance-abaisse' | 'lance-grince' | 'visiere-ferme' | 'visiere-ouvre'
export type Emetteur = 'torches' | 'drapeau' | 'foule'

export interface Son {
  /** À appeler dans le premier geste (clic, touche) : le navigateur refuse le son avant. */
  demarrer(): Promise<void>
  /** le chargement de fond des sons attend ceci : la ligne sert d'abord à l'adversaire. Un son joué tout de suite est demandé tout de suite. */
  patience: Promise<unknown>
  /** 0 à 1, modifiables à tout moment. */
  volume: { general: number; effets: number; musique: number; voix: number }
  auditeur(pos: V3, avant: V3, haut: V3): void
  casque(n: number): void
  ralenti(k: number): void
  sabot(pos: V3, force: number, sol: Sol, poids: number): void
  allure(qui: 'joueur' | 'adversaire', pos: V3, vitesse: number, espece: Espece, effort: number): void
  impact(pos: V3, o: { force: number; sur: Surface; glisse: boolean; brise: boolean; arme: string }): void
  chute(pos: V3, energie: number): void
  frottement(pos: V3, vitesse: number): void
  cri(pos: V3, espece: Espece): void
  respiration(effort: number, choc?: boolean): void
  sonne(n: number): void
  foule(excitation: number): void
  reaction(r: Reaction): void
  /** Annonce ; avec true, la fanfare de victoire. */
  trompettes(victoire?: boolean): void
  tambours(on: boolean): void
  annonce(cle: string): number
  musique(piste: Piste | null, fondu?: number): void
  ambiance(a: Ambiance): void
  interface(nom: 'survol' | 'valide' | 'retour' | 'forge'): void

  // --- en plus du contrat, tout est facultatif ---
  /** Le quasi-silence d'avant le choc. Déclenché tout seul quand l'adversaire arrive ; à appeler soi-même pour un calage exact. */
  avantImpact(): void
  /** Arme blanche qui fend l'air. */
  sifflement(pos: V3, arme: string, force: number): void
  /** Combat à l'épée : lames qui se croisent, chair, épée qui sort du fourreau, pas en armure, coup d'écu. */
  lame(pos: V3, quoi: 'lames' | 'chair' | 'degaine' | 'pas' | 'heurt', force: number): void
  /** Coup d'épée donné : l'homme souffle avec l'effort. `soi` : le joueur, entendu dans son casque. */
  effort(pos: V3, soi: boolean, force: number): void
  /** Coup reçu : le souffle coupé de celui qui l'encaisse. */
  souffle(pos: V3, soi: boolean, force: number): void
  /** Lance qu'on abaisse ou qui grince, visière (la visière claque aussi toute seule quand casque() franchit la fermeture). */
  geste(g: Geste): void
  /** Centres des deux tribunes, une seule fois : la foule reste alors à sa place quand la tête tourne. */
  tribunes(a: V3, b: V3): void
  /** Bruit continu posé dans le décor ; pos null pour l'éteindre. */
  emetteur(id: string, nom: Emetteur, pos: V3 | null, volume?: number): void
  /** Éteint tout ce qui dure (souffles, galop, tambours, acouphène, ralenti). Pour un retour au menu. */
  repos(): void
  /** Met tout le moteur en pause, ou le relance. */
  pause(on: boolean): void
  /** Charge d'avance ce qui sert à la joute. Renvoie la main quand c'est prêt. */
  preparer(): Promise<void>
}

export async function creerSon(): Promise<Son> {
  const m = new Moteur(new URL('son/', document.baseURI).href)
  await m.ouvrir()
  return m
}
