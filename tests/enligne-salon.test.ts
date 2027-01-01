// Le salon survit à une coupure en plein combat : le joueur coupé revient tout seul, et le combat n'est pas perdu. Vrai code du serveur, réseau simulé.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Salon } from '../src/net/salon'
import { JOUEUR } from '../src/render/apparence'
import { coupe, ligne, lignes, monde, rend } from './salon-faux'
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) { } } }))
beforeEach(async () => { vi.useFakeTimers(); await monde() }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const passe = (ms: number) => vi.advanceTimersByTimeAsync(ms)
function joueur(nom: string, neuf: boolean) { vi.stubGlobal('sessionStorage', { 'brise-lance:salon': nom }); const x = { fini: '', rompu: 0, combats: 0, recus: 0 }, s = new Salon('QZKW', neuf, { nom, look: JOUEUR, sang: true, ralenti: true }, { change() { }, combat() { x.combats++ }, rompu() { x.rompu++ }, octets() { x.recus++ }, fini(f) { x.fini = f } }); return { s, x } }
/** deux joueurs en plein combat, qui se parlent quatre fois par seconde */
async function combat() { const A = joueur('alice', true); await passe(500); const B = joueur('bob', false); await passe(500); A.s.veut(true); await passe(200); B.s.veut(true); await passe(500); setInterval(() => { A.s.octets(new Uint8Array([0, 1])); B.s.octets(new Uint8Array([1, 1])) }, 250); await passe(1000); expect([A.x.combats, B.x.combats, A.x.recus > 2, B.x.recus > 2]).toEqual([1, 1, true, true]); return { A, B } }
for (const qui of ['alice', 'bob']) for (const [muette, duree] of [[false, 30], [false, 90], [true, 30], [true, 60]] as const) it(`${qui} perd sa connexion ${duree} s (${muette ? 'rien ne répond' : 'tout échoue aussitôt'}) : le combat reprend`, async () => {
  const { A, B } = await combat(); coupe(lignes[qui], muette); await passe(duree * 1000); rend(lignes[qui]); const a = A.x.recus, b = B.x.recus; let ms = 0; while (ms < 60000 && !(A.x.recus > a + 1 && B.x.recus > b + 1 && A.s.present && B.s.present)) { await passe(100); ms += 100 }
  console.log(`${qui}, ${muette ? 'muette' : 'franche'}, ${duree} s : reprise en ${(ms / 1000).toFixed(1)} s`); expect([A.x.fini, B.x.fini, A.x.rompu, B.x.rompu], 'personne n’a perdu le salon ni le combat').toEqual(['', '', 0, 0]); expect(ms, 'temps de reprise').toBeLessThan(11000)
  /* et ça tient, même quand le serveur apprend enfin que l'ancienne prise est morte */ const a2 = A.x.recus, b2 = B.x.recus; await passe(20000); expect([A.x.recus > a2 + 60, B.x.recus > b2 + 60, A.s.present, B.s.present]).toEqual([true, true, true, true])
}, 60000)
it('un salon qu’on n’a jamais pu joindre : on le dit en vingt secondes, comme avant', async () => { lignes.alice = { ...ligne(), coupe: true }; const A = joueur('alice', true); await passe(20000); expect(A.x.fini).toBe('injoignable') })
it('une connexion qui ne revient pas : on finit par renoncer', async () => { const { A, B } = await combat(); coupe(lignes.bob, false); await passe(100000); expect(B.x.fini).toBe(''); await passe(80000); expect(B.x.fini).toBe('injoignable'); expect(A.x.fini).toBe('') }, 60000)
for (const qui of ['alice', 'bob']) it(`${qui} : un appel abandonné pendant la coupure arrive au salon après coup : le joueur garde sa place`, async () => {
  const { A, B } = await combat(); lignes[qui].tardif = 12000; coupe(lignes[qui], true); await passe(40000); rend(lignes[qui]); await passe(20000); const a = A.x.recus, b = B.x.recus; await passe(20000); expect([A.x.fini, B.x.fini, A.x.rompu, B.x.rompu]).toEqual(['', '', 0, 0]); expect([A.x.recus > a + 60, B.x.recus > b + 60, A.s.present, B.s.present]).toEqual([true, true, true, true])
}, 60000)
it('le même duel ouvert dans un autre onglet : le premier s’arrête, comme avant', async () => { const { A, B } = await combat(), C = joueur('alice', false); await passe(3000); expect([A.x.fini, B.x.fini, C.x.fini]).toEqual(['ailleurs', '', '']) })
