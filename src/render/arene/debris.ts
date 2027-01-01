/**
 * Ce qui traîne par terre : cailloux, mottes arrachées, paille, feuilles mortes, crottin, posés sur le vrai relief.
 * Semis fixe, découpé en tranches de lice : hors champ, une tranche ne coûte rien ; au loin, il n'en reste que les plus gros morceaux, en forme simplifiée.
 */
import { BufferAttribute, DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type BufferGeometry, type DataTexture } from 'three/webgpu'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { hasard, lecteur, lisse, t, type Noeud } from './outils'
import { U, type Qualite } from './etat'
import { altitudeN, type Sol } from './sol'
import { ombreFine } from './soleil'

const { Fn, attribute, float, vec2, vec3, texture, positionGeometry, normalGeometry, positionLocal, positionPrevious, cameraViewMatrix, positionView, dFdx, dFdy, cross, mix, smoothstep, max, abs, sin, cos, step, fract, varying, select } = t

/** Boule cabossée à facettes douces : caillou ou motte selon l'échelle et la couleur. */
function galet(graine: number, detail: number, bosse: number): BufferGeometry {
  const g0 = new IcosahedronGeometry(1, detail); g0.deleteAttribute('uv'); g0.deleteAttribute('normal')
  const g = mergeVertices(g0, 1e-3), p = g.getAttribute('position'), r = hasard(graine), v = new Vector3(), coupes = Array.from({ length: 13 }, () => ({ n: new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: 0.52 + r() * 0.34 }))
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let k = 1
    for (const c of coupes) { const h = v.dot(c.n); if (h > 0) k = Math.min(k, c.d / h) }
    k = k * (1 - bosse) + bosse * (0.75 + r() * 0.35); p.setXYZ(i, v.x * k, v.y * k, v.z * k)
  }
  g.computeVertexNormals(); return g
}

interface Tranche { z: number; x: number; mailles: { m: Mesh; o: Mesh | null; formes: InstancedBufferGeometry[]; tailles: Float32Array; ombre: number }[] }

export interface Debris { groupe: Group; jeter: { dispose(): void }[]; maj(camera: Vector3): void }

