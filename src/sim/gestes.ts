// Les gestes du cavalier : ce que son corps essaie de faire à chaque instant. Rien n'est enregistré : chaque geste est une intention
// (où mettre les mains, les pieds, la tête) recalculée d'après ce qui lui arrive vraiment ; les muscles, limités, font ce qu'ils peuvent.
import { add, axe, clamp, conj, cross, dot, ID, irot, len, lerp, mad, mix3, mul, norm, qexp, qmul, regard, rot, rx, ry, rz, slerp, smooth, sub, vers, type Q, type V3 } from './math'
import { borne, DIR, IO, membre, OS, PLI, TETE } from './pose'
import { MONTURES } from './allure'
import { bruit, ROULIS, type Cote, type Joute } from './joute'
import { combat, croise } from './duel'
import { LICE } from './modele'
import { descente } from './descente'
/** en selle : assis, encaisse, vacille, accroche, victoire ; en l'air : vole ; au sol : traine, roule, souffle, retourne, quatre, genou, debout, redresse, assis, inerte ; à outrance : garde (voir duel.ts), descend (voir descente.ts) */
export type Geste = 'assis' | 'encaisse' | 'vacille' | 'accroche' | 'victoire' | 'vole' | 'traine' | 'roule' | 'souffle' | 'retourne' | 'quatre' | 'genou' | 'debout' | 'redresse' | 'assoit' | 'inerte' | 'garde' | 'descend'
export interface Pied { p: V3; de: V3; vers: V3; u: number; /** pas d'attaque : sa propre vitesse */ v?: number; /** à pied (voir appuis.ts) : hauteur du pas ; direction du soleret, au départ et à l'arrivée ; `fixe` : il ira là où on l'a envoyé */ h?: number; l?: number; l0?: number; l1?: number; fixe?: boolean }
/** ce que le corps entier s'efforce d'atteindre au sol : hauteur du bassin, redressement. `porte` : part du poids que jambes et bras soulèvent */
export interface Effort { p: V3 | null; qb: Q | null; qt: Q | null; porte: number; couple: number; /** vitesse voulue du bassin */ v?: V3; /** rotation voulue du bassin et du buste (rad/s) : le corps suit le geste au lieu de courir derrière */ wb?: V3; wt?: V3; /** poussée la plus forte des jambes, m/s² */ elan?: number }
export const COTES = [['D', 1], ['G', -1]] as const
const N = OS.length, L = (n: string) => IO[n], H: V3 = [0, 1, 0]
export function bras(c: Cote, S: 'D' | 'G', cible: V3, pole: V3, axeMain: V3, adj: number) {
  const b = L('bras' + S), a = L('avant' + S), h = L('main' + S), but = add(cible, mul(norm(sub(cible, TETE[b])), -adj * .5)), [q1, an] = membre('bras' + S, 'avant' + S, but, pole), q2 = axe(PLI['avant' + S], clamp(an, -.05, 2.45)), Q2 = qmul(q1, q2)
  c.cible[b] = q1; c.cible[a] = q2; const fd = rot(Q2, DIR[a]), g = norm(axeMain), r0 = regard([0, 0, -1], mul(DIR[h], -1)), hd = mad(fd, g, -dot(fd, g)); const Q3 = qmul(regard(g, len(hd) < .15 ? [0, 1, 0] : mul(hd, -1)), conj(r0)); c.cible[h] = borne(qmul(conj(Q2), Q3), 1.0)
}
/** point du monde vu depuis un os, en coordonnées de repos */
const vu = (j: Joute, c: Cote, os: number, m: V3): V3 => add(TETE[os], irot(j.O(c.corps[os]), sub(m, j.P(c.corps[os]))))
export const main = (j: Joute, c: Cote, S: 'D' | 'G', m: V3, pole: V3, adj = .1) => { const l = vu(j, c, 2, m); bras(c, S, l, pole, norm(sub(l, TETE[L('avant' + S)])), adj) }
/** cheville posée en un point du monde, genou tourné vers `pole` (monde) */
export function pied(j: Joute, c: Cote, S: 'D' | 'G', m: V3, pole: V3, cap: Q, flex = 0) { const qb = j.O(c.corps[0]), [q, a] = membre('cuisse' + S, 'tibia' + S, vu(j, c, 0, m), irot(qb, pole)), t = axe(PLI['tibia' + S], clamp(a, 0, 2.3)); c.cible[L('cuisse' + S)] = q; c.cible[L('tibia' + S)] = t; c.cible[L('pied' + S)] = borne(qmul(conj(qmul(qb, qmul(q, t))), qmul(cap, rx(flex))), .7) }
/** la tête se tourne vers une direction du monde, dans la limite du cou */
export function tete(c: Cote, qt: Q, dir: V3, f = 1, max = 1.15) { const r = borne(qmul(conj(qt), regard(norm(dir))), max), t = borne(slerp(ID, r, f), max); c.cible[3] = slerp(ID, t, .45); c.cible[4] = qmul(conj(c.cible[3]), t) }
export const dosDroit = (c: Cote, rel: Q) => { c.cible[1] = slerp(ID, rel, .5); c.cible[2] = qmul(conj(c.cible[1]), rel) }

