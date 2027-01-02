/** Sol : piste labourée par les sabots, herbe piétinée, prairie. Maillage en anneaux emboîtés centré sur la caméra, relief réel près de l'œil. */
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardNodeMaterial, Sphere, Vector2, Vector3, DataTexture, type DataArrayTexture } from 'three/webgpu'
import { paquet, paquetEtGris, pile, t, textureBruit, type Noeud } from './outils'
import { U, masqueEau, type Qualite } from './etat'

const { Fn, attribute, uniform, float, vec2, vec3, vec4, texture, positionLocal, positionPrevious, positionWorld, cameraPosition, cameraViewMatrix, mix, smoothstep, max, abs, sin, cos, exp, mod, varying, int, fract, step, select, floor } = t

const LX = 9.6, LZ = 19.2, PAS = 0.19125, ZERO = 0.50196

/** Grandes formes du terrain : plat dans l'enceinte, ondulé puis collines au loin. Même formule côté processeur et côté shader. */
export function macro(x: number, z: number): number {
  const d = Math.max(Math.abs(x) - 22, Math.abs(z) - 70, 0), l = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
  const r = Math.sqrt(x * x + z * z)
  return l(0, 70, d) * (0.9 * Math.sin(0.043 * x + 1.7) * Math.cos(0.037 * z - 0.4) + 0.5 * Math.sin(0.09 * x - 0.05 * z) + 0.25 * Math.sin(0.17 * x + 0.11 * z + 2))
    + l(150, 430, r) * (13 + 8 * Math.sin(0.0083 * x + 1) * Math.cos(0.0071 * z + 0.5))
}
export const macroN = Fn(([p]: Noeud[]) => {
  const x = p.x, z = p.y
  const d = max(max(abs(x).sub(22), abs(z).sub(70)), 0), r = p.length()
  return smoothstep(0, 70, d).mul(sin(x.mul(0.043).add(1.7)).mul(cos(z.mul(0.037).sub(0.4))).mul(0.9).add(sin(x.mul(0.09).sub(z.mul(0.05))).mul(0.5)).add(sin(x.mul(0.17).add(z.mul(0.11)).add(2)).mul(0.25)))
    .add(smoothstep(150, 430, r).mul(sin(x.mul(0.0083).add(1)).mul(cos(z.mul(0.0071).add(0.5))).mul(8).add(13)))
})

/** Ronds de pluie sur les flaques : pente de l'eau, trois tailles de gouttes mêlées, chacune à son rythme ; fondus au loin, où ils ne font plus qu'un frisson. */
const ronds = Fn(([p]: Noeud[]) => {
  const un = (s: number, g: number): Noeud => {
    const q = p.div(s).add(g * 7.31), c = floor(q), r = fract(sin(c.x.mul(127.1).add(c.y.mul(311.7)).add(g)).mul(43758.5453)), T = U.temps.mul(1.5 + g * 0.35).add(r.mul(13)), k = floor(T), f = fract(T)
    const o = fract(sin(vec2(c.x.mul(41.3).add(k.mul(7.7)), c.y.mul(29.9).add(k.mul(5.3)).add(c.x))).mul(43758.5453)).sub(0.5).mul(0.44), v = fract(q).sub(0.5).sub(o), d = v.length().max(0.004), e = d.sub(f.mul(0.28))
    return v.div(d).mul(sin(e.mul(75)).mul(exp(e.mul(e).mul(-420)))).mul(f.oneMinus()).mul(0.62)
  }
  return un(0.42, 1).add(un(0.27, 2)).add(un(0.17, 3).mul(0.7)).mul(smoothstep(15, 4, positionWorld.sub(cameraPosition).length()))
})

/** Altitude du sol dans un shader de sommets (piste comprise, sans le grain des bords). */
export const altitudeN = (relief: DataTexture, p: Noeud): Noeud => texture(relief).sample(vec2(p.x.add(LX / 2).div(LX), p.y.div(LZ))).level(0.5).a.sub(ZERO).mul(PAS).mul(smoothstep(LX / 2 - 0.05, LX / 2 - 0.7, abs(p.x))).add(macroN(p))

/** Découpage de la campagne en parcelles : grille tournée ; sert aussi à planter les haies. */
export const PC = Math.cos(0.42), PS = Math.sin(0.42), PL = 74, PH = 52
const parcelle = (p: Noeud): Noeud => { const v = floor(p.y.mul(PC).sub(p.x.mul(PS)).div(PH)); return vec2(floor(p.x.mul(PC).add(p.y.mul(PS)).div(PL).add(v.mul(0.37))), v) }

