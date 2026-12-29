// Garde la fluidité en calculant la scène un peu plus petite (l'image finale garde la taille de l'écran, voir Image.definition) quand les images prennent vraiment du retard, et la rend dès que possible.
const VISE = 1000 / 60, MIN = .6
export class Definition {
  /** part de la définition voulue, de MIN à 1 */ echelle = 1
  /** au plus bas et toujours en retard : cette qualité est trop lourde pour la machine */ bout = false
  private hist: number[] = []; private lent = 0; private repos = 3; private echecs = 0; private attente = 0; private remonte = false
  /** à appeler après un chargement ou un changement de décor : les à-coups qui suivent ne comptent pas */
  calme(s = 3) { this.repos = Math.max(this.repos, s); this.hist.length = 0; this.lent = 0 }
  /** à remettre au plus haut quand le joueur choisit une qualité */
  neuf() { this.echelle = 1; this.bout = false; this.echecs = this.attente = 0; this.remonte = false; this.calme() }
  /** une image de plus, en millisecondes ; vrai si la définition vient de changer */
  image(ms: number, libre = true): boolean {
    const dt = ms / 1000; this.repos -= dt; if (this.repos > 0) return false
    this.hist.push(ms); if (this.hist.length > 60) this.hist.shift(); if (this.hist.length < 40) return false
    // valeur médiane : une image ratée de temps en temps ne fait rien baisser
    const m = [...this.hist].sort((a, b) => a - b)[this.hist.length >> 1]; this.lent = m > VISE * 1.1 ? this.lent + dt : Math.max(0, this.lent - dt * 2)
    if (this.lent < 1.2 || !libre) return false
    if (this.echelle <= MIN) { this.bout = true; return false }
    this.echelle = Math.max(MIN, this.echelle * Math.min(.95, Math.max(.8, Math.sqrt(VISE * 1.05 / m)))); if (this.remonte) { this.echecs++; this.attente = 2 ** this.echecs; this.remonte = false } this.calme(2.5); return true
  }
  /** entre deux courses, image au noir : retente plus haut ; après un échec, patiente de plus en plus longtemps */
  course(): boolean { const lente = this.lent > 0; this.calme(); if (this.echelle >= 1 || lente || --this.attente > 0) return false; this.echelle = Math.min(1, this.echelle * 1.2); this.remonte = true; return true }
}
