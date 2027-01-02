// Chargement des modèles et squelettes posés à la main (aucune animation dans les fichiers).
import { Bone, BufferAttribute, type BufferGeometry, LinearSRGBColorSpace, Matrix4, type Mesh, NoColorSpace, Quaternion, RepeatWrapping, Skeleton, SkinnedMesh, SRGBColorSpace, type Material, type Texture, Vector3 } from 'three/webgpu'
import { prends } from '../fichiers'
import { Images } from './images'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Q, V3 } from '../sim/math'
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new Images(), geos = new Map<string, Promise<BufferGeometry>>(), tex = new Map<string, Promise<Texture>>()
export const image = (f: string, srgb: boolean) => { const k = f + srgb; let p = tex.get(k); if (!p) { p = tl.loadAsync('modeles/' + f).then(t => { t.flipY = false; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; return t }); tex.set(k, p) } return p }
void LinearSRGBColorSpace
/** géométrie en mètres, dans la pose de repos ; l'ordre des os est celui des données */
export function geometrie(nom: string, tetes?: Record<string, V3>): Promise<BufferGeometry> {
  let p = geos.get(nom); if (p) return p; p = prends(`modeles/${nom}.glb`).then(r => r.arrayBuffer()).then(b => gl.parseAsync(b, '')).then(g => {
    let m!: Mesh; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if ((o as Mesh).isMesh) m = o as Mesh }); const s = m as SkinnedMesh, D = new Matrix4(); if (s.isSkinnedMesh) { const b = s.skeleton.bones[0], h = tetes![b.name]; D.makeTranslation(h[0], h[1], h[2]).multiply(s.skeleton.boneInverses[0]) } else D.copy(m.matrixWorld)
    const q = m.geometry, P = q.attributes.position, n = P.count, a = new Float32Array(n * 3), v = new Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(P as BufferAttribute, i).applyMatrix4(D); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z } q.setAttribute('position', new BufferAttribute(a, 3))
    const N = q.attributes.normal, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(N as BufferAttribute, i).normalize(); c[i * 3] = v.x; c[i * 3 + 1] = v.y; c[i * 3 + 2] = v.z } q.setAttribute('normal', new BufferAttribute(c, 3))
    const U = q.attributes.uv, u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = U.getX(i); u[i * 2 + 1] = U.getY(i) } q.setAttribute('uv', new BufferAttribute(u, 2)); q.setAttribute('repos', new BufferAttribute(a.slice(), 3))
    if (s.isSkinnedMesh) q.userData.os = s.skeleton.bones.map(b => b.name); q.computeBoundingSphere(); return q }); geos.set(nom, p); return p
}
const un = new Vector3(1, 1, 1), vt = new Vector3(), qt = new Quaternion()
export const pose = (m: Matrix4, p: V3, q: Q, e?: Vector3) => m.compose(vt.set(p[0], p[1], p[2]), qt.set(q[1], q[2], q[3], q[0]), e ?? un)
export class Squelette {
  readonly os: Bone[]; readonly sk: Skeleton; readonly idx: Record<string, number> = {}
  constructor(noms: string[], tetes: V3[], ordre: string[] = noms) { const par = Object.fromEntries(noms.map((n, i) => [n, i])); this.os = ordre.map((n, i) => { const b = new Bone(); b.name = n; b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; this.idx[n] = i; return b }); this.sk = new Skeleton(this.os, ordre.map(n => { const t = tetes[par[n]]; return new Matrix4().makeTranslation(-t[0], -t[1], -t[2]) })) }
  maille(g: BufferGeometry, mat: Material) { const m = new SkinnedMesh(g, mat); m.bind(this.sk, new Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m }
}
