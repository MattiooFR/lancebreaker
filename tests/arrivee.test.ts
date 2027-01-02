// À la première visite, le menu n'attend plus l'adversaire : il arrive ensuite, sans jamais apparaître à l'écran d'un coup, et aucun duel ne part sans lui.
import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { Group, PerspectiveCamera, Scene } from 'three/webgpu'
const servis = new Map<string, Uint8Array<ArrayBuffer>>(), ligne = { libre: Promise.resolve() }
vi.mock('../src/fichiers', () => ({ prends: async (u: string) => new Response(servis.get(u)!), lus: { annonces: 0, recus: 0 }, libre: () => ligne.libre, surLigne: () => { }, Absent: Error }))
vi.mock('../src/render/programmes', () => ({ ENSEMBLE_SANS_GEL: true, sansGel: () => { }, toutMontre: false, Programmes: class { suivi = () => { }; blanc(f: () => void) { f() } async attend() { } } }))
vi.stubGlobal('location', { search: '' })
const { Partie } = await import('../src/jeu/partie'), { octets } = await import('../src/formes'), { JOUEUR } = await import('../src/render/apparence')
const camp = (nom: string) => ({ look: { ...JOUEUR, nom }, c: { groupe: new Group(), propre() { } }, m: { groupe: new Group() } }), rien = () => { }
/** une partie sans carte graphique : l'adversaire est habillé quand on appelle `habille` */
const partie = () => {
  let habille = rien as (c: unknown) => void, rate = rien as (e: Error) => void; const lui = new Promise((ok, non) => { habille = ok; rate = non }), image = { rend: rien, oublie: rien, range: rien, regle: rien }, cam = new PerspectiveCamera(34, 1.6, .05, 3000)
  const p = Object.assign(Object.create(Partie.prototype), {
    r: {}, scene: new Scene(), cam, camps: [], son: {}, vr: { actif: false }, arene: { maj: rien, passage: rien, couleurs: rien }, def: { calme: rien }, im: image, imCine: image, orbite: { a: 0, cible: 0 }, phase: 'atelier', avenir: null, presentation: null, attendu: null, depuis: null, premier: Promise.resolve(),
    images: rien, anime: rien, replace: rien, presente: async () => { }, j: { cotes: [{ tronc: 0 }, { tronc: 1 }], P: (i: number) => [0, 1.4, i ? -44 : 44] }, habille: (l: { nom: string }) => l.nom === 'Vous' ? Promise.resolve(camp('Vous')) : lui })
  return { p, habille, rate, pret: () => p.prepare(JOUEUR, { ...JOUEUR, nom: 'Gontran' }, rien) }
}, tour = () => new Promise(z => setTimeout(z, 5))
/** la caméra de l'atelier, près du joueur, tournée vers `x`, `z` */
const vise = (c: PerspectiveCamera, x: number, z: number) => { c.position.set(3, 1.8, 47); c.lookAt(x, 1.4, z); c.updateMatrixWorld(); c.updateProjectionMatrix() }
describe('le premier adversaire', () => {
  it('ne retient pas le menu, mais sa tenue compte déjà', async () => { const { p, pret } = partie(); await pret(); expect(p.camps[0].c).toBeTruthy(); expect(p.camps[1].look.nom).toBe('Gontran'); expect(p.camps[1].c).toBeUndefined(); expect(p.la).toBe(false) })
  it('est demandé dès que la ligne est libre, mais ne prépare ses programmes qu’une fois la scène dessinée', async () => {
    const { p, habille } = partie(), demandes: string[] = [], fait = p.habille; let joueur = (_: unknown) => { }, ouvre = () => { }; ligne.libre = new Promise(z => { ouvre = z }); p.presente = vi.fn(async () => { }); p.habille = (l: { nom: string }) => { demandes.push(l.nom); return l.nom === 'Vous' ? new Promise(z => { joueur = z }) : fait(l) }
    const fin = p.prepare(JOUEUR, { ...JOUEUR, nom: 'Gontran' }, rien); await tour(); expect(demandes).toEqual(['Vous']); ouvre(); await tour(); expect(demandes).toEqual(['Vous', 'Gontran']); habille(camp('Gontran')); await tour(); expect(p.presente).not.toHaveBeenCalled(); joueur(camp('Vous')); await fin; await p.premier; expect(p.presente).toHaveBeenCalledOnce(); expect(p.la).toBe(true); ligne.libre = Promise.resolve()
  })
  it('aller le voir le fait entrer aussitôt, même si sa place est à l’image', async () => { const { p, pret, habille } = partie(); await pret(); habille(camp('Gontran')); await p.premier; expect(p.la).toBe(true); expect(p.camps[1].c).toBeUndefined(); p.regarde(1); expect(p.orbite.cible).toBe(1); expect(p.scene.children).toContain(p.camps[1].c.groupe) })
  it('n’entre pas tant que sa place est à l’image', async () => {
    const { p, pret, habille } = partie(); await pret(); habille(camp('Gontran')); await p.premier; vise(p.cam, 0, -44); expect(p.horsChamp()).toBe(false); vise(p.cam, 9, -44) /* seule son ombre se verrait */; expect(p.horsChamp()).toBe(false); vise(p.cam, 0, 44); expect(p.horsChamp()).toBe(true)
  })
  it('laisse la place à celui qu’on a choisi entre-temps, et rend sa mémoire', async () => { const { p, pret, habille } = partie(), vide = vi.spyOn(p, 'vide'), g = camp('Gontran'), vus = () => vide.mock.calls.flatMap(c => c[0] as Group[]); await pret(); p.pose(null, camp('Hugues')); habille(g); await p.premier; expect(p.camps[1].look.nom).toBe('Hugues'); expect(p.attendu).toBeNull(); expect(vus()).toContain(g.c.groupe) })
  it('choisi quand il est prêt mais pas encore entré : pareil', async () => { const { p, pret, habille } = partie(), g = camp('Gontran'); await pret(); habille(g); await p.premier; const vide = vi.spyOn(p, 'vide'); p.pose(null, camp('Hugues')); expect(p.attendu).toBeNull(); expect(vide.mock.calls[0][0]).toContain(g.m.groupe); expect(p.scene.children).not.toContain(g.c.groupe) })
  it('un fichier manquant se sait, et le joueur reste à l’atelier', async () => { const { p, pret, rate } = partie(); await pret(); rate(new Error('absent')); await expect(p.premier).rejects.toThrow('absent'); await tour(); expect(p.la).toBe(false); await expect(p.son.patience).resolves.toBeUndefined() })
})
it('une forme serrée, déjà dépliée ou jamais serrée donne les mêmes octets', async () => { const b = new Uint8Array(5000).map((_, i) => i % 7), lit = async (x: Uint8Array) => { servis.set('a.glb', new Uint8Array(x)); return new Uint8Array(await octets('a.glb')) }; expect(await lit(gzipSync(b))).toEqual(b); expect(await lit(b)).toEqual(b); expect((await lit(new Uint8Array(0))).length).toBe(0) })