// ---------------------------------------------------------------- en selle
export function enSelle(j: Joute, c: Cote) {
  const F = c.face, k = c.cmd, C = c.cible, t = j.t, g = c.graine, a = j.cotes[1 - c.i], qb = j.O(c.corps[0]), qt = j.O(c.corps[2]), bal = c.bal, court = c.arme.avant < 1.5, dan = c.danger, vic = c.geste === 'victoire' ? c.tG : -1, w = smooth(1, 7, c.vit)
  // buste : penché vers l'avant quand la lance se couche, retenu au moment du choc ; il respire et suit la monture avec un léger retard
  const souffle = Math.sin(c.haleine) * (.010 + .016 * c.essouffle), pen = -.05 - .12 * c.abaisse - .05 * w + .10 * c.leve + bal.tangage * -.35 + c.secousse + souffle - c.bal.cabre * .55 + .16 * c.epuise, rl = -k.penche * .36 - (court ? -.30 : -ROULIS) * c.abaisse - clamp(c.theta, -.9, .9) * -.35, vire = vic > .7 ? smooth(.7, 1.5, vic) * smooth(6, 4.6, vic) : 0
  const lac = (court ? .55 : .16) * c.abaisse - .05 + vire * .62, Q0 = qmul(F, qmul(ry(lac), qmul(rz(rl + bruit(t * 1.3, g) * .012), rx(pen + bruit(t, g + 3) * .012)))), rel = borne(qmul(conj(qb), Q0), 1); dosDroit(c, rel)
  // regard : l'adversaire, puis le point où il est tombé
  const tp = j.P(c.corps[4]), ta = add(j.P(a.corps[a.etat === 'selle' ? 4 : 0]), [0, .1, 0]), va = sub(ta, tp), d = len(va), devant = dot(va, rot(F, [0, 0, -1])), ordre = rot(F, rot(qmul(ry(k.regard[0]), rx(k.regard[1])), [0, 0, -1])), droit = rot(F, [0, -.06, -1]); let dir = ordre
  if (devant > .5) dir = norm(mix3(ordre, mul(va, 1 / d), .6)); else if (vire > 0 || c.dernier > 0 && a.etat !== 'selle' && dan < .5) dir = norm(mix3(droit, mul(va, 1 / d), Math.max(vire, .25))); const sec = c.sonne > .3 ? .5 * c.sonne : 0; dir = norm(add(dir, [bruit(t * .6, g + 21) * .035 + sec * bruit(t * 1.1, g), bruit(t * .8, g + 33) * .03 - sec * .5 - .25 * c.epuise + c.leve * -.10, 0])); tete(c, Q0, dir)
  // main droite : lance dressée sur la cuisse, couchée sous l'aisselle, ou levée au ciel
  const ab = c.abaisse, haut: V3 = [c.port, 1.10, -.30], bas: V3 = court ? [-.20, 1.42, -.40] : c.appui, mi = Math.sin(Math.PI * ab), cible: V3 = add(mix3(haut, bas, smooth(0, 1, ab)), [.05 * mi, .08 * mi, -.06 * mi]), leve = vic > 1.2 ? smooth(1.2, 1.7, vic) * smooth(5.4, 4.4, vic) : 0, ciel: V3 = [.33, 1.84 + .07 * Math.sin(vic * 9) * smooth(1.6, 2, vic), -.12]
  c.chemin = cible; if (c.tient) { const cb = mix3(cible, ciel, leve), pole = norm(mix3(mix3([.55, -.35, .8], [1, -.28, .42], ab), [.8, -.3, .3], leve)); bras(c, 'D', cb, pole, irot(Q0, c.dirLance), .085) } else if (!c.prises[0]) { const repos: V3 = [.27, 1.03 + .02 * Math.sin(c.haleine), -.27]; bras(c, 'D', mix3(repos, ciel, leve), [.7, -.4, .7], [-.2, .2, -1], .06) }
  if (!c.prises[1]) { const gl: V3 = [lerp(-.10, -.15, c.leve), lerp(1.10, 1.24, c.leve) + bal.hoche * .06, -.36]; bras(c, 'G', add(gl, [0, bruit(t * 1.1, g + 9) * .006, 0]), [-1, -.55, .35], [.25, .25, -1], .08) }
  c.poids.fill(1); for (const n of ['brasD', 'avantD', 'mainD']) c.poids[L(n)] = 1.25
  // déséquilibre : la main cherche l'arçon ou la crinière, s'y agrippe, tire
  for (const [S, q] of COTES) { const i = q > 0 ? 0 : 1, v = c.veutPrise[i]; if (!v) continue; const m = add(j.P(v.corps), rot(j.O(v.corps), v.local)), l = vu(j, c, 2, m), ep = TETE[L('bras' + S)], tire = c.prises[i] ? .34 * c.effort : 0; bras(c, S, mad(l, sub(l, ep), -tire), [q * .7, -.5, .6], norm(sub(l, ep)), .06); for (const n of ['bras', 'avant', 'main']) c.poids[L(n + S)] = 1.3 }
  jambes(j, c, qb); if (c.sonne > .5) { c.poids[3] = c.poids[4] = lerp(1, .3, c.sonne) } void qt; void C
}
function jambes(j: Joute, c: Cote, qb: Q) {
  const qm = j.O(c.tronc), pm = j.P(c.tronc), pb = j.P(c.corps[0]), M = j.t ? { p: pm, q: qm } : { p: add([c.voie, 0, c.z], rot(c.face, c.C)), q: c.face }
  COTES.forEach(([S, s], i) => { let r = sub(c.hanches[i], c.C); const lutte = c.geste === 'accroche'; if (!c.etriers[i]) { const h = clamp(Math.abs(c.theta), .4, 1.2) * Math.sign(c.theta) * .35; r = [Math.sin(h) * (c.assiette + .02) + s * .10, Math.cos(h) * (c.assiette - .02), c.siege[2] - c.C[2] + .26] } else if (lutte) r = add(r, [0, -.10 * c.effort, 0]); const et = add(M.p, rot(M.q, r)), loc = add(irot(qb, sub(et, pb)), TETE[0]), ge = c.etriers[i] && !lutte ? add(M.p, rot(M.q, sub(c.genoux[i], c.C))) : null, pole: V3 = ge ? sub(add(irot(qb, sub(ge, pb)), TETE[0]), TETE[L('cuisse' + S)]) : [s * .62, .1, -1], [q, a] = membre('cuisse' + S, 'tibia' + S, [loc[0], Math.max(loc[1], .1), loc[2]], pole); c.cible[L('cuisse' + S)] = q; c.cible[L('tibia' + S)] = axe(PLI['tibia' + S], clamp(a, 0, 2.2)); const jt = qmul(q, c.cible[L('tibia' + S)]); c.cible[L('pied' + S)] = borne(qmul(conj(jt), qmul(rz(s * -.06), qmul(ry(-s * .22), rx(.10)))), .6) })
}