export class Sol {
  readonly groupe = new Group()
  bruit!: DataTexture
  couleurs!: DataArrayTexture
  /** altitude de la piste, pour poser les objets dans les shaders */
  relief!: DataTexture
  private h!: { l: number; h: number; d: Uint8Array }
  private readonly centre = uniform(new Vector2())
  private readonly niveaux: { m: Mesh[]; c: number; n: number; plages: [number, number][][] }[] = []
  private readonly jeter: { dispose(): void }[] = []
  private mats: MeshStandardNodeMaterial[] = []

  /** Couleur et relief de la neige : chargés pour cette seule ambiance, rendus dès qu'on la quitte. */
  private readonly neige: { c: Noeud; n: Noeud; prise: Promise<void> | null; aniso: [number, number]; reduction: number } = { c: texture(new DataTexture(new Uint8Array(4), 1, 1)), n: texture(new DataTexture(new Uint8Array(4), 1, 1)), prise: null, aniso: [6, 3], reduction: 1 }

  /** À appeler avant de montrer la neige : charge ses images. */
  prepare(oui: boolean): Promise<void> {
    if (!oui) return Promise.resolve()
    return (this.neige.prise ??= this.chargeNeige())
  }

  private async chargeNeige(): Promise<void> {
    const [a, b] = this.neige.aniso, reduction = this.neige.reduction, [c, n] = await Promise.all([paquet('sol-neige-c.webp', 'sol-neige-h.webp', { srgb: true, aniso: a, reduction }), paquet('sol-neige-n.avif', null, { aniso: b, reduction })])
    this.neige.c.value = c; this.neige.n.value = n
  }

  /** La neige coûte quatre lectures de texture : elle a sa propre matière, prise seulement quand il y en a. */
  enneige(oui: boolean): void {
    this.montre(oui)
    if (!oui && this.neige.prise) { (this.neige.c.value as DataTexture).dispose(); (this.neige.n.value as DataTexture).dispose(); this.neige.prise = null }
  }

  montre(neige: boolean): void { for (const n of this.niveaux) for (const m of n.m) m.material = this.mats[neige ? 1 : 0] }

  static async cree(q: Qualite): Promise<Sol> {
    const s = new Sol(); await s.charge(q); return s
  }

  private async charge(q: Qualite): Promise<void> {
    const cote = q === 'fluide' ? 1024 : 2048
    const noms = ['sable', 'boue', 'terre', 'herbe']
    this.neige.aniso = q === 'fluide' ? [2, 1] : q === 'haute' ? [6, 3] : [10, 6]; this.neige.reduction = 2048 / cote
    // le relief de la lice est lu une seule fois : dans l'alpha de ses pentes pour la carte graphique, en un canal pour hauteur()
    const [coul, norm, [licen, h]] = await Promise.all([
      pile(noms.map((n) => [`sol-${n}-c.webp`, `sol-${n}-h.webp`]), cote, { srgb: true, aniso: q === 'fluide' ? 2 : q === 'haute' ? 6 : 10 }),
      pile(['sable-n.webp', 'boue-n.avif', 'terre-n.avif', 'herbe-n.webp'].map((n) => [`sol-${n}`, null]), cote, { aniso: q === 'fluide' ? 1 : q === 'haute' ? 3 : 6 }),
      paquetEtGris('lice-n.avif', 'lice-h.avif', { aniso: q === 'fluide' ? 4 : 8 }),
    ])
    this.h = h!; this.couleurs = coul; this.relief = licen; this.bruit = textureBruit(); this.jeter.push(coul, norm, licen, this.bruit)
    const mat = this.matiere(coul, norm, licen, false), blanc = this.matiere(coul, norm, licen, true); this.jeter.push(mat, blanc); this.mats = [mat, blanc]
    const N = q === 'ultra' ? 384 : q === 'cinema' ? 256 : q === 'haute' ? 176 : 96, c0 = q === 'ultra' ? 0.012 : q === 'cinema' ? 0.017 : q === 'haute' ? 0.03 : 0.06
    let c = c0
    for (let n = 0; c * N * 0.5 < 900; n++, c *= 2) {
      const { attributs, index, plages } = this.anneau(N, c, n), quarts: Mesh[] = []
      for (let k = 0; k < 4; k++) {
        const g = new BufferGeometry(); for (const [nom, a] of Object.entries(attributs)) g.setAttribute(nom, a); g.setIndex(index); g.boundingSphere = new Sphere(); this.jeter.push(g)
        const m = new Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.name = `sol-${n}`; quarts.push(m); this.groupe.add(m)
      }
      this.niveaux.push({ m: quarts, c, n: N, plages })
    }
  }

