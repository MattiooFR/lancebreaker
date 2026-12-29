// L'écran du duel à deux, dans l'atelier : inviter, rejoindre avec un code, se dire prêt. Le personnage reste modifiable pendant ce temps.
import { t } from '../langue'
import { NOM, propreNom } from '../net/fiche'
import { lien, propreCode, type Fin, type Salon } from '../net/salon'
export interface Gestes { cree(): void; rejoint(code: string): void; retour(): void; quitte(): void; pret(oui: boolean): void; nom(n: string): void }
const FIN: Record<Fin, () => string> = { plein: () => t('Ce salon est complet : deux joueurs au plus.'), ailleurs: () => t('Ce duel est ouvert dans un autre onglet.'), injoignable: () => t('Impossible de joindre le salon. Réessayez.'), parti: () => t('Votre ami a quitté le salon.') }
export class EcranSalon {
  /** montré à la place du choix de l'adversaire */ ouvert = false; private fin: Fin | null = null; private rompu = false; private cadre = ''; private copie = 0; private saisie = ''
  constructor(private el: HTMLElement, private solo: HTMLElement, private salon: () => Salon | null, private monNom: () => string, g: Gestes) {
    el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'), a = b?.dataset.s; if (a === 'cree') g.cree(); if (a === 'retour') g.retour(); if (a === 'quitte') g.quitte(); if (a === 'pret') g.pret(!this.salon()?.pret); if (a === 'lien') void this.partage() })
    el.addEventListener('submit', e => { e.preventDefault(); const c = propreCode(this.saisie); if (c.length === 4) g.rejoint(c); else el.querySelector<HTMLInputElement>('[name=code]')?.focus() })
    el.addEventListener('input', e => { const i = e.target as HTMLInputElement; if (i.name === 'code') i.value = this.saisie = propreCode(i.value) }); el.addEventListener('change', e => { const i = e.target as HTMLInputElement; if (i.name === 'nom') { g.nom(propreNom(i.value)); i.value = this.monNom() } })
  }
  montre(oui: boolean, fin: Fin | null = null) { this.ouvert = oui; this.fin = fin; this.rompu = false; if (!oui) this.saisie = ''; this.rend() }
  /** le combat s'est arrêté avant la fin */ interrompu() { this.rompu = true; this.rend() }
  /** un autre combat part : l'arrêt du précédent est oublié */ repart() { this.rompu = false }
  private async partage() { const s = this.salon(); if (!s) return; const l = lien(s.code); try { await navigator.clipboard.writeText(l); this.copie = Date.now() } catch { const i = this.el.querySelector<HTMLInputElement>('[name=lien]'); if (i) { i.hidden = false; i.value = l; i.select() } } this.rend(); setTimeout(() => this.rend(), 2600) }
  rend() {
    this.el.hidden = !this.ouvert; this.solo.hidden = this.ouvert; if (!this.ouvert) { this.cadre = ''; return } const s = this.salon(), c = s ? 'salon' : 'porte'
    // le cadre n'est refait que s'il change : on n'efface jamais ce que le joueur est en train d'écrire
    if (this.cadre !== c) { this.cadre = c; this.el.innerHTML = s ? '<div class="invite"><b class="code"></b><button class="petit" data-s="lien"></button></div><input name="lien" type="text" readonly hidden><div class="rival"></div><p class="mot" role="status"></p><label class="champ"><span></span><input name="nom" type="text" autocomplete="off" spellcheck="false"></label><div class="actions"><button class="petit" data-s="quitte"></button><button class="grand" data-s="pret"></button></div>' : '<div class="rival"></div><p class="mot" role="status"></p><form class="champ"><label><span></span><input name="code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"></label><button class="petit"></button></form><div class="actions"><button class="petit" data-s="retour"></button><button class="grand" data-s="cree"></button></div>'; const n = this.el.querySelector<HTMLInputElement>('[name=nom]'), k = this.el.querySelector<HTMLInputElement>('[name=code]'); if (n) { n.maxLength = NOM; n.value = this.monNom() } if (k) k.value = this.saisie }
    const q = (x: string) => this.el.querySelector<HTMLElement>(x)!, mot = (x: string, m: string) => { const e = q(x); if (e.textContent !== m) e.textContent = m }
    if (!s) { mot('.rival', t('Duel à deux')); mot('.mot', this.fin ? FIN[this.fin]() : t('Chacun sur son ordinateur, chacun chez soi.')); mot('.champ span', t('Code reçu')); mot('form button', t('Rejoindre')); mot('[data-s=retour]', t('Retour')); mot('[data-s=cree]', t('Inviter un ami')); return }
    const a = s.autre, n = a?.nom ?? ''; mot('.code', s.code); q('.code').setAttribute('aria-label', t('Code du salon : {0}', s.code)); mot('[data-s=lien]', Date.now() - this.copie < 2500 ? t('Lien copié') : t('Copier le lien')); mot('.champ span', t('Votre nom')); mot('[data-s=quitte]', t('Quitter le salon')); mot('[data-s=pret]', s.pret ? t('Pas encore') : t('Prêt au combat')); (q('[data-s=pret]') as HTMLButtonElement).disabled = !s.present
    mot('.rival', a ? n : t('Invitez un ami')); mot('.mot', !s.relie ? t('Connexion au salon…') : !a ? t('Envoyez-lui le lien : il arrive ici.') : !s.present ? t('Connexion perdue, on l’attend.') : s.pret ? t('On attend que {0} soit prêt.', n) : s.autrePret ? t('Prêt à se battre. Et vous ?') : this.rompu ? t('Le combat a été interrompu.') : t('Choisit ses armes.'))
  }
}
