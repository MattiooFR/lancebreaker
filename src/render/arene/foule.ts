/**
 * Public. Au loin : cartes photographiques instanciées, tournées vers l'œil. À moins de SEUIL mètres : la même photo portée par un vrai relief
 * (grille déplacée d'après une carte de profondeur), qui garde son orientation dans l'espace, tourne la tête vers l'action et se fait de l'ombre.
 */
import { BufferAttribute, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, NearestFilter, RGBAFormat, Color, type Camera, type PerspectiveCamera, type Vector3 } from 'three/webgpu'
import { prends } from '../../fichiers'
import { chemin, hasard, paquet, t, type Noeud } from './outils'
import { U, belle, type Qualite } from './etat'
import { grain } from './soleil'
import type { Place } from './enceinte'

const { Fn, attribute, float, vec2, vec3, int, ivec2, texture, textureLoad, positionPrevious, positionWorld, positionGeometry, cameraViewMatrix, varying, varyingProperty, sin, cos, atan, abs, fract, floor, step, smoothstep, mix, max, min, exp, fwidth, dot, uniform, uniformArray, interleavedGradientNoise, screenCoordinate, positionLocal, cameraPosition, vec4 } = t

/** pixels d'origine par mètre sur les planches */
const PPM = 505
type Fiche = [number, number, number, number, number, number, number, number, number, number][]
/** teintures du temps : garance, brique, gaude, ocre, vert de gaude, pastel, bleu passé, noix, bis, gris, prune, noir de fer */
const TEINTURES = [[.23, .035, .028], [.27, .085, .040], [.30, .212, .085], [.30, .17, .060], [.095, .125, .050], [.050, .085, .150], [.13, .175, .215], [.115, .070, .042], [.36, .30, .215], [.17, .165, .155], [.105, .045, .070], [.042, .040, .042]].map((c) => new Color(...(c as [number, number, number])))

export class Foule {
  private trame!: DataTexture
  readonly mailles: Mesh[] = []
  private readonly jeter: { dispose(): void }[] = []
  nombre = 0
  private readonly pres: { places: Float32Array[]; attributs: InstancedBufferAttribute[]; geo: InstancedBufferGeometry; max: number }[] = []
  private readonly seuil = uniform(17)

  /** Choisit qui a droit au relief : les plus proches de l'œil. */
  maj(camera: Vector3, vue: Camera): void {
    const R = this.seuil.value as number + 1.5, P = vue as PerspectiveCamera, e = vue.matrixWorld.elements, fx = -e[8], fz = -e[10], n0 = Math.hypot(fx, fz) || 1, ux = fx / n0, uz = fz / n0
    // demi-angle horizontal du champ ; si l'œil plonge ou lève franchement la tête, on garde tout le monde
    const demi = P.isPerspectiveCamera && n0 > 0.75 ? Math.atan(Math.tan((P.fov * Math.PI) / 360) * P.aspect) + 0.12 : Math.PI, cs = Math.cos(Math.min(Math.PI, demi)), sn = Math.sin(Math.min(Math.PI, demi))
    for (const p of this.pres) {
      const L = p.places[0], N = L.length / 4; let n = 0
      for (let i = 0; i < N && n < p.max; i++) {
        const dx = L[i * 4] - camera.x, dz = L[i * 4 + 2] - camera.z
        if (dx * dx + dz * dz > R * R) continue
        // distance au bord du champ, avec un mètre de marge pour les bras
        if (demi < Math.PI / 2 && (dx * ux + dz * uz) * sn - Math.abs(dx * uz - dz * ux) * cs < -1.1) continue
        for (let k = 0; k < 3; k++) { const s = p.places[k], d = p.attributs[k].array as Float32Array; for (let c = 0; c < 4; c++) d[n * 4 + c] = s[i * 4 + c] }
        n++
      }
      p.geo.instanceCount = n
      for (const a of p.attributs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = n > 0 }
    }
  }

  /** `trame` : la même toile que les tentures, pour redonner du fil aux vêtements vus de près. */
  static async cree(places: Place[], q: Qualite, trame: Promise<DataTexture>): Promise<Foule> {
    const f = new Foule(); f.trame = await trame
    const cour = places.filter((p) => p.cour !== undefined), pub = places.filter((p) => p.cour === undefined)
    const garde = q === 'fluide' ? 0.62 : 1, r = hasard(5)
    f.seuil.value = q === 'ultra' ? 46 : q === 'cinema' ? 21 : q === 'haute' ? 16 : 10
    await Promise.all([f.planche('foule', pub.filter(() => r() < garde), q), f.planche('cour', cour, q)])
    return f
  }