  /** Une grille de N x N mailles ; quatre variantes d'index à la suite, selon l'endroit où tombe le trou occupé par le niveau plus fin, chacune rangée par quart. */
  private anneau(N: number, c: number, niveau: number): { attributs: Record<string, BufferAttribute>; index: BufferAttribute; plages: [number, number][][] } {
    const p = new Float32Array((N + 1) * (N + 1) * 3), v = N + 1
    for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { p[k++] = i - N / 2; p[k++] = 0; p[k++] = j - N / 2 }
    const idx: number[] = [], q = N / 4
    const variantes = niveau === 0 ? [null] : [[0, 0], [1, 0], [0, 1], [1, 1]]
    const plages: [number, number][][] = []
    for (const w of variantes) {
      const pl: [number, number][] = []
      for (let k = 0; k < 4; k++) {
        const deb = idx.length, i0 = k & 1 ? N / 2 : 0, j0 = k & 2 ? N / 2 : 0
        for (let j = j0; j < j0 + N / 2; j++) for (let i = i0; i < i0 + N / 2; i++) {
          if (w) { const a = i - N / 2 - w[0], b = j - N / 2 - w[1]; if (a >= -q && a < q && b >= -q && b < q) continue }
          const o = j * v + i
          if ((i + j) & 1) idx.push(o, o + v, o + 1, o + 1, o + v, o + v + 1); else idx.push(o, o + v, o + v + 1, o, o + v + 1, o + 1)
        }
        pl.push([deb, idx.length - deb])
      }
      plages.push(pl)
    }
    return { attributs: { position: new BufferAttribute(p, 3), niv: new BufferAttribute(new Float32Array(v * v).fill(c), 1) }, index: new BufferAttribute(new Uint32Array(idx), 1), plages }
  }

  private matiere(coul: DataArrayTexture, norm: DataArrayTexture, licen: DataTexture, blanc: boolean): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial()
    const C = texture(coul), Nn = texture(norm), L = texture(licen), B = texture(this.bruit)
    const uvL = (p: Noeud): Noeud => vec2(p.x.add(LX / 2).div(LX), p.y.div(LZ))
    const dansLice = (x: Noeud): Noeud => smoothstep(LX / 2 - 0.05, LX / 2 - 0.7, abs(x))
    const c = attribute('niv', 'float')
    const demi = float(this.niveauxN)
    m.positionNode = Fn(() => {
      const pas2 = c.mul(2)
      const centre = this.centre.div(pas2).floor().mul(pas2)
      const ij = positionLocal.xz.toVar(), p = ij.mul(c).add(centre).toVar()
      // près du bord de l'anneau, les sommets impairs glissent vers la grille deux fois plus lâche : raccord sans fente ni saut
      const d = max(abs(p.x.sub(this.centre.x)), abs(p.y.sub(this.centre.y))).div(c.mul(demi))
      const morph = smoothstep(0.72, 0.94, d).toVar()
      const imp = abs(mod(ij, 2)); p.subAssign(imp.mul(c).mul(morph))
      const lod = max(c.mul(1 / 0.0047).log2().add(morph).sub(0.6), 0)
      const rel = L.sample(uvL(p)).level(lod).a.sub(ZERO).mul(PAS).mul(dansLice(p.x))
      const grain = C.sample(p.div(2.0)).depth(int(2)).level(max(c.mul(1024).log2().add(morph), 0)).a.sub(0.5).mul(0.045).mul(dansLice(p.x).oneMinus())
      const pos = vec3(p.x, macroN(p).add(rel).add(grain.mul(smoothstep(0.7, 0.2, c))), p.y).toVar()
      positionPrevious.assign(pos)
      return pos
    })()

