// Ligne coupée pendant qu'un autre adversaire arrive : celui qui est encore en lice peut être repris aussitôt, et l'autre n'entre pas dans son dos quand la ligne revient.
import { expect, test, vi } from 'vitest'
import { Group, Scene } from 'three/webgpu'
const ciel = { dispose() { } }; vi.mock('../src/render/arene/ciel', () => ({ litCiel: async () => ciel }))
vi.stubGlobal('location', { search: '' })
const { Partie } = await import('../src/jeu/partie'), { Atmosphere } = await import('../src/render/arene/atmosphere'), rien = () => { }, tour = () => new Promise(z => setTimeout(z, 5))
const camp = (nom: string) => ({ look: { nom }, c: { groupe: new Group() }, m: { groupe: new Group() } })
/** une partie sans carte graphique, Gontran en lice à l'aube ; ce qu'on demande ensuite attend `arrive` */
const partie = () => {
  let arrive = rien as () => void; const ligne = new Promise<void>(z => { arrive = z }), pretes: string[] = []; let demande = 0
  const arene = { ambiance: 'aube', avant: null as unknown, couleurs: rien, reste: () => { demande++ }, changer: async (a: string) => { const n = ++demande; await Promise.all([ligne, arene.avant]); if (n === demande) arene.ambiance = a } }, son = { ambiance: vi.fn() }
  const p = Object.assign(Object.create(Partie.prototype), { scene: new Scene(), camps: [camp('Vous'), camp('Gontran')], arene, son, def: { calme: rien }, teinte: rien, replace: rien, attendu: null, avenir: null, vide: vi.fn(), habille: async (l: { nom: string }) => { await ligne; return camp(l.nom) }, apprete: async (_: string, c: ReturnType<typeof camp>) => { pretes.push(c.look.nom) } })
  p.camps.forEach((c: ReturnType<typeof camp>) => p.scene.add(c.c.groupe, c.m.groupe)); return { p, arrive, arene, son, pretes }
}, G = { nom: 'Gontran' } as any, H = { nom: 'Hugues' } as any
test('repris aussitôt ; l’autre arrive trop tard, n’entre pas et rend sa mémoire', async () => {
  const { p, arrive, arene, son, pretes } = partie(), q = p.recoit('nuit', H); await tour(); expect(p.reste('aube', G)).toBe(true); arrive(); await q
  expect(p.camps[1].look.nom).toBe('Gontran'); expect(arene.ambiance).toBe('aube'); expect(son.ambiance).not.toHaveBeenCalled(); expect(pretes).toEqual([]); expect(p.scene.children).toHaveLength(4)
  expect(p.vide).toHaveBeenCalledTimes(1); expect(p.vide.mock.calls[0][0]).toHaveLength(2)
})
test('choisi pour de bon, l’autre entre avec son temps', async () => { const { p, arrive, arene, son, pretes } = partie(), q = p.recoit('nuit', H); arrive(); await q; expect([p.camps[1].look.nom, arene.ambiance, pretes]).toEqual(['Hugues', 'nuit', ['Hugues']]); expect(son.ambiance).toHaveBeenCalledWith('nuit') })
test('repris, puis l’autre choisi de nouveau : il entre', async () => { const { p, arrive } = partie(), q = p.recoit('nuit', H); p.reste('aube', G); const r = p.recoit('nuit', H); arrive(); await q; await r; expect(p.camps[1].look.nom).toBe('Hugues') })
test('il faut le faire venir s’il n’est pas en lice, si sa tenue ou son temps ont changé', () => {
  const { p } = partie(); expect(p.reste('aube', H)).toBe(false); expect(p.reste('nuit', G)).toBe(false); p.camps[1].c = undefined; expect(p.reste('aube', G)).toBe(false); p.attendu = camp('Gontran'); expect(p.reste('aube', G)).toBe(true)
})
test('le ciel auquel on a renoncé ne se montre pas, et rend sa mémoire', async () => {
  const a = new Atmosphere(new Scene(), {} as any) as any, rendus: string[] = []; let arrive = rien as () => void; const ligne = new Promise<void>(z => { arrive = z }); a.lit = async () => ({ dispose: () => rendus.push('reflets') }); ciel.dispose = () => { rendus.push('ciel') }
  const q = a.applique('nuit', 1, ligne); a.reste(); arrive(); expect(await q).toBe(false); expect(rendus.sort()).toEqual(['ciel', 'reflets']); expect(a.ciel ?? null).toBeNull()
})