export function debris(sol: Sol, bruit: DataTexture, q: Qualite): Debris {
  const groupe = new Group(), jeter: { dispose(): void }[] = []; groupe.name = 'debris'
  const B = texture(bruit), H = (p: Noeud): Noeud => altitudeN(sol.relief, p), L = lecteur(bruit), PAS = 8, tranches: Tranche[] = []
  /** taille visible (m) par mètre de distance : en dessous, le morceau s'efface en rétrécissant */
  const FIN = q === 'cinema' || q === 'ultra' ? 0.00075 : q === 'haute' ? 0.0011 : 0.0017, densite = q === 'cinema' || q === 'ultra' ? 1 : q === 'haute' ? 0.7 : 0.4
  for (let z = -60; z < 60; z += PAS) for (const x of [-4.5, 4.5]) tranches.push({ z: z + PAS / 2, x, mailles: [] })
  const horsPlan = (x: number, z: number): boolean => Math.abs(x) > 9 || (Math.abs(x) < 0.16 && Math.abs(z) < 46.2)

  /** formes[0] de près, la dernière au loin ; semis : n points de 4 valeurs (x, z, taille, hasard), triés du plus gros au plus petit */
  const pose = (T: Tranche, semis: number[][], formes: BufferGeometry[], mat: MeshStandardNodeMaterial, nom: string, ombre: number): void => {
    if (!semis.length) return
    semis.sort((a, b) => b[2] - a[2]); const d = new InstancedBufferAttribute(new Float32Array(semis.flat()), 4)
    const F = formes.map((f) => { const g = new InstancedBufferGeometry(); g.index = f.index; for (const k of Object.keys(f.attributes)) g.setAttribute(k, f.getAttribute(k)); g.setAttribute('semis', d); g.instanceCount = semis.length; g.boundingSphere = new Sphere(new Vector3(T.x, 0, T.z), 6.2); jeter.push(g); return g })
    const m = new Mesh(F[0], mat); m.receiveShadow = true; m.castShadow = false; m.name = `debris-${nom}`; groupe.add(m)
    const o_ = ombre ? ombreFine(m) : null; if (o_) groupe.add(o_)
    T.mailles.push({ m, o: o_, formes: F, tailles: new Float32Array(semis.map((s) => s[2])), ombre })
  }
  const s = attribute('semis', 'vec4'), o = s.xy, hz = (k: number): Noeud => fract(sin(s.w.mul(k * 12.9898 + 4.1)).mul(43758.5453)), dist = o.sub(U.camera.xz).length(), vu = smoothstep(dist.mul(FIN), dist.mul(FIN * 1.35), s.z)

  // --- cailloux et mottes : w du semis > 100 = motte
  {
    const m = new MeshStandardNodeMaterial(), motte = step(100, s.w), formes = [galet(3, 2, 0.05), galet(3, 1, 0.05), galet(3, 0, 0.05)]; jeter.push(m, ...formes)
    const e = vec3(hz(7).mul(0.7).add(0.75), hz(11).mul(0.45).add(0.5), hz(13).mul(0.5).add(0.7)).mul(s.z).mul(vu), a = hz(17).mul(6.283), b = hz(19).sub(0.5).mul(0.9)
    const tourne = (v: Noeud): Noeud => { const y = v.y.mul(cos(b)).sub(v.z.mul(sin(b))), z = v.y.mul(sin(b)).add(v.z.mul(cos(b))); return vec3(v.x.mul(cos(a)).sub(z.mul(sin(a))), y, v.x.mul(sin(a)).add(z.mul(cos(a)))) }
    // motte : terre émiettée, aucune ne se ressemble
    const pg = positionGeometry, grumeau = float(1).add(sin(pg.x.mul(5.1).add(s.w)).mul(sin(pg.y.mul(4.3).add(s.w.mul(1.7)))).add(sin(pg.z.mul(6.7).add(s.w.mul(2.3))).mul(0.7)).mul(0.26).mul(motte))
    m.positionNode = Fn(() => { void positionLocal; const p = tourne(pg.mul(grumeau).mul(e)), w = vec3(o.x.add(p.x), H(o).add(p.y).add(e.y.mul(mix(0.02, 0.22, motte))), o.y.add(p.z)).toVar(); positionPrevious.assign(w); return w })()
    const n = varying(tourne(normalGeometry.div(e.max(0.0001)).normalize())), mo = varying(motte), t1 = varying(hz(23)), t2 = varying(hz(29)), haut = varying(pg.y), pl = varying(pg)
    const gr = B.sample(pl.xz.mul(0.35).add(t2)).b.sub(0.5), pierre = mix(mix(vec3(0.155, 0.125, 0.092), vec3(0.285, 0.240, 0.185), t1), vec3(0.150, 0.098, 0.065), step(0.8, t2)), terre = mix(vec3(0.082, 0.056, 0.036), vec3(0.150, 0.108, 0.070), t1)
    const mouille = U.sol.x.mul(0.5).add(U.sol.w.mul(0.5)).clamp(0, 1), c = mix(pierre, terre, mo).mul(gr.mul(0.7).add(1)), sale = mix(vec3(0.10, 0.072, 0.047), c, smoothstep(-0.5, 0.25, haut.add(gr)))
    m.colorNode = mix(sale.mul(mix(1, 0.62, mouille)), vec3(0.72, 0.75, 0.80), U.sol.z.mul(smoothstep(0.1, 0.6, n.y.add(gr)))); m.roughnessNode = mix(mix(float(0.78), float(0.94), mo), float(0.42), mouille.mul(0.7)); m.metalnessNode = float(0); m.aoNode = smoothstep(-0.7, 0.5, haut).mul(0.75).add(0.25)
    const facette = cross(dFdx(positionView), dFdy(positionView)).normalize()
    m.normalNode = mix(cameraViewMatrix.transformDirection(n.add(vec3(gr, 0, gr.mul(0.7)).mul(0.7)).normalize()), facette, mo.mul(0.55).add(0.25)).normalize()
    tranches.forEach((T, i) => {
      const r = hasard(4100 + i), gros: number[][] = [], petits: number[][] = [], N = Math.round(PAS * 9 * 62 * densite)
      for (let k = 0; k < N; k++) {
        const x = T.x + (r() - 0.5) * 9, z = T.z + (r() - 0.5) * PAS, ax = Math.abs(x); if (horsPlan(x, z)) continue
        const motteux = r() < lisse(2.6, 0.9, ax) * 0.75 + 0.12, cou = lisse(2.2, 1.2, ax), a_ = r()
        // beaucoup de petits, très peu de gros ; mottes surtout au bord des couloirs, cailloux tassés vers les palissades
        const garde = motteux ? L(x / 1.9, z / 1.9, 1) * 0.5 + 0.12 : (L(x / 6.7, z / 6.7, 1) * 0.55 + L(x / 1.9, z / 1.9, 0) * 0.4 - 0.06) * (1 - 0.75 * cou); if (r() > garde) continue
        const taille = motteux ? a_ ** 3 * 0.040 + 0.010 : a_ ** 5 * 0.026 + 0.0055
        ;(taille > 0.021 ? gros : petits).push([x, z, taille, r() * 99 + (motteux ? 100.5 : 0)])
      }
      pose(T, gros, formes.slice(q === 'cinema' || q === 'ultra' ? 0 : 1), m, 'cailloux-gros', q === 'fluide' ? 0 : 12); pose(T, petits, formes.slice(1), m, 'cailloux', 0)
    })
  }

  // --- paille et feuilles : un ruban de quelques mailles qui épouse le sol. z du semis = rang de visibilité, w > 100 = feuille
  {
    const ruban = (N: number): BufferGeometry => {
      const src = new InstancedBufferGeometry(), p: number[] = [], idx: number[] = []
      for (let i = 0; i <= N; i++) for (const e of N > 1 ? [-1, 0, 1] : [-1, 1]) p.push(e, 0, i / N)
      const w = N > 1 ? 3 : 2; for (let i = 0; i < N; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
      src.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); src.setIndex(idx); return src
    }
    const formes = [ruban(4), ruban(1)], m = new MeshStandardNodeMaterial({ side: DoubleSide }), feuille = step(100, s.w), ax = abs(o.x); jeter.push(m, ...formes)
    const Lg = mix(hz(5).mul(0.15).add(0.05), hz(5).mul(0.028).add(0.030), feuille).mul(vu), a = hz(7).mul(6.283), courbe = mix(hz(11).mul(2).sub(1).pow(3).mul(0.55), hz(11).sub(0.5).mul(1.1), feuille), u = positionGeometry.z
    const larg = mix(max(float(0.0016).add(hz(13).mul(0.0012)), dist.mul(0.00034)), sin(u.mul(3.14159).pow(0.8)).mul(0.016).add(0.001), feuille).mul(vu), casse = step(0.78, hz(37)).mul(feuille.oneMinus()).mul(hz(41).sub(0.5).mul(1.9)).mul(step(0.45, u)), ang = a.add(courbe.mul(u)).add(casse), d = vec2(cos(ang), sin(ang)), c = vec2(d.y.negate(), d.x)
    m.positionNode = Fn(() => {
      const xz = o.add(d.mul(u.sub(0.5).mul(Lg))).add(c.mul(positionGeometry.x.mul(larg))), leve = hz(17).pow(2).mul(0.022).mul(u.mul(2).sub(1).abs()).add(0.0035).add(feuille.mul(abs(positionGeometry.x)).mul(hz(19)).mul(0.014)).add(abs(positionGeometry.x).oneMinus().mul(0.0014))
      const w = vec3(xz.x, max(H(xz), H(o).sub(0.012)).add(leve), xz.y).toVar(); positionPrevious.assign(w); return w
    })()
    const bord = varying(positionGeometry.x), cv = varying(c), fe = varying(feuille), t1 = varying(hz(23)), t2 = varying(hz(29)), boue = varying(smoothstep(2.4, 0.9, ax).mul(0.6).add(hz(31).mul(0.35)))
    const paille = mix(vec3(0.200, 0.128, 0.046), vec3(0.42, 0.295, 0.122), t1), morte = select(t2.greaterThan(0.55), vec3(0.215, 0.118, 0.034), select(t2.greaterThan(0.25), vec3(0.20, 0.085, 0.030), vec3(0.115, 0.062, 0.030)))
    m.colorNode = mix(mix(mix(paille, morte.mul(t1.mul(0.5).add(0.7)), fe), vec3(0.085, 0.060, 0.038), boue.mul(U.sol.x.mul(0.4).add(0.35))), vec3(0.72, 0.75, 0.8), U.sol.z.mul(0.82)); m.roughnessNode = mix(float(0.55), float(0.35), U.sol.w); m.metalnessNode = float(0)
    m.normalNode = cameraViewMatrix.transformDirection(vec3(cv.x.mul(bord).mul(0.8), 1, cv.y.mul(bord).mul(0.8)).normalize())
    tranches.forEach((T, i) => {
      const r = hasard(4300 + i), P: number[][] = [], N = Math.round(PAS * 9 * 105 * densite)
      for (let k = 0; k < N; k++) {
        const x = T.x + (r() - 0.5) * 9, z = T.z + (r() - 0.5) * PAS, ax_ = Math.abs(x); if (horsPlan(x, z)) continue
        const fe_ = r() < 0.14, n3 = (c_: number) => L(x / 2.6, z / 2.6, c_)
        // la paille s'accumule au pied des palissades, aux deux bouts, et par plaques là où l'on a voulu assécher la boue
        const amas = lisse(0.50, 0.68, L(x / 23 + 0.3, z / 23 + 0.3, 0) * 0.5 + n3(0) * 0.5) * 0.85 + lisse(5.6, 6.9, ax_) * 0.45 + lisse(40, 50, Math.abs(z)) * 0.35 + 0.035
        if (r() > (fe_ ? n3(1) * 0.35 + 0.08 : amas)) continue
        P.push([x, z, 0.004 + r() * 0.030, r() * 99 + (fe_ ? 100.5 : 0)])
      }
      pose(T, P, formes, m, 'paille', 0)
    })
  }

  // --- crottin : tas fixes, et quelques boules écrasées par les passages
  {
    const geo = galet(9, 2, 0.16), g = new InstancedBufferGeometry(), r = hasard(97), d: number[] = [], e: number[] = []; jeter.push(geo, g)
    g.index = geo.index; for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.getAttribute(k))
    for (let i = 0; i < 26; i++) {
      const c = r() < 0.5 ? 1 : -1, x = c * (r() < 0.45 ? 0.5 + r() * 1.5 : 2.4 + r() * 3.6), z = (r() - 0.5) * 100, n = 6 + Math.floor(r() * 9), plat = Math.abs(x) < 2 ? 0.55 : 0.9
      for (let k = 0; k < n; k++) { const a = r() * 6.283, R = Math.sqrt(r()) * 0.13, etage = k > n * 0.62 ? 1 : 0; d.push(x + Math.cos(a) * R * (etage ? 0.45 : 1), z + Math.sin(a) * R * (etage ? 0.45 : 1), (etage ? 0.050 : 0.014) * plat, r() * 6.283); e.push(0.026 + r() * 0.012, plat * (0.75 + r() * 0.25), r(), 0) }
    }
    g.setAttribute('lieu', new InstancedBufferAttribute(new Float32Array(d), 4)); g.setAttribute('forme', new InstancedBufferAttribute(new Float32Array(e), 4)); g.instanceCount = d.length / 4
    const l = attribute('lieu', 'vec4'), f = attribute('forme', 'vec4'), m = new MeshStandardNodeMaterial(), R = (v: Noeud): Noeud => vec3(v.x.mul(cos(l.w)).sub(v.z.mul(sin(l.w))), v.y, v.x.mul(sin(l.w)).add(v.z.mul(cos(l.w)))); jeter.push(m)
    m.positionNode = Fn(() => { const p = R(positionGeometry.mul(vec3(f.x.mul(1.25), f.x.mul(f.y), f.x))), w = vec3(l.x.add(p.x), H(l.xy).add(l.z).add(p.y), l.y.add(p.z)).toVar(); positionPrevious.assign(w); return w })()
    const n = varying(R(normalGeometry)), pl = varying(positionGeometry), t1 = varying(f.z), br = B.sample(pl.xy.mul(0.6).add(t1)), fibre = br.b.sub(0.5)
    m.colorNode = mix(mix(vec3(0.105, 0.078, 0.030), vec3(0.165, 0.125, 0.052), t1).mul(fibre.mul(1.1).add(1)).mul(mix(1, 0.6, U.sol.w)), vec3(0.72, 0.75, 0.8), U.sol.z.mul(smoothstep(0.3, 0.8, n.y)).mul(0.8)); m.roughnessNode = mix(float(0.72), float(0.4), U.sol.w); m.metalnessNode = float(0); m.aoNode = smoothstep(-0.9, 0.6, pl.y).mul(0.65).add(0.35)
    m.normalNode = cameraViewMatrix.transformDirection(n.add(vec3(fibre, br.r.sub(0.5), br.g.sub(0.5)).mul(0.55)).normalize())
    const me = new Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.castShadow = false; me.name = 'debris-crottin'; groupe.add(me)
  }

  const maj = (camera: Vector3): void => {
    for (const T of tranches) {
      const dx = Math.max(0, Math.abs(camera.x - T.x) - 4.5), dz = Math.max(0, Math.abs(camera.z - T.z) - PAS / 2), d = Math.hypot(dx, dz, Math.max(0, camera.y)), seuil = d * FIN
      for (const x of T.mailles) {
        let a = 0, b = x.tailles.length; while (a < b) { const c = (a + b) >> 1; if (x.tailles[c] > seuil) a = c + 1; else b = c }
        const f = x.formes[d < 3 ? 0 : Math.min(x.formes.length - 1, d < 14 ? 1 : 2)]
        f.instanceCount = a; x.m.geometry = f; x.m.visible = a > 0; if (x.o) { x.o.visible = a > 0 && d < x.ombre; x.o.geometry = f }
      }
    }
  }
  return { groupe, jeter, maj }
}
