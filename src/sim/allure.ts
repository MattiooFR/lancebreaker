// Allures : pas, trot, petit galop, galop. Aucun fichier d'animation : une horloge, une vitesse, et des pieds qui se posent
// à un endroit précis du sol et n'en bougent plus tant que le poids est dessus. Les pattes se plient pour y rester attachées.
import { clamp, irot, lerp, qmul, conj, rot, smooth, sub, type Q, type V3 } from './math'
import donnees from '../donnees/montures.json'
export type Espece = 'cheval' | 'poney' | 'vache' | 'taureau'
export interface OsM { nom: string; parent: string | null; tete: number[]; bout: number[]; rayon: number }
export interface DonneesMonture { masse: number; echelle: number; garrot: number; siege: number[]; largeur: number; bornes: number[][]; os: OsM[] }
export const MONTURES = donnees as unknown as Record<Espece, DonneesMonture>
/** vmax m/s, foulée au grand galop (m), houle = va-et-vient vertical, tangage = bascule avant-arrière, appui = part de la foulée où un pied porte (petit = temps de suspension long) */
export interface Caractere { vmax: number; accel: number; foulee: number; houle: number; tangage: number; hoche: number; trotte: number; galope: number; appui: number; roule: number; porte: number; leve: number }
export const CARACTERE: Record<Espece, Caractere> = {
  cheval: { vmax: 10.4, accel: 2.9, foulee: 5.4, houle: .058, tangage: .072, hoche: .15, trotte: 2.4, galope: 4.4, appui: .215, roule: .02, porte: 0, leve: 1 },
  poney: { vmax: 8.4, accel: 3.4, foulee: 3.8, houle: .045, tangage: .085, hoche: .16, trotte: 1.9, galope: 3.5, appui: .23, roule: .022, porte: 0, leve: .95 },
  vache: { vmax: 7.2, accel: 2.1, foulee: 3.7, houle: .062, tangage: .115, hoche: .22, trotte: 1.9, galope: 3.6, appui: .29, roule: .045, porte: -.06, leve: .8 },
  taureau: { vmax: 8.8, accel: 2.5, foulee: 4.3, houle: .058, tangage: .10, hoche: .19, trotte: 2, galope: 3.9, appui: .26, roule: .038, porte: -.14, leve: .8 },
}
// moment où chaque pied se pose, en fraction de foulée. Ordre : avant droit, avant gauche, arrière droit, arrière gauche
const PAS = [.75, .25, .5, 0], TROT = [0, .5, .5, 0], PETIT = [.53, .29, .27, 0], GRAND = [.50, .36, .14, 0]
const cercle = (a: number, b: number, t: number) => { let d = (b - a) % 1; if (d > .5) d -= 1; if (d < -.5) d += 1; return a + d * t }
const fr = (x: number) => x - Math.floor(x), DP = 2 * Math.PI
/** Tout ce que l'image doit savoir de la monture à un instant, en nombres seuls : le magnétoscope les copie et les interpole.
 *  trot, galop, fuse : poids de chaque allure ; duree : part d'appui ; cabre, plie : cabrade et genoux qui cèdent (0 à 1) ;
 *  c0…c3 : cycle de chaque pied (n à n+0,5 posé, n+0,5 à n+1 en l'air) ; p,r : lieu posé, z du monde (foulée paire, impaire) ; k,l : x du monde ; m : forme du pas */