// ---------------------------------------------------------------- en l'air
export function enLair(j: Joute, c: Cote) {
  const C = c.cible, t = j.t, g = c.graine, T = c.tEtat, b = c.corps[2], p = j.P(c.corps[0]), qt = j.O(b), v = j.V(b, j.P(b)), h = Math.max(.02, p[1] - .2), tti = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 19.6 * h))) / 9.81, vh: V3 = [v[0], 0, v[2]]
  const sol: V3 = [p[0] + vh[0] * tti * .7, 0, p[2] + vh[2] * tti * .7], s = irot(qt, norm(sub(sol, j.P(b)))), dos = clamp(s[2], -1, 1), boule = smooth(.42, .16, tti) * (.4 + .6 * c.volonte), panique = smooth(.05, .16, T) * (1 - boule), tenu = c.traine >= 0
  for (const [S, q] of COTES) { // les bras moulinent, puis partent vers le sol ; si le dos arrive en premier, ils se replient sur la tête
    const mo = t * 10 + q * 1.4 + g, ep = TETE[L('bras' + S)], r: V3 = [q * (.46 + .10 * Math.sin(mo)), 1.50 + .30 * Math.cos(mo), -.10 + .34 * Math.sin(mo)], pare: V3 = add(ep, add(mul(s, .47), [q * .10, 0, -.08])), garde: V3 = [q * .13, 1.60, -.24], but = mix3(pare, garde, smooth(.15, .7, dos))
    bras(c, S, mix3(but, r, panique * .85), [q, -.2, .8], norm(add(s, [0, .2, -.3])), .12)
    const pe = Math.sin(t * 8 + q * 1.3 + g), pl = lerp(.55 + .45 * pe, 1.45, boule), ge = lerp(.65 - .45 * pe, 1.75, boule); C[L('cuisse' + S)] = qmul(rx(pl), rz(q * lerp(.30, .10, boule))); C[L('tibia' + S)] = axe(PLI['tibia' + S], ge); C[L('pied' + S)] = rx(-.25) }
  dosDroit(c, qmul(rx(lerp(clamp(-dos * .5, -.35, .45), -.75, boule)), rz(clamp(s[0], -1, 1) * -.25))); if (dos > .25) { const r = qexp([-.55 * (.5 + .5 * boule), 0, 0]); C[3] = r; C[4] = r } else tete(c, qt, sub(sol, j.P(c.corps[4])), .9)
  c.poids.fill(lerp(.55, .8, boule)); for (const n of ['brasD', 'brasG', 'avantD', 'avantG']) c.poids[L(n)] = .85; if (tenu) c.poids[L('cuisse' + 'DG'[c.traine])] = .25
}

