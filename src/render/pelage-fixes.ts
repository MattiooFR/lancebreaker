// Poils longs qui suivent la peau sans simulation : fanons des paturons, toupet frisé des bovins.
import { BufferAttribute, BufferGeometry, type SkinnedMesh, type Texture } from 'three/webgpu'
import { prends } from '../fichiers'
import { octets } from '../formes'
import { tirage } from '../sim/math'
import type { Look } from './apparence'
import { T } from './matieres'
import type { Monture } from './monture'
import { matiereCrin, planche } from './pelage-crin'
export interface OeilData { c: number[]; r: number; n: number[] }
/** relevé fait sur le modèle : yeux, ordre des os, racines des crins (position 3, normale 3, sens 3, os 4, poids 4) */
export interface Racines { yeux: OeilData[]; os: string[]; criniere: number[][]; toupet: number[][]; queue: number[][]; fanons: number[][]; fentes?: number[][]; planche: Texture; /** triangles allégés pour les couches de duvet */ duvet: Uint32Array }
const lus = new Map<string, Promise<Racines>>()
export const racines = (nom: string) => { let p = lus.get(nom); if (!p) { p = Promise.all([prends('pelage/' + nom + '.json').then(r => r.json()), planche(), octets('pelage/' + nom + '-coques.bin')]).then(([d, t, b]) => ({ criniere: [], toupet: [], queue: [], fanons: [], ...d, planche: t, duvet: new Uint32Array(b) })); lus.set(nom, p) } return p }
export function fixes(mo: Monture, l: Look, R: Racines): SkinnedMesh | null {
  const ch = mo.espece === 'cheval' || mo.espece === 'poney', L = ch ? R.fanons : R.toupet; if (!L.length) return null
  const r = tirage(23), NS = 6, nb = ch ? 44 : 90, P: number[] = [], N: number[] = [], G: number[] = [], C: number[] = [], J: number[] = [], W: number[] = [], ix: number[] = [], ec = ch ? .040 : .075
  const pres = L.map(q => L.filter(o => o !== q && Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < ec && o[3] * q[3] + o[4] * q[4] + o[5] * q[5] > .5))
  L.forEach((q0, iq) => { for (let c = 0; c < nb; c++) {
    const vo = pres[iq], o = vo.length ? vo[Math.floor(r() * vo.length)] : q0, me = r(), cb = me * (1 - me) * .5 * [0, 1, 2].reduce((a, k) => a + (q0[k] - o[k]) * (q0[k + 3] - o[k + 3]), 0), q = q0.map((v, k) => k < 9 ? v + (o[k] - v) * me + (k < 3 ? (q0[k + 3] + o[k + 3]) * .5 * cb : 0) : v), sw = q0[13] + q0[14] + q0[15] + q0[16] // somme à 1 : à vingt mètres du centre du terrain, un millième d'écart décale la mèche de deux centimètres
    if (ch && q[5] < -.05 + .45 * r()) continue // fanons : surtout à l'arrière du boulet
    const lon = ch ? (.042 + .062 * r() * r() + .014 * r()) * (mo.espece === 'poney' ? .9 : 1.15) * Math.min(1, .55 + q[5] * .6) : .026 + .034 * r(), w = ch ? .0016 + .0022 * r() : .0012 + .0016 * r(), b = 5 + Math.floor(r() * 3), al = r(), d = [q[6], q[7], q[8]], n = [q[3], q[4], q[5]], e = (r() - .5) * (ch ? .5 : 1.4), j = [(r() - .5) * .008, (r() - .5) * .008]
    const s = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], dir = d.map((v, k) => v + s[k] * e + n[k] * (ch ? .14 + .26 * r() : .15 + .35 * r())), nd = Math.hypot(...dir), u = dir.map(v => v / nd), p = [0, 1, 2].map(k => q[k] + s[k] * j[0] + d[k] * j[1] - n[k] * .0025), base = P.length / 3, fr = ch ? 0 : 4 + 5 * r(), ph = r() * 6.28, tw = (r() - .5) * 1.2; let v = [...u]
    const cs = [0, 1, 2].map(k => s[k] * Math.cos(tw) + n[k] * Math.sin(tw))
    for (let i = 0; i < NS; i++) { const t = i / (NS - 1); if (i) { v = [v[0], v[1] - (ch ? .20 : .22), v[2]]; if (!ch) { v[0] += Math.sin(t * fr + ph) * .42; v[2] += Math.cos(t * fr + ph) * .42 } const m = Math.hypot(...v); v = v.map(a => a / m); for (let k = 0; k < 3; k++) p[k] += v[k] * lon / (NS - 1) }
      for (let c = -1; c <= 1; c += 2) { const wt = w * (1 - .55 * t); P.push(p[0] + cs[0] * wt * c, p[1] + cs[1] * wt * c, p[2] + cs[2] * wt * c); N.push(n[0] + s[0] * c * .5, n[1] + s[1] * c * .5, n[2] + s[2] * c * .5); G.push(v[0], v[1], v[2], 1); C.push(b, c * .5 + .5, t, al); J.push(q[9], q[10], q[11], q[12]); W.push(q[13] / sw, q[14] / sw, q[15] / sw, q[16] / sw) } if (i) { const a = base + i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1) } }
  } })
  const g = new BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); f('position', P, 3); f('normal', N, 3); f('tangent', G, 4); f('c1', C, 4); f('skinWeight', W, 4); g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(J), 4)); g.setIndex(ix)
  const c = T.attribute('c1', 'vec4').toVarying('vFx'), m = matiereCrin(R.planche, ch ? (l.motif === 'balzanes' ? l.tache : l.motif === 'uni' || l.motif === 'pommele' ? l.bas : l.robe) : l.crins, { bande: T.round(c.x), u: c.y.mul(.16).add(c.w.mul(.68).add(.08)), v: c.z, alea: c.w, couche: T.float(1), racine: ch ? .10 : .12, clair: 1.12, sens: T.tangentView, cote: T.cross(T.normalViewGeometry, T.tangentView), nor: T.normalViewGeometry /* même côté pour les deux faces */ }); const s = mo.sk.maille(g, m); s.castShadow = false; return s
}
