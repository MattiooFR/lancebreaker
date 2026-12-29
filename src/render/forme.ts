// Mesure le corps d'une monture tranche par tranche : rayon autour de l'axe du dos, lissé.
import { DynamicDrawUsage, BufferAttribute, type BufferGeometry, type Material } from 'three/webgpu'
import { clamp } from '../sim/math'
import { T } from './matieres'
const NA = 24
export function profil(g: BufferGeometry, yc: number, z0: number, z1: number, K: number, yb: number, passes = 2) {
  const P = g.attributes.position as BufferAttribute; let B: number[][] = []
  for (let k = 0; k < K; k++) { const z = z0 + (z1 - z0) * k / (K - 1), r = new Array(NA).fill(0); for (let i = 0; i < P.count; i++) { const Y = P.getY(i), Z = P.getZ(i); if (Math.abs(Z - z) > .05 || Y < yb) continue; const X = Math.abs(P.getX(i)), a = Math.floor(Math.atan2(X, Y - yc) / Math.PI * NA); if (a >= 0 && a < NA) r[a] = Math.max(r[a], Math.hypot(X, Y - yc)) } for (let p = 0; p < 2; p++) for (let a = 1; a < NA; a++) if (!r[a]) r[a] = r[a - 1]; B.push(r) }
  for (let p = 0; p < passes; p++) B = B.map((l, k) => l.map((v, a) => (v * 2 + B[Math.max(0, k - 1)][a] + B[Math.min(K - 1, k + 1)][a] + l[Math.max(0, a - 1)] + l[Math.min(NA - 1, a + 1)]) / 6))
  return (k: number, th: number) => { const f = clamp(th / Math.PI * NA - .5, 0, NA - 1.001), i = Math.floor(f), q = clamp(k, 0, K - 1.0001), j = Math.floor(q), l = (n: number) => B[n][i] + (B[n][i + 1] - B[n][i]) * (f - i), u = l(j), w = l(Math.min(K - 1, j + 1)); return u + (w - u) * (q - j) }
}
/** maille déformée par le processeur : garde la position précédente pour un flou de mouvement et un anticrénelage justes */
export function mouvante(g: BufferGeometry, m: Material) { const p = g.attributes.position as BufferAttribute, a = new BufferAttribute(new Float32Array(p.array.length), 3); a.setUsage(DynamicDrawUsage); g.setAttribute('avant', a); let vu = false; (m as any).positionNode ??= T.Fn(() => { T.positionPrevious.assign(T.attribute('avant', 'vec3')); return T.positionLocal })()
  return () => { (a.array as Float32Array).set(vu ? p.array as Float32Array : p.array as Float32Array); vu = true; a.needsUpdate = true } }
