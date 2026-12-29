// Les deux langues. Le français est écrit dans le code, sa traduction est dans anglais.ts.
// Le choix est partagé par tous les jeux de play.la-minute-ia.fr : même clé, même adresse.
import { EN } from './anglais'
export type Langue = 'fr' | 'en'
const CLE = 'play-langue', page = typeof document !== 'undefined'
const ok = (l: unknown): l is Langue => l === 'fr' || l === 'en'
const noter = (l: Langue) => { try { localStorage.setItem(CLE, l) } catch { /* navigation privée */ } }
function depart(): Langue {
  if (!page) return 'fr'
  // ?lang=en : lien venu de la page anglaise. On le retient, puis on l'enlève de l'adresse.
  const u = new URL(location.href), q = u.searchParams.get('lang')
  if (ok(q)) { noter(q); u.searchParams.delete('lang'); history.replaceState(history.state, '', u); return q }
  let s: string | null = null; try { s = localStorage.getItem(CLE) } catch { /* navigation privée */ }
  return ok(s) ? s : /^fr/i.test(navigator.language || '') ? 'fr' : 'en'
}
let langue = depart()
const suivent = new Set<() => void>()
/** Textes affichés sans traduction, relevés par les contrôles. */
export const manquants = new Set<string>()
export const enCours = () => langue
/** Le texte dans la langue du joueur. {0} {1} : valeurs. « Tour§course » : même mot français, sens différent ; la fin n'est jamais affichée. */
export function t(fr: string, ...v: (string | number)[]) {
  let s = fr
  if (langue === 'en') { if (Object.hasOwn(EN, fr)) s = EN[fr]; else manquants.add(fr) }
  return s.replace(/§.*$/, '').replace(/\{(\d)\}/g, (_, k) => String(v[+k] ?? ''))
}
function appliquer() {
  if (!page) return
  document.documentElement.lang = langue
  for (const [q, a] of [['title', ''], ['meta[name=description]', 'content']] as const) {
    const e = document.querySelector<HTMLElement>(q); if (!e) continue
    e.dataset.fr ??= a ? e.getAttribute(a)! : e.textContent!
    if (a) e.setAttribute(a, t(e.dataset.fr)); else e.textContent = t(e.dataset.fr)
  }
}
/** Prévenu à chaque changement de langue : redessiner les textes posés. */
export const surLangue = (f: () => void) => { suivent.add(f); return () => { suivent.delete(f) } }
export function changerLangue(l: Langue) { langue = l; noter(l); appliquer(); for (const f of suivent) f() }
appliquer()
