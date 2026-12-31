// Les appuis d'un homme en armure. Le pied part, se pose, puis le corps passe dessus : jamais le bassin d'abord et les jambes derrière.
// Un pied posé ne bouge plus et ne pivote plus ; le bassin ne s'éloigne jamais de ce qui le porte, et descend quand les jambes s'écartent.
import { add, capLen, clamp, dot, lerp, mad, mix3, mul, smooth, sub, vers, type V3 } from './math'
import { IO } from './pose'
import { coupe } from './duel'
import type { Cote, Joute } from './joute'
/** cheville posée ; de la hanche à la cheville, jambe presque tendue ; hanche sous le centre du bassin ; écart des pieds, pied de tête, pied de derrière (m) */
export const CHEVILLE = .115, JAMBE = .787, HANCHE = .03, LARGE = .155, DEVANT = .20, DERRIERE = -.17
export interface Appuis { /** depuis que le dernier pied s'est posé (s) */ t: number; /** où est le poids : −1 pied gauche, 1 pied droit */ poids: number; /** hauteur du bassin permise par les jambes */ y: number; /** talons levés (m) : droit, gauche */ talon: [number, number] }
/** `V` : vitesse voulue ; `mene` : pied de tête ; `presse` : 0 tranquille, 1 il rattrape un choc ; `fige` : les pieds sont engagés dans un coup */
export interface Marche { h: V3; dr: V3; V: V3; mene: number; presse: number; fige: boolean; tau: number; force: number }
const tour = (a: number) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI)
export const lacet = (h: V3) => Math.atan2(-h[0], -h[2])
export const appuis = (c: Cote): Appuis => c.duel.app ??= { t: 9, poids: 0, y: .9, talon: [0, 0] }
/** la course du pied : il décolle du talon, passe bas, se pose sans claquer */
export function trajet(f: Cote['pieds'][number], av = 0): V3 { const u = clamp(f.u + av, 0, 1), s = smooth(0, .86, u) /* il est au-dessus de sa place avant de peser */, p = mix3(f.de, f.vers, s); p[1] = lerp(f.de[1], f.vers[1], s) + Math.sin(Math.PI * u ** .85) * (f.h ?? .07); return p }
/** fait partir un pied vers un point du monde en `T` secondes */
export function part(f: Cote['pieds'][number], but: V3, T: number, cap: number, h = .07) { f.de = [...f.p]; f.vers = [but[0], CHEVILLE, but[2]]; f.u = 0; f.v = 1 / T; f.h = h; f.l0 = f.l ?? cap; f.l1 = f.l0 + tour(cap - f.l0) }
/** où le pied doit être tourné : celui de derrière s'ouvre */
export const ouvert = (cap: number, q: number, ar: boolean, passe = 0) => cap - q * lerp(ar ? .60 : .10, .12, passe)

