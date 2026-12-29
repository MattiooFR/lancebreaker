/** Table de mixage, en décibels. Les fichiers sont déjà normalisés : c'est ici, et seulement ici, qu'on dose. */
export const NIVEAUX: Record<string, number> = {
  // corps et harnais (dans le casque)
  'homme-calme': -15, 'homme-fort': -12, 'homme-coupe': -5, 'homme-reprise': -6,
  'vent-fente': -20, 'pluie-casque': -20, coeur: -10, corps: -17,
  harnais: -27, cuir: -24, mailles: -26, plaques: -26,
  'visiere-ferme': -8, 'visiere-ouvre': -12, 'lance-abaisse': -9, 'lance-grince': -15,
  // bêtes
  'sabot-boue-lourd': -6, 'sabot-boue-leger': -9, 'sabot-sable-lourd': -6, 'sabot-sable-leger': -9, 'sabot-neige-lourd': -6, 'sabot-neige-leger': -9,
  'cheval-souffle': -10, 'cheval-ebroue': -7, 'cheval-hennit': -5, 'vache-meugle': -5, 'vache-souffle': -10, 'taureau-souffle': -8, 'taureau-mugit': -4, 'poney-hennit': -6,
  // chocs
  'choc-ecu': -2, 'choc-plastron': -1, 'choc-casque': 0, 'choc-chair': -2, 'choc-barriere': -3, 'glisse-metal': -6,
  'bris-court': 1, 'bris-long': 3, eclats: -10, boom: -9, sourd: -7, chute: -1, roule: -7, frottement: -9, passage: -6,
  'epee-siffle': -10, 'epee-choc': -2, 'masse-siffle': -9, 'masse-choc': -1, 'marteau-choc': -1, 'fleau-siffle': -9, 'fleau-choc': -2,
  // foule, cour, héraut
  'foule-calme': -21, 'foule-attente': -18, 'foule-clameur': -14,
  'react-clameur': -7, 'react-choc': -6, 'react-rires': -4, 'react-huees': -7, 'react-applaudissements': -8,
  trompettes: -9, fanfare: -9, 'tambour-grave': -9, 'tambour-caisse': -17, heraut: -5,
  // décor
  'amb-aube': -20, 'amb-plomb': -23, 'amb-pluie': -18, 'amb-neige': -19, 'amb-nuit': -22, torches: -16, drapeau: -18, oiseau: -18,
  // interface, ralenti, musique
  'ui-survol': -24, 'ui-valide': -15, 'ui-retour': -17, 'ui-forge': -14,
  'ralenti-entre': -12, 'ralenti-sort': -11, 'ralenti-nappe': -20,
  'mus-menu': -6, 'mus-tension': -11, 'mus-victoire': -7, 'mus-amere': -7,
}
export const lin = (db: number) => Math.pow(10, db / 20)
export const niveau = (nom: string) => lin(NIVEAUX[nom] ?? -8)