    const p = positionWorld.xz
    // graphe sans affectation : chaque valeur est calculée une fois et partagée entre couleur, rugosité, relief et occlusion
    const n1 = B.sample(p.div(31)), n2 = B.sample(p.div(6.7)), n3 = B.sample(p.div(1.9))
    const ax = abs(p.x), az = abs(p.y)
    const j1 = n1.r.sub(0.5), j2 = n2.g.sub(0.5), j3 = n3.b.sub(0.5)
    const bout = smoothstep(47, 58, az)
    const piste = smoothstep(3.7, 5.9, ax.sub(bout.mul(5)).add(j1.mul(2.2)).add(j2.mul(1.8)).add(j3.mul(0.7))).oneMinus().mul(smoothstep(60, 74, az.add(j1.mul(14))).oneMinus())
    const couloir = smoothstep(0.25, 1.05, abs(ax.sub(1.05).add(j2.mul(0.5)))).oneMinus()
    const foule = smoothstep(9, 30, ax.add(j1.mul(14))).oneMinus().mul(smoothstep(64, 96, az.add(j1.mul(30))).oneMinus())
    const l = L.sample(uvL(p)), dl = dansLice(p.x)
    const h = l.a.sub(ZERO).mul(PAS).mul(dl)
    // poids des matières : sable, boue, terre à mottes, herbe, puis neige par-dessus
    const hum = U.sol.x
    const wB = piste.mul(smoothstep(0.30, 0.72, couloir.mul(0.62).add(n2.r.mul(0.5)).add(hum.mul(0.32))))
    const caillouteux = smoothstep(0.42, 0.66, n2.g.mul(0.55).add(n3.r.mul(0.35)).add(smoothstep(1.8, 4.2, ax).mul(0.16))), wS = piste.sub(wB).mul(caillouteux.oneMinus())
    const nu = smoothstep(0.40, 0.62, n2.r.mul(0.6).add(n3.g.mul(0.25)).add(foule.mul(0.42)).sub(0.08)).mul(foule)
    const wT = piste.oneMinus().mul(nu).add(piste.sub(wB).mul(caillouteux)), wH = piste.oneMinus().mul(nu.oneMinus())
    const neige = U.sol.z.mul(smoothstep(0.95, 0.35, piste.mul(0.62).add(couloir.mul(0.5).mul(piste)).add(foule.mul(0.22)).add(n2.r.sub(0.5).mul(0.7)).add(h.mul(6))))
    const uv2 = vec2(p.x.mul(0.83).sub(p.y.mul(0.56)), p.x.mul(0.56).add(p.y.mul(0.83)))
    const ech = (tex: Noeud, u: Noeud, k: number): Noeud => tex.sample(u).depth(int(k))
    const alt = smoothstep(0.35, 0.65, n2.r)
    const uS = p.div(2.7), uS2 = uv2.div(3.6).add(0.37), uB = uv2.div(2.4), uT = p.div(1.9), uH = p.div(2.3), uH2 = uv2.div(3.3).add(0.61), uN = p.div(3.1)
    const cS = mix(ech(C, uS, 0), ech(C, uS2, 0), alt), cB = ech(C, uB, 1), cT = ech(C, uT, 2), cH = mix(ech(C, uH, 3), ech(C, uH2, 3), alt), cN = blanc ? this.neige.c.sample(uN) : vec4(0.5)
    // la matière la plus haute gagne : les transitions suivent les cailloux et les brins, pas un dégradé
    const f = (w: Noeud, a: Noeud): Noeud => w.mul(a.mul(0.9).add(0.35))
    const a0 = vec4(f(wS, cS.a), f(wB, cB.a), f(wT, cT.a), f(wH, cH.a))
    const a1 = max(a0.sub(max(max(a0.x, a0.y), max(a0.z, a0.w)).sub(0.16)), 0)
    const a = a1.div(a1.x.add(a1.y).add(a1.z).add(a1.w))
    const an = !blanc ? float(0) : smoothstep(0.32, 0.68, neige.add(cN.a.sub(0.5).mul(0.25)).add(h.mul(-3)))
    let alb = cS.rgb.mul(vec3(0.88, 0.765, 0.575)).mul(a.x).add(cB.rgb.mul(vec3(1.22, 0.98, 0.74)).mul(a.y)).add(cT.rgb.mul(vec3(1.00, 0.955, 0.775)).mul(a.z)).add(cH.rgb.mul(vec3(0.80, 0.92, 0.66)).mul(a.w))
    const nS = mix(ech(Nn, uS, 0), ech(Nn, uS2, 0), alt), nB = ech(Nn, uB, 1), nT = ech(Nn, uT, 2), nH = ech(Nn, uH, 3), nN = blanc ? this.neige.n.sample(uN) : vec4(0.5)
    const nr = mix(nS.xyz.mul(a.x).add(nB.xyz.mul(a.y)).add(nT.xyz.mul(a.z)).add(nH.xyz.mul(a.w)), nN.xyz, an.mul(0.8))
    // teinte à grande échelle : terre plus claire, plus rousse ou plus sombre selon l'endroit
    alb = alb.mul(mix(vec3(0.80, 0.80, 0.82), vec3(1.18, 1.10, 1.0), n1.g)).mul(n2.b.mul(0.35).add(0.82))
    alb = mix(alb, alb.mul(vec3(1.25, 1.12, 0.72)), a.w.mul(n1.r).mul(0.8))
    // campagne : prés, chaumes et labours découpés par les haies (même grille que les haies du lointain)
    const g0 = parcelle(p), camp = smoothstep(96, 128, max(ax.mul(1.7), az).add(j1.mul(40)).add(j2.mul(12))), hp = fract(sin(g0.x.mul(127.1).add(g0.y.mul(311.7))).mul(43758.5453))
    const sillon = sin(p.x.mul(PC).add(p.y.mul(PS)).mul(3.1).add(j2.mul(3))).mul(0.10).mul(step(0.62, hp)).add(1)
    const champ = select(hp.greaterThan(0.87), vec3(0.120, 0.086, 0.055), select(hp.greaterThan(0.62), vec3(0.285, 0.225, 0.115), mix(vec3(0.070, 0.092, 0.032), vec3(0.125, 0.130, 0.050), n1.g)))
    alb = mix(alb, champ.mul(n2.b.mul(0.5).add(0.75)).mul(sillon), camp.mul(0.85))
    const creux = smoothstep(0.62, 0.22, l.b).mul(dl)
    // eau : le niveau monte ou descend selon l'endroit, seules les empreintes profondes se remplissent
    const niveau = U.sol.y.add(n1.g.sub(0.5).mul(0.055)).add(n2.r.sub(0.5).mul(0.02))
    const eau = smoothstep(0.0, 0.014, niveau.sub(h)).mul(dl).mul(smoothstep(0.1, 0.5, piste))
    const mouille = hum.mul(piste.mul(couloir.mul(0.45).add(n2.g.mul(0.35)).add(0.18)).add(0.25)).add(smoothstep(0.018, -0.004, h.sub(niveau)).mul(piste).mul(0.75)).add(creux.mul(hum).mul(0.3)).add(U.sol.w.mul(0.68)).clamp(0, 1)
    alb = alb.mul(mix(1, mix(0.47, 0.36, U.sol.w), mouille)); alb = mix(alb, alb.mul(vec3(1.06, 1, 0.92)), mouille)
    alb = mix(alb, cN.rgb.mul(vec3(0.95, 0.97, 1.0)).mul(mix(1, 0.72, creux)), an)
    const eauV = eau.mul(an.mul(0.8).oneMinus())
    alb = mix(alb, alb.mul(0.30).add(vec3(0.040, 0.029, 0.018)), eauV)
    const rug = mix(nr.z, mix(0.42, 0.25, U.sol.w), mouille.mul(mix(0.75, 0.88, U.sol.w))), rugosite = mix(mix(mix(rug, 1, max(a.w, camp).mul(mouille.mul(0.5).oneMinus())), float(0.62), an), mix(float(0.035), smoothstep(4, 40, positionWorld.sub(cameraPosition).length()).mul(0.06).add(0.20), U.sol.w), eauV)
    // pentes : relief de la piste + grain des matières
    const serre = ech(Nn, uv2.div(0.71), 2), det = nr.xy.mul(2).sub(1).add(serre.xy.mul(2).sub(1).mul(0.55).mul(a.w.oneMinus()))
    const ride = B.sample(p.div(0.55).add(U.temps.mul(vec2(0.05, 0.03)))).rg.sub(0.5).mul(0.02).add(B.sample(p.div(0.16).sub(U.temps.mul(vec2(0.32, 0.27)))).rg.sub(0.5).mul(U.sol.w.mul(0.035))).add(ronds(p).mul(U.sol.w))
    const pente = mix(l.rg.mul(2).sub(1).mul(dl).mul(1.05).add(vec2(det.x, det.y.negate()).mul(mix(1.15, 0.8, mouille))), ride, eauV)
    // ombre propre des structures sur l'ambiance : sous les gradins, au pied de la barrière et des palissades
    const occ = mix(1, 0.5, creux.mul(eauV.oneMinus()))
      .mul(mix(1, 0.30, smoothstep(8.6, 9.8, ax).mul(smoothstep(17.6, 15.6, ax)).mul(smoothstep(36, 34, az))))
      .mul(mix(1, 0.62, smoothstep(0.5, 0.05, ax).mul(smoothstep(47, 46, az)))).mul(mix(1, 0.7, smoothstep(0.45, 0.02, abs(ax.sub(7))).mul(smoothstep(57, 56, az))))
    const s = { alb, pente, rugosite, occ }
    m.colorNode = Fn(() => { masqueEau.assign(eauV); return s.alb })()
    m.roughnessNode = s.rugosite
    m.metalnessNode = float(0)
    m.aoNode = s.occ
    const gx = varying(Fn(() => {
      const q = positionLocal.xz, e = float(1.5)
      return vec2(macroN(q.sub(vec2(e, 0))).sub(macroN(q.add(vec2(e, 0)))), macroN(q.sub(vec2(0, e))).sub(macroN(q.add(vec2(0, e))))).div(e.mul(2))
    })())
    m.normalNode = cameraViewMatrix.transformDirection(vec3(s.pente.x.add(gx.x), 1, s.pente.y.add(gx.y)).normalize())
    return m
  }
  private readonly niveauxN = uniform(80)

  maj(camera: Vector3): void {
    const N = this.niveaux[0].n
    this.niveauxN.value = N / 2
    // l'œil est ramené au milieu d'une maille fine : la carte graphique et le processeur arrondissent alors toujours du même côté (sinon, à certaines positions exactes, une fente s'ouvrait en travers de la lice)
    const p2 = this.niveaux[0].c * 2, ex = (Math.floor(camera.x / p2) + 0.5) * p2, ez = (Math.floor(camera.z / p2) + 0.5) * p2
    ;(this.centre.value as Vector2).set(ex, ez)
    this.niveaux.forEach(({ m, c, plages }, k) => {
      // centre du niveau fin par rapport à celui-ci, en mailles : 0 ou 1 sur chaque axe
      const f = k ? this.niveaux[k - 1].c : 0, o = (v: number) => Math.round((Math.floor(v / (2 * f)) * 2 * f - Math.floor(v / (2 * c)) * 2 * c) / c), va = k ? o(ex) + 2 * o(ez) : 0, cx = Math.floor(ex / (2 * c)) * 2 * c, cz = Math.floor(ez / (2 * c)) * 2 * c, L = c * N * 0.25
      m.forEach((x, i) => { const [deb, nb] = plages[va][i]; x.geometry.setDrawRange(deb, nb); const s = x.geometry.boundingSphere!, r = Math.hypot(cx, cz) + L * 3; s.center.set(cx + (i & 1 ? L : -L), r > 150 ? 8 : 0, cz + (i & 2 ? L : -L)); s.radius = L * 1.4143 + 3 * c + (r > 150 ? 32 : r > 70 ? 3 : 0.4) })
    })
  }

  /** Altitude du sol (relief de la piste compris). */
  hauteur(x: number, z: number): number {
    const { l, h, d } = this.h, m = macro(x, z)
    const ax = Math.abs(x); if (ax >= LX / 2 - 0.05) return m
    const u = ((x + LX / 2) / LX) * l - 0.5, v = (((z / LZ) % 1) + 1) % 1 * h - 0.5
    const i = Math.max(0, Math.min(l - 2, Math.floor(u))), j = Math.floor(v), fu = u - i, fv = v - j
    const e = (a: number, b: number) => d[((((j + b) % h) + h) % h * l + i + a)]
    const val = (e(0, 0) * (1 - fu) + e(1, 0) * fu) * (1 - fv) + (e(0, 1) * (1 - fu) + e(1, 1) * fu) * fv
    let k = Math.min(1, Math.max(0, (LX / 2 - 0.05 - ax) / 0.65)); k = k * k * (3 - 2 * k)
    return m + (val / 255 - ZERO) * PAS * k
  }

  libere(): void { this.enneige(false); for (const x of this.jeter) x.dispose() }
}
