/** Plan de l'enceinte : barrière, palissades, gradins, loge royale, pavillons, mâts. Renvoie aussi les places des spectateurs. */
import type { Charpente } from './charpente'
import type { Tisserand } from './tissus'
import type { Banniere } from './bannieres'
import { hasard } from './outils'

export interface Place { x: number; y: number; z: number; ao: number; debout: boolean; cour?: number; rang: number }
export interface Torche { x: number; y: number; z: number; grand?: boolean }
export interface Plan { /** pointes des toiles d'où l'eau s'égoutte */ gouttieres: { x: number; y: number; z: number }[]; places: Place[]; bannieres: Banniere[]; torches: Torche[]; foin: { x: number; z: number; r: number; h: number }[]; tonneaux: { x: number; y: number; z: number; r: number; couche: number }[]; lances: { x: number; z: number; s: number }[] }

export const RANGS = 6
const X0 = 9.2, PAS_X = 1.05, Y0 = 1.10, PAS_Y = 0.46
export const LOGE = { z0: -5.6, z1: 5.6, x0: 8.5, x1: 14.6, y: 1.75 }

export function batir(c: Charpente, w: Tisserand): Plan {
  const r = hasard(1337), plan: Plan = { gouttieres: [], places: [], bannieres: [], torches: [], foin: [], tonneaux: [], lances: [] }
  const al = (a: number, b: number) => a + (b - a) * r()

  // --- barrière centrale (le « tilt ») : madriers épais, chapeau, toile par endroits
  const zs: number[] = []; for (let z = -46; z <= 46.01; z += 2.3) zs.push(z)
  for (const z of zs) { const h = 1.29 + al(0, 0.06); c.piece([al(-0.01, 0.01), -0.35, z], [al(-0.015, 0.015), h, z], 0.15, 0.16, { aoBas: 0.45, teinte: 0.8, usure: 0.8 }) }
  for (let k = 0; k < zs.length - 1; k++) for (let n = 0; n < 4; n++) {
    const y = 0.17 + n * 0.305, cote = (k + n) % 2 ? 0.095 : -0.095, A: [number, number, number] = [cote + al(-0.008, 0.008), y + al(-0.024, 0.024), zs[k] - 0.14], B: [number, number, number] = [cote + al(-0.008, 0.008), y + al(-0.024, 0.024), zs[k + 1] + 0.14], o = { aoBas: 0.45, teinte: al(0.74, 1.12), usure: al(0.7, 1.3) }
    if (r() < 0.05) { // madrier brisé par une lance : deux moignons déportés
      const f = al(0.35, 0.65), m: [number, number, number] = [cote + Math.sign(cote) * 0.05, y - 0.05, A[2] + (B[2] - A[2]) * f]
      c.piece(A, [m[0], m[1], m[2] - 0.03], 0.055, 0.26, { ...o, usure: 2 }); c.piece([m[0] - Math.sign(cote) * 0.03, m[1] + 0.07, m[2] + 0.05], B, 0.055, 0.27, { ...o, usure: 2 })
    } else c.piece(A, B, 0.052 + al(0, 0.01), 0.262 + al(0, 0.028), o)
    for (const [zz, q] of [[zs[k], A], [zs[k + 1], B]] as const) for (const dy of [-0.075, 0.07]) if (r() < 0.9) c.clou(q[0] + Math.sign(cote) * 0.031, q[1] + dy + al(-0.015, 0.015), zz + al(-0.035, 0.035), Math.sign(cote), 0)
  }
  for (let k = 0; k < zs.length - 1; k += 2) c.piece([0, 1.328, zs[k] - 0.05], [al(-0.01, 0.01), 1.328, Math.min(46.1, zs[k + 2] ?? 46.1) - 0.02], 0.27, 0.07, { teinte: 1.02, usure: 1.1 })
  // cordages : là où le bois a fendu, on a ficelé
  zs.forEach((z, k) => { if (r() < 0.62) c.ligature(0, al(0.86, 1.12), z, 0.128, 0.085, 3 + Math.floor(r() * 3)); if (k % 5 === 2) c.ligature(0, al(0.25, 0.5), z, 0.128, 0.085, 3) })
  // tronçons de lances brisées, oubliés depuis les courses précédentes
  for (const [x, z, a, l] of [[1.9, 21.4, 0.4, 0.9], [2.6, 18.2, 1.3, 0.55], [-2.2, 9.5, 2.2, 1.1], [3.4, -3.1, 0.9, 0.7], [-1.8, -14, 0.2, 0.8], [2.3, -22, 2.7, 1.2], [4.2, 33, 1.8, 0.6], [-3.6, 27, 0.7, 0.75]]) { const dx = Math.sin(a) * l * 0.5, dz = Math.cos(a) * l * 0.5; c.piece([x - dx, 0.035, z - dz], [x + dx, 0.05, z + dz], 0.044, 0.044, { teinte: 1.7, usure: 2.4 }) }
  for (const [k, n, motif, m1, m2] of [[2, 3, 1, 1, 1], [9, 2, 3, 1, 0], [15, 3, 1, 5, 4], [20, 2, 3, 0, 1], [26, 3, 1, 0, 0], [34, 3, 1, 0, 0]] as const) for (const s of [-1, 1]) {
    // longueur multiple de la rayure : les deux pans se raccordent sur l'arête
    const za = zs[k] + 0.1, l = Math.floor((Math.min(46, za + n * 2.3 - 0.3) - za) / 0.62) * 0.62, zb = za + l
    w.nappe(Math.round(l * 26), 16, (u, v) => {
      const d = u * l, tombe = Math.max(0, v - 0.13), bord = Math.min(1, v / 0.13), q = plis(d, tombe, k + s) * Math.min(1, tombe * 4)
      return [s * (0.145 * bord ** 0.8 + 0.018 * bord + 0.024 + 0.030 * q + 0.018 * tombe) * (v === 0 ? 0 : 1), 1.388 - (bord < 1 ? 0.012 * bord ** 4 : 0.012) - tombe * (1.10 + 0.035 * Math.sin(d * 2.1 + k) + 0.02 * Math.sin(d * 5.3)) + 0.004 * Math.sin(d * 9 + k) * (1 - bord * 0.5), s > 0 ? zb - d : za + d]
    }, { maison: s > 0 ? m1 : m2, motif, meuble: -1, souple: 0.02, ao: 0.9 }, [l, 1.12], (_u, v) => Math.max(0, v - 0.2) ** 1.2)
  }

  // --- palissade basse à |x| = 7
  const palis = (x: number, za: number, zb: number) => {
    const n = Math.round(Math.abs(zb - za) / 2.4), dz = (zb - za) / n
    for (let k = 0; k <= n; k++) c.rondin([x + al(-0.03, 0.03), -0.4, za + k * dz], [x + al(-0.05, 0.05), 1.22 + al(-0.04, 0.09), za + k * dz + al(-0.03, 0.03)], 0.075, 0.066, { aoBas: 0.5, teinte: 0.85 })
    for (let k = 1; k < n; k++) if (r() < 0.55) c.ligature(x, al(0.7, 1.05), za + k * dz, 0.085, 0.078, 3 + Math.floor(r() * 3))
    for (let k = 0; k < n; k++) {
      const a = za + k * dz, b = a + dz, s = x > 0 ? -1 : 1
      if (Math.sin(a * 0.19 + x) + 0.4 * Math.sin(a * 0.7) > -0.15) claie(x + s * 0.02, a, b)
      else {
        for (const y of [0.42, 0.96]) c.piece([x + s * 0.09, y + al(-0.03, 0.03), a - 0.1], [x + s * 0.09, y + al(-0.03, 0.03), b + 0.1], 0.05, 0.13, { aoBas: 0.5, usure: 0.9 })
        // planches fendues, jamais alignées
        for (let z = a + 0.02; z < b - 0.08;) { const l = al(0.13, 0.27); if (r() > 0.06) c.piece([x + s * 0.135, 0.02, z + l / 2], [x + s * (0.135 + al(-0.02, 0.02)), al(0.96, 1.2), z + l / 2 + al(-0.025, 0.025)], l * al(0.9, 1), al(0.022, 0.036), { aoBas: 0.42, teinte: al(0.66, 1.1), roulis: Math.PI / 2 + al(-0.05, 0.05), usure: al(0.8, 1.6) }); z += l + al(0.0, 0.035) }
      }
    }
  }
  /** Panneau d'osier tressé (claie) entre deux poteaux. */
  const claie = (x: number, a: number, b: number) => {
    const m = 7, d = (b - a) / m
    for (let q = 1; q < m; q++) c.rondin([x, -0.1, a + q * d], [x + al(-0.02, 0.02), 1.16 + al(-0.05, 0.10), a + q * d + al(-0.02, 0.02)], 0.022, 0.016, { aoBas: 0.5, teinte: 0.8 })
    let y = 0.05, k = 0
    while (y < 1.06) { const e = al(0.010, 0.019); c.osier(x, a - al(0.02, 0.12), b + al(0.02, 0.12), y + e, d, a, (k++ % 2 ? 1 : -1) * 0.030, e, al(0.7, 1.12), 0.45 + 0.55 * Math.min(1, y * 2)); y += e * 2 * al(0.92, 1.25) }
  }
  for (const s of [-1, 1]) { palis(s * 7, -56, -1.2); palis(s * 7, 1.2, 56) }
  for (const s of [-1, 1]) for (const z of [-1.2, 1.2]) c.piece([s * 7, -0.3, z], [s * 7, 1.75, z], 0.17, 0.17, { aoBas: 0.5, usure: 0.9 })

  // --- gradins
  const gradin = (s: number, za: number, zb: number, couvert: boolean) => {
    const n = Math.max(1, Math.round((zb - za) / 3)), dz = (zb - za) / n, xi = (k: number) => s * (X0 + k * PAS_X), yi = (k: number) => Y0 + k * PAS_Y
    const fond = X0 + RANGS * PAS_X, hF = yi(RANGS - 1)
    for (let k = 0; k <= n; k++) {
      const z = za + k * dz
      // poteaux de façade, intermédiaires, de fond
      c.piece([s * (X0 - 0.12), -0.4, z], [s * (X0 - 0.12), couvert ? 5.45 : 2.32 + al(0, 0.1), z], 0.19, 0.19, { aoBas: 0.45, teinte: 0.9, usure: 0.55 })
      for (const q of [2, 4]) c.piece([xi(q), -0.3, z], [xi(q), yi(q) - 0.1, z], 0.17, 0.17, { ao: 0.4, teinte: 0.8 })
      c.piece([s * fond, -0.4, z], [s * fond, couvert ? 4.95 : hF + 1.35, z], 0.19, 0.19, { ao: 0.75, teinte: 0.85 })
      // limon (poutre inclinée) et contreventement
      c.piece([s * (X0 - 0.1), Y0 - 0.17, z + 0.12], [s * fond, hF + 0.08, z + 0.12], 0.1, 0.24, { ao: 0.45 })
      c.piece([s * (X0 + 0.1), 0.15, z - 0.12], [xi(3), yi(3) - 0.35, z - 0.12], 0.09, 0.14, { ao: 0.42 })
      if (couvert) {
        c.piece([s * (X0 - 0.75), 5.42, z], [s * (fond + 0.35), 4.88, z], 0.13, 0.17, { ao: 0.8 })
        c.piece([s * (X0 - 0.12), 4.55, z], [s * (X0 + 1.0), 5.33, z], 0.1, 0.12, { ao: 0.8 })
      }
    }
    for (let k = 0; k < n; k++) {
      const a = za + k * dz, b = a + dz
      // croix de Saint-André en façade, sablières
      if (k % 2 === 0) { c.piece([s * (X0 - 0.2), 0.1, a + 0.1], [s * (X0 - 0.2), Y0 - 0.12, b - 0.1], 0.07, 0.13, { aoBas: 0.5 }); c.piece([s * (X0 - 0.25), Y0 - 0.12, a + 0.1], [s * (X0 - 0.25), 0.1, b - 0.1], 0.07, 0.13, { aoBas: 0.5 }) }
      c.piece([s * (X0 - 0.12), Y0 - 0.1, a - 0.1], [s * (X0 - 0.12), Y0 - 0.1, b + 0.1], 0.16, 0.2, { usure: 0.6 })
      c.piece([s * (X0 - 0.12), 2.10, a - 0.1], [s * (X0 - 0.12), 2.10, b + 0.1], 0.17, 0.12, { teinte: 1.05, usure: 0.7 })
      // garde-corps en planches verticales
      c.plancher([s * (X0 - 0.03), Y0 + 0.02, a + 0.12], [s * (X0 - 0.03), 2.125, a + 0.12], [0, 0, dz - 0.24], 11, 0.03, { teinte: 0.92, jour: 0.07, ao: 0.9, usure: 0.8 })
      for (let q = 0; q < RANGS; q++) {
        const y = yi(q)
        c.plancher([s * (X0 + q * PAS_X), y - 0.03, a], [s * (X0 + q * PAS_X), y - 0.03, b], [s * PAS_X, 0, 0], 4, 0.045, { ao: couvert ? 0.5 : 0.62, teinte: 0.85 })
        if (q < RANGS - 1) c.piece([s * (X0 + (q + 1) * PAS_X), y + PAS_Y / 2, a], [s * (X0 + (q + 1) * PAS_X), y + PAS_Y / 2, b], 0.035, PAS_Y - 0.06, { ao: 0.5, teinte: 0.8 })
        c.piece([s * (X0 + (q + 0.72) * PAS_X), y + 0.43, a + 0.05], [s * (X0 + (q + 0.72) * PAS_X), y + 0.43, b - 0.05], 0.27, 0.05, { ao: 0.7 })
        for (const zz of [a + 0.4, b - 0.4]) c.piece([s * (X0 + (q + 0.72) * PAS_X), y, zz], [s * (X0 + (q + 0.72) * PAS_X), y + 0.41, zz], 0.08, 0.2, { ao: 0.5 })
      }
      // garde-fou du fond
      for (const y of [0.55, 1.0]) c.piece([s * fond, hF + y, a - 0.1], [s * fond, hF + y, b + 0.1], 0.06, 0.13, { ao: 0.85 })
      c.plancher([s * (fond + 0.06), 0.1, a], [s * (fond + 0.06), hF + 0.45, a], [0, 0, dz], 14, 0.028, { ao: 0.8, teinte: 0.78, jour: 0.05, aoBas: 0.5 })
      if (couvert) { c.piece([s * (X0 - 0.72), 5.5, a - 0.15], [s * (X0 - 0.72), 5.5, b + 0.15], 0.1, 0.13, {}); c.piece([s * (X0 - 0.12), 5.25, a - 0.1], [s * (X0 - 0.12), 5.25, b + 0.1], 0.13, 0.15, { ao: 0.8 }) }
      // spectateurs assis
      for (let q = 0; q < RANGS; q++) for (let z = a + 0.3; z < b - 0.15; z += 0.56) {
        if (r() < 0.10 + q * 0.012) continue
        plan.places.push({ x: s * (X0 + (q + 0.6) * PAS_X) + al(-0.09, 0.09), y: yi(q), z: z + al(-0.1, 0.1), ao: couvert ? 0.92 - q * 0.09 : 1 - q * 0.02, debout: false, rang: q })
      }
      // tentures sur le garde-corps
      if (r() < 0.62) {
        const mm = r() < 0.34 ? (s > 0 ? 0 : 1) : 2 + Math.floor(r() * 7), mo = [1, 2, 3, 4, 5, 6, 7, 8][Math.floor(r() * 8)], l = dz * al(0.6, 0.92), zc = (a + b) / 2, h = al(0.92, 1.3)
        const g = a * 1.3 + s
        w.nappe(Math.round(l * 28), 18, (u, v) => {
          const x = u - 0.5, d = u * l, feston = 1 + 0.03 * Math.cos(x * Math.PI * 2) + 0.012 * Math.sin(d * 6 + g), creux = Math.sin((Math.PI * d) / 0.62) ** 2 * 0.022 * Math.exp(-v * 5)
          return [s * (X0 - 0.262 - (v > 0.06 ? 0.012 + 0.036 * plis(d, v, g) + 0.03 * v : 0) + (v < 0.06 ? 0.19 * (1 - v / 0.06) : 0)), 2.178 - creux - v * h * feston, zc + s * x * l * -1 * (1 - 0.035 * v)]
        }, { maison: mm, motif: mo, meuble: r() < 0.55 && l > 1.6 ? Math.floor(r() * 12) : -1, souple: 0.02 }, [l, h], (_u, v) => v)
      }
      // auvent de toile entre deux fermes : tendu, avec un creux
      if (couvert) {
        const mm = [6, 8, 4, 6][Math.floor(r() * 4)]
        w.nappe(12, 14, (u, v) => [s * (X0 - 0.85 + v * (fond + 0.4 - X0 + 0.85)), 5.60 - v * 0.55 - Math.sin(Math.PI * u) * (0.13 + 0.12 * Math.sin(Math.PI * v)), s > 0 ? b - u * dz : a + u * dz], { maison: mm, motif: 1, meuble: -1, souple: 0.035 }, [dz, 7.6], (u, v) => Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.05)))
        // lambrequin festonné
        for (let k = 0; k < 5; k++) { const u = (k + 0.5) / 5; plan.gouttieres.push({ x: s * (X0 - 0.87), y: 5.19 - Math.sin(Math.PI * u) * 0.13, z: s > 0 ? b - u * dz : a + u * dz }) }
        w.nappe(24, 4, (u, v) => { const f = 0.24 + 0.16 * Math.abs(Math.sin(u * Math.PI * 5)); return [s * (X0 - 0.86 - 0.01 * v), 5.60 - Math.sin(Math.PI * u) * 0.13 - v * f, s > 0 ? b - u * dz : a + u * dz] }, { maison: mm, motif: 1, meuble: -1, souple: 0.045 }, [dz, 0.4], (_u, v) => v)
      }
    }
    // escaliers aux extrémités
    for (const [z, d] of [[za, -1], [zb, 1]] as const) {
      const m = 6
      for (let k = 0; k < m; k++) { const y = ((k + 1) / (m + 1)) * Y0; c.piece([s * (X0 + 0.2), y, z + d * (1.75 - k * 0.27)], [s * (X0 + 1.5), y, z + d * (1.75 - k * 0.27)], 0.29, 0.05, { aoBas: 0.6 }) }
      for (const x of [X0 + 0.2, X0 + 1.5]) { c.piece([s * x, -0.05, z + d * 1.95], [s * x, Y0, z + d * 0.1], 0.06, 0.24, { aoBas: 0.6 }); c.piece([s * x, 0.95, z + d * 1.95], [s * x, Y0 + 0.95, z + d * 0.1], 0.06, 0.09, {}); c.piece([s * x, 0, z + d * 1.9], [s * x, 0.98, z + d * 1.9], 0.09, 0.09, { aoBas: 0.6 }) }
      // flanc fermé de planches
      for (let q = 0; q < RANGS; q++) c.plancher([s * (X0 + q * PAS_X), 0.05, z + d * 0.02], [s * (X0 + q * PAS_X), yi(q) - 0.05, z + d * 0.02], [s * PAS_X, 0, 0], 5, 0.03, { teinte: 0.82, aoBas: 0.45 })
      c.rondin([s * (X0 - 0.1), Y0 + 0.95, z], [s * fond, hF + 1.0, z], 0.05, 0.042, { ao: 0.8 })
    }
  }
  gradin(-1, -34, -11.5, false); gradin(-1, -8.5, 8.5, false); gradin(-1, 11.5, 34, false)
  gradin(1, -34, -7.9, true); gradin(1, 7.9, 34, true)

  loge(c, w, plan, r)

  // --- badauds debout derrière la palissade, par grappes
  for (const s of [-1, 1]) for (const [x, p] of [[7.42, 0.78], [7.98, 0.62], [8.5, 0.34]] as const) for (let z = -55; z < 55; z += 0.6) {
    const gr = 0.5 + 0.5 * Math.sin(z * 0.31 + s * 2 + x) * Math.cos(z * 0.13 + s)
    if (Math.abs(z) < 2 || r() > p * (0.55 + 0.75 * gr)) continue
    if (s > 0 && x > 8.2 && Math.abs(z) < 6.4) continue
    plan.places.push({ x: s * (x + al(-0.12, 0.12)), y: 0, z: z + al(-0.16, 0.16), ao: 0.95, debout: true, rang: 0 })
  }

  // --- mâts et oriflammes : le long des gradins, aux angles, aux entrées
  const mat = (x: number, z: number, h: number, l: number, hb: number, maison: number, motif: number, meuble: number, queue: number) => {
    c.rondin([x, -0.3, z], [x + al(-0.05, 0.05), h, z + al(-0.05, 0.05)], 0.062, 0.036, { teinte: 1.05, aoBas: 0.6 }); c.rondin([x, h, z], [x, h + 0.16, z], 0.055, 0.02, { teinte: 1.25 })
    plan.bannieres.push({ genre: 'mat', x, y: h - 0.08, z, l, h: hb, maison, motif, meuble, queue })
  }
  let k = 0
  for (const s of [-1, 1]) for (const z of [-33.8, -28, -22, -16, -11.2, 11.2, 16, 22, 28, 33.8]) {
    const m = k % 3 === 0 ? (z > 0 ? 0 : 1) : 2 + (k * 5) % 7; mat(s * (X0 + RANGS * PAS_X + 0.22), z, s > 0 ? 8.1 + al(-0.2, 0.5) : 7.0 + al(-0.2, 0.6), al(1.5, 2.3), al(1.0, 1.35), m, [7, 4, 1, 5, 0, 2, 3][k % 7], k % 2 ? k % 12 : -1, k % 3 === 1 ? 1 : 0.35); k++
  }
  for (const s of [-1, 1]) for (const zz of [-1, 1]) { mat(s * 5.4, zz * 57, 6.4, 2.3, 1.5, zz > 0 ? 0 : 1, 4, zz > 0 ? 0 : 1, 0.4); mat(s * 8.2, zz * 54, 5.2, 1.7, 1.0, zz > 0 ? 0 : 1, 1, -1, 1) }
  // gonfanons pendus aux poteaux de la palissade haute
  for (const s of [-1, 1]) for (const z of [-46, -40, 40, 46]) {
    const x = s * 8.6, m = z > 0 ? 0 : 1
    c.piece([x, -0.3, z], [x, 4.4, z], 0.13, 0.13, { aoBas: 0.5 }); c.rondin([x - s * 0.16, 4.25, z - 0.62], [x - s * 0.16, 4.25, z + 0.62], 0.03, 0.03, {})
    plan.bannieres.push({ genre: 'gonfanon', x: x - s * 0.18, y: 4.23, z, l: 1.1, h: 2.5, maison: m, motif: Math.abs(z) > 43 ? 7 : 8, meuble: Math.abs(z) > 43 ? 0 + m : 2, cap: s > 0 ? -Math.PI / 2 : Math.PI / 2, queue: 1 })
  }

  // --- pavillons aux deux bouts
  for (const zz of [1, -1]) {
    const m = zz > 0 ? 0 : 1
    pavillon(c, w, plan, zz * 0 + 9.5, zz * 66, 3.3, m, 1, r); pavillon(c, w, plan, -10.5, zz * 68, 3.0, m, 7, r)
    pavillon(c, w, plan, 18.5, zz * 72, 2.7, 2 + (zz > 0 ? 0 : 3), 1, r); pavillon(c, w, plan, -19.5, zz * 73, 2.8, 2 + (zz > 0 ? 4 : 1), 3, r)
    pavillon(c, w, plan, 27, zz * 62, 2.4, 6, 1, r); pavillon(c, w, plan, -28, zz * 60, 2.5, 8, 1, r); pavillon(c, w, plan, zz * 3, zz * 84, 3.4, m, 4, r)
    pavillon(c, w, plan, -zz * 14, zz * 86, 2.5, 4, 7, r); pavillon(c, w, plan, zz * 24, zz * 83, 2.6, 7, 1, r)
    // râteliers de lances, foin, tonneaux
    for (const s of [-1, 1]) plan.lances.push({ x: s * 6.1, z: zz * 49.5, s: zz })
    plan.foin.push({ x: 9.3, z: zz * 58.5, r: 1.5, h: 0.95 }, { x: -9.4, z: zz * 60, r: 1.9, h: 1.15 }, { x: -8.9, z: zz * 37.6, r: 1.0, h: 0.6 }, { x: 16.8, z: zz * 38, r: 1.6, h: 1.0 })
    for (const [x, z] of [[8.3, 36.6], [8.95, 36.9], [8.55, 37.3], [-8.4, 40.2], [-9.0, 40.5], [6.9, 59.3], [-7.2, 59.6], [-7.7, 59.1]]) plan.tonneaux.push({ x, y: 0, z: zz * z, r: al(0, 6.28), couche: r() < 0.16 ? 1 : 0 })
  }
  // torches : le long des palissades et devant la loge
  for (const s of [-1, 1]) for (let z = -52; z <= 52; z += 8) plan.torches.push(Math.abs(z) > 40 ? { x: s * 4.5, y: 1.3, z, grand: true } : { x: s * 7, y: 2.45, z })
  for (const q of plan.torches) {
    if (q.grand) { // brasero : trois pieds de fer, vasque à lames, bûches
      const fer = { teinte: 0.24, ao: 0.85 }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + q.z; c.rondin([q.x + Math.cos(a) * 0.42, -0.02, q.z + Math.sin(a) * 0.42], [q.x + Math.cos(a) * 0.16, 0.86, q.z + Math.sin(a) * 0.16], 0.017, 0.015, fer) }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, u = Math.cos(a), v = Math.sin(a); c.rondin([q.x + u * 0.13, 0.80, q.z + v * 0.13], [q.x + u * 0.34, 1.26, q.z + v * 0.34], 0.013, 0.010, fer) }
      for (const [h, R] of [[0.82, 0.14], [1.0, 0.225], [1.22, 0.325]] as const) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832, b = ((i + 1) / 14) * 6.2832; c.rondin([q.x + Math.cos(a) * R, h, q.z + Math.sin(a) * R], [q.x + Math.cos(b) * R, h, q.z + Math.sin(b) * R], 0.012, 0.012, fer) }
      for (let i = 0; i < 9; i++) { const a = r() * 6.283, l = al(0.16, 0.27), h = al(0.95, 1.2); c.rondin([q.x - Math.cos(a) * l, h, q.z - Math.sin(a) * l], [q.x + Math.cos(a) * l, h + al(-0.08, 0.14), q.z + Math.sin(a) * l], 0.042, 0.034, { teinte: 0.20, ao: 0.6 }) }
      continue
    }
    c.rondin([q.x, 0.9, q.z], [q.x, 2.18, q.z], 0.04, 0.036, { teinte: 0.7 })
    // panier de fer : lames évasées et deux cercles
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); c.rondin([q.x + u * 0.035, 2.12, q.z + v * 0.035], [q.x + u * 0.135, 2.42, q.z + v * 0.135], 0.007, 0.006, { teinte: 0.22, ao: 0.8 }) }
    for (const [h, R] of [[2.24, 0.080], [2.40, 0.130]] as const) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, b = ((i + 1) / 10) * 6.2832; c.rondin([q.x + Math.cos(a) * R, h, q.z + Math.sin(a) * R], [q.x + Math.cos(b) * R, h, q.z + Math.sin(b) * R], 0.007, 0.007, { teinte: 0.22, ao: 0.8 }) }
    c.rondin([q.x, 2.14, q.z], [q.x + 0.01, 2.40, q.z], 0.05, 0.075, { teinte: 0.16, ao: 0.6 })
  }
  // râteliers : deux montants, deux traverses encochées, une dizaine de lances appuyées
  for (const q of plan.lances) {
    const Z = q.z, L = 1.9
    for (const e of [-1, 1]) { c.piece([q.x, -0.2, Z + e * L], [q.x, 1.75, Z + e * L], 0.10, 0.10, { aoBas: 0.5 }); c.piece([q.x + 0.75, 0, Z + e * L], [q.x, 1.55, Z + e * L], 0.08, 0.08, { aoBas: 0.6 }) }
    c.piece([q.x, 1.62, Z - L - 0.2], [q.x, 1.62, Z + L + 0.2], 0.08, 0.12, {}); c.piece([q.x + 0.2, 0.28, Z - L - 0.1], [q.x + 0.2, 0.28, Z + L + 0.1], 0.07, 0.10, { aoBas: 0.7 })
    for (let i = 0; i < 9; i++) { if (r() < 0.12) continue; const z = Z - L + 0.22 + (i / 8) * (2 * L - 0.44), pe = al(-0.08, 0.08), H = al(3.3, 3.75); c.rondin([q.x - 0.46, 0.02, z + pe * -0.4], [q.x - 0.46 + 0.60 * (H / 1.75) * 0.62, H, z + pe], 0.030, 0.017, { teinte: al(1.15, 1.6), aoBas: 0.7 }) }
  }
  return plan
}

