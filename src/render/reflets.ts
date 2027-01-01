// Reflets dans l'eau : chaque point de flaque suit le rayon réfléchi dans l'image déjà calculée. Le ciel, lui, vient de l'éclairage d'ambiance.
import type { PerspectiveCamera } from 'three/webgpu'
import { T } from './matieres'
const { Fn, If, Loop, Break, float, vec2, vec4, uv, uniform, dot, mix, reflect, normalize, smoothstep, min, max, getViewPosition, getScreenPosition, interleavedGradientNoise, screenCoordinate, time } = T
/** `c` image, `d` profondeur, `n` normales (alpha : 1 partout, moins là où il y a de l'eau), `N` normales décodées, `pas` longueur de la recherche */
export function reflets(c: any, d: any, n: any, N: any, cam: PerspectiveCamera, pas: number): any {
  const P = uniform(cam.projectionMatrix), I = uniform(cam.projectionMatrixInverse), lieu = (u: any) => getViewPosition(u, d.sample(u).r, I), raison = Math.pow(60 / .12, 1 / pas)
  return Fn(() => {
    const u = uv(), s = c.sample(u).rgb.toVar(), eau = n.sample(u).a.oneMinus().toVar()
    If(eau.greaterThan(.02), () => {
      const o = lieu(u).toVar()
      // le ciel n'écrit pas de normale : on l'écarte par sa distance
      If(o.z.greaterThan(-120), () => {
        const v = normalize(o), nn = normalize(N.sample(u)), R = normalize(reflect(v, nn)).toVar(), g = interleavedGradientNoise(screenCoordinate.xy.add(time.mul(53).fract().mul(71)))
        const t = float(.12).mul(float(raison).pow(g)).toVar(), avant = float(0).toVar(), vu = float(0).toVar(), k = vec2(0).toVar()
        Loop(pas, () => {
          const q = o.add(R.mul(t)).toVar(); If(q.z.greaterThan(-.15), () => { Break() })
          k.assign(getScreenPosition(q, P)); If(k.x.lessThan(0).or(k.x.greaterThan(1)).or(k.y.lessThan(0)).or(k.y.greaterThan(1)), () => { Break() })
          const e = lieu(k).z.sub(q.z).toVar(); If(e.greaterThan(0).and(e.lessThan(t.mul(.22).add(.25))), () => { vu.assign(1); Break() })
          avant.assign(t); t.mulAssign(raison)
        })
        If(vu.greaterThan(.5), () => {
          const a = avant.toVar(), b = t.toVar()
          Loop(6, () => { const m = a.add(b).mul(.5).toVar(), q = o.add(R.mul(m)).toVar(); If(lieu(getScreenPosition(q, P)).z.greaterThan(q.z), () => { b.assign(m) }).Else(() => { a.assign(m) }) })
          k.assign(getScreenPosition(o.add(R.mul(b)), P))
          const cote = min(k.x, k.x.oneMinus()).min(min(k.y, k.y.oneMinus())), f = mix(float(.05), 1, float(1).sub(max(dot(v.negate(), nn), 0)).pow(4)), part = f.mul(eau).mul(smoothstep(0, .07, cote))
          s.assign(mix(s, c.sample(k).rgb.min(12), part))
        })
      })
    })
    return vec4(s, 1)
  })()
}