export interface Balance { y: number; tangage: number; roulis: number; avance: number; hoche: number; lateral: number; dos: number; trot: number; galop: number; fuse: number; duree: number; cabre: number; plie: number; bat: number; gratte: number;[x: string]: number }
export const repos = (): Balance => { const b: Balance = { y: 0, tangage: 0, roulis: 0, avance: 0, hoche: 0, lateral: 0, dos: 0, trot: 0, galop: 0, fuse: 0, duree: .62, cabre: 0, plie: 0, bat: 0, gratte: 0 }; for (let i = 0; i < 4; i++) { b['c' + i] = .2; b['m' + i] = 1; for (const k of 'prkl') b[k + i] = NaN } return b }
export const foulee = (e: Espece, v: number, t: number, g: number) => { const c = CARACTERE[e], k = MONTURES[e].echelle / 2.634, lent = lerp(k * (.72 + .66 * v), k * (1.05 + .44 * v), t); return lerp(lent, c.foulee * (.27 + .73 * v / c.vmax), g) }
/** pas par seconde */
export function cadence(e: Espece, v: number, b?: Balance) { const c = CARACTERE[e], g = b ? b.galop : smooth(c.trotte, c.galope, v), t = b ? b.trot : smooth(1.2, c.trotte, v); return v < .03 ? 0 : v / foulee(e, v, t, g) }
export const tempo = (b: Balance, i: number) => cercle(cercle(PAS[i], TROT[i], b.trot), cercle(PETIT[i], GRAND[i], b.fuse), b.galop)
/** part de foulée où le pied porte, plafonnée par ce que la patte peut couvrir */
export function appui(e: Espece, v: number, b: Balance) { const k = MONTURES[e].echelle / 2.634, d = lerp(lerp(.62, .42, b.trot), lerp(.36, CARACTERE[e].appui, b.fuse), b.galop); return Math.min(d, 1.12 * k / Math.max(.3, foulee(e, v, b.trot, b.galop))) }
/** balancement voulu du tronc à une phase donnée ; les poids d'allure sont lus dans `b`, le résultat y est écrit */
export function balance(e: Espece, ph: number, v: number, b: Balance, dans: Balance = b): Balance {
  const c = CARACTERE[e], g = b.galop, t = b.trot * (1 - g), p = smooth(.05, .8, v) * (1 - g) * (1 - b.trot), w = clamp(v / c.vmax, 0, 1.1), a = MONTURES[e].echelle / 2.63, am = .62 + .38 * w, C = (x: number, n = 1) => Math.cos(n * DP * (ph - x)), mi = lerp(.445, .36, b.fuse)
  dans.y = g * (-c.houle * am * C(mi) - .03 * a) - t * .030 * a * C(.21, 2) - p * .011 * a * C(.06, 2)
  dans.tangage = g * c.tangage * am * C(.16) + t * .010 * C(.1, 2) + p * .013 * C(.12, 2) // l'avant monte quand les postérieurs portent, plonge quand les antérieurs portent
  dans.roulis = g * c.roule * C(.12) + t * .010 * C(.22) + p * c.roule * 1.3 * C(.3); dans.avance = g * .045 * a * C(.72) + p * .01 * C(.2, 2); dans.lateral = p * .5 * c.roule * a * C(.3) + g * .012 * C(.45)
  dans.hoche = g * c.hoche * am * C(.10) + t * .028 * C(.14, 2) + p * .055 * C(.02, 2); dans.dos = g * am * C(.90) + t * .15 * C(.1, 2); return dans
}
const R2 = (y: number, z: number, a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [y * c - z * s, y * s + z * c] }, TH = (y: number, z: number) => Math.atan2(z, y), an = (a: number) => a - DP * Math.round(a / DP)
const courbe = (K: number[][], u: number) => { let i = 1; while (i < K.length - 1 && u > K[i][0]) i++; const [a, x] = K[i - 1], [b, y] = K[i], t = clamp((u - a) / (b - a), 0, 1); return x + (y - x) * t * t * (3 - 2 * t) }
const SABOT_AV = [[0, -.70], [.30, -1.85], [.62, -.95], [.88, .10], [1, .05]], SABOT_AR = [[0, -.72], [.28, -1.45], [.60, -.75], [.88, .08], [1, .04]], PATUR = [[0, -.46], [.30, -1.35], [.64, -.65], [.90, .06], [1, 0]]
const AV = ['omoplate', 'bras', 'avantbras', 'canon', 'paturon', 'sabot'], AR = ['femur', 'tibia', 'canonA', 'paturonA', 'sabotA']
interface Patte { av: boolean; noms: string[]; T: V3; S: number[]; F: number[]; os: OsM[]; L: number[]; th: number[]; l1: number; l2: number }
/** Posture des pattes : angles locaux (autour de X) par os, glissement de l'épaule, écart latéral (autour de Z) ; `appui` : 0 en l'air, 1 posé, 2 vient de se poser. */
export class Pattes {
  readonly m: DonneesMonture; readonly o = new Map<string, OsM>(); angles = new Map<string, number>(); ecart = new Map<string, number>(); glisse = new Map<string, V3>(); appui = [1, 1, 1, 1]; private vu = [-1, -1, -1, -1]; private P: Patte[]; private k: number
  constructor(readonly e: Espece) {
    this.m = MONTURES[e]; for (const b of this.m.os) this.o.set(b.nom, b); this.k = this.m.echelle / 2.634
    this.P = [0, 1, 2, 3].map(i => { const av = i < 2, C = i % 2 ? 'G' : 'D', noms = (av ? AV : AR).map(n => n + C), os = noms.map(n => this.o.get(n)!), d = (b: OsM) => Math.hypot(b.bout[1] - b.tete[1], b.bout[2] - b.tete[2]), n = os.length, [a, b] = av ? [2, 3] : [1, 2]; return { av, noms, os, T: os[n - 1].bout as V3, S: os[n - 1].tete, F: os[n - 2].tete, L: os.map(d), th: os.map(b => TH(b.bout[1] - b.tete[1], b.bout[2] - b.tete[2])), l1: d(os[a]), l2: d(os[b]) } })
  }
  /** place normale du pied `i` par rapport au centre du tronc : [en avant, à droite], en mètres */
  place(i: number, s: number, C: V3, b: Balance): [number, number] { const T = this.P[i].T; return [-(T[2] * s - C[2]) + (i < 2 ? .02 : .09 * b.galop) * this.k * s, T[0] * s * lerp(1, .66, b.galop)] }
  /** fait avancer l'horloge des quatre pieds ; `p` : tronc ; `av`, `dr` : son avant et sa droite ; `vl` : vitesse de côté ; `tour` : vitesse de virage (rad/s, vers la gauche) ; `ph` : foulée ; `f` : foulées par seconde */
  marche(b: Balance, dt: number, p: V3, av: V3, dr: V3, v: number, vl: number, tour: number, ph: number, f: number, s: number, C: V3) {
    const d = b.duree, va = v > .28 && f > 0, D = va ? v * d / f / 2 : 0, k = this.k * s; let vol = 0; for (let i = 0; i < 4; i++) if (fr(b['c' + i]) >= .5) vol++
    for (let i = 0; i < 4; i++) {
      const c = b['c' + i], n = Math.floor(c), q = fr(ph - tempo(b, i)), [rs, rx] = this.place(i, s, C, b), pair = n % 2 === 0, ici = (pair ? 'p' : 'r') + i, icl = (pair ? 'k' : 'l') + i, la = (pair ? 'r' : 'p') + i, lal = (pair ? 'l' : 'k') + i, leve = i < 2 && b.cabre > .14
      const X = p[0] + av[0] * rs + dr[0] * rx, Z = p[2] + av[2] * rs + dr[2] * rx; if (Number.isNaN(b[ici])) { b[ici] = b[la] = Z; b[icl] = b[lal] = X } let u = c - n
      if (u < .5) { // posé : le lieu ne bouge plus
        const ex = b[icl] - X, ez = b[ici] - Z, rel = ex * av[0] + ez * av[2], lat = ex * dr[0] + ez * dr[2], tard = q >= d && q < d + .6 * (1 - d); if (va) u = Math.max(u, Math.min(.499, .5 * (q < d ? q / d : u < .3 ? 0 : 1))); else u += (.2 - u) * Math.min(1, dt * 4)
        const part = leve || (va ? tard || rel < -.72 * k || Math.abs(lat) > .5 * k : vol === 0 && (Math.abs(rel) > .10 * k || Math.abs(lat) > .07 * k)); if (part) { u = .5; vol++; b['m' + i] = va ? d : 1 } else { b[la] = Z; b[lal] = X; b['c' + i] = n + u; continue }
      }
      let w = (u - .5) * 2; const T = va && q >= d ? (1 - q) / f : va ? .05 : .44 * (1 - w); if (leve) w += (.5 - w) * Math.min(1, dt * 6); else w += Math.min((1 - w) / Math.max(T, dt), 9) * dt
      // en virage, le pied vise l'endroit où le tronc aura tourné quand il portera
      const q2 = vl * (T + d / Math.max(f, .5) / 2), an = tour * (T + d / Math.max(f, .5) / 2), ca = Math.cos(an), sa = Math.sin(an), a0 = av[0] * ca + av[2] * sa, a2 = av[2] * ca - av[0] * sa, d0 = dr[0] * ca + dr[2] * sa, d2 = dr[2] * ca - dr[0] * sa, L = v * T + D
      b[la] = p[2] + a2 * rs + d2 * rx + (av[2] + a2) * .5 * L + dr[2] * q2; b[lal] = p[0] + a0 * rs + d0 * rx + (av[0] + a0) * .5 * L + dr[0] * q2; b['c' + i] = w > .998 ? n + 1 : n + .5 + w * .5
    }
  }
  /** plie les pattes pour que chaque pied soit où il doit être, le tronc étant vraiment en `p`, `q` (monde) */
  calcule(b: Balance, p: V3, q: Q, face: Q, s: number, C: V3) {
    const g = b.galop, k = this.k, av = rot(face, [0, 0, -1]), rel = qmul(conj(face), q), fw = rot(rel, [0, 0, -1]), tau = Math.atan2(fw[1], -fw[2]), amp = lerp(lerp(.50, .70, b.trot), 1, g), A = this.angles
    const reins = b.dos * .045 - b.cabre * .10, bas = b.dos * .075 - b.cabre * .22, gar = -b.dos * .03; A.set('reins', reins); A.set('bassin', bas); A.set('garrot', gar); const Bt = this.o.get('bassin')!.tete, Rt = this.o.get('reins')!.tete, Gt = this.o.get('garrot')!.tete
    for (let i = 0; i < 4; i++) {
      const P = this.P[i], c = b['c' + i], n = Math.floor(c), u = c - n, pose = u < .5, pair = n % 2 === 0, S0 = b[(pair ? 'p' : 'r') + i], X0 = b[(pair ? 'k' : 'l') + i], S1 = b[(pair ? 'r' : 'p') + i], X1 = b[(pair ? 'l' : 'k') + i]; this.appui[i] = pose ? this.vu[i] >= 0 && this.vu[i] !== n ? 2 : 1 : 0; if (pose || this.vu[i] < 0) this.vu[i] = n
      let sol = S0, lat = X0, y = 0, as: number, ap: number, w = 0, vole = 0
      if (pose) { const t = u * 2, fin = smooth(.66, 1, t) * smooth(.2, .8, b.trot + g + (b['m' + i] < 1 ? 1 : 0)); as = (1 - smooth(0, .14, t)) * .05 - .70 * amp * fin; ap = .46 * -amp * fin + Math.sin(Math.PI * Math.min(1, t * 1.05)) * lerp(.08, .34, g) } else {
        w = (u - .5) * 2; const m = b['m' + i], be = m < 1 ? Math.min((1 - m) / m, 1.45 * k / Math.max(.2, m * Math.hypot(S1 - S0, X1 - X0))) : 0, h1 = w * w * (3 - 2 * w), H = h1 - be * (w * (1 - w) * (1 - w) - w * w * (1 - w)), cours = m < 1 ? (1 - m) * w + m * H : h1
        sol = S0 + (S1 - S0) * cours; lat = X0 + (X1 - X0) * cours; const petit = m < 1 ? 1 : .6 * Math.min(1, Math.abs(S1 - S0) * 4 + Math.abs(X1 - X0) * 4 + .3); vole = Math.sin(Math.PI * Math.pow(w, .82)); y = vole * lerp(lerp(.055, .105, b.trot), P.av ? .27 : .20, g) * k * s * petit * CARACTERE[this.e].leve; as = courbe(P.av ? SABOT_AV : SABOT_AR, w) * amp * petit; ap = courbe(PATUR, w) * amp * petit }
      if (b.gratte > 0 && i === 0 && pose) { const x = b.gratte, r = Math.sin(Math.PI * smooth(0, .25, x) * .5) * smooth(1, .85, x), z = Math.sin(x * DP * 3 - 1.2); sol += av[2] * r * (.16 + .20 * z) * k; lat += av[0] * r * (.16 + .20 * z) * k; y += r * Math.max(0, .5 + .5 * Math.cos(x * DP * 3 - 1.2)) * .16 * k; as -= r * .5 }
      // du sol vers le haut : pince, sabot, paturon, boulet, dans le repère du tronc
      const M: V3 = [lat, y, sol], l = irot(q, sub(M, p)), T: V3 = [l[0] / s, (l[1] + C[1]) / s, (l[2] + C[2]) / s]
      const os = P.os, H0 = os[0].tete; let hy: number, hz: number, ab: number // hanche ou épaule, portée par le dos
      if (P.av) { const r = R2(H0[1] - Gt[1], H0[2] - Gt[2], gar); hy = Gt[1] + r[0]; hz = Gt[2] + r[1]; ab = gar } else { let r = R2(H0[1] - Bt[1], H0[2] - Bt[2], bas); r = R2(Bt[1] + r[0] - Rt[1], Bt[2] + r[1] - Rt[2], reins); hy = Rt[1] + r[0]; hz = Rt[2] + r[1]; ab = bas + reins }
      const a0 = Math.atan2(P.T[0] - H0[0], hy - P.T[1]), rx = T[0] - H0[0], ry = hy - T[1], a = Math.atan2(rx, Math.max(.2, ry)), psi = clamp(a - a0, -.6, .6), lon = Math.hypot(rx, ry); this.ecart.set(P.noms[0], psi)
      let ty = hy - lon * Math.cos(a - psi), tz = T[2]; as -= tau; ap -= tau; let r = R2(P.S[1] - P.T[1], P.S[2] - P.T[2], as); let sy = ty + r[0], sz = tz + r[1]; r = R2(P.F[1] - P.S[1], P.F[2] - P.S[2], ap); let fy = sy + r[0], fz = sz + r[1]
      if (P.av && b.cabre > .1) { const w = smooth(.1, .45, b.cabre), bt = Math.sin(b.bat * 7.5 + (i ? 2.4 : 0)); fy = lerp(fy, hy - (.66 + .10 * bt) * this.m.garrot / 1.858, w); fz = lerp(fz, hz - (.40 + .22 * bt) * k, w); as = lerp(as, -1.1 - .5 * bt, w); ap = lerp(ap, -.8 - .4 * bt, w) }
      const di = an(TH(fy - hy, fz - hz) - TH(P.F[1] - H0[1], P.F[2] - H0[2])); let gy = 0; const abs: number[] = []
      if (P.av) {
        const fl = vole * g; let a1 = ab + di * .42 + fl * .10, a2 = di * .86 + fl * .24, E = R2(os[1].tete[1] - H0[1], os[1].tete[2] - H0[2], a1), c2 = R2(os[2].tete[1] - os[1].tete[1], os[2].tete[2] - os[1].tete[2], a2), ey = hy + E[0] + c2[0], ez = hz + E[1] + c2[1]
        const max = (P.l1 + P.l2) * .9985, dz = fz - ez, veut = Math.sqrt(Math.max(.01, max * max - dz * dz)); gy = clamp(fy + veut - ey, -.13 * k, .035 * k) * (fy + veut - ey < 0 ? 1 : 1 - vole) * (1 - smooth(.1, .4, b.cabre)); ey += gy
        const [A1, A2] = this.deux(ey, ez, fy, fz, P.l1, P.l2, 1); abs.push(a1, a2, an(A1 - P.th[2]), an(A2 - P.th[3]))
      } else {
        const lf = P.L[0], Kt = os[1].tete, R0 = Math.hypot(P.F[1] - H0[1], P.F[2] - H0[2]), D0 = Math.hypot(P.F[1] - Kt[1], P.F[2] - Kt[2]), max = (P.l1 + P.l2) * .994; let R = Math.hypot(fy - hy, fz - hz); if (R > lf + max - .01) { gy = -Math.min(R - lf - max + .012, .07 * k); hy += gy; R = Math.hypot(fy - hy, fz - hz) }
        const D = clamp(Math.max(D0 * Math.pow(R / R0, 1.25), R - lf * .985), Math.abs(P.l1 - P.l2) + .03, max), [A1] = this.deux(hy, hz, fy, fz, lf, D, 1), ky = hy + Math.cos(A1) * lf, kz = hz + Math.sin(A1) * lf, [B1, B2] = this.deux(ky, kz, fy, fz, P.l1, P.l2, -1); abs.push(an(A1 - P.th[0]), an(B1 - P.th[1]), an(B2 - P.th[2]))
      }
      abs.push(ap, as); let pa = ab; P.noms.forEach((nom, j) => { A.set(nom, an(abs[j] - pa)); pa = abs[j] }); this.glisse.set(P.noms[0], [0, gy, 0])
    }
  }
  /** deux segments de A vers B ; `sens` 1 : l'articulation pointe vers l'avant ; rend les directions des deux segments */
  private deux(ay: number, az: number, by: number, bz: number, l1: number, l2: number, sens: number): [number, number] {
    const D = clamp(Math.hypot(by - ay, bz - az), Math.abs(l1 - l2) + .005, (l1 + l2) * .9995), e = Math.hypot(by - ay, bz - az) || 1, uy = (by - ay) / e, uz = (bz - az) / e, c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), s = Math.sqrt(1 - c * c) * sens, ky = l1 * (uy * c - uz * s), kz = l1 * (uz * c + uy * s); return [Math.atan2(kz, ky), Math.atan2(uz * D - kz, uy * D - ky)]
  }
}
