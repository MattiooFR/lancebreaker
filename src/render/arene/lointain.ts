/** Lointain : collines, forêt, château et arbres isolés, peints puis rééclairés selon l'ambiance, noyés dans la même brume que le reste. */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Vector4, type DataTexture } from 'three/webgpu'
import { hasard, paquet, t, type Noeud } from './outils'
import { U } from './etat'
import { macro, macroN, PC, PH, PL, PS } from './sol'
import { couleurBrume, facteurBrume } from './atmosphere'

const { Fn, attribute, float, vec2, vec3, int, uniformArray, texture, uv, positionWorld, positionLocal, positionPrevious, varying, mix, smoothstep, max, dot, fwidth, abs, sin, cos, step, exp, min, positionGeometry, mrt, vec4, cameraPosition } = t

/** Éclairage à la main des images peintes : ciel + soleil enveloppant, plus de lumière en haut des masses, neige éventuelle. */
function eclaire(c: Noeud, lum: Noeud, haut: Noeud, face: Noeud, neige = 0.75): Noeud {
  // la luminance de l'image sert de relief : clair = tourné vers le ciel
  const l = dot(c, vec3(0.3, 0.6, 0.1)), rel = smoothstep(0.03, 0.30, l)
  const soleil = U.couleurSoleil.mul(rel.mul(0.75).add(0.25)).mul(face).mul(haut.mul(0.65).add(0.35)).div(Math.PI)
  const n = U.sol.z.mul(smoothstep(0.02, 0.22, l)).mul(haut.mul(0.6).add(0.4)).mul(neige)
  const alb = mix(c, vec3(0.62, 0.66, 0.72), n).mul(mix(vec3(1), vec3(0.58, 0.60, 0.66), U.sol.w))   // pierre et feuillages trempés
  return alb.mul(U.cielHaut.mul(haut.mul(0.55).add(0.45)).add(soleil)).mul(lum)
}

/** Brume des grands plans peints : elle ne dépend que de la distance et du bas des vallées, sinon une crête lointaine ressortirait plus noire qu'un château proche. */
function voile(c: Noeud): Noeud {
  const v = positionWorld.sub(cameraPosition), d = v.length(), dir = v.div(d)
  const e = U.brume.x.add(U.brume.z.mul(0.14)).mul(d).mul(0.62).add(U.brume.z.mul(min(d, 520)).mul(0.42).mul(exp(max(positionWorld.y, 0).div(-9))))
  return mix(c, couleurBrume(vec3(dir.x, max(dir.y, 0.02), dir.z)), float(1).sub(exp(e.negate())))
}

/** Cadre de chaque arbre sur la planche (x, y, largeur, hauteur) et rapport largeur/hauteur. */
const CADRES = [[0.0063, 0.0403, 0.2729, 0.4217, 0.97], [0.3022, 0.0095, 0.1743, 0.4575, 0.571], [0.501, 0.0154, 0.25, 0.4583, 0.818], [0.7803, 0.0161, 0.2056, 0.4524, 0.681],
  [0.0542, 0.5029, 0.1226, 0.4802, 0.383], [0.2104, 0.5022, 0.168, 0.4758, 0.529], [0.3901, 0.6142, 0.3262, 0.3499, 1.397], [0.7046, 0.5022, 0.2871, 0.4766, 0.903]]

export class Lointain {
  readonly groupe = new Group()
  private readonly jeter: { dispose(): void }[] = []

  static async cree(): Promise<Lointain> {
    const l = new Lointain(); await l.charge(); return l
  }

  private garde<T extends { dispose(): void }>(x: T): T { this.jeter.push(x); return x }

  private async charge(): Promise<void> {
    const o = { srgb: true, aniso: 4 }
    const [arb, foret, col, cha] = await Promise.all([paquet('arbres-c.webp', 'arbres-a.webp', { ...o, repete: false }), paquet('foret-c.webp', 'foret-a.webp', o), paquet('collines-c.webp', 'collines-a.webp', o), paquet('chateau-c.webp', 'chateau-a.webp', { ...o, repete: false })])
    ;[arb, foret, col, cha].forEach((x) => this.garde(x))
    // collines : deux anneaux décalés
    this.anneau(col, 1500, 215, -34, 3072 / 724, 5, 0.0, 0.9, 5)
    this.anneau(col, 1050, 120, -26, 3072 / 724, 7, 0.37, 0.95, 4)
    // lisières : trois rideaux d'arbres à des distances différentes, ouverts vers le château
    this.anneau(foret, 420, 25, 11, 3072 / 910, 0, 0.13, 0.95, 3, [-1.36, 0.20])
    this.anneau(foret, 300, 21, 5, 3072 / 910, 0, 0.55, 0.9, 2, [-1.62, 0.34])
    this.anneau(foret, 222, 17, 0.5, 3072 / 910, 0, 0.31, 0.85, 1, [-1.95, 0.55])
    this.chateau(cha)
    this.arbres(arb); this.oiseaux()
  }