/** plis d'une étoffe pendue : d = abscisse en mètres, v = 0 en haut */
const plis = (d: number, v: number, g: number): number => { const w = d + 0.05 * Math.sin(d * 2.3 + g) + 0.05 * v * Math.sin(d * 4.7 + g * 2), f = (p: number, q: number) => { const e = Math.sin((w * 6.283) / p + q); return Math.sign(e) * Math.abs(e) ** 0.7 }; return (0.45 * f(0.41, g) + 0.32 * f(0.23, g * 1.7 + v * 0.7) + 0.45 * f(0.97, g * 0.6)) * (0.25 + 0.75 * Math.min(1, v * 1.3)) }

function loge(c: Charpente, w: Tisserand, plan: Plan, r: () => number): void {
  const { z0, z1, x0, x1, y } = LOGE, al = (a: number, b: number) => a + (b - a) * r(), n = 3, P = [z0, -2.15, 2.15, z1], ht = 5.35
  for (let k = 0; k <= n; k++) {
    const z = P[k]
    for (const [x, h] of [[x0, ht], [(x0 + x1) / 2, ht + 0.6], [x1, ht]] as const) c.piece([x, -0.4, z], [x, h, z], x === x0 ? 0.24 : 0.2, x === x0 ? 0.24 : 0.2, { aoBas: 0.45, teinte: 0.82, ao: x === x0 ? 1 : 0.6, usure: x === x0 ? 0.5 : 0 })
    // fermes du toit : pente vers la lice et vers l'arrière, entraits et liens courbes
    c.piece([x0 - 0.7, ht + 0.02, z], [(x0 + x1) / 2 + 0.05, ht + 1.62, z], 0.13, 0.19, { ao: 0.7 }); c.piece([(x0 + x1) / 2 - 0.05, ht + 1.62, z], [x1 + 0.4, ht + 0.02, z], 0.13, 0.19, { ao: 0.7 })
    c.piece([x0 - 0.2, ht + 0.05, z], [x1 + 0.2, ht + 0.05, z], 0.15, 0.2, { ao: 0.7 }); c.piece([(x0 + x1) / 2, ht, z], [(x0 + x1) / 2, ht + 1.6, z], 0.12, 0.12, { ao: 0.6 })
    if (k < n) { for (const [a, b] of [[z + 0.12, z + 1.0], [P[k + 1] - 0.12, P[k + 1] - 1.0]]) c.piece([x0, ht - 0.85, a], [x0, ht - 0.06, b], 0.12, 0.15, {}) }
  }
  for (const [x, yy, l, h] of [[x0, ht + 0.02, 0.2, 0.22], [x0 - 0.70, ht + 0.10, 0.09, 0.24], [x0 - 0.42, ht + 0.30, 0.10, 0.12], [x1, ht + 0.02, 0.18, 0.2], [(x0 + x1) / 2, ht + 1.66, 0.15, 0.2], [x0, y - 0.12, 0.24, 0.26], [x1, y - 0.12, 0.2, 0.24], [x0, y + 0.86, 0.2, 0.13]] as const) c.piece([x, yy, z0 - 0.25], [x, yy, z1 + 0.25], l, h, { ao: 0.9, teinte: 0.9 })
  c.plancher([x0 + 0.02, y, z0], [x0 + 0.02, y, z1], [x1 - x0 - 0.02, 0, 0], 20, 0.05, { ao: 0.5 })
  c.plancher([x0 + 2.3, y + 0.46, z0 + 0.2], [x0 + 2.3, y + 0.46, z1 - 0.2], [3.6, 0, 0], 12, 0.05, { ao: 0.45 }); c.piece([x0 + 2.3, y + 0.22, z0 + 0.2], [x0 + 2.3, y + 0.22, z1 - 0.2], 0.05, 0.46, { ao: 0.5 })
  // façade sous le plancher, en bardage ; parois latérales
  c.plancher([x0 - 0.06, 0.02, z0], [x0 - 0.06, y - 0.2, z0], [0, 0, z1 - z0], 46, 0.032, { teinte: 0.85, aoBas: 0.45, jour: 0.05, usure: 0.8 })
  for (const z of [z0, z1]) { c.plancher([x0, 0.02, z], [x0, y - 0.1, z], [x1 - x0, 0, 0], 26, 0.03, { teinte: 0.8, aoBas: 0.45 }); for (const yy of [y + 0.55, y + 1.02]) c.piece([x0, yy, z], [x1, yy, z], 0.08, 0.12, { ao: 0.8 }) }
  // balustres tournés
  for (let z = z0 + 0.3; z < z1; z += 0.3) c.rondin([x0, y + 0.05, z], [x0, y + 0.82, z], 0.035, 0.03, { teinte: 0.95 })
  // toit de bardeaux : rangs de planchettes qui se recouvrent
  for (const s of [-1, 1]) {
    const xa = s < 0 ? x0 - 0.8 : x1 + 0.5, xm = (x0 + x1) / 2, rangs = 15
    for (let q = 0; q < rangs; q++) for (let z = z0 - 0.45; z < z1 + 0.4;) {
      const l = al(0.16, 0.30), f0 = q / rangs, f1 = (q + 1.45) / rangs, X = (f: number) => xa + (xm - xa) * Math.min(1, f), Y = (f: number) => ht + 0.12 + 1.66 * Math.min(1, f)
      c.piece([X(f0), Y(f0) + 0.045 + al(0, 0.012), z + l / 2], [X(f1), Y(f1) + 0.012, z + l / 2 + al(-0.01, 0.01)], l - 0.012, 0.022, { teinte: al(0.55, 0.95) }); z += l
    }
  }
  // drap d'honneur, lambrequins, rideaux noués, tapisseries
  const lg = z1 - z0
  for (let k = 0; k <= 14; k++) plan.gouttieres.push({ x: x0 - 0.85, y: ht + 0.175 - 0.71, z: z1 + 0.3 - (k / 14) * (lg + 0.6) })
  w.nappe(70, 5, (u, v) => { const f = 0.42 + 0.17 * Math.abs(Math.cos(u * Math.PI * 14)); return [x0 - 0.835 - 0.015 * Math.sin(u * 60) * v, ht + 0.175 - v * (f + 0.12), z1 + 0.3 - u * (lg + 0.6)] }, { maison: 2, motif: 1, meuble: -1, souple: 0.035 }, [lg + 0.6, 0.5], (_u, v) => v)
  for (let k = 0; k < n; k++) {
    const a = P[k] + 0.14, b = P[k + 1] - 0.14, l = b - a
    w.nappe(Math.round(l * 30), 22, (u, v) => {
      const d = u * l, creux = Math.sin((Math.PI * d) / 0.70) ** 2 * 0.028 * Math.exp(-v * 5)
      return [x0 - 0.205 - (v > 0.05 ? 0.012 + 0.040 * plis(d, v, k * 2.7 + 1) + 0.03 * v : 0) + (v < 0.05 ? 0.27 * (1 - v / 0.05) : 0), y + 0.945 - creux - v * 1.42 * (1 + 0.02 * Math.cos(u * Math.PI * 2) + 0.010 * Math.sin(d * 5 + k)), b - u * l]
    }, { maison: k === 1 ? 2 : 3, motif: 8, meuble: [6, 2, 0][k], souple: 0.016 }, [l, 1.42], (_u, v) => v * v)
  }
  for (let k = 0; k <= n; k++) {
    const z = P[k], H = ht - 0.45 - (y + 0.2)
    w.nappe(14, 26, (u, v) => {
      const noue = Math.exp(-(((v - 0.56) / 0.16) ** 2)), larg = 0.62 * (1 - 0.66 * noue) * (0.8 + 0.2 * v), an = u * Math.PI * 2
      const q = Math.sin(an * 7 + k) * 0.03 * (1 - 0.7 * noue)
      return [x0 - 0.02 + Math.cos(an) * (0.20 * (1 - 0.18 * noue) + q), ht - 0.45 - v * H, z + Math.sin(an) * (Math.max(larg * 0.42, 0.165) + q)]
    }, { maison: 2, motif: 0, meuble: -1, souple: 0.02 }, [1.6, H], (_u, v) => Math.sin(Math.PI * v))
  }
  // tapisserie du fond et tentures des côtés
  w.nappe(30, 12, (u, v) => [x1 - 0.14 + Math.sin(u * 40) * 0.015, y + 3.35 - v * 2.95, z1 - 0.6 - u * (lg - 1.2)], { maison: 2, motif: 9, meuble: -1, souple: 0.008, ao: 0.55 }, [lg - 1.2, 2.95], (_u, v) => v, 'tapisserie')
  for (const [z, s] of [[z0 + 0.12, 1], [z1 - 0.12, -1]] as const) w.nappe(24, 10, (u, v) => [s > 0 ? x1 - 0.3 - u * 3.4 : x1 - 3.7 + u * 3.4, y + 3.3 - v * 2.4, z + Math.sin(u * 30) * 0.02], { maison: 3, motif: 6, meuble: -1, souple: 0.01, ao: 0.6 }, [3.4, 2.4], (_u, v) => v)
  // la cour : roi et reine au centre, le reste autour
  const gens: [number, number, number, number][] = [[1.15, -0.55, 0, 0], [1.15, 0.55, 1, 0], [1.05, -1.5, 2, 0], [1.05, 1.5, 4, 0], [1.05, -2.75, 3, 0], [1.05, 2.75, 5, 0], [1.0, -3.7, 8, 0], [1.0, 3.7, 6, 0], [1.0, -4.65, 9, 0], [1.0, 4.65, 11, 0],
    [2.9, -4.4, 7, 1], [2.95, -3.3, 9, 1], [2.9, -2.2, 6, 1], [3.0, -1.1, 11, 1], [2.9, 0.05, 5, 1], [2.95, 1.2, 3, 1], [2.9, 2.3, 7, 1], [3.0, 3.4, 8, 1], [2.9, 4.5, 6, 1]]
  for (const [dx, z, q, rg] of gens) plan.places.push({ x: x0 + dx, y: y + (rg ? 0.58 : 0.42), z: z + al(-0.08, 0.08), ao: rg ? 0.62 : 0.82, debout: rg === 1, cour: q, rang: rg })
  // hérauts debout au pied de la loge
  for (const z of [-5.2, 5.2]) plan.places.push({ x: x0 - 0.55, y: 0.05, z, ao: 0.95, debout: true, cour: 10, rang: 0 })
  // trônes
  for (const z of [-0.55, 0.55]) { for (const s of [-1, 1]) { c.piece([x0 + 1.75, y, z + s * 0.38], [x0 + 1.75, y + 1.95, z + s * 0.38], 0.1, 0.1, { ao: 0.7 }); c.piece([x0 + 1.75, y + 0.95, z + s * 0.38], [x0 + 1.15, y + 0.95, z + s * 0.38], 0.08, 0.08, { ao: 0.7 }) } c.plancher([x0 + 1.75, y + 0.3, z - 0.36], [x0 + 1.75, y + 1.85, z - 0.36], [0, 0, 0.72], 4, 0.04, { ao: 0.6 }) }
  // mâts du faîte
  for (const z of [z0 - 0.1, 0, z1 + 0.1]) { c.rondin([(x0 + x1) / 2, ht + 1.5, z], [(x0 + x1) / 2, ht + (z === 0 ? 5.0 : 4.0), z], 0.05, 0.028, { teinte: 1.1 }); plan.bannieres.push({ genre: 'mat', x: (x0 + x1) / 2, y: ht + (z === 0 ? 4.95 : 3.95), z, l: z === 0 ? 3.0 : 2.1, h: z === 0 ? 1.7 : 1.15, maison: z === 0 ? 2 : 3, motif: z === 0 ? 0 : 7, meuble: z === 0 ? 2 : -1, queue: 0.5 }) }
}

