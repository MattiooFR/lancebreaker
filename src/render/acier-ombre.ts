// Silhouette d'un cavalier pour les ombres : armure, casque, écu et ferrures de lance allégés et réunis en une seule pièce. Les pièces fines ne sont plus redessinées dans chaque cadre d'ombre (28 dessins par image pour deux cavaliers avant, mesuré le 26/12).
import { Bone, BufferAttribute, BufferGeometry, DoubleSide, FileLoader, Matrix4, Mesh, MeshBasicNodeMaterial, Skeleton, SkinnedMesh, Vector3 } from 'three/webgpu'
import { add, rot, type Q, type V3 } from '../sim/math'
import { ombreFine, ombreGrosse } from './arene/soleil'
import { pose, type Squelette } from './modeles'
const listes = new Map<string, Promise<Uint32Array>>()
/** triangles de la silhouette d'un modèle (assets-src/outils/silhouettes.mjs) */
export const silhouette = (nom: string) => { let p = listes.get(nom); if (!p) { p = new FileLoader().setResponseType('arraybuffer').loadAsync(`modeles/${nom}-ombre.bin`).then(b => new Uint32Array(b as unknown as ArrayBuffer)); listes.set(nom, p) } return p }
const nul = new Vector3(0, 0, 0)
export class Silhouette {
  readonly maille: SkinnedMesh; private ecu = os('ecu'); private lance = os('lance'); private pointe = os('pointe')
  /** `sk` : squelette posé chaque image ; `ordre` : ses os ; `a` : armure et ses os ; `c` : casque ; `e`, `f` : écu et ferrures, dans leur repère ; `bout` : au-delà, la ferrure appartient à la pointe, qui disparaît quand la lance casse */
  constructor(sk: Squelette, ordre: string[], a: [BufferGeometry, Uint32Array], c: [BufferGeometry, Uint32Array], e: BufferGeometry, f: BufferGeometry | null, bout: number) {
    const P: number[] = [], S: number[] = [], W: number[] = [], I: number[] = [], n = ordre.length, vers = (a[0].userData.os as string[]).map(o => ordre.indexOf(o)), tete = ordre.indexOf('tete')
    const prend = (g: BufferGeometry, ix: ArrayLike<number>, peau: (i: number, z: number) => [number[], number[]]) => { const p = g.attributes.position, m = new Map<number, number>(); for (let k = 0; k < ix.length; k++) { const i = ix[k]; let j = m.get(i); if (j === undefined) { j = P.length / 3; m.set(i, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); const [s, w] = peau(i, p.getZ(i)); S.push(...s); W.push(...w) } I.push(j) } }
    const si = a[0].attributes.skinIndex, sw = a[0].attributes.skinWeight, fixe = (b: number): [number[], number[]] => [[b, 0, 0, 0], [1, 0, 0, 0]], tout = (g: BufferGeometry): ArrayLike<number> => g.index?.array ?? Array.from({ length: g.attributes.position.count }, (_, i) => i)
    prend(a[0], a[1], i => [[si.getX(i), si.getY(i), si.getZ(i), si.getW(i)].map(b => Math.max(0, vers[b])), [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)]]); prend(c[0], c[1], () => fixe(tete)); prend(e, tout(e), () => fixe(n)); if (f) prend(f, tout(f), (_, z) => fixe(-z > bout ? n + 2 : n + 1))
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(S), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(W), 4)); g.setIndex(new BufferAttribute(new Uint32Array(I), 1))
    const m = new MeshBasicNodeMaterial({ side: DoubleSide }), z = () => new Matrix4(); this.maille = new SkinnedMesh(g, m); this.maille.bind(new Skeleton([...sk.os, this.ecu, this.lance, this.pointe], [...sk.sk.boneInverses.map(b => b.clone()), z(), z(), z()]), new Matrix4())
    this.maille.frustumCulled = false; this.maille.matrixAutoUpdate = false; this.maille.castShadow = true; this.maille.layers.mask = ombreFine(new Mesh()).layers.mask | ombreGrosse(g, m).layers.mask // vue des deux cadres d'ombre, jamais de l'œil
  }
  /** `f` : flexion de la hampe en bout, x et y ; l'ombre de la pointe la suit */
  maj(e: [V3, Q], l: [V3, Q], entiere: boolean, f: { x: number; y: number }) { pose(this.ecu.matrixWorld, ...e); pose(this.lance.matrixWorld, ...l); pose(this.pointe.matrixWorld, add(l[0], rot(l[1], [f.x, f.y, 0])), l[1], entiere ? undefined : nul) }
}
const os = (n: string) => { const b = new Bone(); b.name = n; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b }
