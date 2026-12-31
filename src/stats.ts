// Statistiques anonymes : le site qui héberge le jeu peut vider cette file. Ailleurs, elle ne va nulle part.
// Jamais de nom, de code de partie, ni de texte tapé par le joueur.
type Valeurs = Record<string, string | number | boolean | null | undefined>
export function stat(quoi: string, valeurs: Valeurs = {}): void {
  const file = ((globalThis as { playStats?: unknown[] }).playStats ??= [])
  if (file.length < 300) file.push([quoi, valeurs])
}
