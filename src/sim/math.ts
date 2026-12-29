// Vecteurs [x,y,z] et quaternions [w,x,y,z] (l'ordre de MuJoCo). Y vers le haut, avant = -Z, droite = +X.
export type V3 = [number, number, number]
export type Q = [number, number, number, number]
export const v = (x = 0, y = 0, z = 0): V3 => [x, y, z]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const capLen = (a: V3, m: number): V3 => { const l = len(a); return l > m ? mul(a, m / l) : a }
export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** fraction d'un filtre exponentiel de constante tau pendant dt */
export const vers = (dt: number, tau: number) => 1 - Math.exp(-dt / tau)

export const ID: Q = [1, 0, 0, 0]
export const qmul = (a: Q, b: Q): Q => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]]
export const conj = (a: Q): Q => [a[0], -a[1], -a[2], -a[3]]
export const qnorm = (a: Q): Q => { const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1; return [a[0] / l, a[1] / l, a[2] / l, a[3] / l] }
export const rot = (q: Q, a: V3): V3 => {
  const [w, x, y, z] = q, tx = 2 * (y * a[2] - z * a[1]), ty = 2 * (z * a[0] - x * a[2]), tz = 2 * (x * a[1] - y * a[0])
  return [a[0] + w * tx + y * tz - z * ty, a[1] + w * ty + z * tx - x * tz, a[2] + w * tz + x * ty - y * tx]
}
export const irot = (q: Q, a: V3): V3 => rot(conj(q), a)
export const axe = (u: V3, t: number): Q => { const s = Math.sin(t / 2); return [Math.cos(t / 2), u[0] * s, u[1] * s, u[2] * s] }
export const rx = (t: number) => axe([1, 0, 0], t)
export const ry = (t: number) => axe([0, 1, 0], t)
export const rz = (t: number) => axe([0, 0, 1], t)
/** plus petite rotation qui amène la direction a sur b */
export const arc = (a: V3, b: V3): Q => {
  const u = norm(a), w = norm(b), d = dot(u, w)
  if (d < -.99999) { const p = Math.abs(u[0]) < .9 ? norm(cross(u, [1, 0, 0])) : norm(cross(u, [0, 1, 0])); return [0, ...p] }
  const c = cross(u, w); return qnorm([1 + d, c[0], c[1], c[2]])
}
/** vecteur rotation (axe × angle, angle ≤ π) */
export const qlog = (q: Q): V3 => {
  const s = q[0] < 0 ? -1 : 1, n = Math.hypot(q[1], q[2], q[3])
  if (n < 1e-9) return [0, 0, 0]
  const k = 2 * Math.atan2(n, q[0] * s) / n * s
  return [q[1] * k, q[2] * k, q[3] * k]
}
export const qexp = (r: V3): Q => { const a = len(r); return a < 1e-9 ? [1, 0, 0, 0] : axe(mul(r, 1 / a), a) }
export const slerp = (a: Q, b: Q, t: number): Q => qmul(a, qexp(mul(qlog(qmul(conj(a), b)), t)))
/** repère dont -Z vise `av` et +Y se rapproche de `haut` */
export const regard = (av: V3, haut: V3 = [0, 1, 0]): Q => {
  const z = mul(norm(av), -1); let x = cross(haut, z); if (len(x) < 1e-6) x = [1, 0, 0]; x = norm(x); const y = cross(z, x)
  return mat2q([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]])
}
export const mat2q = (m: number[]): Q => {
  const t = m[0] + m[4] + m[8]
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s] }
  if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s] }
  if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s] }
  const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]
}
/** tirage reproductible */
export const tirage = (graine: number) => () => { graine = graine + 0x6D2B79F5 | 0; let t = Math.imul(graine ^ graine >>> 15, 1 | graine); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
