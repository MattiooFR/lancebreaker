/** Herbe en vraies touffes : deux tapis (près, loin) faits de carreaux qui suivent la caméra ; carreaux nus ou hors champ sautés, brins simplifiés avec la distance. */
import { BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type DataArrayTexture, type DataTexture } from 'three/webgpu'
import { hasard, lecteur, lisse, t, type Noeud } from './outils'
import { U, type Qualite } from './etat'
import { macro, macroN } from './sol'

const { Fn, attribute, float, vec2, vec3, texture, positionGeometry, positionLocal, positionPrevious, positionWorld, cameraPosition, cameraViewMatrix, int, varying, mix, smoothstep, max, abs, sin, cos, dot, faceDirection, modelWorldMatrix } = t

export function herbe(bruit: DataTexture, sol: DataArrayTexture, q: Qualite): { groupe: Group; jeter: { dispose(): void }[]; maj(camera: Vector3): void } {
  const groupe = new Group(), jeter: { dispose(): void }[] = [], suivis: ((c: Vector3) => void)[] = [], L = lecteur(bruit); groupe.name = 'herbe'
  /** densité d'herbe en un point, même formule que dans les shaders */
  const densite = (x: number, z: number): number => {
    const ax = Math.abs(x), az = Math.abs(z), n1 = L(x / 31, z / 31, 0), n2r = L(x / 6.7, z / 6.7, 0), j1 = n1 - 0.5, j2 = L(x / 6.7, z / 6.7, 1) - 0.5, j3 = L(x / 1.9, z / 1.9, 2) - 0.5
    if (ax > 9.1 && ax < 15.7 && az < 34.3) return 0
    const piste = (1 - lisse(3.7, 5.9, ax - lisse(47, 58, az) * 5 + j1 * 2.2 + j2 * 1.8 + j3 * 0.7)) * (1 - lisse(60, 74, az + j1 * 14)), pres = (1 - lisse(9, 30, ax + j1 * 14)) * (1 - lisse(64, 96, az + j1 * 30))
    const nu = lisse(0.40, 0.62, n2r * 0.6 + L(x / 1.9, z / 1.9, 1) * 0.25 + pres * 0.42 - 0.08) * pres, pied = Math.min(1, lisse(0.42, 0.08, Math.abs(ax - 7.05)) * lisse(57, 56, az) + lisse(0.4, 0.05, Math.abs(ax - 9)) * lisse(36, 35, az) * 0.7)
    return Math.min(1, (1 - piste) * (1 - nu * 0.86) + pied * 0.9)
  }
  const tapis = (cote: number, T: number, pas: number, brins: number, niveaux: { d: number; segs: number; part: number; ep: number }[], larg: number, hmul: number, graine: number, trou: number) => {
    const S = cote / T, n = Math.floor(S / pas), base = niveaux.map(({ segs, part, ep }) => {
      const r = hasard(graine), p: number[] = [], b: number[] = [], idx: number[] = [], nb = Math.ceil(brins * part)
      // une touffe : brins répartis autour du centre, chacun avec son cap, sa longueur et sa courbure
      for (let k = 0; k < nb; k++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * pas * 0.75, cap = r() * 6.283, l = 0.5 + r() * 0.75, c = 0.25 + r() * 0.7, o0 = p.length / 3
        for (let s = 0; s <= segs; s++) {
          const f = s / segs, w = (1 - f ** 1.6) * 0.5 * ep
          for (const e of s === segs ? [0] : [-1, 1]) { p.push(Math.cos(a) * d, f, Math.sin(a) * d); b.push(cap, l, c, e * w) }
        }
        for (let s = 0; s < segs; s++) { const q0 = o0 + s * 2; if (s === segs - 1) idx.push(q0, q0 + 1, q0 + 2); else idx.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2) }
      }
      return { p: new BufferAttribute(new Float32Array(p), 3), b: new BufferAttribute(new Float32Array(b), 4), i: idx }
    })
    const m = new MeshStandardNodeMaterial({ side: DoubleSide }), tf = attribute('touffe', 'vec4'), br = attribute('brin', 'vec4'), B = texture(bruit), coin = modelWorldMatrix.mul(t.vec4(0, 0, 0, 1)).xyz
    const o = tf.xy.add(coin.xz)
    const ax = abs(o.x), az = abs(o.y), n1 = B.sample(o.div(31)).level(0), n2 = B.sample(o.div(6.7)).level(0), n3 = B.sample(o.div(1.9)).level(0)
    const j1 = n1.r.sub(0.5), j2 = n2.g.sub(0.5), j3 = n3.b.sub(0.5)
    // mêmes limites que la matière du sol
    const bout = smoothstep(47, 58, az)
    const piste = smoothstep(3.7, 5.9, ax.sub(bout.mul(5)).add(j1.mul(2.2)).add(j2.mul(1.8)).add(j3.mul(0.7))).oneMinus().mul(smoothstep(60, 74, az.add(j1.mul(14))).oneMinus())
    const pres = smoothstep(9, 30, ax.add(j1.mul(14))).oneMinus().mul(smoothstep(64, 96, az.add(j1.mul(30))).oneMinus())
    const nu = smoothstep(0.40, 0.62, n2.r.mul(0.6).add(n3.g.mul(0.25)).add(pres.mul(0.42)).sub(0.08)).mul(pres)
    // pied des palissades, des gradins et des mâts : l'herbe y échappe aux sabots et aux souliers
    const pied = smoothstep(0.42, 0.08, abs(ax.sub(7.05))).mul(smoothstep(57, 56, az)).add(smoothstep(0.4, 0.05, abs(ax.sub(9.0))).mul(smoothstep(36, 35, az)).mul(0.7)).clamp(0, 1)
    const gradins = smoothstep(9.05, 9.2, ax).mul(smoothstep(15.75, 15.6, ax)).mul(smoothstep(34.4, 34.2, az)).oneMinus()
    const dens = piste.oneMinus().mul(nu.mul(0.86).oneMinus()).add(pied.mul(0.9)).clamp(0, 1).mul(gradins)
    const d = o.sub(U.camera.xz).length()
    const vu = smoothstep(cote * 0.5, cote * 0.36, d).mul(trou > 0 ? smoothstep(trou * 0.72, trou, d) : 1)
    const garde = smoothstep(tf.z.mul(0.94), tf.z.mul(0.94).add(0.12), dens).mul(vu)
    const haut = mix(0.055, 0.21, smoothstep(0.75, 0.1, pres).mul(0.8).add(n2.b.mul(0.35))).add(pied.mul(n3.r.mul(0.22).add(0.05))).mul(hmul).mul(garde).mul(U.sol.z.mul(0.35).oneMinus())
    const f = positionGeometry.y
    const point = (tps: Noeud): Noeud => {
      const cap = br.x.add(tf.w), L = haut.mul(br.y), dir = vec2(cos(cap), sin(cap)), cot = vec2(dir.y.negate(), dir.x)
      const raf = B.sample(o.div(19).sub(U.vent.mul(tps).mul(U.force).mul(0.055))).level(0).r
      const v = raf.mul(1.5).sub(0.35).mul(U.force).add(sin(tps.mul(5.3).add(tf.w.mul(3)).add(br.x)).mul(0.10).mul(U.force)).mul(L).mul(0.75)
      const c = br.z.mul(L).mul(0.8), pl = f.mul(f), xz = o.add(positionGeometry.xz).add(dir.mul(c.mul(pl))).add(U.vent.normalize().mul(v.mul(pl))).add(cot.mul(br.w.mul(larg)).mul(smoothstep(0, 0.3, garde)))
      return vec3(xz.x, macroN(o).sub(0.012).add(f.mul(L).mul(float(1).sub(pl.mul(br.z.mul(br.z)).mul(0.35)))), xz.y)
    }
    m.positionNode = Fn(() => { void positionLocal; positionPrevious.assign(point(U.tempsPrec).sub(coin)); return point(U.temps).sub(coin) })()
    const hv = varying(f), al = varying(tf.z), n2v = varying(vec2(n2.b, n1.r)), cp = varying(br.x.add(tf.w))
    // la couleur vient de la matière du sol sous la touffe : tige et tapis se confondent ; pointes plus claires, brins secs couleur paille
    const fond = varying(texture(sol).sample(o.div(2.3)).depth(int(3)).level(5).rgb.mul(mix(vec3(0.80, 0.80, 0.82), vec3(1.18, 1.10, 1.0), n1.g)).mul(n2.b.mul(0.35).add(0.82)))
    const sec = smoothstep(0.60, 0.95, al.mul(0.6).add(n2v.x.mul(0.55)))
    let c = fond.mul(mix(vec3(0.45, 0.50, 0.40), vec3(1.05, 1.22, 0.80), hv)); c = mix(c, mix(vec3(0.085, 0.066, 0.030), vec3(0.30, 0.235, 0.120), hv), sec.mul(0.75)); c = c.mul(n2v.y.mul(0.4).add(0.8))
    c = mix(c, vec3(0.55, 0.58, 0.62), U.sol.z.mul(smoothstep(0.35, 0.9, hv.add(al.mul(0.3)))).mul(0.8)); c = c.mul(mix(1, 0.7, U.sol.w))
    m.colorNode = c; m.roughnessNode = mix(float(0.62), float(0.38), U.sol.w); m.aoNode = hv.mul(0.75).add(0.25)
    const nb = vec3(cos(cp), 0.35, sin(cp)).mul(faceDirection), nm = mix(nb, vec3(0, 1, 0), 0.62).normalize()
    m.normalNode = cameraViewMatrix.transformDirection(nm)
    const v = positionWorld.sub(cameraPosition).normalize(), vers = max(dot(v, U.soleil), 0)
    m.emissiveNode = c.mul(vec3(1.15, 1.1, 0.5)).mul(U.couleurSoleil).mul(vers.pow(4).mul(0.32).add(0.03)).mul(hv).mul(1 / Math.PI)
    jeter.push(m)
    const garnis = new Map<string, boolean>(), garni = (i: number, j: number): boolean => { const k = `${i},${j}`; let v = garnis.get(k); if (v === undefined) { v = false; for (let a = 0; a <= 8 && !v; a++) for (let c = 0; c <= 8 && !v; c++) v = densite((i + a / 8) * S, (j + c / 8) * S) > 0.015; garnis.set(k, v) } return v }
    const carreaux = Array.from({ length: T * T }, (_, k) => {
      const r = hasard(graine * 977 + k), d = new Float32Array(n * n * 4); for (let j = 0, q0 = 0; j < n; j++) for (let i = 0; i < n; i++) { d[q0++] = (i + r()) * pas; d[q0++] = (j + r()) * pas; d[q0++] = r(); d[q0++] = r() * 6.283 }
      const at = new InstancedBufferAttribute(d, 4), geos = base.map((x) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', x.p); g.setAttribute('brin', x.b); g.setIndex(x.i); g.setAttribute('touffe', at); g.instanceCount = n * n; g.boundingSphere = new Sphere(new Vector3(S / 2, 0.2, S / 2), S * 0.75 + 0.4); jeter.push(g); return g })
      const me = new Mesh(geos[0], m); me.receiveShadow = true; me.castShadow = false; me.name = 'herbe'; me.matrixAutoUpdate = false; groupe.add(me); return { me, geos, i: k % T, j: Math.floor(k / T) }
    })
    suivis.push((c) => {
      for (const x of carreaux) {
        // le carreau (i, j) se répète tous les T : on prend l'exemplaire le plus proche de la caméra
        const i = x.i + Math.round((c.x / S - x.i - 0.5) / T) * T, j = x.j + Math.round((c.z / S - x.j - 0.5) / T) * T, X = i * S, Z = j * S, dx = Math.max(0, Math.abs(c.x - X - S / 2) - S / 2), dz = Math.max(0, Math.abs(c.z - Z - S / 2) - S / 2), dist = Math.hypot(dx, dz), loin = Math.hypot(Math.abs(c.x - X - S / 2) + S / 2, Math.abs(c.z - Z - S / 2) + S / 2)
        x.me.visible = dist < cote * 0.5 && loin > trou * 0.72 && garni(i, j); if (!x.me.visible) continue
        let k = 0; while (k < niveaux.length - 1 && dist > niveaux[k].d) k++
        x.me.geometry = x.geos[k]; if (x.me.position.x !== X || x.me.position.z !== Z) { x.me.position.set(X, macro(X + S / 2, Z + S / 2), Z); x.me.updateMatrix(); x.me.updateMatrixWorld(true) }
      }
    })
  }
  if (q === 'fluide') tapis(26, 6, 0.17, 5, [{ d: 6, segs: 2, part: 1, ep: 1 }, { d: 99, segs: 1, part: 0.6, ep: 1.5 }], 0.012, 1.05, 31, 0)
  else {
    tapis(21, 7, q === 'ultra' ? 0.075 : q === 'cinema' ? 0.10 : 0.12, 8, [{ d: 4.5, segs: 3, part: 1, ep: 1 }, { d: 99, segs: 2, part: 1, ep: 1.1 }], 0.0070, 1, 31, 0)
    tapis(72, 8, q === 'ultra' ? 0.20 : q === 'cinema' ? 0.30 : 0.36, 10, [{ d: 13, segs: 2, part: 1, ep: 1 }, { d: 99, segs: 1, part: 0.7, ep: 1.5 }], 0.022, 1.25, 37, 8)
  }
  return { groupe, jeter, maj: (c) => suivis.forEach((f) => f(c)) }
}