  private async planche(nom: string, places: Place[], q: Qualite): Promise<void> {
    const [coul, rel, fiches] = await Promise.all([
      paquet(`${nom}-c.webp`, `${nom}-a.webp`, { srgb: true, repete: false, aniso: q === 'ultra' ? 8 : 2, reduction: q === 'fluide' ? 2 : 1 }), paquet(`${nom}-n.avif`, `${nom}-v.webp`, { repete: false, aniso: 2 }),
      prends(chemin(`${nom}.json`)).then((x) => x.json()) as Promise<Fiche[]>,
    ])
    const n = fiches.length, d = new Float32Array(9 * n * 4), larg: [number, number, number][] = []
    fiches.forEach((f, i) => {
      let g = 0, dr = 0, h = 0
      f.forEach((p, k) => {
        d.set([p[0], p[1], p[2], p[3]], (i * 9 + k * 3) * 4); d.set([p[4] / PPM, p[5] / PPM, p[6] / PPM, k], (i * 9 + k * 3 + 1) * 4); d.set([(p[7] - p[6]) / PPM, p[8] / PPM, p[9] / PPM, 0], (i * 9 + k * 3 + 2) * 4)
        g = Math.max(g, p[6] / PPM); dr = Math.max(dr, (p[4] - p[6]) / PPM); h = Math.max(h, p[5] / PPM)
      })
      larg.push([g, dr, h])
    })
    const data = new DataTexture(d, 9, n, RGBAFormat, FloatType); data.minFilter = data.magFilter = NearestFilter; data.needsUpdate = true
    this.jeter.push(coul, rel, data)

    // chacun trouve une place sans avoir son sosie à côté
    const r = hasard(nom === 'cour' ? 3 : 8), N = places.length, qui: number[] = []
    const enfants = new Set([10, 39 - 3]) // petites silhouettes : plutôt au premier rang
    for (let i = 0; i < N; i++) {
      const p = places[i]
      if (p.cour !== undefined) { qui.push(p.cour); continue }
      let best = 0, bs = -1
      for (let e = 0; e < 7; e++) {
        const c = Math.floor(r() * n); if (enfants.has(c) && p.rang > 1) continue
        let m = 99
        for (let j = Math.max(0, i - 190); j < i; j++) if (qui[j] === c) m = Math.min(m, Math.hypot(places[j].x - p.x, (places[j].y - p.y) * 2, places[j].z - p.z))
        if (m > bs) { bs = m; best = c }
        if (m > 9) break
      }
      qui.push(best)
    }
    const lieu = new Float32Array(N * 4), info = new Float32Array(N * 4), cadre = new Float32Array(N * 4)
    places.forEach((p, i) => {
      const [g, dr, h] = larg[qui[i]], ech = p.cour !== undefined ? 1 : 0.94 + r() * 0.12, miroir = p.cour === undefined && r() < 0.5 ? -1 : 1
      lieu.set([p.x, p.y + (p.debout ? 0.47 : 0.10), p.z, r() * 100], i * 4)
      info.set([qui[i], ech * miroir, p.ao, p.debout ? 1 : 0], i * 4)
      cadre.set([(miroir > 0 ? g : dr) + 0.02, (miroir > 0 ? dr : g) + 0.02, h + 0.02, p.debout ? 0.5 : 0.12], i * 4)
    })
    const pose = (g: InstancedBufferGeometry, tab: Float32Array[]) => ['lieu', 'info', 'cadre'].map((k, i) => { const a = new InstancedBufferAttribute(tab[i], 4); g.setAttribute(k, a); return a })
    const geo = grille(1, 1); pose(geo, [lieu, info, cadre]); geo.instanceCount = N
    const mat = this.matiere(coul, rel, data, nom === 'cour', false), m = new Mesh(geo, mat); this.jeter.push(mat, geo)
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = nom; m.renderOrder = 2; this.mailles.push(m); this.nombre += N
    const gp = belle(q) ? grille(34, 48) : q === 'haute' ? grille(28, 40) : grille(16, 24), M = Math.min(N, q === 'ultra' ? 900 : q === 'cinema' ? 420 : 280)
    const attributs = pose(gp, [new Float32Array(M * 4), new Float32Array(M * 4), new Float32Array(M * 4)]); attributs.forEach((a) => a.setUsage(DynamicDrawUsage)); gp.instanceCount = 0
    const mp = this.matiere(coul, rel, data, nom === 'cour', true), v = new Mesh(gp, mp); this.jeter.push(mp, gp)
    v.frustumCulled = false; v.castShadow = false; v.receiveShadow = true; v.name = `${nom}-pres`; v.renderOrder = 1; this.mailles.push(v); this.pres.push({ places: [lieu, info, cadre], attributs, geo: gp, max: M })
  }