// ---------------------------------------------------------------- au sol
const passe = (c: Cote, g: Geste) => { c.geste = g; c.tG = 0 }
/** axe du corps (bassin vers tête) à plat, et direction du ventre */
const couche = (j: Joute, c: Cote) => { const qt = j.O(c.corps[2]), u = rot(qt, H), f = rot(qt, [0, 0, -1]), t = sub(j.P(c.corps[4]), j.P(c.corps[0])); let h: V3 = [t[0], 0, t[2]]; if (len(h) < .12) h = [u[0], 0, u[2]]; return { u, f, h: norm(len(h) < .02 ? [1, 0, 0] : h) } }
/** corps incliné de `be` depuis la verticale vers `h` : 0 debout, π/2 à plat ventre, −π/2 sur le dos */
export const incline = (h: V3, be: number): Q => regard(add(mul(h, Math.cos(be)), [0, -Math.sin(be), 0]), add(mul(h, Math.sin(be)), [0, Math.cos(be), 0]))
export function auSol(j: Joute, c: Cote, dt: number) {
  const C = c.cible, t = j.t, g = c.graine, r = c.hasard, E = c.efforts, pb = j.P(c.corps[0]), pt = j.P(c.corps[2]), qt = j.O(c.corps[2]), v = j.V(c.corps[2], pt), vi = len(v), A = couche(j, c), u = bruit(t * .8, g), u2 = bruit(t * 1.1, g + 5), so = c.sonne
  E.p = E.qb = E.qt = null; E.porte = 0; E.v = E.elan = E.wb = E.wt = undefined; if (c.jambesLibres && c.geste !== 'garde') croise(j, c, false); c.poids.fill(1)
  // à outrance, tant qu'il vit et tient sur ses jambes, il se relève, et vite
  if (j.outrance && !c.duel.mort) { c.plan = c.duel.coupe & 24 ? 'assoit' : 'debout'; c.essais = Math.min(c.essais, 1); if (c.geste === 'inerte') passe(c, 'souffle'); if (c.geste !== 'garde' && c.geste !== 'descend') c.tG += dt * .45 } const T = c.tG
  if (c.etat === 'ko' && c.geste !== 'inerte' && (vi < 2.5 || c.tEtat > 1)) passe(c, 'inerte')
  else if (c.traine >= 0) { if (c.geste !== 'traine') passe(c, 'traine') } else if (c.geste === 'vole' || c.geste === 'traine') passe(c, 'roule')
  const G = c.geste; if (G === 'descend') { if (descente(j, c, dt)) passe(c, 'garde'); else if (T > 3.2) { c.descente = null; passe(c, 'roule') } return }
  if (G === 'inerte') { for (let i = 1; i < N; i++) C[i] = slerp(ID, C[i], .995); c.poids.fill(.10); c.poids[3] = c.poids[4] = .03; return }
  if (G === 'traine' || G === 'roule') { // pelote : menton rentré, bras sur la tête, genoux remontés ; mollit quand l'élan meurt
    const e = smooth(.8, 3.5, vi), f = lerp(.18, .75, e), libre = G === 'traine'; for (const [S, q] of COTES) { const prend = libre && c.traine === (q > 0 ? 0 : 1), se = Math.sin(t * 9 + q); bras(c, S, libre ? [q * .30, 1.62 + .1 * se, -.10] : add([q * .15, 1.50, -.26], [0, .05 * u2, .04 * se]), [q, -.5, .5], [-q * .5, .6, -.4], .1); C[L('cuisse' + S)] = qmul(rx(prend ? .15 : lerp(.5, 1.25, e) + .2 * se * +libre), rz(q * .16)); C[L('tibia' + S)] = axe(PLI['tibia' + S], prend ? .1 : lerp(.6, 1.5, e) + .3 * se * +libre); C[L('pied' + S)] = rx(-.2) }
    dosDroit(c, rx(-.55 * e - .08)); C[3] = C[4] = rx(-.38 * e); c.poids.fill(f); if (!libre && (vi < .9 && c.tEtat > .5 || T > 3.2)) passe(c, c.plan === 'inerte' ? 'inerte' : 'souffle'); return }
  if (G === 'souffle') { // le souffle coupé : on se tient où ça fait mal, on geint, on roule de la tête
    const m = smooth(.15, .9, T), eff = Math.sin(c.haleine); recroqueville(j, c, m, eff, u, u2, A.f[1]); c.poids.fill(lerp(.14, .42, m)); if (T > .7 + 1.7 * r + so * 1.2) passe(c, c.plan === 'assoit' ? A.f[1] > .1 ? 'redresse' : 'retourne' : A.f[1] < -.55 ? 'quatre' : 'retourne'); return }
  if (G === 'retourne') { // rouler sur le ventre (ou sur le dos) en poussant du pied et du bras du dessus
    const veut = c.plan === 'assoit' ? 1 : -1, ax = A.h, but: V3 = [0, veut, 0], ang = Math.atan2(dot(cross(A.f, but), ax), dot(A.f, but)), /* l'écu bloque comme une cale : on roule du côté libre, quitte à faire le grand tour */ libre = c.plan === 'assoit' ? 1 : -1, encore = j.outrance && c.essais > 0, sens = c.sensRoule = (Math.abs(ang) > 2.6 || ang * libre < -1.1 ? libre : Math.sign(ang) || libre) * (encore && Math.abs(ang) > 1.2 ? -1 : 1), a = Math.sign(ang) === sens ? ang : 2.8 * sens, dehors = cross(ax, A.f) /* flanc */, haut = dehors[1] * sens
    // à outrance, on ne reste pas coincé : il s'écarte de la barrière, et pousse plus fort de l'autre côté au deuxième essai
    if (j.outrance && Math.abs(pb[0]) < .95 && Math.abs(pb[2]) < LICE + .5) { const s = Math.sign(pb[0]) || Math.sign(c.voie); for (const b of [c.corps[0], c.corps[2]]) j.pousse(b, [s * 170 * smooth(.95, .6, Math.abs(pb[0])), 0, 0]) }
    const force = (encore ? 1.7 : 1) * (190 + 130 * smooth(.6, 1.6, T) * (.6 + .4 * Math.sin(t * 7 + g))); E.couple = clamp(a * 130, -force, force) * smooth(0, .25, T); E.qt = null; const eff = smooth(0, .3, T); for (const [S, q] of COTES) { const dessus = rot(qt, [q, 0, 0])[1] * 1 > 0; bras(c, S, dessus ? [-q * .28, 1.30, -.42] : [q * .34, 1.62, -.16], [q, -.3, .6], [-q * .3, .2, -1], .1); C[L('cuisse' + S)] = qmul(rx(dessus ? 1.15 : .15), rz(q * (dessus ? -.35 : .1))); C[L('tibia' + S)] = axe(PLI['tibia' + S], dessus ? 1.35 : .3); C[L('pied' + S)] = rx(-.2) } void haut
    dosDroit(c, qmul(ry(-.25 * sens), rx(-.15))); C[3] = C[4] = ry(-.2 * sens); c.poids.fill(.7 * eff + .15); if (Math.abs(ang) < .55 || c.plan !== 'assoit' && T > .8 && Math.abs(ang) < lerp(1.6, 2.05, smooth(.9, 1.8, T)) /* sur le côté, un coude suffit pour pousser */) passe(c, c.plan === 'assoit' ? 'redresse' : 'quatre'); else if (T > 3) { c.essais++; if (c.essais > 2) c.plan = 'assoit'; passe(c, c.essais > 3 ? 'inerte' : j.outrance && !c.duel.mort ? 'retourne' : 'souffle') } return }
  if (G === 'quatre') { // à quatre pattes : les mains poussent, le bassin monte, la tête pend
    if (T < .02 || !c.sens) { c.sens = A.h; c.ancre = [pb[0], 0, pb[2]]; c.mains = COTES.map(([, q]) => add(add([pt[0], 0, pt[2]], mul(A.h, .20)), mul(cross(A.h, H), q * .24))) as [V3, V3] } const h = c.sens, dr = cross(h, H), m = smooth(0, 1.0, T), tr = .02 * bruit(t * 3, g)
    E.p = [c.ancre[0] + dr[0] * .03 * u, lerp(.24, .50, m) + tr, c.ancre[2] + dr[2] * .03 * u]; E.porte = .85 * m; E.qb = incline(h, lerp(1.5, 1.32, m)); E.qt = incline(h, lerp(1.5, 1.22, m) + .05 * u); E.couple = 1
    COTES.forEach(([S, q], i) => { const ec = Math.hypot(c.mains[i][0] - pt[0], c.mains[i][2] - pt[2]); if (ec > .62) c.mains[i] = add(add([pt[0], 0, pt[2]], mul(h, .18)), mul(dr, q * .24)); if (q > 0) main(j, c, S, add(c.mains[i], [0, .02, 0]), add(mul(dr, q * .2), irot(ID, [q * .8, .2, .8])), .1); else surEcu(c); const ge = add(add([pb[0], .10, pb[2]], mul(dr, q * .15)), mul(h, -.40)); pied(j, c, S, ge, h, incline(h, 1.45), -.5) })
    dosDroit(c, rx(.06 + .05 * Math.sin(c.haleine))); tete(c, qt, add(mul(h, .5 + .3 * smooth(1, 2, T)), [.25 * u2, -1 + .7 * smooth(.9, 1.8, T), .2 * u]), .8); c.poids.fill(lerp(.5, 1.05, m)); if (T > 1.3 + 1.2 * r + so) { if (pb[1] > .36) passe(c, 'genou'); else { c.essais++; passe(c, 'souffle'); if (c.essais > 2) c.plan = 'assoit' } } return }
  if (G === 'genou') { // un pied devant, main sur la cuisse, on se hisse
    const h = c.sens!, dr = cross(h, H), S1 = c.graine % 2 > 1 ? 1 : 0, m = smooth(0, .55, T), n = smooth(.35, 1.0, T); if (T < .02) c.pieds = COTES.map(([, q], i) => { const p = add(add([pb[0], .115, pb[2]], mul(dr, q * .15)), mul(h, i === S1 ? .34 : -.36)); return { p, de: j.P(c.corps[L('pied' + 'DG'[i])]), vers: p, u: i === S1 ? 0 : 1 } })
    E.p = [c.ancre[0] + h[0] * .06 * n, lerp(.50, .56, n), c.ancre[2] + h[2] * .06 * n]; E.porte = .92; E.qb = incline(h, lerp(1.32, .30, n)); E.qt = incline(h, lerp(1.22, .62, n) + .04 * u); E.couple = 1; avancePieds(c, dt, 2.4)
    COTES.forEach(([S, q], i) => { const P = c.pieds[i], av = i === S1; pied(j, c, S, av ? P.p : add(add([pb[0], .10, pb[2]], mul(dr, q * .15)), mul(h, -.42)), av ? add(h, [0, .5, 0]) : h, incline(h, av ? 0 : 1.2), av ? 0 : -.3); if (av) { const ge = j.P(c.corps[L('tibia' + S)]); main(j, c, S, add(ge, add([0, .13, 0], mul(h, -.05))), add(mul(dr, q), [0, .3, 0]), .08) } else if (q < 0) surEcu(c); else main(j, c, S, mix3(add(c.mains[i], [0, .02, 0]), add(pt, add(mul(dr, q * .38), add(mul(h, .15), [0, -.45, 0]))), smooth(.35, .9, T)), add(mul(dr, q), mul(h, -.6)), .1) })
    dosDroit(c, rx(-.10)); tete(c, qt, add(h, [.1 * u, -.5 + .3 * m, 0]), .8); c.poids.fill(1.1); if (T > 1.1 + .8 * r + .6 * so) { if (pb[1] > .40) passe(c, 'debout'); else { passe(c, 'souffle'); c.plan = 'assoit' } } return }
  if (G === 'debout') { debout(j, c, dt, u, u2); if (j.outrance && T > .95 && (c.geste as Geste) === 'debout') passe(c, 'garde'); return }
  if (G === 'garde') { if (c.sens) combat(j, c, dt); else passe(c, 'roule'); return }
  if (G === 'redresse' || G === 'assoit') { // s'asseoir en s'aidant des coudes, puis rester là, sonné
    if (T < .02 && G === 'redresse' || !c.sens) { c.sens = mul(A.h, -1); c.ancre = [pb[0], 0, pb[2]] } const h = c.sens!, dr = cross(h, H), m = G === 'assoit' ? 1 : smooth(0, 1.15, T), os = 1 - .35 * smooth(3, 7, T); E.qt = incline(h, lerp(-1.35, .16 + .10 * so, m) + .07 * u * os); E.qb = incline(h, lerp(-1.5, -.42, m)); E.couple = 1.1; E.p = [c.ancre[0], 0, c.ancre[2]]; E.porte = -1
    COTES.forEach(([S, q], i) => { const tient = i === (c.graine % 2 > 1 ? 1 : 0), genou = .50 + .12 * q * (tient ? 1 : -1); pied(j, c, S, add(add([pb[0], .115, pb[2]], mul(h, genou + (1 - m) * .2)), mul(dr, q * .19)), add([0, 1, 0], mul(dr, q * .25)), incline(h, 0)); if (tient || m < .8) main(j, c, S, add(add([pb[0], .04, pb[2]], mul(h, lerp(-.42, -.30, m))), mul(dr, q * .36)), add(mul(h, -1), mul(dr, q * .5)), .08); else if (so > .25 || T < 2.6) bras(c, S, add([q * .10, 1.70, -.17], [0, .02 * u2, 0]), [q, -.6, .1], [-q * .4, .8, -.2], .08); else main(j, c, S, add(j.P(c.corps[L('tibia' + S)]), [0, .10, 0]), add(mul(dr, q), [0, .3, 0]), .08) })
    dosDroit(c, rx(-.16)); const lev = smooth(2.2, 3.4, T) * (.5 + .5 * Math.sin(t * .5 + g)); tete(c, qt, add(add(h, mul(dr, .7 * bruit(t * .45, g + 2) * lev)), [0, lerp(-.9, -.05, lev), 0]), .85); c.poids.fill(lerp(.7, .95, m)); if (G === 'redresse' && T > 1.3) { if (rot(qt, H)[1] > .45) { passe(c, 'assoit'); j.note(c, 'releve') } else if (T > 2.6) { c.essais++; passe(c, c.essais > 2 ? 'inerte' : 'souffle') } } return }
}
/** l'avant-bras gauche tient l'écu et s'appuie dessus */
const surEcu = (c: Cote) => bras(c, 'G', [-.17, 1.12, -.36], [-1, -.5, .3], [.25, .25, -1], .08)
function recroqueville(j: Joute, c: Cote, m: number, eff: number, u: number, u2: number, ventre: number) {
  const C = c.cible, bl = c.blesse; for (const [S, q] of COTES) { const cote = bl ? bl.local[0] * q >= -.02 : q > 0, douleur: V3 = bl ? bl.tete ? [q * .09, 1.71, -.17] : [clamp(bl.local[0], -.17, .17) + q * .03, clamp(bl.local[1], 1.08, 1.42), Math.min(bl.local[2], -.17)] : [q * .06, 1.22, -.22], pose: V3 = [q * .42, 1.30 + .12 * u, -.22 + .10 * u2]; bras(c, S, mix3(pose, cote ? douleur : mix3(pose, [q * .10, 1.18, -.24], .7), m), [q, -.6, .4], [-q * .7, .1, -.5], .1); const pl = (.35 + .55 * m + .10 * u * q) * (ventre < -.3 ? .4 : 1); C[L('cuisse' + S)] = qmul(rx(pl), rz(q * .12)); C[L('tibia' + S)] = axe(PLI['tibia' + S], .4 + pl * .9); C[L('pied' + S)] = rx(-.2 + .15 * u2) }
  dosDroit(c, qmul(rx(-.10 - .28 * m + .05 * eff), ry(.10 * u))); C[3] = qmul(rx(-.12 * m + .05 * eff), ry(.35 * u2)); C[4] = qmul(rx(-.10 + .10 * u), rz(.15 * u2)); void j
}
export function avancePieds(c: Cote, dt: number, vite: number) { for (const f of c.pieds) if (f.u < 1) { f.u = Math.min(1, f.u + dt * (f.v ?? vite)); f.p = passage(f, 0); if (f.u >= 1) f.v = undefined } }
/** où passe un pied en l'air, `av` plus loin dans son pas */
export function passage(f: Pied, av: number): V3 { const u = Math.min(1, f.u + av), s = u * u * (3 - 2 * u), p = mix3(f.de, f.vers, s); p[1] = lerp(f.de[1], f.vers[1], s) + Math.sin(Math.PI * u) * (f.v ? .11 : .10); return p }
/** debout en titubant : le bassin dérive, les pieds rattrapent, les bras cherchent l'équilibre */
function debout(j: Joute, c: Cote, dt: number, u: number, u2: number) {
  const E = c.efforts, T = c.tG, t = j.t, g = c.graine, pb = j.P(c.corps[0]), qt = j.O(c.corps[2]), v = j.V(c.corps[0], pb), a = j.cotes[1 - c.i], m = smooth(0, 1.1, T), ivre = (.35 + .65 * c.sonne) * smooth(.6, 1.4, T) * lerp(1, .45, smooth(3, 9, T)); let h = c.sens!
  if (T > 2.2) { const va = sub(j.P(a.tronc), pb), w = norm([va[0], 0, va[2]]), an = Math.atan2(cross(h, w)[1], dot(h, w)); h = c.sens = norm(rot(ry(clamp(an, -1, 1) * vers(dt, 1.6)), h)) } const dr = cross(h, H), cap = regard(h)
  if (T < .02) { c.derive = [0, 0, 0]; j.note(c, 'releve') } const w: V3 = add(mul(h, bruit(t * .55, g + 3) * .30 + .06), mul(dr, bruit(t * .62, g + 8) * .26)); c.derive = mix3(c.derive, mul(w, ivre), vers(dt, .5)); const O = c.ancre; O[0] += c.derive[0] * dt; O[2] += c.derive[2] * dt; if (Math.abs(O[0]) < .45) O[0] = Math.sign(O[0] || c.voie) * .45
  const mi = mul(add(c.pieds[0].p, c.pieds[1].p), .5); E.p = [lerp(mi[0], O[0], .55 * m) + dr[0] * .03 * u, lerp(.56, .915, m) + .008 * Math.sin(c.haleine), lerp(mi[2], O[2], .55 * m) + dr[2] * .03 * u]; if (T < 1) { O[0] = lerp(O[0], mi[0], vers(dt, .3)); O[2] = lerp(O[2], mi[2], vers(dt, .3)) }
  E.porte = .95; const pen = .10 + .10 * c.sonne + (1 - m) * .5; E.qb = incline(h, lerp(.30, .03, m)); E.qt = qmul(incline(h, pen + .05 * u), rz(-.06 * u2 * (1 + ivre))); E.couple = 1.2; avancePieds(c, dt, 2.7)
  if (T > .15 && c.pieds.every(f => f.u >= 1)) { let pire = -1, pe = .13; COTES.forEach(([, q], i) => { const f = c.pieds[i], but = add(add([pb[0] + v[0] * .28, 0, pb[2] + v[2] * .28], mul(dr, q * .15)), mul(h, .02)), e = Math.hypot(but[0] - f.p[0], but[2] - f.p[2]); if (e > pe) { pe = e; pire = i } }); if (pire >= 0) { const f = c.pieds[pire], q = pire ? -1 : 1; f.de = [...f.p]; f.vers = add(add([pb[0] + v[0] * .42, .115, pb[2] + v[2] * .42], mul(dr, q * (.15 + .03 * ivre))), mul(h, .02)); f.u = 0 } }
  COTES.forEach(([S, q], i) => { const P = c.pieds[i]; pied(j, c, S, P.p, add(h, mul(dr, q * .15)), cap, P.u < 1 ? -.25 * Math.sin(Math.PI * P.u) : 0); const bal = clamp(dot(v, dr) * -.5 * q + .25 * ivre, 0, .6), se = (P.u < 1 ? Math.sin(Math.PI * P.u) : 0) * -.10, main0: V3 = [q * (.40 + .20 * bal), 1.02 + .30 * bal + .03 * u, -.12 + se], casque: V3 = [q * .11, 1.70, -.18], tient = i === (g % 2 > 1 ? 0 : 1) ? smooth(1.3, 1.9, T) * smooth(4.2, 3.2, T) * smooth(.05, .3, c.sonne + .2) : 0; bras(c, S, mix3(main0, casque, tient), [q * .7, -.5, .6], mix3([0, -1, -.2], [-q * .4, .7, -.2], tient), .06) })
  dosDroit(c, qmul(rx(-.05 + .03 * Math.sin(c.haleine)), rz(.05 * u2))); const va = sub(j.P(a.corps[4]), j.P(c.corps[4])); tete(c, qt, T < 2 ? add(h, [.2 * u, -.7 + .3 * T, .2 * u2]) : norm(add(mul(norm(va), .8), add(mul(h, .5), [0, -.12, 0]))), .85, 1.0); c.poids.fill(1.1)
  const haut = rot(qt, H)[1]; if (T > .5 && (haut < .45 || pb[1] < .5)) { c.essais++; c.plan = c.essais > 1 ? 'assoit' : c.plan; c.sens = null; passe(c, 'roule') }
}
export { MONTURES }
