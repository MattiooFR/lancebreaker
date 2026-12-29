/** Page d'essai du son : un bouton par bruit, des scénarios joués par le vrai moteur, et leur rendu hors ligne pour les mesures. */
import type { Ambiance, Espece, Piste, Reaction, Sol, Son, Surface, V3 } from '../audio/index'
import { Moteur } from '../audio/moteur'

const racine = new URL('son/', document.baseURI).href
type Pas = (s: Son, t: number, dt: number) => void
interface Scenario { duree: number; pas: () => Pas }

/** Une fois, à l'instant voulu. */
const une = () => { const faits = new Set<string>(); return (t: number, quand: number, cle: string, f: () => void) => { if (t >= quand && !faits.has(cle)) { faits.add(cle); f() } } }
/** Les quatre temps d'un galop : trois appuis rapprochés, un plus lourd, puis la suspension. */
function galop(sol: Sol, poids: number) {
  let phase = 0; const T = [0, 0.17, 0.27, 0.44], F = [0.7, 0.78, 0.74, 1]
  return (s: Son, pos: V3, v: number, dt: number) => {
    const avant = phase; phase += dt * Math.min(2.25, 0.9 + v * 0.1)
    for (let k = Math.floor(avant); k <= Math.floor(phase); k++) for (let i = 0; i < 4; i++) { const q = k + T[i]; if (q >= avant && q < phase) s.sabot([pos[0] + (i % 2 ? 0.25 : -0.25), 0, pos[2] + (i > 1 ? -0.7 : 0.7)], F[i] * Math.min(1, 0.35 + v / 16), sol, poids) }
  }
}
interface Passe { sol?: Sol; ma?: Espece; sa?: Espece; amb?: Ambiance; sur?: Surface; brise?: boolean; glisse?: boolean; rate?: boolean; lent?: boolean; moi?: boolean; force?: number; apres?: (s: Son, t: number, f: ReturnType<typeof une>) => void }
const POIDS: Record<Espece, number> = { cheval: 650, poney: 240, vache: 680, taureau: 900 }
/** Une passe d'armes complète : attente, tambours, « Laissez aller », galop, choc, retombée. */
function passe(o: Passe): () => Pas {
  return () => {
    const f = une(), g1 = galop(o.sol ?? 'boue', POIDS[o.ma ?? 'cheval']), g2 = galop(o.sol ?? 'boue', POIDS[o.sa ?? 'cheval'])
    let zj = 45, za = -45, v = 0, choc = 0, k = 1
    return (s, t, dt) => {
      f(t, 0, 'a', () => { s.tribunes([-14, 4, 0], [14, 4, 0]); s.casque(0); s.ambiance(o.amb ?? 'aube'); s.foule(0.35); s.respiration(0.2); s.musique('tension', 1) })
      f(t, 1, 'v', () => s.casque(1)); f(t, 1.9, 'l', () => s.annonce('a-vos-lances')); f(t, 2.6, 't', () => s.tambours(true))
      f(t, 3.4, 'g', () => s.geste('lance-abaisse')); f(t, 5.2, 'h', () => { s.annonce('laissez-aller'); s.foule(0.75) }); f(t, 6.0, 'c', () => s.cri([0, 1.6, zj - 1], o.ma ?? 'cheval'))
      const part = t > 6.1
      if (part && !choc) v = Math.min(14, v + dt * 4.2)
      if (choc) v = Math.max(3, v - dt * 3)
      const ecart = zj - za
      if (o.lent && !choc && ecart < 7 && ecart > 0) k = Math.max(0.12, k - dt * 5)
      if (o.lent && choc && t > choc + 1.6) k = Math.min(1, k + dt * 1.6)
      s.ralenti(k)
      zj -= v * dt * k; za += v * dt * k
      const moi: V3 = [-0.9, 2.3, zj], lui: V3 = [0.9, 2.2, za]
      s.auditeur(moi, [0.12, 0, -1], [0, 1, 0])
      if (v > 0) { g1(s, [-0.9, 0, zj], v * k, dt); if (t < 14) g2(s, [0.9, 0, za], v * k, dt) }
      const effort = Math.min(1, v / 14)
      s.allure('joueur', [-0.9, 1.4, zj], v, o.ma ?? 'cheval', effort)
      if (t < 15) s.allure('adversaire', [0.9, 1.4, za], v, o.sa ?? 'cheval', effort)
      s.respiration(choc ? 0.85 : 0.2 + effort * 0.55)
      if (!choc && ecart < 2.6 && part) {
        choc = t; s.tambours(false)
        if (!o.rate) {
          const sur = o.sur ?? 'ecu', F = o.force ?? 1
          s.impact(o.moi ? [moi[0] + 0.1, moi[1] - 0.1, moi[2] - 0.3] : [lui[0] - 0.4, 1.7, lui[2] - 0.2], { force: F, sur, glisse: !!o.glisse, brise: o.brise ?? true, arme: 'lance' })
          s.respiration(0.9, true); if (o.moi && sur === 'casque') s.sonne(1)
        }
      }
      if (choc) {
        o.apres?.(s, t - choc, f)
        f(t, choc + 5, 'fin', () => { s.foule(0.3); s.musique(null, 2) })
      }
    }
  }
}
const SCENARIOS: Record<string, Scenario> = {
  'Passe : lance brisée sur l’écu': { duree: 17, pas: passe({ apres: (s, t, f) => { f(t, 0.02, 'r', () => { s.reaction('choc'); s.foule(1) }); f(t, 1.0, 'cl', () => s.reaction('clameur')); f(t, 0.9, 'an', () => s.annonce('lance-brisee')) } }) },
  'Au ralenti : désarçonné': { duree: 20, pas: passe({ lent: true, sur: 'plastron', sol: 'sable', amb: 'plomb', apres: (s, t, f) => { f(t, 0.02, 'r', () => s.reaction('choc')); f(t, 1.5, 'ch', () => s.chute([2, 0, -3], 1)); f(t, 2.6, 'an', () => { s.annonce('desarconne'); s.foule(1); s.reaction('clameur') }) } }) },
  'Reçu en plein heaume': { duree: 18, pas: passe({ moi: true, sur: 'casque', amb: 'pluie', apres: (s, t, f) => { f(t, 0.1, 'r', () => s.reaction('choc')); f(t, 1.4, 'an', () => s.annonce('au-heaume')) } }) },
  'Manqué': { duree: 16, pas: passe({ rate: true, sol: 'neige', amb: 'neige', apres: (s, t, f) => { f(t, 0.8, 'an', () => { s.annonce('manque'); s.reaction('huees') }) } }) },
  'Glissade sur le plastron': { duree: 16, pas: passe({ glisse: true, brise: false, sur: 'plastron', force: 0.7 }) },
  'En vache contre un taureau': { duree: 18, pas: passe({ ma: 'vache', sa: 'taureau', amb: 'plomb', sol: 'sable', apres: (s, t, f) => { f(t, 0.02, 'r', () => s.reaction('choc')); f(t, 1.1, 'an', () => { s.annonce('vache'); s.reaction('rires') }); f(t, 2.8, 'm', () => s.cri([-0.9, 1.4, 0], 'vache')) } }) },
  'À pied, à la masse et à l’épée': { duree: 15, pas: () => { const f = une(); return (s, t) => {
    f(t, 0, 'a', () => { s.auditeur([0, 1.7, 0], [0, 0, -1], [0, 1, 0]); s.ambiance('nuit'); s.emetteur('t1', 'torches', [-4, 2, -3]); s.emetteur('d1', 'drapeau', [6, 5, -6]); s.foule(0.6); s.casque(1); s.annonce('a-pied') })
    s.respiration(0.7)
    ;(['epee', 'masse', 'marteau', 'fleau', 'epee', 'masse'] as const).forEach((a, i) => { const q = 2.6 + i * 1.7; f(t, q, 's' + i, () => s.sifflement([0.4, 1.6, -1], a, 0.9)); f(t, q + 0.3, 'i' + i, () => s.impact([0.1, 1.5, -1.3], { force: 0.55 + (i % 3) * 0.15, sur: i === 5 ? 'casque' : i % 2 ? 'plastron' : 'ecu', glisse: i === 4, brise: false, arme: a })) })
    f(t, 13, 'c', () => s.chute([0.5, 0, -2], 0.8)); f(t, 14, 'z', () => { s.emetteur('t1', 'torches', null); s.emetteur('d1', 'drapeau', null) }) } } },
  'Je tombe et je glisse': { duree: 9, pas: () => { const f = une(); return (s, t) => { f(t, 0, 'a', () => { s.auditeur([0, 1, 0], [0, 0, -1], [0, 1, 0]); s.casque(1); s.ambiance('aube'); s.foule(0.5); s.respiration(0.6) }); f(t, 1, 'c', () => { s.chute([0, 0.2, -0.4], 1); s.respiration(1, true); s.sonne(0.8); s.reaction('choc') }); if (t > 1.25 && t < 3.2) s.frottement([0, 0.1, -0.5], 7 * (1 - (t - 1.25) / 1.95)) } } },
  'Menu, puis victoire': { duree: 22, pas: () => { const f = une(); return (s, t) => { f(t, 0, 'a', () => s.musique('menu', 1)); f(t, 6, 'i', () => s.interface('survol')); f(t, 6.6, 'v', () => s.interface('valide')); f(t, 8, 'w', () => { s.musique('victoire', 0.6); s.annonce('victoire'); s.foule(0.9) }); f(t, 9.5, 'cl', () => s.reaction('clameur')); f(t, 19, 'z', () => s.foule(0)) } } },
  'Les chocs un par un, tête nue': { duree: 24, pas: () => { const f = une(); return (s, t) => {
    f(t, 0, 'a', () => { s.auditeur([0, 1.7, 0], [0, 0, -1], [0, 1, 0]); s.casque(0) })
    ;(['ecu', 'plastron', 'casque', 'barriere', 'monture'] as const).forEach((sur, i) => { f(t, 0.5 + i * 2.6, 'b' + i, () => s.impact([0.3, 1.5, -2], { force: 1, sur, glisse: false, brise: true, arme: 'lance' })) })
    ;(['ecu', 'plastron', 'casque'] as const).forEach((sur, i) => { f(t, 13.6 + i * 2, 'n' + i, () => s.impact([0.3, 1.5, -2], { force: 0.6, sur, glisse: i === 1, brise: false, arme: 'lance' })) })
    f(t, 20, 'c', () => s.chute([0.5, 0, -2.5], 1)) } } },
  'Galops : boue, sable, neige, poney, taureau': { duree: 21, pas: () => {
    const f = une(), L = [['boue', 'cheval'], ['sable', 'cheval'], ['neige', 'cheval'], ['sable', 'poney'], ['boue', 'taureau']] as [Sol, Espece][], G = L.map(([s, e]) => galop(s, POIDS[e]))
    return (s, t, dt) => { f(t, 0, 'a', () => { s.auditeur([0, 2.3, 0], [0, 0, -1], [0, 1, 0]); s.casque(0) }); const i = Math.min(4, Math.floor(t / 4.2)); if (t % 4.2 < 3.7) { G[i](s, [0, 0, 0], 13, dt); s.allure('joueur', [0, 1.4, 0], 13, L[i][1], 0.8) } } } },
  'Tout à la fois (épreuve du limiteur)': { duree: 6, pas: () => { let n = 0; return (s, t) => { if (t === 0) { s.foule(1); s.casque(0) } if (t > 0.5 + n * 0.12 && n < 34) { n++; s.impact([Math.sin(n), 1.6, -1.2], { force: 1, sur: (['ecu', 'casque', 'plastron', 'barriere'] as const)[n % 4], glisse: n % 3 === 0, brise: true, arme: 'lance' }); if (n % 5 === 0) { s.chute([1, 0, -1], 1); s.reaction('clameur') } } } } },
}