  private matiere(coul: DataTexture, rel: DataTexture, data: DataTexture, cour: boolean, pres: boolean): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial(), C = texture(coul), R = texture(rel)
    const li = attribute('lieu', 'vec4'), inf = attribute('info', 'vec4'), ca = attribute('cadre', 'vec4'), g = positionGeometry
    const hach = (x: number | Noeud): Noeud => fract(sin(float(x).mul(127.1).add(li.w.mul(311.7))).mul(43758.5453))
    // l'attitude est retirée au sort à chaque battement propre à la personne ; le passage est franc : étalé, l'antialiasing temporel montrerait deux corps superposés
    const cadence = hach(3).mul(0.20).add(0.16), battre = U.temps.mul(cadence).add(li.w), k = floor(battre), calme = cour ? 0.72 : 1
    const attitude = (kk: Noeud): Noeud => { const v = U.excitation.mul(1.32 * calme).add(hach(kk.mul(0.173)).sub(0.5).mul(0.55)); return step(0.40, v).add(step(0.84, v)) }
    const pA = attitude(k.sub(1)), pB = attitude(k), leve = mix(step(0.5, pA), step(0.5, pB), smoothstep(0, 0.4, fract(battre).div(cadence)))
    const ech = abs(inf.y), miroir = inf.y.sign(), lit = (c: number): Noeud => textureLoad(data, ivec2(int(pB.mul(3).add(c)), int(inf.x)))
    const r = lit(0).toVar(), s = lit(1).toVar(), v = lit(2).toVar()
    // coin local de la carte, en mètres, axe du corps en 0
    const lx = mix(ca.x.negate(), ca.y, g.x), ly = mix(ca.w.negate(), ca.z, g.y)
    const dist = vec2(U.camera.x.sub(li.x), U.camera.z.sub(li.z)).length(), dedans = step(dist, this.seuil), garde = pres ? dedans : dedans.oneMinus()
    const adresse = (x: Noeud, y: Noeud, r_: Noeud, s_: Noeud): Noeud => r_.xy.add(r_.zw.mul(vec2(x.add(s_.z).div(s_.x).clamp(0.002, 0.998), float(1).sub(max(y.div(s_.y), 0.02)).clamp(0.002, 0.985))))
    const relief = pres ? smoothstep(this.seuil, this.seuil.mul(0.72), dist) : float(0)
    const tourne = (o: Noeud, a: Noeud): Noeud => { const c = cos(a), z = sin(a); return vec2(o.x.mul(c).sub(o.y.mul(z)), o.x.mul(z).add(o.y.mul(c))) }
    const angle = (o: Noeud, w: Noeud): Noeud => atan(o.x.mul(w.y).sub(o.y.mul(w.x)), dot(o, w))
    /** place d'un point du corps ; rend aussi l'orientation locale (tête comprise) */
    const place = (tps: Noeud, exc: Noeud, vers: Noeud, garde_: Noeud, vol: Noeud): { p: Noeud; o: Noeud } => {
      const oc = vers.sub(li.xz).normalize().toVar(), ph = li.w.mul(6.283), agit = exc.mul(exc).toVar()
      const bond = abs(sin(tps.mul(hach(7).mul(3).add(6.2)).add(ph))).mul(agit).mul(0.085).mul(step(0.5, pB)).mul(cour ? 0.35 : 1)
      const pench = sin(tps.mul(0.9).add(ph)).mul(0.012).add(sin(tps.mul(2.7).add(ph.mul(1.7))).mul(agit).mul(0.05)), h = max(ly, 0)
      const monte = bond.add(leve.mul(inf.w.oneMinus()).mul(cour ? 0.05 : 0.30))
      if (!pres) { const X = lx.mul(ech).add(pench.mul(h)).mul(garde_); return { p: vec3(li.x.add(oc.y.mul(X)), li.y.add(ly.mul(ech).add(monte).mul(garde_)), li.z.sub(oc.x.mul(X))), o: oc } }
      // corps tourné vers la lice, visage vers les cavaliers ; jamais plus loin de l'œil que ce que la photo sait montrer
      const nat = vec2(li.x.sign().negate(), U.foyer.y.sub(li.z).mul(0.07).clamp(-0.55, 0.55)).normalize(), but = U.foyer.sub(li.xz).normalize()
      const lacet = angle(oc, nat).clamp(-0.50, 0.50).mul(vol).toVar(), regard = sin(tps.mul(hach(17).mul(0.35).add(0.2)).add(ph.mul(3))).mul(0.16)
      const tour = angle(oc, but).add(regard).clamp(-0.66, 0.66).mul(vol).sub(lacet).toVar()
      const Hm = R.sample(adresse(lx.mul(miroir), ly, r, s)).level(1).b.mul(0.9).sub(0.35).toVar()
      const fx = v.x.mul(miroir), dx = lx.sub(fx).toVar()
      // mains et bras : ce qui dépasse vers l'avant ou au-dessus de la tête s'agite plus que le reste
      const bras = max(smoothstep(0.17, 0.36, Hm).mul(step(0.5, pB)), smoothstep(v.y.add(0.02), v.y.add(0.42), ly).mul(smoothstep(0.10, 0.24, abs(dx)))).toVar()
      const rythme = tps.mul(hach(23).mul(5).add(8)).add(ph.mul(2)), y = ly.add(bras.mul(sin(rythme)).mul(agit.mul(0.045).add(0.004))), z0 = Hm.add(bras.mul(cos(rythme.mul(0.93))).mul(agit.mul(0.05))), x0 = lx.add(bras.mul(sin(rythme.mul(0.51).add(1))).mul(agit).mul(0.035))
      const respire = sin(tps.mul(1.6).add(ph)).mul(0.006).mul(smoothstep(0.75, 0.45, abs(ly.sub(v.y).add(0.42)).mul(2)))
      const tete = smoothstep(v.y.sub(0.20), v.y.sub(0.09), ly).mul(smoothstep(0.24, 0.15, abs(dx))).toVar(), a = tour.mul(tete).toVar(), hoche = sin(tps.mul(1.3).add(ph.mul(5))).mul(0.03).add(sin(rythme.mul(0.5)).mul(agit).mul(0.05)).mul(tete)
      const zp = float(0.02), zr = z0.sub(zp), xT = fx.add(dx.mul(cos(a))).sub(zr.mul(sin(a))), zT = zp.add(dx.mul(sin(a))).add(zr.mul(cos(a)))
      const X = mix(x0, xT, tete).mul(ech).add(pench.mul(h)), Z = mix(z0, zT, tete).add(respire).sub(ly.sub(v.y).mul(hoche)).mul(ech).mul(vol), Y = y.add(zr.mul(hoche)).mul(ech).add(monte)
      const o = tourne(oc, lacet).toVar()
      return { p: vec3(li.x.add(o.y.mul(X).add(o.x.mul(Z)).mul(garde_)), li.y.add(Y.mul(garde_)), li.z.add(o.y.mul(Z).sub(o.x.mul(X)).mul(garde_))), o: tourne(o, a) }
    }
    const vO = varyingProperty('vec2', 'vOrient'), vR = varyingProperty('vec4', 'vRect'), vS = varyingProperty('vec4', 'vTaille'), vL = varyingProperty('vec4', 'vLocal'), vD = varyingProperty('vec4', 'vDivers')
    m.positionNode = Fn(() => {
      void positionLocal
      vR.assign(r); vS.assign(s); vL.assign(t.vec4(lx.mul(miroir), ly, miroir, relief)); vD.assign(t.vec4(inf.z, hach(11), hach(19), hach(13)))
      positionPrevious.assign(place(U.tempsPrec, U.excitationPrec, U.cameraPrec.xz, garde, relief).p)
      const n = place(U.temps, U.excitation, U.camera.xz, garde, relief); vO.assign(n.o); return n.p
    })()
    // pour l'ombre, la carte se tourne vers le soleil (elle vaut aussi pour les personnes en relief)
    if (!pres) m.castShadowPositionNode = Fn(() => { vR.assign(r); vS.assign(s); vL.assign(t.vec4(lx.mul(miroir), ly, miroir, 0)); return place(U.temps, U.excitation, li.xz.add(U.soleil.xz), float(1), float(0)).p })()
    m.receivedShadowPositionNode = positionWorld.add(U.soleil.mul(0.42))