export function marche(j: Joute, c: Cote, dt: number, o: Marche) {
  const A = appuis(c), { h, dr } = o, O = c.ancre, P = c.pieds, cap = lacet(h); for (const f of P) { f.l ??= cap; if (f.u < 1) f.v ??= 2.7 }
  // l'élan : lancer ou arrêter cent kilos prend du temps
  c.derive = add(c.derive, mul(capLen(mul(sub(o.V, c.derive), 1 / o.tau), o.force), dt)); O[0] += c.derive[0] * dt; O[2] += c.derive[2] * dt
  const vit = Math.hypot(c.derive[0], c.derive[2]), av = dot(c.derive, h), passe = smooth(.34, .66, Math.abs(av)) * (1 - o.presse * .5), Ts = lerp(.42, .30, clamp(vit / 1.9, 0, 1)) * lerp(1, .66, o.presse), appui = Ts + .14
  const place = (i: number): V3 => { const q = i ? -1 : 1; return add(mul(dr, q * LARGE), mul(h, (q === o.mene ? DEVANT : DERRIERE) * (1 - passe))) }
  /** où ce pied doit se poser dans `r` secondes pour que le corps passe dessus ; ni trop loin de l'autre, ni devant lui */
  const but = (i: number, r: number): V3 => { const q = i ? -1 : 1, X = P[1 - i].p, b = add(add(O, place(i)), mul(c.derive, r + appui * .5)); let d: V3 = [b[0] - X[0], 0, b[2] - X[2]]; const l = dot(d, dr) * q; if (l < .17) d = mad(d, dr, (.17 - l) * q); d = capLen(d, .74); return [X[0] + d[0], CHEVILLE, X[2] + d[2]] }
  let vole = -1; A.t += dt
  P.forEach((f, i) => { if (f.u >= 1) return; if (!o.fige && !f.fixe && f.u < .62) f.vers = mix3(f.vers, but(i, (1 - f.u) / f.v!), vers(dt, .07)); f.u = Math.min(1, f.u + dt * f.v!); f.l = lerp(f.l0 ?? cap, f.l1 ?? cap, smooth(.05, .85, f.u)); f.p = trajet(f); if (f.u >= 1) { f.p = [f.vers[0], CHEVILLE, f.vers[2]]; f.v = undefined; f.fixe = false; A.t = 0; j.note(c, 'pas', { pos: f.p, force: vit }) } else vole = i })
  // le pas suivant : à l'arrêt, seulement si la garde est défaite ; en marche, le pied de derrière passe devant
  if (!o.fige && vole < 0 && A.t > lerp(.24, .05, clamp(vit / 1.3 + o.presse, 0, 1))) {
    const dir: V3 = vit > .12 ? mul(c.derive, 1 / vit) : [0, 0, 0]; let qui = -1, pire = lerp(vit > .16 ? .13 : .15, .09, o.presse); P.forEach((f, i) => { const q = i ? -1 : 1, b = but(i, Ts), av = dot(sub(f.p, P[1 - i].p), dir), e = Math.hypot(b[0] - f.p[0], b[2] - f.p[2]) + .24 * Math.max(0, Math.abs(tour(ouvert(cap, q, q !== o.mene, passe) - f.l!)) - .38) + Math.sign(av) * smooth(.03, .15, Math.abs(av)) * lerp(.05, -.35, passe); if (e > pire) { pire = e; qui = i } })
    if (qui >= 0) { const q = qui ? -1 : 1; part(P[qui], but(qui, Ts), Ts, ouvert(cap, q, q !== o.mene, passe), lerp(.05, .085, clamp(vit / 1.4, 0, 1))); vole = qui }
  }
  // le bassin reste au-dessus de ses appuis : entre les deux pieds, à une main près
  const [a, b] = P.map(f => f.u < 1 ? mix3(f.de, f.vers, smooth(0, 1, f.u)) : f.p), d: V3 = [b[0] - a[0], 0, b[2] - a[2]], s = clamp(((O[0] - a[0]) * d[0] + (O[2] - a[2]) * d[2]) / Math.max(1e-4, dot(d, d)), .08, .92), ec: V3 = [O[0] - a[0] - d[0] * s, 0, O[2] - a[2] - d[2] * s], l = Math.hypot(ec[0], ec[2]), max = lerp(.08, .15, passe) + .07 * o.presse; if (l > max) { const u = mul(ec, 1 / l), k = vers(dt, .05); O[0] -= u[0] * (l - max) * k; O[2] -= u[2] * (l - max) * k; const w = dot(c.derive, u); if (w > 0) c.derive = mad(c.derive, u, -w * vers(dt, .12)) }
  // le poids passe sur le pied qui reste au sol
  A.poids += ((vole < 0 ? 0 : vole ? 1 : -1) - A.poids) * vers(dt, .11)
}
/** hauteur du bassin que les jambes permettent, et talons qui se lèvent : à appeler avec la place voulue du bassin */
export function hauteur(c: Cote, dt: number, p: V3, h: V3, dr: V3, veut: number) {
  const A = appuis(c); let y = veut; c.pieds.forEach((f, i) => { const q = i ? -1 : 1, d: V3 = [f.p[0] - p[0] - dr[0] * q * .105, 0, f.p[2] - p[2] - dr[2] * q * .105], l = Math.min(.62, Math.hypot(d[0], d[2])), ar = dot(d, h) < 0, leve = f.u < 1 ? 0 : clamp((l - .17) * .46, 0, ar ? .115 : .02); A.talon[i] += (leve - A.talon[i]) * vers(dt, .05); if (f.u >= 1) y = Math.min(y, CHEVILLE + leve + HANCHE + Math.sqrt(JAMBE * JAMBE - l * l)) }); A.y += (Math.max(.70, y) - A.y) * vers(dt, .055); return A.y
}
/** à chaque pas de calcul : la semelle mord le sol, avec la force d'une semelle ; le pied en l'air suit sa course */
export function semelles(j: Joute, c: Cote) {
  const k = smooth(.10, .40, c.tonus), M = c.masse; c.pieds.forEach((f, i) => { const S = i ? 'G' : 'D'; if (coupe(c, i ? 'jambeG' : 'jambeD')) return; const b = c.corps[IO['pied' + S]], p = j.P(b), v = j.V(b, p), vole = f.u < 1, fin = smooth(.45, .85, f.u), but = vole ? trajet(f) : [f.p[0], f.p[1] + (c.duel.app?.talon[i] ?? 0), f.p[2]] as V3, w: V3 = vole ? mul(sub(trajet(f, .01), but), (f.v ?? 0) / .01) : [0, 0, 0]
    j.pousse(b, capLen(add(mul(sub(but, p), vole ? lerp(1700, 5200, fin) : 7500), mul(sub(w, v), vole ? lerp(60, 150, fin) : 170)), M * (vole ? lerp(2.2, 4, fin) : 4.8) * k), p) })
}