// ------------------------------------------------------------------ rendu hors ligne, appelé par scripts/son.mjs
async function rendre(nom: string, sr = 48000): Promise<{ sr: number; g: string; d: string; journal: unknown[] }> {
  const sc = SCENARIOS[nom], ctx = new OfflineAudioContext(2, Math.ceil(sc.duree * sr), sr)
  const m = new Moteur(racine); await m.ouvrir(); await m.brancher(ctx)
  // Hors ligne, rien n'attend un chargement : tout est prêt avant le premier pas.
  for (const n of Object.keys(m.banque.fiches)) await m.banque.charger(ctx, n)
  const pas = sc.pas(), h = 1024 / sr, journal: unknown[] = []
  const tic = (t: number, dt: number) => { pas(m, t, dt); m.avance(); if (Math.round(t / h) % 24 === 0) journal.push(m.mesures()) }
  tic(0, 0)
  for (let i = 1; i * h < sc.duree; i++) void ctx.suspend(i * h).then(() => { try { tic(i * h, h) } finally { void ctx.resume() } })
  const b = await ctx.startRendering()
  const code = (c: number) => { const x = b.getChannelData(c), o = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s) }
  return { sr, g: code(0), d: code(1), journal }
}
/** Ce que ce navigateur entend de chaque fichier : retard du décodeur et niveau. */
async function controler() {
  const ctx = new OfflineAudioContext(2, 128, 48000), m = new Moteur(racine); await m.ouvrir()
  const r: Record<string, unknown> = {}
  for (const n of Object.keys(m.banque.fiches)) {
    const p = await m.banque.charger(ctx, n)
    if (!p) { r[n] = 'ILLISIBLE'; continue }
    const d = p.tampon.getChannelData(0), sr = p.tampon.sampleRate
    const retards = p.fiche.v.map(([a, l]) => { const i0 = Math.floor(Math.max(0, a + p.decal) * sr), i1 = Math.min(d.length, i0 + Math.floor(l * sr)); let k = 0; for (let i = i0; i < i1; i++) k = Math.max(k, Math.abs(d[i])); for (let i = i0; i < i1; i++) if (Math.abs(d[i]) > k * 0.25) return +(((i - i0) / sr) * 1000).toFixed(1); return -1 })
    let saut = 0
    if (p.fiche.b) { const a = Math.round(p.fiche.b[0] * sr), z = Math.round(p.fiche.b[1] * sr); let pente = 0; for (let i = a + 1; i < a + 2000; i++) pente = Math.max(pente, Math.abs(d[i] - d[i - 1])); saut = +(Math.abs(d[a] - d[z - 1]) / (pente || 1)).toFixed(2) }
    r[n] = { duree: +p.tampon.duration.toFixed(3), decal: +(p.decal * 1000).toFixed(1), ms: retards, ...(p.fiche.b ? { saut } : {}) }
  }
  return r
}
Object.assign(window, { __rendre: rendre, __controler: controler, __scenarios: Object.keys(SCENARIOS) })

