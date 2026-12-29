// Yeux des montures : globe sombre et humide, iris en fibres vu à travers la cornée, pupille horizontale, paupière qui cligne, cils.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, MeshPhysicalNodeMaterial, SphereGeometry, Vector3 } from 'three/webgpu'
import { tirage } from '../sim/math'
import type { Look } from './apparence'
import { T } from './matieres'
import type { Monture } from './monture'
import type { Racines } from './pelage-fixes'
/* eslint-disable @typescript-eslint/no-explicit-any */
const { vec2, vec3, float, mix, smoothstep, clamp, normalize, max, abs, dot, atan, length, uniform, mx_noise_float, positionGeometry, normalGeometry } = T
let globe: BufferGeometry | null = null, cap: BufferGeometry | null = null
/** globe tourné vers +Z, cornée bombée */
function gGlobe() { if (globe) return globe; const g = new SphereGeometry(1, 40, 28).rotateX(Math.PI / 2), P = g.attributes.position as BufferAttribute, v = new Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); const a = Math.hypot(v.x / 1.12, v.y), k = Math.max(0, 1 - (a / .74) ** 2) * (v.z > 0 ? 1 : 0); v.multiplyScalar(1 + .055 * k); P.setXYZ(i, v.x, v.y, v.z) } g.computeVertexNormals(); return globe = g }
/** paupière : calotte qui tourne autour de l'axe des coins de l'œil */
function gCap() { return cap ??= new SphereGeometry(1.045, 28, 14, 0, Math.PI, 0, Math.PI * .5).rotateX(0) }
export class Yeux {
  groupe = new Group(); private o: { g: Mesh; p: Mesh; B: Matrix4; r: number }[] = []; private cils: Mesh; private suiv = 1.5; private t = 0; private ferme = 0; private regard = uniform(new Vector3()); private but = new Vector3(); private saut = 0; private R = tirage(7)
  constructor(mo: Monture, l: Look, D: Racines) {
    const boeuf = mo.espece === 'vache' || mo.espece === 'taureau', h = mo.noms.indexOf('tete'), H = mo.tetes[h], m = new MeshPhysicalNodeMaterial(), p = positionGeometry, n = normalize(normalGeometry), reg = this.regard
    // le regard traverse la cornée, est dévié, puis touche l'iris en retrait : l'iris paraît au fond de l'œil
    const oeil = T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xyz, V = normalize(oeil.sub(p)), Rf = T.refract(V.negate(), n, float(1 / 1.336)), t = float(.70).sub(p.z).div(Rf.z.min(-.08)), q = p.xy.add(Rf.xy.mul(max(t, 0))).sub(reg.xy).toVar(), e = vec2(q.x.div(1.16), q.y), rr = length(e).div(.66).toVar(), a = atan(e.y, e.x), dedans = smoothstep(1.03, .95, rr)
    const fib = mx_noise_float(vec3(a.mul(11), rr.mul(1.6), 0)).mul(.55).add(mx_noise_float(vec3(a.mul(31), rr.mul(3), 4)).mul(.45)), gra = mx_noise_float(vec3(q.mul(9), 2)).mul(.05), pup = length(vec2(q.x.div(.40), q.y.add(smoothstep(.0, .18, q.y).mul(gra)).div(.185))).pow(1.0), dansP = smoothstep(1.10, .94, pup.add(abs(q.x).mul(.12)))
    const brun = boeuf ? vec3(.052, .026, .013) : vec3(.105, .046, .017), iris = mix(brun.mul(.45), brun.mul(1.65), clamp(fib.mul(.9).add(.45), 0, 1)).mul(mix(1.25, .42, smoothstep(.45, 1, rr))).mul(mix(.55, 1, smoothstep(1.0, 1.7, pup))), noir = vec3(.0025, .0034, .0052), blanc = mix(vec3(.075, .048, .036), boeuf ? vec3(.15, .095, .070) : vec3(.34, .26, .21), smoothstep(1.05, 1.42, rr)), vei = smoothstep(.55, .75, mx_noise_float(vec3(a.mul(5), rr.mul(2), 8)).abs().oneMinus()).mul(.0)
    const ombre = mix(.16, 1, smoothstep(.62, .10, p.y)).mul(mix(.45, 1, smoothstep(-.60, -.30, p.y))); m.colorNode = mix(blanc.mul(vei.oneMinus()), mix(iris, noir, dansP), dedans).mul(ombre); m.roughness = .5; m.specularIntensity = .3; m.clearcoat = 1; m.clearcoatRoughness = .035; m.aoNode = ombre; m.ior = 1.38
    const mp = new MeshPhysicalNodeMaterial({ side: DoubleSide }); mp.colorNode = vec3(.028, .021, .018).mul(mx_noise_float(p.mul(vec3(3, 26, 26))).mul(.35).add(1)); mp.roughness = .48; mp.specularIntensity = .6; void dot
    for (const y of D.yeux) {
      // axe horizontal de l'œil : du coin arrière au coin avant de la fente ; Z du globe = vers l'extérieur
      const Z = new Vector3(...y.n as [number, number, number]), F = D.fentes!, a0 = F.reduce((u, v) => v[0] > u[0] ? v : u), a1 = F.reduce((u, v) => v[0] < u[0] ? v : u), X = new Vector3(0, a1[1] - a0[1], a1[0] - a0[0]).normalize(); X.addScaledVector(Z, -X.dot(Z)).normalize(); if (y.c[0] > 0) X.negate(); const Y = new Vector3().crossVectors(Z, X); if (Y.y < 0) { Y.negate(); X.negate() } const B = new Matrix4().makeBasis(X, Y, Z).scale(new Vector3(y.r, y.r, y.r)).setPosition(y.c[0] - H[0], y.c[1] - H[1], y.c[2] - H[2])
      const g = new Mesh(gGlobe(), m), c = new Mesh(gCap(), mp); for (const k of [g, c]) { k.matrixAutoUpdate = false; k.receiveShadow = true; k.frustumCulled = false; this.groupe.add(k) } this.o.push({ g, p: c, B, r: y.r })
    }
    // cils : rangée de poils raides sur la paupière du haut, plus courts en bas
    const P: number[] = [], N: number[] = [], ix: number[] = [], r = tirage(31), F = D.fentes!, cy = F.reduce((s, v) => s + v[1], 0) / F.length, cz = F.reduce((s, v) => s + v[0], 0) / F.length
    for (const y of D.yeux) for (let i = 0; i < F.length; i++) { const A = F[i], C = F[(i + 1) % F.length], haut = (A[1] + C[1]) / 2 > cy + .001, nb = haut ? 13 : 3; for (let k = 0; k < nb; k++) { const f = r(), z = A[0] + (C[0] - A[0]) * f, Y0 = A[1] + (C[1] - A[1]) * f, dz = z - cz, dy = Y0 - cy, dl = Math.hypot(dz, dy) || 1, s = Math.sign(y.c[0]), zz = z + dz / dl * .0012, yy = Y0 + dy / dl * .0012, u = zz - y.c[2], w = yy - y.c[1], x0 = y.c[0] + s * Math.sqrt(Math.max(0, (y.r * 1.05) ** 2 - u * u - w * w)); const L = haut ? .014 + .009 * r() : .006 + .004 * r(); let d = new Vector3(s * 1.0, haut ? -.12 + .1 * r() : -.45, dz / dl * .30 + (r() - .5) * .35 - .10).normalize(); const p = new Vector3(x0, yy, zz), lat = new Vector3(0, .35, 1).cross(d).normalize().lerp(new Vector3(0, 0, 1), .75).normalize(), b = P.length / 3, NS = 4; for (let j = 0; j <= NS; j++) { const q = j / NS, ep = .00026 * (1 - q * .9); for (const c of [-1, 1]) { P.push(p.x + lat.x * ep * c - H[0], p.y + lat.y * ep * c - H[1], p.z + lat.z * ep * c - H[2]); N.push(s, .5, 0) } if (j < NS) { ix.push(b + j * 2, b + j * 2 + 1, b + j * 2 + 2, b + j * 2 + 2, b + j * 2 + 1, b + j * 2 + 3); p.addScaledVector(d, L / NS); d = d.clone().add(new Vector3(0, haut ? -.17 : .10, 0)).normalize() } } } }
    const G = new BufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); G.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); G.setIndex(ix); const mc = new MeshPhysicalNodeMaterial({ side: DoubleSide, roughness: .5, specularIntensity: .3 }); mc.colorNode = l.motif === 'uni' && mo.espece === 'vache' ? vec3(.10, .07, .05) : vec3(.010, .008, .007); this.cils = new Mesh(G, mc); this.cils.matrixAutoUpdate = false; this.cils.frustumCulled = false; this.groupe.add(this.cils)
  }
  private A = new Matrix4(); private K = new Matrix4()
  maj(mo: Monture, vit: number, dt: number) {
    this.t += dt; if (this.t > this.suiv) { this.suiv = this.t + 2.2 + this.R() * 4.5 } const x = this.suiv - this.t, but = x < .20 ? 1 : 0; this.ferme += (but - this.ferme) * Math.min(1, dt * (but ? 38 : 20))
    if ((this.saut -= dt) < 0) { this.saut = .5 + this.R() * 2.2; this.but.set((this.R() - .5) * .16, (this.R() - .5) * .07, 0) } (this.regard.value as Vector3).lerp(this.but, Math.min(1, dt * 26))
    const M = mo.matriceOs('tete'); for (const o of this.o) { this.A.copy(M).multiply(o.B); o.g.matrix.copy(this.A); o.g.matrixWorldNeedsUpdate = true
      // ouverte : la calotte est rentrée sous l'arcade ; fermée : elle descend jusqu'au coin du bas
      const an = -1.52 + (2.05 - Math.min(.10, vit * .01)) * this.ferme; o.p.visible = this.ferme > .02; o.p.matrix.copy(this.A).multiply(this.K.makeRotationX(an)); o.p.matrixWorldNeedsUpdate = true } this.cils.matrix.copy(M); this.cils.matrixWorldNeedsUpdate = true
  }
}
