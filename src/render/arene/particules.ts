/** Ce qui flotte ou tombe : poussière dans la lumière, pluie et éclaboussures, neige, braises. Tout est calculé dans le vertex shader, sans mise à jour côté processeur. */
import { BufferAttribute, CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Scene, SphereGeometry, type Camera, type DataTexture } from 'three/webgpu'
import { hasard, t, type Noeud } from './outils'
import { U, type NomAmbiance, type Qualite } from './etat'
import { couleurBrume } from './atmosphere'
import type { Torche } from './enceinte'

const { Fn, attribute, float, vec2, vec3, vec4, uv, positionGeometry, positionPrevious, cameraPosition, cameraViewMatrix, varying, mix, smoothstep, max, sin, cos, floor, fract, dot, cross, mrt, pass, step, atan, texture, positionWorld, uniform, screenUV, positionView, fwidth, cameraNear, cameraFar, perspectiveDepthToViewZ } = t

function carre(n: number, graine: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), r = hasard(graine)
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('sort', new InstancedBufferAttribute(new Float32Array(n * 4).map(() => r()), 4)); g.instanceCount = n; return g
}

export class Particules {
  readonly groupe = new Group()
  private readonly jeter: { dispose(): void }[] = []
  private readonly ecrit: ((masque: Noeud, fond: Noeud) => void)[] = []
  private readonly mats: MeshBasicNodeMaterial[] = []
  private readonly jeux: { m: Mesh; quand: NomAmbiance[] }[] = []
  private dessin: { profondeur: Noeud; p: Noeud } | null = null

