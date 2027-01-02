// Une mauvaise ligne au chargement : les fichiers attendent et reprennent, sans rafale de demandes ; un fichier qui n'existe pas échoue tout de suite.
import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
type Etat = 'bonne' | 'coupee' | 'muette' | 'debordee'
/** le réseau vu par le jeu : 20 ms pour répondre, puis chaque fichier en quatre morceaux, un toutes les 50 ms */
let etat: Etat = 'bonne', demandes: [number, string][] = [], pannes: Record<string, (number | 'coupe')[]> = {}, t0 = 0, saut = 0, enVie = new Set<(e: Error) => void>(), reseau = new Map<string, () => void>()
const s = () => (performance.now() - t0) / 1000, passe = (ms: number) => vi.advanceTimersByTimeAsync(ms)
function faux(url: string, o: { signal?: AbortSignal }): Promise<Response> {
  demandes.push([s(), url]); const p = pannes[url]?.length ? pannes[url].shift()! : etat === 'debordee' ? 503 : 200
  return new Promise((ok, ko) => {
    let flux: ReadableStreamDefaultController | null = null, n = 0; const rate = (e: Error) => { clearInterval(w); enVie.delete(rate); if (flux) flux.error(e); else ko(e) }; enVie.add(rate); o.signal?.addEventListener('abort', () => rate(new Error('abandon')))
    const w = setInterval(() => {
      if (etat === 'coupee') return rate(new TypeError('Failed to fetch')); if (etat === 'muette') return
      if (!flux) { const corps = new ReadableStream({ start(c) { flux = c } }); ok(new Response(corps, { status: p === 'coupe' ? 200 : p, headers: { 'content-type': 'image/webp' } })); if (p !== 'coupe' && p !== 200) { clearInterval(w); enVie.delete(rate) } return }
      if (p === 'coupe' && n === 2) return rate(new TypeError('network error')); flux.enqueue(new TextEncoder().encode(String(n))); if (++n === 4) { clearInterval(w); enVie.delete(rate); flux.close() }
    }, 50)
  })
}
const change = (e: Etat) => { etat = e; if (e === 'coupee') for (const f of [...enVie]) f(new TypeError('network error')) }
/** le module garde l'état de la ligne : un neuf à chaque essai */
const neuf = async () => { vi.resetModules(); const m = await import('../src/fichiers'), dits: [number, boolean][] = []; m.surLigne(v => dits.push([s(), v])); return { ...m, dits } }
beforeEach(() => { vi.useFakeTimers(); const vrai = performance.now.bind(performance); vi.spyOn(performance, 'now').mockImplementation(() => vrai() + saut); vi.stubGlobal('fetch', faux); vi.stubGlobal('addEventListener', (k: string, f: () => void) => reseau.set(k, f)); etat = 'bonne'; demandes = []; pannes = {}; enVie = new Set(); saut = 0; t0 = performance.now() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
/** lance n fichiers ; `recus` : quand chacun est arrivé */
const lance = (prends: (u: string) => Promise<Response>, n: number, nom = 'f') => { const recus: number[] = []; for (let i = 0; i < n; i++) void prends(nom + i).then(() => recus.push(s())); return recus }

test('bonne ligne : une demande par fichier, toutes ensemble, et rien à dire', async () => {
  const { prends, dits } = await neuf(), r = lance(prends, 50); await passe(1000); expect(r.length).toBe(50); expect(demandes.length).toBe(50); expect(demandes.every(d => d[0] === 0)).toBe(true); expect(dits).toEqual([])
  let texte = ''; const p = prends('entier').then(x => { expect(x.headers.get('content-type')).toBe('image/webp'); return x.text() }).then(x => { texte = x }); await passe(500); vi.useRealTimers(); await p; expect(texte).toBe('0123')
})
test('un fichier absent échoue en moins d’une seconde, après une seconde chance', async () => {
  const { prends, Absent, dits } = await neuf(); pannes.f = [404, 404, 404]; let e: unknown; void prends('f').catch(x => { e = x }); await passe(1000); expect(e).toBeInstanceOf(Absent); expect(demandes.length).toBe(2); expect(dits).toEqual([])
  pannes.g = [404]; const r: number[] = []; void prends('g').then(() => r.push(s())); await passe(1000); expect(r.length).toBe(1)
})
test('une seule réponse 503, ou un fichier coupé en route : lui seul est redemandé', async () => {
  for (const p of [503, 'coupe'] as const) { const { prends, dits } = await neuf(); demandes = []; pannes.f7 = [p]; const r = lance(prends, 50); await passe(2000); expect(r.length).toBe(50); expect(demandes.length).toBe(51); expect(dits).toEqual([]) }
})
test.each([['coupee', 30], ['debordee', 30], ['muette', 60]] as const)('ligne %s %i s : tout reprend au retour, sans rafale', async (genre, duree) => {
  const { prends, dits } = await neuf(); if (genre === 'debordee') change(genre); const r = lance(prends, 50); await passe(100); change(genre); await passe(duree * 1000)
  expect(r.length).toBe(0); expect(demandes.length - 50).toBeGreaterThan(3); expect(demandes.length - 50).toBeLessThan(12) // un seul essaie, pas cinquante
  expect(dits.length).toBe(1); expect(dits[0][0]).toBeGreaterThan(2.5); expect(dits[0][0]).toBeLessThan(5); expect(dits[0][1]).toBe(true)
  // tout est mort pendant le silence : même revenue, la ligne ne répond qu'aux demandes neuves
  if (genre === 'muette') for (const f of [...enVie]) f(new TypeError('network error')); change('bonne'); await passe(8000); expect(r.length).toBe(50); expect(dits.length).toBe(2); expect(demandes.length).toBeLessThan(50 * 2 + 12)
})
test('silence de 15 s puis la même connexion repart : rien n’est redemandé, une seule demande de contrôle', async () => {
  const { prends, dits } = await neuf(), r = lance(prends, 50); await passe(100); change('muette'); await passe(15000); change('bonne'); await passe(1000); expect(r.length).toBe(50); expect(demandes.length).toBe(51); expect(dits.map(d => d[1])).toEqual([true, false])
})
test('une connexion morte sans le dire est abandonnée', async () => {
  // seules les demandes neuves passent, celles en cours ne répondront plus jamais
  const { prends } = await neuf(), r = lance(prends, 50); await passe(100); change('muette'); await passe(25000); expect(demandes.length).toBeGreaterThan(51); expect(demandes.length).toBeLessThan(55); expect(r.length).toBe(0)
})
test('les demandes d’un même fichier s’espacent', async () => {
  const { prends } = await neuf(); pannes.f0 = Array(8).fill(503); const r = lance(prends, 1); await passe(60000); expect(r.length).toBe(1)
  const e = demandes.slice(1).map((d, i) => d[0] - demandes[i][0]); expect(e.length).toBe(8); expect(e[0]).toBeLessThan(1); expect(Math.min(...e.slice(4))).toBeGreaterThan(3)
})
test('un fichier toujours en panne n’empêche pas les autres d’arriver', async () => {
  const { prends } = await neuf(); pannes.f0 = Array(99).fill(503); const r = lance(prends, 20); await passe(1000); expect(r.length).toBe(19); const q = lance(prends, 20, 'g'); await passe(8000); expect(q.length).toBe(20)
})
test('le navigateur annonce le retour du réseau : on n’attend pas la fin de la pause', async () => {
  const { prends } = await neuf(), r = lance(prends, 10); await passe(100); change('coupee'); await passe(20000); change('bonne'); reseau.get('online')!(); await passe(600); expect(r.length).toBe(10)
})
test('une page figée par son propre travail n’est pas une ligne muette', async () => {
  const { prends, dits } = await neuf(); etat = 'muette'; lance(prends, 10); await passe(1000); saut += 30000; await passe(1000); expect(demandes.length).toBe(10); expect(dits).toEqual([]); etat = 'bonne'; await passe(1000); expect(demandes.length).toBe(10)
})
test('tous les fichiers du jeu passent par src/fichiers.ts', () => {
  const vus = (readdirSync('src', { recursive: true }) as string[]).filter(f => /\.ts$/.test(f) && !/fichiers\.ts$|essais/.test(f)).filter(f => { const s = readFileSync('src/' + f, 'utf8'); return /\bfetch\(|FileLoader|TextureLoader\(|XMLHttpRequest|(=>|await) import\(/.test(s) || /\.loadAsync\(/.test(s) && !/import \{ Images \}/.test(s) })
  expect(vus).toEqual([])
})
test('la page ne reprend que le programme du jeu : un script du portail bloqué ne touche à rien', () => {
  const code = /<script>([^]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))![1]; let rate = (_: unknown) => { }, choix = ''; const attentes: (() => void)[] = []
  new Function('document', 'addEventListener', 'setTimeout', 'fetch', 'location', code)({ querySelectorAll: (s: string) => { choix = s; return [] }, body: {} }, (_: string, f: typeof rate) => { rate = f }, (f: () => void) => attentes.push(f), () => Promise.resolve({ ok: true }), { reload() { } })
  rate({ target: { tagName: 'SCRIPT', type: '', src: '/accueil/presence.js' } }); expect(attentes).toHaveLength(0)
  rate({ target: { tagName: 'SCRIPT', type: 'module', src: './code/index.js' } }); expect(attentes).toHaveLength(1); attentes[0](); expect(choix).toBe('script[type=module][src],link[rel=modulepreload]')
})
test('ligne muette pendant que le programme arrive : la page le dit, puis fait vérifier la connexion', () => {
  const page = readFileSync('index.html', 'utf8'), code = [...page.matchAll(/<script>([^]*?)<\/script>/g)][1][1], mot = { hidden: true }, dus: [() => void, number][] = []; let la: typeof mot | null = mot, demandes = 0
  new Function('document', 'setTimeout', 'fetch', code)({ getElementById: (i: string) => page.includes(`id="${i}"`) ? la : null }, (f: () => void, ms: number) => dus.push([f, ms]), () => { demandes++; return Promise.reject(new Error('coupée')) })
  /* un script placé après un style attend ce style, muet lui aussi */ expect(page.indexOf(code)).toBeLessThan(page.indexOf('rel="stylesheet"'))
  expect(dus.map(d => d[1])).toEqual([5000, 11000]); dus[0][0](); expect(mot.hidden).toBe(false); expect(demandes).toBe(0); dus[1][0](); expect(demandes).toBe(1)
  la = null; /* le programme est là */ dus.forEach(d => d[0]()); expect(demandes).toBe(1)
})
test('ligne libre : quand le dernier fichier est là, même s’il a fallu le redemander', async () => {
  const { prends, libre } = await neuf(); pannes.f1 = ['coupe']; const r = lance(prends, 3); let t = 0; void libre().then(() => { t = s() }); await passe(400); expect(r.length).toBe(2); expect(t).toBe(0); await passe(30000); expect(r.length).toBe(3); expect(t).toBeGreaterThan(r[2]); expect(t).toBeLessThan(r[2] + .3)
})
