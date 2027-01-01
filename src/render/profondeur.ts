// Profondeur de champ : celle de three, moins deux défauts. Sa seconde passe gardait le plus clair des points voisins, ce qui changeait
// feuillages et foule en cellules cernées de noir ; et le premier plan net bavait sur le fond flou.
import DepthOfFieldNode from 'three/addons/tsl/display/DepthOfFieldNode.js'
import { T } from './matieres'
const { Fn, Loop, float, vec3, vec4, uv, uniformArray, dot, max } = T
class Profondeur extends (DepthOfFieldNode as any) {
  static get type() { return 'Profondeur' }
  setup(builder: any) {
    const sortie = super.setup(builder), K = this._generateKernels(), C = this._CoCTextureNode, disque = (p: any) => this._invSize.mul(this.bokehScaleNode).mul(p), lum = (c: any) => dot(c, vec3(.2126, .7152, .0722))
    const p64 = uniformArray(K.points64), p16 = uniformArray(K.points16)
    this._blur64Material.fragmentNode = Fn(() => {
      const u = uv(), c = C.sample(u).r.toVar(), pas = disque(c).toVar(), s = this.textureNode.sample(u).rgb.mul(.05).toVar(), n = float(.05).toVar()
      // un point net compte peu dans le flou de ses voisins ; un point très clair compte un peu plus, comme dans un objectif
      Loop(64, ({ i }: any) => { const v = u.add(pas.mul(p64.element(i))), k = this.textureNode.sample(v).rgb.toVar(), w = max(C.sample(v).r, .02).mul(lum(k).min(6).mul(.35).add(1)).toVar(); s.addAssign(k.mul(w)); n.addAssign(w) })
      return vec4(s.div(n), c)
    })(); this._blur64Material.needsUpdate = true
    this._blur16Material.fragmentNode = Fn(() => {
      const u = uv(), t = this._blur64TextureNode, m = t.sample(u).toVar(), pas = disque(m.a.mul(.45)).toVar(), s = m.rgb.toVar(), n = float(1).toVar()
      Loop(16, ({ i }: any) => { const k = t.sample(u.add(pas.mul(p16.element(i)))).toVar(), w = max(k.a, .02).toVar(); s.addAssign(k.rgb.mul(w)); n.addAssign(w) })
      return vec4(s.div(n), m.a)
    })(); this._blur16Material.needsUpdate = true
    return sortie
  }
}
export const profondeur = (image: any, vueZ: any, net: any, etendue: any, force: any): any => T.nodeObject(new (Profondeur as any)(T.convertToTexture(image), T.nodeObject(vueZ), T.nodeObject(net), T.nodeObject(etendue), T.nodeObject(force)))
