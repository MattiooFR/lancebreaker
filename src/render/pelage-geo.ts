// Géométrie du pelage : la même maille que le reste de la monture, avec le sens du poil et les zones de peau rangés dans un seul tampon.
import { BufferAttribute, BufferGeometry, InstancedBufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three/webgpu'
import { T } from './matieres'
const cache = new WeakMap<BufferGeometry, BufferGeometry>()
/** tangent = sens de pousse (suit les os) ; paquet = [sens au repos, —][nu, humide, occlusion, longueur][tache, signe, ombré, éclairci][crin, corne, bas, creux] */
export function geometriePelage(g: BufferGeometry): BufferGeometry {
  const d = cache.get(g); if (d) return d
  const n = g.attributes.position.count, a = g.attributes, fl = a._flux as BufferAttribute, src = [a._peau, a._signe, a.color] as BufferAttribute[], u = new Uint8Array(n * 16), t = new Int8Array(n * 4), o8 = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)))
  for (let i = 0; i < n; i++) { const x = fl.getX(i), y = fl.getY(i), z = fl.getZ(i), l = Math.hypot(x, y, z) || 1; t[i * 4] = Math.round(x / l * 127); t[i * 4 + 1] = Math.round(y / l * 127); t[i * 4 + 2] = Math.round(z / l * 127); t[i * 4 + 3] = 127; u[i * 16] = o8(x / l * .5 + .5); u[i * 16 + 1] = o8(y / l * .5 + .5); u[i * 16 + 2] = o8(z / l * .5 + .5); src.forEach((s, k) => { const b = i * 16 + 4 + k * 4; u[b] = o8(s.getX(i)); u[b + 1] = o8(s.getY(i)); u[b + 2] = o8(s.getZ(i)); u[b + 3] = o8(s.getW(i)) }) }
  const r = new BufferGeometry(), ib = new InterleavedBuffer(u, 16); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) r.setAttribute(k, a[k]); r.setAttribute('repos', a.position); r.setAttribute('tangent', new BufferAttribute(t, 4, true)); ['p_sens', 'p_peau', 'p_signe', 'p_zone'].forEach((k, i) => r.setAttribute(k, new InterleavedBufferAttribute(ib, 4, i * 4, true))); r.setIndex(g.index); r.boundingSphere = g.boundingSphere; r.userData = g.userData; cache.set(g, r); return r
}
/** même maille répétée en couches, la plus haute d'abord : les couches du dessous ne sont calculées que là où on les voit */
export function geometrieCoques(g: BufferGeometry) { const p = geometriePelage(g), r = new InstancedBufferGeometry(); for (const k in p.attributes) r.setAttribute(k, p.attributes[k]); r.setIndex(p.index); r.boundingSphere = g.boundingSphere; r.instanceCount = 1; return r }
export const lit = () => { const at = (k: string) => T.attribute(k, 'vec4'); return { sens: at('p_sens').xyz.mul(2).sub(1), peau: at('p_peau'), signe: at('p_signe'), zone: at('p_zone') } }