  private matiere(tex: DataTexture, seuil: number, lum: number, miroir: boolean, face: Noeud, haut: Noeud): MeshBasicNodeMaterial {
    const m = this.garde(new MeshBasicNodeMaterial({ side: DoubleSide, fog: false }))
    const u = miroir ? abs(uv().x.mul(0.5).fract().mul(2).sub(1)) : uv().x
    const s = texture(tex).sample(vec2(u, uv().y.oneMinus()))
    m.colorNode = voile(eclaire(s.rgb, float(lum), haut, face))
    m.opacityNode = s.a.sub(seuil).div(max(fwidth(s.a), 0.08)).add(0.5).clamp(0, 1); m.alphaTestNode = float(0.5)
    return m
  }

  /** Cylindre d'image répétée en miroir. trou = [azimut, demi-largeur] laissé ouvert (azimut 0 = +x, sens trigo vers +z). */
  private anneau(tex: DataTexture, R: number, h: number, y: number, ratio: number, tours: number, dec: number, lum: number, ordre: number, trou?: [number, number]): void {
    const n = 120, p: number[] = [], w: number[] = [], i: number[] = [], L = h * ratio, rep = tours || Math.round((2 * Math.PI * R) / L)
    const tl = (k: number) => { if (!trou) return 0; let d = (k / n) * Math.PI * 2 - Math.PI - trou[0]; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.max(0, 1 - Math.max(0, Math.abs(d) - trou[1]) / 0.16) }
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI, rr = R * (1 + 0.05 * Math.sin(a * 5 + R)), x = Math.cos(a) * rr, z = Math.sin(a) * rr, b = tours ? y : macro(x, z) - 0.8, H = h * (1 - 0.0 * tl(k)) * (0.9 + 0.16 * Math.sin(a * 7 + R))
      const e = tl(k) * (h * 1.15)
      p.push(x, b - e, z, x, b - e + H, z); w.push((k / n) * rep + dec, 0, (k / n) * rep + dec, 1)
      if (k < n) { const q = k * 2; i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
    }
    const g = this.garde(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(w), 2)); g.setIndex(i)
    const versSoleil = Fn(() => { const d = positionWorld.xz.normalize(), s = U.soleil.xz.normalize(); return dot(d, s).mul(-0.42).add(0.5).clamp(0.10, 0.92) })()
    const m = new Mesh(g, this.matiere(tex, 0.45, lum, true, versSoleil, uv().y.clamp(0, 1))); m.frustumCulled = false; m.renderOrder = ordre; m.name = `lointain-${R}`; this.groupe.add(m)
  }

  private chateau(tex: DataTexture): void {
    const L = 430, H = L / 2, x = 108, z = -640, y = -22, g = this.garde(new BufferGeometry()), a = Math.atan2(-x, -z), c = Math.cos(a), s = Math.sin(a)
    const p: number[] = []; for (const [u, v] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) p.push(x + u * L * c, y + v * H, z - u * L * s)
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3])
    const face = smoothstep(0.55, 0.45, uv().x.mul(16).fract()).mul(0.12).add(0.30)
    const mat = this.matiere(tex, 0.5, 1.0, false, face, smoothstep(0.05, 0.6, uv().y))
    // les bords de l'image fondent dans les bois
    const b = smoothstep(0, 0.14, uv().x).mul(smoothstep(1, 0.86, uv().x))
    mat.opacityNode = (mat.opacityNode as Noeud).mul(step(uv().y, b.mul(0.62).add(0.10).add(sin(uv().x.mul(140)).mul(0.012)).add(step(0.15, uv().x).mul(step(uv().x, 0.85)))))
    const m = new Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.name = 'chateau'; this.groupe.add(m)
  }

  /** Arbres isolés et bosquets : cartes tournées vers l'œil, plantées sur le terrain. */
  private arbres(tex: DataTexture): void {
    const r = hasard(21), L: number[][] = []
    // case (colonne, ligne), largeur utile, hauteur en mètres, et cadre utile dans la case
    const essences = [{ c: 0, h: 13, p: 2 }, { c: 1, h: 15, p: 2 }, { c: 2, h: 14, p: 2 }, { c: 3, h: 16, p: 0.8 }, { c: 4, h: 18, p: 0.7 }, { c: 5, h: 17, p: 1 }, { c: 6, h: 6.0, p: 3.4 }, { c: 7, h: 14, p: 0.9 }]
    const tot = essences.reduce((a, e) => a + e.p, 0)
    const tire = () => { let v = r() * tot; for (const e of essences) { v -= e.p; if (v < 0) return e } return essences[0] }
    const pose = (x: number, z: number, e = tire(), k = 1) => { L.push([x, macro(x, z) - 0.25, z, e.h * k * (0.78 + r() * 0.5), e.c, r() < 0.5 ? -1 : 1, r(), 0]) }
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI * 2, d = 62 + 175 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d * 1.05
      if (Math.abs(x) < 40 && Math.abs(z) < 108) continue
      if (Math.abs(x) < 26 + Math.max(0, -z) * 0.34 && z < 0) continue           // vue dégagée vers le château
      const bosq = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.6) + 0.35 * Math.sin(x * 0.11 + z * 0.09)
      if (bosq < -0.05 && r() < 0.86) continue
      pose(x, z)
    }
    // haies et arbres derrière les gradins
    for (const s of [-1, 1]) for (let z = -92; z < 96; z += 5.2) { if (r() < 0.45) pose(s * (24 + r() * 10), z + r() * 4, essences[6]); if (r() < 0.30) pose(s * (32 + r() * 18), z + r() * 5) }
    for (let x = -60; x < 70; x += 6) if (r() < 0.6) pose(x + r() * 4, 112 + r() * 25)
    // haies sur les limites des parcelles, avec des trouées et quelques grands arbres
    const monde = (a: number, b: number): [number, number] => [a * PC - b * PS, a * PS + b * PC]
    const haie = (x: number, z: number) => {
      const d = Math.hypot(x, z); if (d > 250 || (Math.abs(x) < 34 && Math.abs(z) < 104) || (z < 0 && Math.abs(x) < 24 + Math.max(0, -z - 100) * 0.16) || r() < 0.10) return
      if (r() < 0.12) pose(x, z); else pose(x, z, essences[6], 0.55 + r() * 0.35)
    }
    for (let j = -7; j <= 7; j++) {
      for (let a = -300; a < 300; a += 3.9) if (Math.sin(a * 0.021 + j * 2.7) > -0.55) haie(...monde(a, j * PH + Math.sin(a * 0.08) * 0.8))
      for (let i = -6; i <= 6; i++) for (let b = 0; b < PH; b += 3.9) if (Math.sin(i * 5.1 + j * 3.3) > -0.3) haie(...monde((i - j * 0.37) * PL, j * PH + b))
    }
    const N = L.length, A = new Float32Array(N * 4), B = new Float32Array(N * 4)
    L.forEach((v, i) => { A.set(v.slice(0, 4), i * 4); B.set(v.slice(4, 8), i * 4) })
    const g = this.garde(new InstancedBufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('lieu', new InstancedBufferAttribute(A, 4)); g.setAttribute('info', new InstancedBufferAttribute(B, 4)); g.instanceCount = N
    const m = this.garde(new MeshBasicNodeMaterial({ side: DoubleSide })), li = attribute('lieu', 'vec4'), inf = attribute('info', 'vec4')
    const cadres = uniformArray(CADRES.map((c) => new Vector4(c[0], c[1], c[2], c[3]))), rapports = uniformArray(CADRES.map((c) => c[4])), essence = int(inf.x.add(0.5))
    m.positionNode = Fn(() => {
      const d = U.camera.xz.sub(li.xz).normalize(), X = positionLocal.x.mul(li.w).mul(rapports.element(essence)).mul(inf.y), Y = positionLocal.y.mul(li.w)
      const v = (tps: Noeud): Noeud => sin(tps.mul(U.force.mul(0.9)).add(inf.z.mul(20))).mul(0.010).mul(Y).mul(positionLocal.y).mul(U.force)
      const p = (tps: Noeud): Noeud => vec3(li.x.add(d.y.mul(X.add(v(tps)))), li.y.add(Y), li.z.sub(d.x.mul(X.add(v(tps)))))
      positionPrevious.assign(p(U.tempsPrec)); return p(U.temps)
    })()
    const c = varying(inf), cad = varying(cadres.element(essence)), q = cad.xy.add(cad.zw.mul(vec2(uv().x.clamp(0.004, 0.996), uv().y.oneMinus().clamp(0.004, 0.99))))
    const s = texture(tex).sample(q), haut = uv().y
    const lat = uv().x.sub(0.5).mul(c.y), dv = positionWorld.xz.sub(cameraPosition.xz).normalize(), so = U.soleil.xz.normalize()
    // côté éclairé : le bord tourné vers le soleil ; à contre-jour, les feuilles s'allument
    const cote = lat.mul(dv.x.mul(so.y).sub(dv.y.mul(so.x))).mul(-1.5), dos = dot(dv, so).max(0)
    const face = dot(dv, so).mul(-0.38).add(0.42).add(cote).clamp(0.06, 1).add(dos.pow(3).mul(smoothstep(0.02, 0.2, s.g)).mul(0.45))
    const varie = mix(vec3(0.82, 0.90, 0.80), vec3(1.12, 1.02, 0.86), c.z)
    m.colorNode = eclaire(s.rgb.mul(varie), haut.mul(0.35).add(0.72), haut, face, 0.55)
    // pied irrégulier : jamais de bord droit posé sur l'herbe
    const pied = smoothstep(0, 0.03, uv().y.sub(lat.mul(lat).mul(0.42)).add(sin(uv().x.mul(61).add(c.z.mul(9))).mul(0.008)).add(sin(uv().x.mul(23).add(c.z.mul(30))).mul(0.012)))
    m.opacityNode = s.a.mul(pied).sub(0.5).div(max(fwidth(s.a), 0.04)).add(0.5).clamp(0, 1); m.alphaTestNode = float(0.5)
    const me = new Mesh(g, m); me.frustumCulled = false; me.renderOrder = 6; me.name = 'arbres'; this.groupe.add(me)

    // ombres au sol : la silhouette couchée à l'opposé du soleil, plus une tache d'occlusion au pied
    const sol = (nx: number, ny: number, nom: string, forme: (li: Noeud, inf: Noeud) => { xz: Noeud; alpha: Noeud }) => {
      const gs = this.garde(new InstancedBufferGeometry()), p: number[] = [], w: number[] = [], id: number[] = []
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx - 0.5, 0, j / ny); w.push(i / nx, j / ny); if (i < nx && j < ny) { const q = j * (nx + 1) + i; id.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2) } }
      gs.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); gs.setAttribute('uv', new BufferAttribute(new Float32Array(w), 2)); gs.setIndex(id)
      gs.setAttribute('lieu', g.getAttribute('lieu')); gs.setAttribute('info', g.getAttribute('info')); gs.instanceCount = N
      const ms = this.garde(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide })), f = forme(li, inf)
      ms.positionNode = vec3(f.xz.x, macroN(f.xz).add(0.10), f.xz.y); ms.colorNode = vec3(0.004, 0.006, 0.008)
      ms.opacityNode = f.alpha.mul(facteurBrume(positionWorld).a.oneMinus()); ms.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) })
      const mo = new Mesh(gs, ms); mo.frustumCulled = false; mo.renderOrder = 7; mo.name = nom; this.groupe.add(mo)
    }
    const large = li.w.mul(rapports.element(essence))
    sol(1, 8, 'arbres-ombre', () => {
      const so = U.soleil.xz.normalize(), long = li.w.mul(min(U.soleil.xz.length().div(max(U.soleil.y, 0.05)), 3.2)), cad = varying(cadres.element(essence))
      const xz = li.xz.sub(so.mul(positionGeometry.z.mul(long).sub(0.4))).add(vec2(so.y, so.x.negate()).mul(positionGeometry.x.mul(large)))
      const q = cad.xy.add(cad.zw.mul(vec2(uv().x.clamp(0.01, 0.99), uv().y.oneMinus().clamp(0.01, 0.98))))
      return { xz, alpha: texture(tex).sample(q).level(uv().y.mul(2).add(1.5)).a.mul(U.nette).mul(smoothstep(0, 0.13, uv().x)).mul(smoothstep(1, 0.87, uv().x)).mul(smoothstep(1, 0.86, uv().y)).mul(smoothstep(0, 0.07, uv().y)).mul(uv().y.mul(0.35).oneMinus()).mul(0.70) }
    })
    sol(1, 1, 'arbres-pied', () => ({ xz: li.xz.add(vec2(positionGeometry.x, positionGeometry.z.sub(0.5)).mul(large.mul(1.15))), alpha: smoothstep(1, 0.1, uv().mul(2).sub(1).length()).mul(0.62) }))
  }

  /** Corneilles : un vol lâche autour du donjon, quelques-unes au-dessus de la lice. */
  private oiseaux(): void {
    const n = 46, g = this.garde(new InstancedBufferGeometry()), a = new Float32Array(n * 4), b = new Float32Array(n * 4), r = hasard(77)
    // corps effilé, deux ailes en deux panneaux, queue ; x = envergure, z = avant
    const P = [0, 0, 0.32, 0.05, 0, 0, -0.05, 0, 0, 0, 0, -0.34, 0.26, 0, 0.13, 0.26, 0, -0.09, 0.56, 0, -0.06, -0.26, 0, 0.13, -0.26, 0, -0.09, -0.56, 0, -0.06, 0.07, 0, -0.40, -0.07, 0, -0.40]
    g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setIndex([0, 1, 2, 1, 3, 2, 0, 4, 3, 4, 5, 3, 4, 6, 5, 0, 3, 7, 7, 3, 8, 7, 8, 9, 3, 10, 11])
    for (let i = 0; i < n; i++) { const loin = i < 30; a.set(loin ? [100 + r() * 60 - 30, 72 + r() * 40, -560 + r() * 60, 30 + r() * 70] : [r() * 60 - 30, 26 + r() * 22, -60 + r() * 60, 40 + r() * 50], i * 4); b.set([r() * 6.283, (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.5), loin ? 2.0 : 1.0, r()], i * 4) }
    g.setAttribute('orbite', new InstancedBufferAttribute(a, 4)); g.setAttribute('vol', new InstancedBufferAttribute(b, 4)); g.instanceCount = n
    const m = this.garde(new MeshBasicNodeMaterial({ side: DoubleSide })), o = attribute('orbite', 'vec4'), v = attribute('vol', 'vec4'), P0 = positionGeometry
    const place = (tps: Noeud): Noeud => {
      const an = v.x.add(tps.mul(v.y).mul(9).div(o.w)), c = cos(an), s = sin(an), sg = v.y.sign(), R = o.w.mul(sin(tps.mul(0.11).add(v.w.mul(40))).mul(0.18).add(1))
      // battements par salves, puis vol plané
      const plane = smoothstep(-0.2, 0.5, sin(tps.mul(0.55).add(v.w.mul(50)))), bat = sin(tps.mul(v.w.mul(3).add(19)).add(v.w.mul(90))).mul(plane.mul(0.85).add(0.06)).add(0.16)
      const env = abs(P0.x), y = env.mul(bat).mul(1.25).sub(env.mul(env).mul(bat).mul(0.6)), k = v.z
      const av = vec2(s.negate().mul(sg), c.mul(sg)), dr = vec2(av.y, av.x.negate())
      const xz = vec2(c, s).mul(R).add(av.mul(P0.z.mul(k))).add(dr.mul(P0.x.mul(k)))
      return vec3(o.x.add(xz.x), o.y.add(sin(tps.mul(0.23).add(v.w.mul(20))).mul(4)).add(y.mul(k)).add(P0.x.mul(sg).mul(0.35).mul(k)), o.z.add(xz.y))
    }
    m.positionNode = Fn(() => { positionPrevious.assign(place(U.tempsPrec)); return place(U.temps) })()
    m.colorNode = vec3(0.014, 0.015, 0.018).add(U.cielHaut.mul(0.02))
    const me = new Mesh(g, m); me.frustumCulled = false; me.name = 'oiseaux'; me.renderOrder = 6; this.groupe.add(me)
  }

  libere(): void { for (const x of this.jeter) x.dispose() }
}