  constructor(q0: Qualite, torches: Torche[], bruit: DataTexture, gouttieres: { x: number; y: number; z: number }[]) {
    this.groupe.name = 'particules'
    const k = q0 === 'ultra' ? 1.8 : q0 === 'cinema' ? 1.4 : q0 === 'haute' ? 1 : 0.45, so = attribute('sort', 'vec4'), g = positionGeometry
    const droite = vec3(cameraViewMatrix.element(0).x, cameraViewMatrix.element(1).x, cameraViewMatrix.element(2).x), haut = vec3(cameraViewMatrix.element(0).y, cameraViewMatrix.element(1).y, cameraViewMatrix.element(2).y)
    // boîte répétée autour de l'œil
    const enroule = (p: Noeud, S: Noeud, centre: Noeud): Noeud => p.add(floor(centre.sub(p).div(S).add(0.5)).mul(S))
    const rond = smoothstep(1, 0.15, uv().mul(2).sub(1).length())

    // poussière : grains fins qui dérivent, visibles surtout face au soleil
    {
      const S = vec3(22, 7, 22)
      const p = (tps: Noeud): Noeud => enroule(so.xyz.mul(S).add(vec3(U.vent.x, 0.02, U.vent.y).mul(tps.mul(U.force).mul(0.55))).add(vec3(sin(tps.mul(0.7).add(so.w.mul(40))), sin(tps.mul(0.53).add(so.x.mul(50))), cos(tps.mul(0.61).add(so.y.mul(40)))).mul(0.16)), S, U.camera.add(vec3(0, 0.9, 0)))
      const c = p(U.temps), d = c.sub(U.camera), l = d.length(), vers = max(dot(d.div(l.max(0.01)), U.soleil), 0)
      const a = varying(vers.pow(5).mul(1.0).add(0.055).mul(smoothstep(0.35, 1.2, l)).mul(smoothstep(11, 6, l)).mul(smoothstep(0.02, 0.35, c.y)).mul(so.w.mul(0.8).add(0.2)))
      this.ajoute(carre(Math.round(2600 * k), 51), c, (t2) => p(t2), droite, haut, so.z.mul(0.0036).add(0.0014).mul(l.mul(0.10).add(0.8)), vec4(U.couleurSoleil.mul(0.30).add(U.brumeSoleil.mul(0.2)), rond.mul(a)), true, ['aube', 'plomb'], 'poussiere')
    }
    // pluie proche : traits allongés par le temps de pose, dans le sens où les gouttes arrivent vraiment sur l'œil (chute, vent et galop) ; chaque goutte prend la clarté du ciel derrière elle
    const clarte = (c: Noeud): Noeud => couleurBrume(c.sub(U.camera).normalize()).mul(1.35).add(U.cielHaut.mul(0.12))
    {
      const S = vec3(18, 10, 18), chute = vec3(U.vent.x.mul(1.5), -9.2, U.vent.y.mul(1.5)), vue = chute.sub(U.allure), dir = vue.normalize()
      const p = enroule(so.xyz.mul(S).add(chute.mul(U.temps.mul(so.w.mul(0.25).add(0.9)))), S, U.camera.add(vec3(0, 0.6, 0)).add(U.allure.mul(0.35)))
      const d = p.sub(cameraPosition), l = d.length(), lat = cross(dir, d.div(l)).normalize(), gros = so.w.mul(so.w)
      const a = varying(smoothstep(0.6, 2.2, l).mul(smoothstep(9, 5, l)).mul(gros.mul(0.24).add(0.07)))
      const pos = p.add(lat.mul(g.x).mul(l.mul(0.00058).add(gros.mul(0.0007)).add(0.0003))).add(dir.mul(g.y.mul(vue.length().mul(0.0105).min(0.19))))
      this.brut(carre(Math.round(17000 * k), 52), pos, vec4(varying(clarte(p)), smoothstep(1, 0, uv().x.mul(2).sub(1).abs()).mul(smoothstep(0, 0.5, uv().y)).mul(smoothstep(1, 0.7, uv().y)).mul(a)), false, ['pluie'], 'pluie')
      // impacts : une couronne qui s'ouvre et cinq gouttelettes qui retombent, sur la lice et sur le chapeau de la barrière
      const cyc = U.temps.mul(3.1).add(so.w.mul(17)), kk = floor(cyc), f = fract(cyc), h = (n: number): Noeud => fract(sin(kk.mul(12.9898 + n).add(so.x.mul(78.2)).add(so.y.mul(37.7 + n))).mul(43758.5453))
      const S2 = vec2(20, 20), rail = step(0.96, so.z), b2 = vec2(h(1), h(2)).mul(S2), q1 = b2.add(floor(U.camera.xz.sub(b2).div(S2).add(0.5)).mul(S2))
      const q2 = vec2(mix(q1.x, h(4).sub(0.5).mul(0.17), rail), q1.y), sol = mix(float(0.012), float(1.352), rail)
      const vers = vec3(q2.x, sol, q2.y).sub(U.camera), dd = vers.length(), ta = h(3).mul(h(3)).mul(0.040).add(0.018)
      const pe = vec3(q2.x, sol.add(ta.mul(0.92)), q2.y).add(droite.mul(g.x.mul(ta))).add(vec3(0, 1, 0).mul(g.y.mul(ta)))
      const fv = varying(f), gv = varying(h(5).mul(6.28)), q = uv().mul(2).sub(1)
      let gout: Noeud = float(0)
      for (let n = 0; n < 5; n++) { const x = sin(gv.add(n * 2.399)).mul(0.85), ht = sin(gv.mul(1.7).add(n * 1.93)).mul(0.35).add(1.15), c = vec2(x.mul(fv), fv.mul(fv.oneMinus()).mul(4).mul(ht).sub(0.95)); gout = max(gout, smoothstep(0.062, 0.018, q.sub(c).mul(vec2(1.35, 0.62)).length())) }
      const rc = q.sub(vec2(0, -0.92)).mul(vec2(1, 2.6)).length(), cour = smoothstep(0.16, 0.02, rc.sub(fv.sqrt().mul(0.62)).abs()).mul(fv.oneMinus()).mul(0.55)
      this.brut(carre(Math.round(3600 * k), 53), pe, vec4(varying(clarte(vec3(q2.x, sol, q2.y)).mul(1.15)), max(gout, cour).mul(varying(smoothstep(1, 0.75, f).mul(smoothstep(11, 6, dd)).mul(0.42)))), false, ['pluie'], 'eclaboussures')
      this.rideaux(bruit, chute, vue)
      // auvents et loge : l'eau s'égoutte aux pointes des festons
      if (gouttieres.length) {
        const par = q0 === 'fluide' ? 3 : 7, n = gouttieres.length * par, geo = carre(n, 56), src = new Float32Array(n * 3), rr = hasard(57)
        for (let i = 0; i < n; i++) { const o = gouttieres[Math.floor(i / par)], e = i % par < 5 ? 0.02 : 0.30; src.set([o.x + (rr() - 0.5) * 0.02, o.y, o.z + (rr() - 0.5) * e], i * 3) }
        geo.setAttribute('foyer', new InstancedBufferAttribute(src, 3))
        const f0 = attribute('foyer', 'vec3'), per = so.x.mul(0.55).add(0.95), tt = fract(U.temps.div(per).add(so.y.mul(7))).mul(per), tb = max(tt.sub(so.z.mul(0.12).add(0.04)), 0), v = tb.mul(9.81)
        const c = f0.add(vec3(U.vent.x.mul(tb).mul(0.25), tb.mul(tb).mul(-4.9), U.vent.y.mul(tb).mul(0.25))), l2 = c.sub(U.camera).length()
        const po = c.add(droite.mul(g.x).mul(l2.mul(0.00050).add(0.0016))).add(vec3(0, 1, 0).mul(g.y).mul(v.mul(0.0105).add(0.005)))
        this.brut(geo, po, vec4(varying(clarte(c).mul(1.25)), rond.sqrt().mul(varying(smoothstep(0.0, 0.05, c.y).mul(smoothstep(46, 26, l2)).mul(0.60)))), false, ['pluie'], 'gouttes')
      }
    }
    // neige : flocons qui tournoient
    {
      const S = vec3(20, 9, 20), v = so.w.mul(0.5).add(0.75)
      const p = (tps: Noeud): Noeud => enroule(so.xyz.mul(S).add(vec3(U.vent.x.mul(0.7), -1.05, U.vent.y.mul(0.7)).mul(tps.mul(v))).add(vec3(sin(tps.mul(1.3).add(so.x.mul(60))), 0, cos(tps.mul(1.1).add(so.z.mul(60)))).mul(0.22)), S, U.camera.add(vec3(0, 0.8, 0)))
      const c = p(U.temps), l = c.sub(U.camera).length(), a = varying(smoothstep(0.35, 1.3, l).mul(smoothstep(10, 6.5, l)).mul(0.85))
      this.ajoute(carre(Math.round(9000 * k), 54), c, (t2) => p(t2), droite, haut, so.y.mul(so.y).mul(0.0105).add(0.0048).mul(l.mul(0.05).add(0.85)), vec4(U.brumeSoleil.mul(1.0).add(U.cielHaut.mul(0.75)), rond.mul(a)), false, ['neige'], 'neige')
    }
    // braises : montent des torches en tournoyant et s'éteignent
    if (torches.length) {
      const par = 12, n = torches.length * par, geo = carre(n, 55), src = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const o = torches[Math.floor(i / par)]; src.set([o.x, o.y, o.z], i * 3) }
      geo.setAttribute('foyer', new InstancedBufferAttribute(src, 3))
      const f0 = attribute('foyer', 'vec3')
      const p = (tps: Noeud): Noeud => { const c = tps.mul(so.x.mul(0.25).add(0.28)).add(so.y.mul(9)), f = fract(c), s = floor(c).mul(3.7).add(so.z.mul(30)); return f0.add(vec3(sin(s).mul(0.05).add(sin(tps.mul(2.1).add(s)).mul(f).mul(0.28)), f.mul(so.w.mul(1.6).add(1.2)).add(0.12), cos(s.mul(1.7)).mul(0.05).add(cos(tps.mul(1.8).add(s)).mul(f).mul(0.28)))).add(vec3(U.vent.x, 0, U.vent.y).mul(f.mul(f)).mul(0.9)) }
      const f = varying(fract(U.temps.mul(so.x.mul(0.25).add(0.28)).add(so.y.mul(9))))
      this.ajoute(geo, p(U.temps), (t2) => p(t2), droite, haut, float(0.0052).mul(so.w.mul(0.8).add(0.6)), vec4(mix(vec3(9, 3.6, 0.8), vec3(2.6, 0.35, 0.03), f), rond.mul(f.oneMinus().pow(0.6)).mul(smoothstep(0, 0.06, f))), true, ['nuit'], 'braises')
    }
    void vec2
  }

  /**
   * Rideaux de pluie : trois nappes à 6, 17 et 48 m, calculées d'un seul coup pour chaque point de l'image. Des filets fins, regroupés en pans
   * par les rafales, éclairés par le ciel qu'ils ont derrière eux ; chaque nappe disparaît derrière ce qui est plus proche qu'elle.
   */
  private rideaux(bruit: DataTexture, chute: Noeud, vue: Noeud): void {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: CustomBlending }); m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor
    m.positionNode = positionGeometry.add(U.camera)
    const ecrit = (_masque: Noeud, fond: Noeud): void => {
      m.outputNode = Fn(() => {
        const d = positionWorld.sub(cameraPosition).normalize().toVar(), h = d.xz.length().max(0.05).toVar(), an = atan(d.z, d.x).toVar(), loin = fond.div(positionView.normalize().z).toVar()
        const travers = dot(vue.xz, vec2(d.z.negate(), d.x).div(h)).div(9.2).toVar(), C = couleurBrume(d).toVar()
        const nappe = (R: number, larg: number, long: number, part: number, filet: number, voile: number, pans: number, g: number): Noeud => {
          const y = U.camera.y.add(d.y.div(h).mul(R)), n = Math.round((2 * Math.PI * R) / larg), x = an.div(2 * Math.PI).mul(n).add(y.mul(travers).div(larg)).add(g * 31.7), col = floor(x)
          const r1 = fract(sin(col.mul(12.9898).add(g)).mul(43758.5453)), yy = y.sub(U.temps.mul(chute.y).mul(r1.mul(0.3).add(0.85))).div(long).add(r1.mul(97)), r2 = fract(sin(col.mul(39.346).add(floor(yy).mul(11.135))).mul(24634.6345)), fy = fract(yy)
          const px = max(fwidth(x), 0.05).min(1), tr = smoothstep(px.mul(1.1).add(0.05), 0, fract(x).sub(r2.mul(0.5).add(0.25)).abs()).mul(step(1 - part, r2)).mul(smoothstep(0, 0.35, fy)).mul(smoothstep(1, 0.6, fy)).mul(float(0.16).div(px.add(0.11)).min(1))
          // pans : rafales qui traversent la lice, étirées dans le sens de la chute
          const G = texture(bruit).sample(vec2(an.div(2 * Math.PI).mul(pans).add(y.mul(travers).div((2 * Math.PI * R) / pans)).add(U.temps.mul(0.016 + g * 0.004)), y.div(R * 2.2).add(U.temps.mul(0.11)).add(g * 0.37))).level(0)
          const den = smoothstep(0.36, 0.66, G.r.mul(0.65).add(G.g.mul(0.35)))
          return tr.mul(filet).mul(den.mul(0.8).add(0.2)).add(den.mul(voile)).mul(smoothstep(0, R * 0.22, loin.sub(float(R).div(h))))
        }
        const a = nappe(6, 0.034, 0.36, 0.22, 0.15, 0.0, 3, 1).toVar(), b = nappe(17, 0.055, 0.62, 0.40, 0.19, 0.03, 5, 2).toVar(), c = nappe(48, 0.13, 1.5, 0.52, 0.20, 0.12, 7, 3).toVar()
        const al = float(1).sub(a.oneMinus().mul(b.oneMinus()).mul(c.oneMinus())).mul(smoothstep(0.92, 0.6, d.y.abs())).clamp(0, 1)
        return vec4(C.mul(1.22).add(U.cielHaut.mul(0.08)).mul(al), al)
      })(); m.needsUpdate = true
    }
    this.ecrit.push(ecrit); ecrit(float(1), float(-1e4)); m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) })
    const geo = new SphereGeometry(4, 24, 12), me = new Mesh(geo, m); me.frustumCulled = false; me.renderOrder = 19; me.name = 'rideaux'; me.visible = false
    this.jeux.push({ m: me, quand: ['pluie'] }); this.groupe.add(me); this.jeter.push(geo, m); this.mats.push(m)
  }

  private ajoute(geo: InstancedBufferGeometry, centre: Noeud, a: (tps: Noeud) => Noeud, droite: Noeud, haut: Noeud, r: Noeud, coul: Noeud, add: boolean, quand: NomAmbiance[], nom: string): void {
    const g = positionGeometry, e = droite.mul(g.x.mul(r)).add(haut.mul(g.y.mul(r)))
    this.brut(geo, Fn(() => { positionPrevious.assign(a(U.tempsPrec).add(e)); return centre.add(e) })(), coul, add, quand, nom)
  }

  private brut(geo: InstancedBufferGeometry, pos: Noeud, coul: Noeud, add: boolean, quand: NomAmbiance[], nom: string): void {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: CustomBlending })
    m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor
    m.positionNode = pos
    // couleur déjà multipliée par sa couverture ; une lueur ajoute de la lumière sans rien cacher (couverture nulle)
    this.ecrit.push((masque) => { const a = coul.a.mul(masque); m.colorNode = coul.rgb.mul(a); m.opacityNode = add ? float(0) : a; m.needsUpdate = true })
    this.ecrit[this.ecrit.length - 1](float(1), float(-1e4))
    // rien d'écrit dans les sorties « normale » et « vitesse » : ces grains ne doivent pas troubler l'occlusion ni l'antialiasing
    m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) })
    const me = new Mesh(geo, m); me.frustumCulled = false; me.renderOrder = 20; me.name = nom; me.visible = false; this.jeux.push({ m: me, quand }); this.groupe.add(me); this.jeter.push(geo, m); this.mats.push(m)
  }

  /**
   * Pose pluie, neige, poussière et braises sur une image déjà lissée par l'antialiasing temporel, qui sinon les efface.
   * `image` : couleur après TRAA ; `profondeur` : texture de profondeur de la passe principale.
   * La vue du casque et la vue de cinéma partagent cette profondeur : elles partagent aussi ce dessin. Un groupe n'a qu'une scène, et un dessin par vue laissait la première vide : ni pluie ni neige dans le casque (01/01/2027).
   */
  compose(image: Noeud, profondeur: Noeud, camera: Camera, etape: (n: Noeud) => Noeud = n => n): Noeud {
    if (this.dessin?.profondeur !== profondeur) {
      const scene = new Scene(); scene.add(this.groupe)
      const fond = perspectiveDepthToViewZ(profondeur.sample(screenUV).r, cameraNear, cameraFar), masque = smoothstep(0, 0.12, positionView.z.sub(fond))
      for (const e of this.ecrit) e(masque, fond)
      for (const m of this.mats) m.mrtNode = null
      const p = pass(scene, camera, { depthBuffer: false }) as Noeud; p.name = 'particules'; this.dessin = { profondeur, p }
    }
    const c = etape(this.dessin!.p).getTextureNode(); void uniform
    return vec4(image.rgb.mul(c.a.oneMinus().clamp(0, 1)).add(c.rgb), 1)
  }

  regle(a: NomAmbiance): void { for (const j of this.jeux) j.m.visible = j.quand.includes(a) }
  libere(): void { for (const x of this.jeter) x.dispose() }
}
