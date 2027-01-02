// Chaîne d'image : occlusion, anticrénelage temporel, flou de mouvement, profondeur de champ, halo, étalonnage.
import { AgXToneMapping, BlendMode, HalfFloatType, LinearMipmapLinearFilter, MaterialBlending, NodeMaterial, type Object3D, QuadMesh, RenderPipeline, RenderTarget, type PerspectiveCamera, type Scene, type WebGPURenderer, Vector2, Vector3 } from 'three/webgpu'
import { taau } from './reconstruction'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { profondeur } from './profondeur'
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js'
import { T } from './matieres'
import { reflets } from './reflets'
import { belle, masqueEau, type Arene, type Qualite } from './arene'
const { pass, mrt, output, normalView, velocity, vec4, vec3, vec2, float, packNormalToRGB, unpackRGBToNormal, sample, renderOutput, uniform, uv, smoothstep, mix, dot, length, clamp, Fn, Loop, int, screenCoordinate, interleavedGradientNoise, time, max, min } = T
/** par casque : hauteur de la fente à l'écran, numéro du modèle */
export const FENTE: Record<string, [number, number]> = { crapaud: [.56, 0], heaume: [.46, 1], bassinet: [.54, 2], armet: [.64, 3] }
/** Relief, rouille et grain du dedans du casque : ils ne changent jamais, on les dessine une seule fois. r,g = pentes du martelage, b = rouille, a = grain du cuir. */
const TOLE: [number, number] = [3, 1.5], toles = new WeakMap<WebGPURenderer, RenderTarget>()
function tole(r: WebGPURenderer): RenderTarget {
  const deja = toles.get(r); if (deja) return deja
  const rt = new RenderTarget(3072, 1536, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }), q = uv().sub(.5).mul(vec2(...TOLE)), m = new NodeMaterial()
  const bosse = (k: any) => T.mx_noise_float(vec3(k.mul(vec2(5, 8)), 2)).mul(.0085).add(T.mx_noise_float(vec3(k.mul(vec2(15, 19)), 5)).mul(.0012)), h0 = bosse(q)
  m.fragmentNode = vec4(bosse(q.add(vec2(.003, 0))).sub(h0).div(.003), bosse(q.add(vec2(0, .003))).sub(h0).div(.003), T.mx_fractal_noise_float(vec3(q.mul(9), 4), 3), T.mx_fractal_noise_float(vec3(q.mul(34), 3), 2)); rt.texture.name = 'tole'
  const av = r.getRenderTarget(); r.setRenderTarget(rt); new QuadMesh(m).render(r); r.setRenderTarget(av); m.dispose(); toles.set(r, rt); return rt
}
/** les images que tient une étape, celles de son flou et de sa mémoire comprises */
const cibles = (n: any): RenderTarget[] => [n, n._CoCBlurNode, n._reprojection].flatMap(o => o ? Object.values(o).flat().filter((x: any) => x?.isRenderTarget) as RenderTarget[] : [])
/** nom de la passe, pour le chronomètre (scripts/postes.mjs) */
const nomme = (n: any, nom: string) => { if (n.renderTarget) n.renderTarget.texture.name = nom; return n }
export const sait = (r: any, passe: any) => { const f = (o: any, g: string, n: number) => typeof o?.[g] === 'function' && o[g].length === n; return r._precompilationState === null && f(r, 'compileAsync', 2) && f(r.lighting, 'getNode', 1) && f(passe, '_setupRenderTarget', 1) && f(passe, 'getMRT', 0) }
export class Image {
  flou = uniform(.45); net = uniform(4); bokeh = uniform(0); casque = uniform(0); buee = uniform(0); sonne = uniform(0); rouge = uniform(0); noir = uniform(0); ombres = uniform(new Vector3(1, 1, 1)); hautes = uniform(new Vector3(1, 1, 1)); satur = uniform(1.05); contr = uniform(1.10); fente = uniform(1); /** hauteur de l'œil dans l'ouverture */ milieu = uniform(.535); fermee = uniform(1); private p: RenderPipeline; private passe: any; private entree: any = null; private lisse: any; /** les étapes qui gardent des images sur la carte graphique */ private etapes: any[] = []; private creux: any = null; /** part de la définition où se calculent les creux ; 1 pour filmer */ finCreux = .5; private eau: any = null; bande = uniform(0); bouge = uniform(new Vector2()); genre = uniform(0)
  /** `soeur` : autre finition de la même scène, jamais affichée en même temps ; les deux partagent le dessin de la scène, donc ses programmes et sa mémoire graphique */
  constructor(private r: WebGPURenderer, scene: Scene, cam: PerspectiveCamera, q: Qualite, champ = false, arene: Arene | null = null, soeur: Image | null = null) {
    r.toneMapping = AgXToneMapping; const etape = (n: any) => { n.vues = (n.vues ?? 0) + 1; this.etapes.push(n); return n }, texture = (n: any, nom: string) => nomme(etape(T.convertToTexture(n)), nom), fer = tole(r), ps = etape(soeur?.passe ?? pass(scene, cam)); if (!soeur) ps.setMRT((mrt({ output, normal: vec4(packNormalToRGB(normalView), masqueEau.oneMinus()), velocity }) as any).setBlendMode('normal', new (BlendMode as any)(MaterialBlending)).setBlendMode('velocity', new (BlendMode as any)(MaterialBlending))); const c = ps.getTextureNode('output'), d = ps.getTextureNode('depth'), n = ps.getTextureNode('normal'), v = ps.getTextureNode('velocity')
    let x: any = c; const N = sample((u: any) => unpackRGBToNormal(n.sample(u)))
    if (q !== 'fluide') { const a = this.creux = etape(ao(d, N, cam)); a.resolutionScale = this.finCreux; a.radius.value = .5; a.scale.value = 1.15; a.samples.value = belle(q) ? 16 : 10; const o = mix(a.getTextureNode().r.mul(.8).add(.2), 1, smoothstep(30, 70, ps.getViewZNode().negate())); x = vec4(c.rgb.mul(vec3(o)), 1) }
    if (belle(q)) { const av = this.eau = texture(x, 'avant-reflets'); x = reflets(av, d, n, N, cam, q === 'ultra' ? 30 : 26) }
    const entree = texture(x, 'avant-lissage'); this.passe = ps; this.entree = entree.isRTTNode ? entree : null; x = this.lisse = etape(taau(entree, d, v, cam)); if (arene?.compose) x = arene.compose(x, d, cam, etape); const net = x
    if (champ) { x = etape(profondeur(x, ps.getViewZNode(), this.net, float(2.6), this.bokeh)); etape(x.textureNode) /* sa copie de l'image */ }
    // flou de mouvement qui respecte les plans : un objet rapide bave sur ce qui est derrière lui, jamais l'inverse
    let allant: any = float(0)
    if (q !== 'fluide') {
      const src = texture(x, 'avant-flou'), nb = q === 'ultra' ? 25 : q === 'cinema' ? 13 : 7, px = T.screenSize, P = ps as any
      const vite = (u: any) => { const w = v.sample(u).xy.mul(this.flou).mul(vec2(.5, -.5)).mul(px), l = length(w); return w.mul(min(1, float(.040).mul(px.x).div(max(l, 1e-3)))) }, loin = (u: any) => T.perspectiveDepthToViewZ(d.sample(u), P._cameraNear, P._cameraFar).negate()
      const plus = Fn(() => { const m = vite(uv()).toVar(), g = interleavedGradientNoise(screenCoordinate.xy.add(17)).mul(.785); for (const [n, R] of [[4, .005], [4, .014]] as const) for (let i = 0; i < n; i++) { const an = g.add(i * Math.PI * 2 / n + (R > .01 ? .785 : 0)), w = vite(uv().add(vec2(T.cos(an), T.sin(an).mul(px.x.div(px.y))).mul(R))).toVar(); T.If(dot(w, w).greaterThan(dot(m, m).mul(1.1)), () => { m.assign(w) }) } return m })()
      const fl = Fn(() => {
        const m = plus.toVar(), lm = length(m).toVar(), c0 = src.sample(uv()).rgb.toVar(), sort = vec4(c0, 0).toVar(); T.If(lm.greaterThan(1), () => {
        const vc = length(vite(uv())).mul(.5).add(.6).toVar(), zc = loin(uv()).toVar(), ext = zc.mul(.06).add(.03), j = interleavedGradientNoise(screenCoordinate.xy.add(time.mul(37).fract().mul(61))).sub(.5), poids = float(1).div(vc).toVar(), s = c0.mul(poids).toVar()
        Loop({ start: int(0), end: int(nb), type: 'int', condition: '<' }, ({ i }: any) => {
          const t = float(i).add(.5).add(j.mul(.9)).div(nb).sub(.5), o = m.mul(t), u = uv().add(o.div(px)).clamp(.0005, .9995), D = T.abs(t).mul(lm), vs = length(vite(u)).mul(.5).add(.6), dz = zc.sub(loin(u)).div(ext), dev = clamp(dz.add(.5), 0, 1), der = clamp(float(.5).sub(dz), 0, 1)
          const cone = (r: any) => clamp(float(1).sub(D.div(r)), 0, 1), cyl = (r: any) => float(1).sub(smoothstep(r.mul(.9), r.mul(1.1), D)), w = dev.mul(cone(vs)).add(der.mul(cone(vc))).add(cyl(vs).mul(cyl(vc)).mul(2)).toVar(); poids.addAssign(w); s.addAssign(src.sample(u).rgb.mul(w))
        }); sort.assign(vec4(s.div(poids), smoothstep(1, 9, lm))) }); return sort })
      const r2 = texture(fl(), 'flou'); x = vec4(r2.rgb, 1); allant = r2.a
    }
    void net; const net2 = texture(x, 'lueur'), b = etape(bloom(net2, .16, .7, .9)); let k = x.rgb.add(b.rgb)
    // étalonnage en lumière linéaire, avant la courbe
    const l = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(l), k, this.satur.mul(float(1).sub(this.sonne.mul(.65)))); const t = smoothstep(.02, .9, l); k = k.mul(mix(this.ombres, this.hautes, t)); k = k.div(.18).max(0).pow(this.contr).mul(.18)
    let y = renderOutput(vec4(k, 1)).rgb; const u = uv(), e = u.sub(.5).mul(vec2(T.screenSize.x.div(T.screenSize.y), 1)), rr = length(e)
    y = y.mul(mix(1, smoothstep(1.45, .35, rr), .38)); const g = interleavedGradientNoise(screenCoordinate.xy.add(time.mul(91).fract().mul(113))).sub(.5); y = y.add(g.mul(.010))
    // intérieur du casque : la fente est trop près de l'œil pour être nette, et c'est elle qui éclaire la tôle du dedans
    const E2 = e.add(this.bouge), ex = E2.x, ax = T.abs(ex), h = this.fente.mul(.5), genre = this.genre, est = (i: number) => T.step(T.abs(genre.sub(i)), .4), arc = ex.mul(ex)
    const ec = this.milieu.sub(u.y).add(this.bouge.y).sub(arc.mul(mix(float(.10), float(-.05), est(0)))), bord = mix(.052, .022, ax), haut = smoothstep(h.add(bord), h.sub(bord.mul(.55)), T.abs(ec)), cote = smoothstep(1.0, .80, ax)
    const barre = smoothstep(.006, .040, ax.add(ec.mul(ec).mul(.05))), pinces = smoothstep(.0, .09, h.sub(T.abs(ec)).add(ax.mul(.55))), vu = haut.mul(cote).mul(mix(1, barre, est(1).mul(.82).mul(smoothstep(.72, .52, this.fente)))).mul(mix(1, pinces, est(2)))
    // trous d'aération selon le modèle : heaume et armet à droite, bassinet partout, crapaud aucun
    const gr = E2.mul(vec2(15, 17)).add(vec2(T.floor(E2.y.mul(17)).mod(2).mul(.5), 0)), tr = T.fract(gr).sub(.5), zone = smoothstep(.0, -.02, ec.add(h).add(.10)).mul(smoothstep(-.47, -.45, ec.sub(0).add(.02))).mul(est(1).mul(T.step(.16, ex)).mul(T.step(ex, .50)).add(est(2).mul(T.step(.10, ax)).mul(T.step(ax, .55))).add(est(3).mul(T.step(.20, ex)).mul(T.step(ex, .42))).clamp(0, 1)), trou = smoothstep(.15, .06, length(tr)).mul(zone)
    // la tôle vue du dedans coûte cher (relief, rouille, cuir) : on ne la calcule que là où elle se voit, jamais dans la fente
    const net0 = y, tolerie = () => {
    const lum2 = net2, la = Fn(() => { const c = vec3(0).toVar(), n = float(1e-4).toVar(); for (let i = 0; i < 7; i++) { const X = .08 + i * .14, w = T.exp(u.x.sub(X).div(.13).pow(2).negate()); for (let k = 0; k < 3; k++) c.addAssign(lum2.sample(vec2(X, .40 + k * .09)).rgb.min(3).mul(w)); n.addAssign(w.mul(3)) } return c.div(n) })(), dist = max(T.abs(ec).sub(h), 0), pr = T.exp(dist.mul(-6.2))
    const mat = T.texture(fer.texture).sample(E2.div(vec2(...TOLE)).add(.5)).toVar(), px = mat.r, py = mat.g, sens = T.sign(ec), face = clamp(float(.62).add(py.mul(sens).mul(.95)).add(px.mul(ex).mul(.5)), .12, 1.7), eclat = clamp(float(.30).add(py.mul(sens).mul(1.15)), 0, 1).pow(4), rouil = smoothstep(.62, .86, mat.b.mul(.5).add(.5))
    const riv = T.fract(ex.mul(7)).sub(.5).div(7), rv = length(vec2(riv, T.abs(ec).sub(h).sub(.075))), rivet = smoothstep(.0098, .0058, rv), brill = smoothstep(.0085, .0, length(vec2(riv.add(.0015), T.abs(ec).sub(h).sub(.072)))), tole = mix(vec3(.150, .152, .158).mul(face).add(eclat.mul(.22)), vec3(.105, .066, .042).mul(face), rouil.mul(.30)), levre = smoothstep(.034, .012, dist).mul(smoothstep(-.002, .012, dist))
    const cuir = smoothstep(.26, .40, rr.sub(h.mul(.55)).sub(.13)), grain = mat.a.mul(.5).add(.5), couture = smoothstep(.0045, .002, T.abs(rr.sub(h.mul(.55)).sub(.185))).mul(T.step(.35, T.fract(T.atan(E2.y, E2.x).mul(26)))), molleton = vec3(.092, .074, .060).mul(mix(.6, 1.15, grain)).add(vec3(.17, .15, .115).mul(couture)), fond = mix(mix(tole, vec3(.24, .23, .22), rivet.mul(.8)).add(rivet.mul(brill).mul(.14)), molleton, cuir)
    const dedans = renderOutput(vec4(fond.mul(la.mul(pr.mul(.82).add(.030))).add(la.mul(levre).mul(.30)), 1)).rgb; return dedans }
    y = Fn(() => { const net1 = vec3(net0).toVar(), voile = float(1).sub(clamp(vu.add(trou.mul(.85)), 0, 1)).mul(this.casque.mul(this.fermee)).toVar(); T.If(voile.greaterThan(.002), () => { net1.assign(mix(net1, tolerie(), voile)) }); return net1 })()
    const bu = Fn(() => { const b = float(0).toVar(); T.If(this.buee.greaterThan(.001), () => { b.assign(smoothstep(.1, .75, T.mx_fractal_noise_float(vec3(e.mul(3), time.mul(.05)), 3).mul(.4).add(.45).sub(ec.mul(.9)))) }); return b })().mul(this.buee).mul(mix(1, vu, this.casque.mul(this.fermee))); y = mix(y, vec3(.55, .57, .6).mul(.75), bu.mul(.55)); y = mix(y, y.mul(vec3(1.15, .35, .3)), this.rouge.mul(smoothstep(.25, .85, rr))); y = y.mul(float(1).sub(this.noir)); y = y.mul(T.step(this.bande, min(u.y, u.y.oneMinus())))
    void max; const p = this.p = new RenderPipeline(r); p.outputColorTransform = false; p.outputNode = q === 'fluide' ? vec4(y, 1) : etape(sharpen(texture(vec4(y, 1), 'finition'), mix(float(.75), 2, allant), true as any))
  }
  regle(a: Arene) { this.r.toneMappingExposure = a.reglages.exposition; const t = a.reglages.teinte; (this.ombres.value as Vector3).set(...t.ombres); (this.hautes.value as Vector3).set(...t.hautes); this.satur.value = t.saturation; this.contr.value = t.contraste }
  /** `prepare` tient à des pièces internes de three : si l'une manque ou a changé de forme, rien ne se prépare et l'adversaire se montre tout de suite, comme avant (tests/temps.test.ts échoue quand three les change) */
  get sait() { return sait(this.r, this.passe) }
  /** demande ensemble les programmes de cette vue pour une scène pas encore montrée ; `suivi` à chacun de prêt. Comme compileAsync de la passe, qui ne dit pas où elle en est */
  prepare(s: Object3D, suivi: () => void, /** la scène où `s` entrera */ dans: Scene | null = null): Promise<void> { const { r, passe: p } = this, c = r.getRenderTarget(), m = r.getMRT(); try { p._setupRenderTarget(r); r.setRenderTarget(p.renderTarget); r.setMRT(p.getMRT()); return r.compileAsync(s, p.camera, dans, suivi) } finally { r.setRenderTarget(c); r.setMRT(m) } }
  /** part de la définition à laquelle la scène est calculée ; l'image finale, elle, reste à la taille de l'écran */
  definition(e: number) { this.passe.setResolutionScale(e); this.entree?.setResolutionScale(e); this.eau?.setResolutionScale(e); if (this.creux) this.creux.resolutionScale = this.finCreux * e }
  rend() { this.p.render() }
  /** cette chaîne ne sert plus : rend ses images à la carte graphique, sauf celles qu'une autre vue partage encore. Ses programmes restent, ils resserviront si le joueur revient à cette qualité. `apres` : un adversaire se prépare avec le dessin de la scène de cette chaîne, rendu seulement ensuite ; plus tôt, la carte refuserait les programmes encore à demander */
  libere(apres: Promise<unknown> | null = null) {
    for (const e of this.etapes.splice(0)) if (!--e.vues) { const rend = () => { for (const c of cibles(e)) c.dispose() }; if (apres && e === this.passe) void apres.then(rend); else rend() }
  }
  /** la prochaine image ne se mélange pas aux précédentes */
  oublie() { this.lisse.oublie() }
  /** rend à la carte graphique les grandes images propres à cette finition, pas celles que l'autre vue partage. Les programmes restent, et three refait les images seul au prochain dessin, comme quand la fenêtre change de taille. */
  range() { for (const e of this.etapes) if (e.vues < 2) for (const c of cibles(e)) c.dispose(); this.oublie() }
}
