// Le salon survit à une coupure en plein combat : le joueur coupé revient tout seul, et le combat n'est pas perdu. Vrai code du serveur, réseau simulé.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Salon } from '../src/net/salon'
import { JOUEUR } from '../src/render/apparence'
import { coupe, ligne, lignes, monde, rend, salons } from './salon-faux'
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) { } } }))
beforeEach(async () => { vi.useFakeTimers(); await monde() }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const passe = (ms: number) => vi.advanceTimersByTimeAsync(ms)
function joueur(nom: string, neuf: boolean) { vi.stubGlobal('sessionStorage', { 'brise-lance:salon': nom }); const x = { fini: '', rompu: 0, combats: 0, recus: 0, /** page cachée : elle n'envoie plus rien du combat */ cachee: false }, s = new Salon('QZKW', neuf, { nom, look: JOUEUR, sang: true, ralenti: true }, { change() { }, combat() { x.combats++ }, rompu() { x.rompu++ }, octets() { x.recus++ }, fini(f) { x.fini = f } }); return { s, x } }
/** deux joueurs en plein combat, qui se parlent quatre fois par seconde */
async function combat() { const A = joueur('alice', true); await passe(500); const B = joueur('bob', false); await passe(500); A.s.veut(true); await passe(200); B.s.veut(true); await passe(500); setInterval(() => { for (const j of [A, B]) if (!j.x.cachee) j.s.octets(new Uint8Array([1, 1])) }, 250); await passe(1000); expect([A.x.combats, B.x.combats, A.x.recus > 2, B.x.recus > 2]).toEqual([1, 1, true, true]); return { A, B } }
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
for (const muette of [false, true]) it(`une connexion ${muette ? 'muette' : 'franche'} qui ne revient jamais : chacun est prévenu`, async () => {
  const { A, B } = await combat(); coupe(lignes.bob, muette); await passe(140000); expect(B.x.fini).toBe(''); await passe(35000); expect([B.x.fini, A.x.fini, A.x.rompu], 'celui qui est coupé renonce').toEqual(['injoignable', '', 0])
  /* le serveur, lui, croit encore Bob relié */ await passe(110000); expect(A.x.rompu).toBe(0); await passe(25000); expect([A.x.rompu, A.x.fini, A.s.present, A.s.relie], 'l’autre quitte le combat, le salon reste ouvert').toEqual([1, '', false, true])
}, 60000)
it('l’ami ferme sa page en plein combat : on l’attend trois minutes, puis on le dit ; s’il revient, le salon est là', async () => {
  const { A, B } = await combat(); (B.s as unknown as { mort: boolean }).mort = true; B.x.cachee = true; for (const p of [...lignes.bob.prises]) p.meurt(1006); await passe(170000); expect([A.x.rompu, A.s.present]).toEqual([0, false]); await passe(16000); expect([A.x.rompu, A.x.fini]).toEqual([1, ''])
  const C = joueur('bob', false); await passe(1000); expect([A.s.present, C.s.present, A.x.fini, C.x.fini, C.x.rompu]).toEqual([true, true, '', '', 0]); A.s.veut(true); C.s.veut(true); await passe(1000); expect([A.x.combats, C.x.combats], 'et un nouveau combat part').toEqual([2, 1])
}, 60000)
it('page cachée quatre minutes en plein combat : on l’attend toujours', async () => { const { A, B } = await combat(); A.x.cachee = true; await passe(240000); A.x.cachee = false; await passe(20000); expect([A.x.rompu, B.x.rompu, A.x.fini, B.x.fini, B.s.present]).toEqual([0, 0, '', '', true]) }, 60000)
it('l’autre quitte le combat pendant la coupure : on l’apprend en revenant', async () => { const { A, B } = await combat(); coupe(lignes.bob, false); await passe(10000); lignes.bob.fantome = 20; await passe(10000); A.s.abandonne(); await passe(5000); expect(B.x.rompu).toBe(0); rend(lignes.bob); await passe(5000); expect([B.x.rompu, B.x.fini, A.x.fini, A.s.present, B.s.present]).toEqual([1, '', '', true, true]) }, 60000)
for (const s of [3, 30]) it(`le serveur redémarre en ${s} s et a tout oublié : le combat reprend`, async () => {
  const { A, B } = await combat(); for (const k of ['alice', 'bob']) coupe(lignes[k], false); salons.clear(); await passe(s * 1000); for (const k of ['bob', 'alice']) rend(lignes[k]); await passe(6000); const a = A.x.recus, b = B.x.recus; await passe(20000)
  expect([A.x.fini, B.x.fini, A.x.rompu, B.x.rompu, A.x.recus > a + 60, B.x.recus > b + 60, A.s.present, B.s.present]).toEqual(['', '', 0, 0, true, true, true, true])
}, 60000)
it('le serveur ne revient jamais : les deux joueurs sont prévenus', async () => { const { A, B } = await combat(); for (const k of ['alice', 'bob']) coupe(lignes[k], false); await passe(175000); expect([A.x.fini, B.x.fini]).toEqual(['injoignable', 'injoignable']) }, 60000)
