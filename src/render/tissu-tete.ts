// Cagoule d'étoffe : la housse « complète » habille aussi la tête (cheval et poney sans chanfrein), sous la bride, avec des trous ourlés pour les yeux et les oreilles.
import { BufferAttribute, BufferGeometry, FrontSide, MeshPhysicalNodeMaterial, type SkinnedMesh } from 'three/webgpu'
import { MONTURES } from '../sim/allure'
import type { V3 } from '../sim/math'
import type { Look } from './apparence'
import { T } from './matieres'
import type { Monture } from './monture'
import { filMetal, pente, repere, teinture, type Fils } from './tissu-matiere'
const { vec2, vec3, float, attribute, mix, smoothstep, abs, sin, max, min, step, length, texture, sqrt, atan } = T
type N = any
/** [y, z] au repos : œil, rayon de l'œil, muserolle */
const REPERES: Record<string, { oeil: [number, number]; ro: number; nez: [number, number] }> = { cheval: { oeil: [1.815, -1.325], ro: .038, nez: [1.655, -1.405] }, poney: { oeil: [1.39, -1.205], ro: .033, nez: [1.245, -1.29] } }
const geos = new Map<string, BufferGeometry>()
export function cagoule(mo: Monture, l: Look, f: Fils, g: BufferGeometry): SkinnedMesh | null {
  const r = REPERES[l.espece]; if (!r) return null; const os = MONTURES[l.espece].os, B = (n: string) => os.find(b => b.nom === n)!, A = B('tete').tete, E = B('tete').bout, L = Math.hypot(E[1] - A[1], E[2] - A[2]), d = [(E[1] - A[1]) / L, (E[2] - A[2]) / L], u = [-d[1], d[0]], a = (y: number, z: number) => (y - A[1]) * d[0] + (z - A[2]) * d[1], h = (y: number, z: number) => (y - A[1]) * u[0] + (z - A[2]) * u[1], fin = a(...r.nez) + .034
  let G = geos.get(l.espece); if (!G) geos.set(l.espece, G = coque(g, (y, z) => a(y, z) > -.13 && a(y, z) < fin + .03))
  const m = new MeshPhysicalNodeMaterial({ side: FrontSide, alphaTest: .5 }), p = attribute('repos', 'vec3'), dy = p.y.sub(A[1]), dz = p.z.sub(A[2]), ca = dy.mul(d[0]).add(dz.mul(d[1])).toVar(), ch = dy.mul(u[0]).add(dz.mul(u[1])).toVar(), ax = abs(p.x)
  const oe = length(vec2(ca.sub(a(...r.oeil)).mul(.80), ch.sub(h(...r.oeil)).mul(1.02))).sub(r.ro + .010).add(step(ax, .03)), o0 = B('oreilleD').tete as V3, o1 = B('oreilleD').bout as V3, lo = Math.hypot(o1[0] - o0[0], o1[1] - o0[1], o1[2] - o0[2]), od = o0.map((v, i) => (o1[i] - v) / lo), q = vec3(ax.sub(o0[0]), p.y.sub(o0[1]), p.z.sub(o0[2])), lg = T.dot(q, vec3(...(od as V3))), or0 = length(q.sub(vec3(...(od as V3)).mul(max(lg, -.03)))).sub(.041)
  const nez = float(fin).sub(ca), sd = min(min(nez, oe), or0).toVar(); m.opacityNode = step(0, sd)
  const c1 = vec3(...teinture(l.c1)), c2 = vec3(...teinture(l.c2 === l.c1 ? l.c3 : l.c2)), or = vec3(...filMetal(l)), ang = atan(p.x, ch.add(.03)), uv = vec2(ang.mul(.085), ca).toVar(), tr = texture(f.trame, uv.div(.034)), da = smoothstep(.40, .60, texture(f.damas, uv.div(.24)).r), fr = texture(f.froisse, uv.div(.5))
  // bande médiane sur le chanfrein, bordée d'un galon ; galon autour des trous et du nez
  const bl = float(.026).sub(ax).add(step(ch, -.02).negate()), haut = step(-.02, ch), gm = step(abs(bl.add(.005)), .005).mul(haut), g0 = step(sd, .0145).mul(step(.0035, sd)), corde = step(sd, .0035)
  let c: N = mix(c1, c2, step(0, bl).mul(haut)).mul(mix(.62, 1.10, tr.b)).mul(mix(.92, 1.06, da)).mul(fr.b.sub(.5).mul(.24).add(1)); const gal = texture(f.galon, vec2(uv.x.add(uv.y).div(.044), sd.sub(.0035).div(.011))), t2 = texture(f.galon, vec2(ca.div(.040), bl.add(.010).div(.010))), gb = mix(gal.b, t2.b, gm.mul(g0.oneMinus())), k = max(g0, gm), to = sin(uv.x.add(uv.y).mul(1500)).mul(.28).add(.72)
  c = mix(c, or.mul(mix(.22, 1.12, gb)), k); c = mix(c, or.mul(to), corde); c = c.mul(mix(.62, 1, smoothstep(0, .006, abs(sd.sub(.0155))))); m.colorNode = c; const met = max(k, corde); m.metalnessNode = met.mul(.86); m.roughnessNode = mix(mix(.90, .50, da), .42, met); m.sheenNode = c.mul(.30).mul(met.oneMinus()); m.sheenRoughness = .45; m.specularIntensity = .28
  const R = repere(uv, T.normalView), pt = pente(tr, .6).mul(met.oneMinus()).add(pente(fr, .75)), gx = T.dFdx(sd), gy = T.dFdy(sd), px = T.dFdx(T.positionView), py = T.dFdy(T.positionView), tb = px.mul(gx).add(py.mul(gy)), bord = tb.div(max(length(tb), 1e-9)).mul(sqrt(max(float(1).sub(sd.div(.0045)), 0)).negate().mul(.9)); m.normalNode = T.normalView.add(R.T.mul(pt.x)).add(R.B.mul(pt.y)).add(bord).normalize()
  const e = mo.sk.maille(G, m); e.castShadow = false; return e
}
/** enveloppe lissée, à quelques millimètres de la peau, avec les poids des os de la peau */
function coque(g: BufferGeometry, garde: (y: number, z: number) => boolean): BufferGeometry {
  const P = g.attributes.repos ?? g.attributes.position, Q = g.attributes.normal, I = g.index!.array, neuf = new Map<number, number>(), vx: number[] = [], ix: number[] = []
  for (let i = 0; i < I.length; i += 3) { if (![0, 1, 2].every(k => garde(P.getY(I[i + k]), P.getZ(I[i + k])))) continue; for (let k = 0; k < 3; k++) { let v = neuf.get(I[i + k]); if (v === undefined) { v = vx.length; neuf.set(I[i + k], v); vx.push(I[i + k]) } ix.push(v) } }
  const cles = new Map<string, number>(), so: number[] = [], rep: number[] = []; for (const v of vx) { const k = [P.getX(v), P.getY(v), P.getZ(v)].map(x => Math.round(x * 2e4)).join(); let s = cles.get(k); if (s === undefined) { s = rep.length; cles.set(k, s); rep.push(v) } so.push(s) }
  const n = rep.length, vois = Array.from({ length: n }, () => new Set<number>()); for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = so[ix[i + k]], b = so[ix[i + (k + 1) % 3]]; if (a !== b) { vois[a].add(b); vois[b].add(a) } }
  const nm = Array.from({ length: n }, () => [0, 0, 0]); vx.forEach((v, i) => { const m = nm[so[i]]; m[0] += Q.getX(v); m[1] += Q.getY(v); m[2] += Q.getZ(v) }); for (const m of nm) { const l = Math.hypot(m[0], m[1], m[2]) || 1; m[0] /= l; m[1] /= l; m[2] /= l }
  const base = rep.map(v => [P.getX(v), P.getY(v), P.getZ(v)]); let pos = base.map((b, i) => b.map((x, k) => x + nm[i][k] * .0062)); for (let t = 0; t < 14; t++) { const o = pos; pos = o.map((q, i) => { const w = vois[i]; if (!w.size) return q; const s = [0, 0, 0]; for (const j of w) for (let k = 0; k < 3; k++) s[k] += o[j][k] / w.size; const e = q.map((x, k) => x * .45 + s[k] * .55), h = e.reduce((z, x, k) => z + (x - base[i][k]) * nm[i][k], 0), m = Math.max(.0048, Math.min(.0095, h)); return e.map((x, k) => x + nm[i][k] * (m - h)) }) }
  const no = Array.from({ length: n }, () => [0, 0, 0]); for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [so[ix[i]], so[ix[i + 1]], so[ix[i + 2]]], U = pos[b].map((x, k) => x - pos[a][k]), V = pos[c].map((x, k) => x - pos[a][k]), w = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]; for (const s of [a, b, c]) for (let k = 0; k < 3; k++) no[s][k] += w[k] } for (const m of no) { const l = Math.hypot(m[0], m[1], m[2]) || 1; m[0] /= l; m[1] /= l; m[2] /= l }
  const o = new BufferGeometry(), F = (f: (i: number) => number[]) => new BufferAttribute(new Float32Array(so.flatMap(f)), 3); o.setAttribute('position', F(s => pos[s])); o.setAttribute('normal', F(s => no[s])); o.setAttribute('repos', F(s => pos[s])); for (const k of ['skinIndex', 'skinWeight']) { const s = g.attributes[k], T0 = k === 'skinIndex' ? Uint16Array : Float32Array, v = new T0(vx.length * 4); vx.forEach((w, i) => { v[i * 4] = s.getX(w); v[i * 4 + 1] = s.getY(w); v[i * 4 + 2] = s.getZ(w); v[i * 4 + 3] = s.getW(w) }); o.setAttribute(k, new BufferAttribute(v, 4)) } o.setIndex(ix); return o
}
