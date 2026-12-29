// Le jeu en anglais : chaque texte affiché a sa traduction, avec les mêmes valeurs, et rien ne traîne dans le dictionnaire.
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { EN } from '../src/anglais'
import { MOTS, nomme, P1, P2, TOURNOI } from '../src/jeu/adversaires'
import { enCours, t } from '../src/langue'
import { EMAUX, ROBES } from '../src/render/apparence'
import { N, ONGLETS } from '../src/ui/atelier'
const lit = (f: string) => readFileSync(f, 'utf8'), main = lit('src/main.ts'), atelier = lit('src/ui/atelier.ts'), salon = lit('src/ui/salon.ts'), partie = lit('src/jeu/partie.ts'), page = lit('index.html')
const CHAINES = /'((?:[^'\\]|\\.)*)'/g, chaines = (s: string) => [...s.matchAll(CHAINES)].map(m => m[1])
/** les textes du premier argument de chaque appel à `nom(…)`, ternaires compris, mais pas ceux d'un appel imbriqué */
function appels(src: string, nom: string): string[] {
  const vus: string[] = []; for (const m of src.matchAll(new RegExp(`(?<![\\w.$])${nom}\\(`, 'g'))) {
    let i = m.index + m[0].length, p = 0, q = '', debut = i; for (; i < src.length; i++) { const c = src[i]; if (q) { if (c === q) q = ''; continue } if (c === "'") q = c; else if (c === '(') p++; else if (c === ')') { if (!p--) break } else if (c === ',' && !p) break }
    vus.push(...chaines(src.slice(debut, i)))
  } return vus
}
const lignes = (src: string, bout: string) => src.split('\n').filter(l => l.includes(bout)).join('\n')
const CLES = new Set<string>([
  ...[main, atelier, salon].flatMap(s => appels(s, 't')), ...[...main.matchAll(/data-t="([^"]+)"/g)].map(m => m[1]), ...[main, partie].flatMap(s => appels(s, 'dit')), ...chaines(main.match(/refus = .*/)![0]).filter(s => / /.test(s) && !/[():]\s*[a-z]+\)/.test(s)),
  // l'atelier : titres et boutons passés à r, c et on, puis les listes
  ...['r', 'c', 'on'].flatMap(f => appels(atelier, f)), ...Object.values(N).flat().flatMap(([, n, d]) => d ? [n, d] : [n]), ...ONGLETS.map(o => o[0]), ...EMAUX.map(e => e[0]), ...ROBES.map(r => r[0]),
  // les coups marqués et la zone visée, écrits en français par la partie
  ...chaines(lignes(partie, 'this.marque(')).filter(s => /^[A-Z]/.test(s) && / /.test(s)), ...chaines(partie.match(/M\.zone = [^;]+/)![0]),
  ...TOURNOI.flatMap(a => [a.look.nom, a.mot]), ...P1, ...P2, ...MOTS,
  page.match(/<title>(.*?)</)![1], page.match(/name="description" content="(.*?)"/)![1],
].filter(Boolean))
test('chaque texte affiché a sa traduction', () => { expect(CLES.size).toBeGreaterThan(200); expect([...CLES].filter(k => !Object.hasOwn(EN, k))).toEqual([]) })
test('aucune traduction inutile', () => { expect(Object.keys(EN).filter(k => !CLES.has(k))).toEqual([]) })
test('les valeurs {0}, {1} se retrouvent dans les deux langues', () => { const v = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join(); expect(Object.entries(EN).filter(([f, e]) => v(f) !== v(e))).toEqual([]) })
test('l’anglais ne garde ni accent, ni espace avant la ponctuation, ni tiret long', () => { expect(Object.values(EN).filter(e => /[àâçèéêëîïôùûœ«»—–]| [!?:;]/i.test(e) || !e.trim())).toEqual([]) })
test('hors navigateur, le jeu répond en français', () => { expect(enCours()).toBe('fr'); expect(t('Souris§commande')).toBe('Souris'); expect(t('Course {0} sur 3', 2)).toBe('Course 2 sur 3'); expect(nomme('Raoul le Bossu')).toBe('Raoul le Bossu') })
// Les sons ne sont pas dans le dépôt (docs/SONS.md) : rien à contrôler sans eux, ni quand on a fait seulement les siens (« perso »). scripts/sons-complets.mjs les exige tous avant une mise en ligne.
const SONS = 'public/son/manifeste.json', complets = existsSync(SONS) && !Object.values(JSON.parse(lit(SONS)) as Record<string, { perso?: boolean }>).some(f => f.perso)
test.runIf(complets)('le héraut a chaque annonce dans les deux langues', () => {
  const m = JSON.parse(lit('public/son/manifeste.json')) as Record<string, { f: string }>, h = Object.keys(m).filter(k => k.startsWith('heraut-')), fr = h.filter(k => !k.startsWith('heraut-en-'))
  expect(fr.length).toBeGreaterThan(15); expect(h.filter(k => k.startsWith('heraut-en-')).sort()).toEqual(fr.map(k => k.replace('heraut-', 'heraut-en-')).sort())
  for (const k of h) expect(existsSync('public/son/' + m[k].f), k).toBe(true)
})