/** Pavillon rond : murs plissés, toit conique concave, lambrequin, haubans. */
function pavillon(c: Charpente, w: Tisserand, plan: Plan, x: number, z: number, R: number, maison: number, motif: number, r: () => number): void {
  const hm = 2.05 + r() * 0.2, ht = hm + R * (0.95 + r() * 0.2), ph = r() * 6.28, cote = 16, cle = `pavillon${z > 0 ? 'S' : 'N'}`
  const pan = (an: number) => { const q = Math.PI * 2 / cote, m = ((an % q) + q) % q - q / 2; return Math.cos(q / 2) / Math.cos(m) }
  const per = Math.PI * 2 * R, porte = Math.atan2(-Math.sign(z), -x * 0.03)
  // mur, ouvert vers la lice
  w.nappe(96, 8, (u, v) => {
    let a = porte + 0.16 + u * (Math.PI * 2 - 0.32); const ecart = Math.min(u, 1 - u), ouv = Math.exp(-((ecart / 0.03) ** 2)) * v * 0.32
    a += (u < 0.5 ? 1 : -1) * ouv * 0.9
    const pli = 1 + 0.010 * Math.sin(a * 48) * v + 0.02 * v * v, RR = R * pan(a - ph) * pli * (1 - 0.0 * ouv)
    return [x + Math.cos(-a) * RR, hm - v * (hm - 0.03), z + Math.sin(-a) * RR]
  }, { maison, motif, meuble: -1, souple: 0.03 }, [per, hm], (_u, v) => Math.sin(Math.PI * Math.min(1, v * 0.9)), cle)
  // toit
  w.nappe(96, 14, (u, v) => {
    const a = -u * Math.PI * 2, q = v ** 1.0, creux = Math.sin(Math.PI * q) * 0.11 * R, RR = (R * 1.045 * q + 0.03) * (q > 0.05 ? 1 + (pan(-a - ph) - 1) * q : 1)
    return [x + Math.cos(a) * RR, ht - (ht - hm) * q - creux * (1 - 0.35 * q) + 0.03, z + Math.sin(a) * RR]
  }, { maison, motif, meuble: -1, souple: 0.03 }, [per, Math.hypot(R, ht - hm)], (_u, v) => Math.sin(Math.PI * v), cle)
  w.nappe(128, 3, (u, v) => { const a = -u * Math.PI * 2, RR = R * 1.045 * pan(-a - ph) + 0.012; return [x + Math.cos(a) * RR, hm + 0.03 - v * (0.19 + 0.13 * Math.abs(Math.sin(u * Math.PI * cote * 1))), z + Math.sin(a) * RR] }, { maison: maison < 2 ? maison : (maison + 1) % 7 + 2, motif: 1, meuble: -1, souple: 0.02 }, [per, 0.32], (_u, v) => v, cle)
  c.rondin([x, 0, z], [x, ht + 0.35, z], 0.07, 0.05, {}); c.rondin([x, ht + 0.3, z], [x, ht + 1.9, z], 0.035, 0.022, { teinte: 1.1 })
  plan.bannieres.push({ genre: 'mat', x, y: ht + 1.85, z, l: 1.35, h: 0.6, maison, motif: maison % 2 ? 0 : 7, meuble: -1, queue: 1 })
  for (let k = 0; k < cote; k += 1) { const a = ph + (k / cote) * Math.PI * 2, e = [x + Math.cos(a) * R * 1.04, hm, z + Math.sin(a) * R * 1.04] as [number, number, number], s = [x + Math.cos(a) * (R + 1.5), 0.05, z + Math.sin(a) * (R + 1.5)] as [number, number, number]; if (Math.hypot(s[0] - x * 0, 0) < 5.2 && Math.abs(s[2]) < 62) continue; c.rondin(e, s, 0.009, 0.009, { teinte: 1.3 }); c.rondin([s[0], -0.1, s[2]], [s[0], 0.28, s[2]], 0.025, 0.02, {}) }
}