// ------------------------------------------------------------------ page
const m = new Moteur(racine), el = (id: string) => document.getElementById(id)!, etat = el('etat')
await m.ouvrir()
const partir = async () => { await m.demarrer(); etat.textContent = 'Son en marche.' }
const bouton = (ou: HTMLElement, texte: string, f: (b: HTMLButtonElement) => void) => { const b = document.createElement('button'); b.textContent = texte; b.onclick = async () => { await partir(); f(b) }; ou.append(b); return b }
let cours: { id: number; b: HTMLButtonElement } | null = null
const stop = () => { if (!cours) return; cancelAnimationFrame(cours.id); cours.b.classList.remove('on'); cours = null; m.repos(); m.foule(0); m.musique(null, 1); m.casque(casqueVoulu); etat.textContent = 'Son en marche.' }
let casqueVoulu = 0
for (const [nom, sc] of Object.entries(SCENARIOS)) bouton(el('scenarios'), nom, b => {
  const meme = cours?.b === b; stop(); if (meme) return
  b.classList.add('on'); etat.textContent = 'Chargement…'
  void m.preparer().then(() => {
    const pas = sc.pas(), t0 = m.ctx!.currentTime; let avant = 0
    cours = { id: 0, b }
    const tour = () => { if (!cours || cours.b !== b) return; const t = m.ctx!.currentTime - t0; pas(m, t, Math.min(0.1, t - avant)); avant = t; etat.textContent = `${nom} : ${t.toFixed(1)} s`; if (t > sc.duree) stop(); else cours.id = requestAnimationFrame(tour) }
    tour()
  })
})
const regle = (nom: string, v: number, f: (x: number) => void) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.01'; i.value = String(v); l.append(nom, i); i.oninput = async () => { await partir(); f(+i.value) }; el('reglages').append(l) }
for (const c of ['general', 'effets', 'musique', 'voix'] as const) regle('Volume ' + c, 1, x => { m.volume[c] = x })
regle('Casque (0 tête nue, 1 visière fermée)', 0, x => { casqueVoulu = x; m.casque(x) })
regle('Vitesse du temps', 1, x => m.ralenti(Math.max(0.05, x)))
regle('Excitation de la foule', 0, x => m.foule(x)); regle('Effort du chevalier', 0, x => m.respiration(x === 0 ? -1 : x)); regle('Étourdissement', 0, x => m.sonne(x))

