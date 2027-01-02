/** Tonneaux, seaux, paniers (modèles CC0) et tas de foin hérissés de brins. */
import { BufferAttribute, BufferGeometry, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardNodeMaterial, Quaternion, Vector3, type DataTexture, type Material } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { prends } from '../../fichiers'
import { chemin, hasard, t } from './outils'
import { ombreFine } from './soleil'
import { U } from './etat'
import type { Plan } from './enceinte'

const { texture, uv, attribute, vec3, mix, float, smoothstep } = t

export async function accessoires(plan: Plan, chaume: DataTexture): Promise<{ groupe: Group; jeter: { dispose(): void }[] }> {
  const groupe = new Group(), jeter: { dispose(): void }[] = [], r = hasard(41), al = (a: number, b: number) => a + (b - a) * r(); groupe.name = 'accessoires'
  const lit = new GLTFLoader(), M = new Matrix4(), Q = new Quaternion(), un = new Vector3(1, 1, 1)
  const pose = async (f: string, L: { x: number; y: number; z: number; r: number; k: number; couche?: number }[]) => {
    const g = await lit.parseAsync(await (await prends(chemin(f))).arrayBuffer(), ''); let m: Mesh | null = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if ((o as Mesh).isMesh && !m) m = o as Mesh })
    if (!m) return
    const mm = m as Mesh, geo = mm.geometry.clone().applyMatrix4(mm.matrixWorld), im = new InstancedMesh(geo, mm.material as Material, L.length)
    L.forEach((q, i) => { Q.setFromEuler(new Euler(q.couche ? Math.PI / 2 : 0, q.r, 0, 'YXZ')); im.setMatrixAt(i, M.compose(new Vector3(q.x, q.y + (q.couche ? 0.37 * q.k : -0.02), q.z), Q, un.clone().multiplyScalar(q.k))) })
    im.castShadow = im.receiveShadow = true; im.name = f; im.frustumCulled = false; groupe.add(im); if (/panier|seau/.test(f)) groupe.add(ombreFine(im)); jeter.push(geo, mm.material as Material)
  }
  const seaux: { x: number; y: number; z: number; r: number; k: number }[] = [], paniers: typeof seaux = []
  for (const e of [-1, 1]) { seaux.push({ x: 6.6, y: 0, z: e * 47.2, r: al(0, 6), k: 1.05 }, { x: -7.6, y: 0, z: e * 57.6, r: al(0, 6), k: 1 }, { x: 8.0, y: 0, z: e * 57, r: al(0, 6), k: 1.1 }); paniers.push({ x: -8.1, y: 0, z: e * 58.4, r: al(0, 6), k: 1.5 }, { x: 8.4, y: 0, z: e * 38.1, r: al(0, 6), k: 1.6 }) }
  await Promise.all([pose('tonneau.glb', plan.tonneaux.map((q) => ({ ...q, k: al(0.96, 1.08) }))), pose('seau.glb', seaux), pose('panier.glb', paniers)])

  // foin : un dôme irrégulier, puis des brins qui dépassent
  const p: number[] = [], w: number[] = [], c: number[] = [], id: number[] = []
  for (const q of plan.foin) {
    const N = 34, K = 14, base = p.length / 3, s = r() * 9, R = (a: number, v: number) => q.r * (1 + 0.15 * Math.sin(a * 3 + s + v * 2) + 0.09 * Math.sin(a * 7 + s * 2 + v * 7) + 0.055 * Math.sin(a * 13 + v * 15 + s) + 0.03 * Math.sin(a * 23 - v * 21))
    const pt = (a: number, v: number): [number, number, number] => { const el = v * Math.PI / 2, rr = R(a, v) * Math.cos(el) ** 0.8; return [q.x + Math.cos(a) * rr, Math.sin(el) ** 0.85 * q.h * (1 + 0.16 * Math.sin(a * 2 + s) * Math.cos(el) + 0.07 * Math.sin(a * 5 + v * 9) * Math.cos(el)) - 0.03, q.z + Math.sin(a) * rr] }
    for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, v = j / K; p.push(...pt(a, v)); w.push((i / N) * Math.round(q.r * 4), v * q.r * 1.1); const o = 0.42 + 0.58 * Math.min(1, v * 2.4); c.push(o, o, o) }
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const o = base + j * (N + 1) + i; id.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2) }
    for (let i = 0; i < 4200 * q.r; i++) {
      const sol = r() < 0.16, a = r() * 6.283, v = r() ** 1.2, o = pt(a, v), l = al(0.16, 0.42), h = r() * 6.283, y = al(-0.35, 0.55), e = al(0.0030, 0.0065), b0 = p.length / 3, u0 = r() * 3, oc = 0.35 + 1.0 * r()
      if (sol) { const d = q.r * al(0.95, 1.5); o[0] = q.x + Math.cos(a) * d; o[2] = q.z + Math.sin(a) * d; o[1] = 0.03 }
      const dx = Math.cos(h) * l, dz = Math.sin(h) * l, dy = sol ? al(-0.01, 0.03) : y * l
      p.push(o[0] - dx / 2 - Math.sin(h) * e, o[1] - dy / 2 + 0.012, o[2] - dz / 2 + Math.cos(h) * e, o[0] - dx / 2 + Math.sin(h) * e, o[1] - dy / 2 + 0.012, o[2] - dz / 2 - Math.cos(h) * e, o[0] + dx / 2, o[1] + dy / 2 + 0.02, o[2] + dz / 2)
      w.push(u0, 0, u0 + 0.01, 0, u0, 0.1); c.push(oc, oc, oc, oc, oc, oc, oc * 1.2, oc * 1.2, oc * 1.2); id.push(b0, b0 + 1, b0 + 2)
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(w), 2)); g.setAttribute('occ', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(id); g.computeVertexNormals()
  const m = new MeshStandardNodeMaterial({ side: DoubleSide }), s = texture(chaume).sample(uv()), o = attribute('occ', 'vec3').x, ny = t.normalWorldGeometry.y
  let col = s.rgb.mul(vec3(1.35, 1.18, 0.86)).mul(mix(0.6, 1.25, s.a)); col = mix(col.mul(mix(1, 0.6, U.sol.w)), vec3(0.72, 0.75, 0.80), U.sol.z.mul(smoothstep(0.25, 0.7, ny)))
  m.colorNode = col; m.roughnessNode = float(0.86); m.metalnessNode = float(0); m.aoNode = o.clamp(0, 1); m.colorNode = col.mul(o.clamp(0.5, 1.35))
  const me = new Mesh(g, m); me.castShadow = me.receiveShadow = true; me.name = 'foin'; groupe.add(me); jeter.push(g, m)
  return { groupe, jeter }
}