    const u = vL.x.add(vS.z).div(vS.x), h = vL.y.div(vS.y), adr = adresse(vL.x, vL.y, vR, vS), c = C.sample(adr), n = R.sample(adr)
    const proche = pres ? smoothstep(9, 2.5, positionWorld.sub(cameraPosition).length()) : float(0), Tr = pres ? texture(this.trame).sample(vec2(vL.x.add(n.x.sub(0.5).mul(0.10)), vL.y.add(n.y.sub(0.5).mul(0.10))).mul(2.9)) : vec4(0.5)
    const alpha = c.a.mul(step(0, u)).mul(step(u, 1)).mul(step(h, 1))
    m.opacityNode = alpha.sub(0.5).div(max(fwidth(alpha), 0.05)).add(0.5).clamp(0, 1); m.alphaTestNode = float(0.5)
    const bas = smoothstep(-0.25, 0.62, vL.y), ao = vD.x.mul(bas.mul(0.78).add(0.22))
    // chacun ses étoffes : la teinture change, les plis et l'usure restent
    const teintures = uniformArray(TEINTURES), T = teintures.element(int(vD.w.mul(TEINTURES.length - 0.01))), lue = c.rgb
      // de près, la photo est agrandie : contours raffermis, puis vraie trame de toile sur les étoffes et grain fin sur la peau
      .add(pres ? c.rgb.sub(C.sample(adr).bias(1.7).rgb).mul(0.85).mul(proche) : 0).clamp(c.rgb.mul(0.45), c.rgb.mul(1.7).add(0.01)).mul(Tr.a.sub(0.5).mul(mix(0.16, 0.85, n.a)).mul(proche).add(1)), l = dot(lue, vec3(0.3, 0.6, 0.1))
    const force = cour ? float(0) : n.a.mul(smoothstep(0.30, 0.45, vD.z)).mul(0.80), clair = l.div(0.115).pow(0.92)
    const col = mix(lue.mul(mix(vec3(0.90, 0.93, 0.98), vec3(1.08, 1.02, 0.95), vD.y)), T.mul(clair.clamp(0, 2.6)), force)
    m.colorNode = col.mul(1.10).mul(mix(1, 0.72, U.sol.w)); m.aoNode = ao; m.metalnessNode = float(0)
    m.roughnessNode = mix(mix(float(0.62), float(0.92), n.a), float(0.42), U.sol.w)
    // relief dans le monde : (droite, haut, avant) d'après l'orientation du corps et de la tête
    const o = vO.normalize(), fil = proche.mul(n.a.mul(0.75).add(0.12)), nx = n.x.mul(2).sub(1).add(Tr.r.sub(0.5).mul(fil)), ny = n.y.mul(2).sub(1).add(Tr.g.sub(0.5).mul(fil)), nz = max(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), 0.01).sqrt()
    const X = nx.mul(vL.z).mul(cour ? 0.9 : 1), Y = ny.mul(0.85).add(0.07)
    m.normalNode = cameraViewMatrix.transformDirection(vec3(o.y.mul(X).add(o.x.mul(nz)), Y, o.y.mul(nz).sub(o.x.mul(X))).normalize())
    if (pres) {
      // ombre propre : on remonte vers le soleil dans la carte de profondeur (chapeau sur le front, menton sur le cou, bras sur le torse)
      m.receivedShadowNode = Fn(([om]: Noeud[]) => {
        const S = U.soleil, Lx = S.x.mul(o.y).sub(S.z.mul(o.x)).mul(vL.z), Lz = S.x.mul(o.x).add(S.z.mul(o.y)), H0 = R.sample(adr).level(1.6).b.mul(0.9), cache = float(0).toVar(), j = interleavedGradientNoise(screenCoordinate.xy.add(grain))
        for (const d of [0.018, 0.04, 0.075, 0.12, 0.18, 0.26]) { const e = j.mul(0.45).add(0.75).mul(d), H = R.sample(adresse(vL.x.add(Lx.mul(e)), vL.y.add(S.y.mul(e)), vR, vS)).level(1.6).b.mul(0.9); cache.assign(max(cache, smoothstep(0.010, e.mul(0.22).add(0.022), H.sub(H0).sub(Lz.mul(e)))))   // le relief est codé par pas de 3,5 mm : lu flou et avec une marge, sinon chaque marche fait une tache d'ombre
          }
        return om.mul(mix(1, cache.oneMinus(), vL.w))
      })
    }
    void min; void exp; void varying
    return m
  }

  libere(): void { for (const x of this.jeter) x.dispose() }
}

function grille(l: number, h: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), p: number[] = [], n: number[] = [], idx: number[] = []
  for (let j = 0; j <= h; j++) for (let i = 0; i <= l; i++) { p.push(i / l, j / h, 0); n.push(0, 0, 1) }
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) { const o = j * (l + 1) + i; idx.push(o, o + 1, o + l + 2, o, o + l + 2, o + l + 1) }
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setIndex(idx); return g
}