const P: V3 = [0.6, 1.5, -1.8], fam = el('familles')
const groupe = (titre: string, faire: (d: HTMLElement) => void) => { const h = document.createElement('h2'), d = document.createElement('div'); h.textContent = titre; d.className = 'g'; fam.append(h, d); faire(d) }
groupe('Sabots', d => { for (const s of ['boue', 'sable', 'neige'] as Sol[]) for (const [n, kg] of [['cheval', 650], ['poney', 240], ['taureau', 900]] as const) bouton(d, `${s}, ${n}`, () => { for (let i = 0; i < 4; i++) setTimeout(() => m.sabot([0.6, 0, -1.8], 0.8, s, kg), [0, 85, 135, 220][i] * 1.4) }) })
groupe('Montures', d => { for (const e of ['cheval', 'poney', 'vache', 'taureau'] as Espece[]) bouton(d, `cri : ${e}`, () => m.cri(P, e)) })
groupe('Chocs de lance', d => { for (const sur of ['ecu', 'plastron', 'casque', 'monture', 'barriere'] as Surface[]) for (const brise of [true, false]) bouton(d, sur + (brise ? ', brisée' : ''), () => m.impact(P, { force: brise ? 1 : 0.6, sur, glisse: false, brise, arme: 'lance' })); bouton(d, 'glissade', () => m.impact(P, { force: 0.7, sur: 'plastron', glisse: true, brise: false, arme: 'lance' })); bouton(d, 'chute', () => m.chute([0.6, 0, -2], 1)) })
groupe('Armes', d => { for (const a of ['epee', 'masse', 'marteau', 'fleau']) { bouton(d, a + ' : siffle', () => m.sifflement(P, a, 0.9)); bouton(d, a + ' : frappe', () => m.impact(P, { force: 0.8, sur: 'plastron', glisse: false, brise: false, arme: a })) } })
groupe('Chevalier', d => { for (const g of ['lance-abaisse', 'lance-grince', 'visiere-ferme', 'visiere-ouvre'] as const) bouton(d, g, () => m.geste(g)); bouton(d, 'coup reçu, souffle coupé', () => m.respiration(0.8, true)); bouton(d, 'sonné', () => m.sonne(1)) })
groupe('Foule et cour', d => { for (const r of ['clameur', 'choc', 'rires', 'huees', 'applaudissements'] as Reaction[]) bouton(d, r, () => m.reaction(r)); bouton(d, 'trompettes', () => m.trompettes()); let on = false; bouton(d, 'tambours', b => { on = !on; b.classList.toggle('on', on); m.tambours(on) }) })
groupe('Héraut', d => { for (const k of Object.keys(m.banque.fiches).filter(x => x.startsWith('heraut-'))) bouton(d, k.slice(7), () => m.annonce(k.slice(7))) })
groupe('Musiques', d => { for (const p of ['menu', 'tension', 'victoire', 'amere'] as Piste[]) bouton(d, p, () => m.musique(p, 1.5)); bouton(d, 'silence', () => m.musique(null, 1.5)) })
groupe('Ambiances', d => { for (const a of ['aube', 'plomb', 'pluie', 'neige', 'nuit'] as Ambiance[]) bouton(d, a, () => m.ambiance(a)) })
groupe('Interface', d => { for (const i of ['survol', 'valide', 'retour', 'forge'] as const) bouton(d, i, () => m.interface(i)) })
