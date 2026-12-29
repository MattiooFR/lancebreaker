// Étoffe simulée sur la carte graphique : points reliés (ressorts explicites, petits pas), posés sur un corps, poussés par l'air et les pattes,
// puis surface lissée beaucoup plus fine que les points (spline), avec normales, tangentes, creux des plis et position précédente.
import { BufferAttribute, BufferGeometry, Matrix4, StorageBufferAttribute, type WebGPURenderer } from 'three/webgpu'
import { type Q, type V3 } from '../sim/math'

/** Une pièce = une grille de R rangées × C colonnes ; boucle = colonnes refermées (tube). */
export interface Piece { R: number; C: number; boucle: boolean }
/** Tout est en mètres, dans la pose de repos du corps. Tableaux par point : */
export interface Patron {
  pieces: Piece[]
  /** x, y, z, liberté (0 = cousu au corps, 1 = libre) */ rep: Float32Array
  /** normale vers l'extérieur, et de combien le point peut rentrer vers le corps */ nor: Float32Array
  os: Uint32Array; po: Float32Array
  /** décalage de naissance des plis, prise au vent, frottement, tenue des plis (0 = pièce que les pattes ne touchent pas) */ nais: Float32Array
  /** 12 voisins (indice, longueur) : 4 droits, 4 en biais, 4 à deux mailles ; -1 = aucun */ liens: Float32Array
  /** affichage : rangée, colonne, pièce, rien */ aff: Float32Array
  index: Uint32Array
  /** attributs fixes de l'affichage, par nom : [taille, valeurs] */ attr: Record<string, [number, Float32Array]>
}

let rendu: any = null
/** À appeler une fois, juste après `await r.init()` : donne la carte graphique aux étoffes (sinon elles la prennent à la première image). */
export function brancheEtoffes(r: WebGPURenderer) { rendu ??= r }

const NO = 48, NCAP = 28, NPIE = 6, H0 = 1 / 960
const U_FLOTS = 4 + 4 + 4 + 4 + 4 + 4 + NPIE * 4 + NCAP * 16 + NO * 16
const COMMUN = /* wgsl */`
struct Part { x: vec4f, v: vec4f }
struct Cible { s0: vec4f, s1: vec4f, n: vec4f }
struct Info { r: vec4f, n: vec4f, o: vec4u, w: vec4f, d: vec4f }
struct Cap { a0: vec4f, b0: vec4f, a1: vec4f, b1: vec4f }
struct Uni { pas: vec4f, nb: vec4u, vent: vec4f, corps: vec4f, reg: vec4f, reg2: vec4f, pie: array<vec4u, ${NPIE}>, cap: array<Cap, ${NCAP}>, os: array<mat4x4f, ${NO}> }
@group(0) @binding(0) var<uniform> G: Uni;
`
const PEAU = COMMUN + /* wgsl */`
@group(0) @binding(1) var<storage, read> I: array<Info>;
@group(0) @binding(2) var<storage, read_write> C: array<Cible>;
@group(0) @binding(3) var<storage, read_write> E: array<Part>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= G.nb.x) { return; } let f = I[i]; let p = vec4f(f.r.xyz, 1.); let q = vec4f(f.n.xyz, 0.);
  var x = vec3f(0.); var n = vec3f(0.); for (var k = 0u; k < 4u; k++) { let w = f.w[k]; if (w > 0.) { let m = G.os[f.o[k]]; x += w * (m * p).xyz; n += w * (m * q).xyz; } }
  n = normalize(n); let neuf = G.nb.z == 1u; let av = select(C[i].s1.xyz, x, neuf); C[i] = Cible(vec4f(av, 0.), vec4f(x, 0.), vec4f(n, 0.));
  if (neuf) { E[i] = Part(vec4f(x + n * f.d.x, 0.), vec4f(0.)); } else { E[i].x.w = 0.; E[i].v += vec4f(G.reg2.xyz, 0.); }
}`
const PAS = COMMUN + /* wgsl */`
@group(0) @binding(1) var<storage, read> I: array<Info>;
@group(0) @binding(2) var<storage, read> C: array<Cible>;
@group(0) @binding(3) var<storage, read> E: array<Part>;
@group(0) @binding(4) var<storage, read_write> F: array<Part>;
@group(0) @binding(5) var<storage, read> L: array<vec2f>;
fn tourb(p: vec3f, t: f32) -> vec3f { // remous de l'air, fixes dans le monde : le galop les traverse
  let a = sin(p.zxy * vec3f(4.1, 5.3, 4.7) + vec3f(t * 1.7, t * 1.3, -t * 1.1)); let b = sin(p.yzx * vec3f(9.7, 8.9, 10.3) + a * 1.3 + vec3f(1., 2., 3.) - t * 2.3);
  return a * .6 + b * .4; }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= G.nb.x) { return; } let p = E[i]; let c = C[i]; let f = I[i]; let h = G.pas.x; let av = min(p.x.w + G.pas.y, 1.);
  let s = mix(c.s0.xyz, c.s1.xyz, av); let n = c.n.xyz; let vs = (c.s1.xyz - c.s0.xyz) * G.pas.z; let lib = f.r.w;
  if (lib <= 0.) { F[i] = Part(vec4f(s, av), vec4f(vs, 0.)); return; }
  let x = p.x.xyz; var v = p.v.xyz; var a = vec3f(0., -9.81, 0.); var q: array<vec3f, 4>; var moy = vec3f(0.); var nv = 0.;
  for (var k = 0u; k < 4u; k++) { q[k] = x; }
  for (var k = 0u; k < 12u; k++) { let l = L[i * 12u + k]; if (l.x < 0.) { continue; } let o = E[u32(l.x)]; let d = o.x.xyz - x; let lo = max(length(d), 1e-5); let u = d / lo; let e = lo - l.y * G.pas.w;
    if (k < 4u) { q[k] = o.x.xyz; a += u * e * G.reg.x * select(.35, 1., e > 0.) + u * dot(o.v.xyz - v, u) * 26.; moy += o.v.xyz; nv += 1.; }
    else if (k < 8u) { a += u * e * G.reg.x * .022; }
    else if (e < 0.) { a += u * e * G.reg.y * f.d.w; } }
  a += (moy - v * nv) * 5.;
  let nc = cross(q[1] - q[0], q[3] - q[2]); let ln = length(nc); let t = G.vent.w;
  let air = G.vent.xyz * (1. + .55 * sin(t * 1.9 + x.z * .7 + x.x)); let rel0 = air - vs; let vit = length(rel0); let rel = air + tourb(x, t) * (vit * .20 + .25) - v;
  if (ln > 1e-9) { let m = nc / ln; let vn = dot(rel, m); a += m * clamp(vn * abs(vn), -120., 120.) * G.reg.w * f.d.y; }
  a += rel * .35 * f.d.y; a += n * vit * vit * G.reg2.w * f.d.y * (.6 + .6 * sin(dot(x, vec3f(3.1, 2.3, 4.7)) + t * 1.7)) * smoothstep(-.5, -.05, dot(n, rel0) / max(vit, .1));
  v += a * h; v = vs + (v - vs) * exp(-h * G.reg.z); let dv = v - vs; let ldv = length(dv); if (ldv > 15.) { v = vs + dv * 15. / ldv; }
  var y = x + v * h; var touche = 0.;
  if (lib < 1.) { let k = (1. - lib) * (1. - lib) * .12; y = mix(y, s, k); v = mix(v, vs, k); }
  // obstacles : pattes (poussent dehors), jambes du cavalier (plaquent) ; seule la vitesse de l'obstacle passe au tissu, jamais la correction de position
  let nob = select(G.nb.y, 0u, f.d.w <= 0.); for (var k = 0u; k < nob; k++) { let o = G.cap[k]; let A = mix(o.a0.xyz, o.a1.xyz, av); let B = mix(o.b0.xyz, o.b1.xyz, av); let r = o.a0.w; let sens = o.b0.w; if (sens > 0. && lib < .1) { continue; } let ab = B - A; // étoffe calée sur la peau : elle suit déjà l'épaule, la patte n'a pas à la repousser
    let w = clamp(dot(y - A, ab) / max(dot(ab, ab), 1e-6), 0., 1.); let e = y - A - ab * w; let dir = n * sens; let la = dot(e, dir); let tr2 = dot(e, e) - la * la;
    if (tr2 < r * r && la < r && la > -r * 3.4) { let m = sqrt(r * r - tr2) - la; if (m > 0.) { y += dir * min(m, .004 + m * .2); let vo = mix(o.a1.xyz - o.a0.xyz, o.b1.xyz - o.b0.xyz, w) * G.pas.z; let el = vo - vs; let le = length(el); let ve = vs + el * min(1., 4. / max(le, 1e-4)); let rr = dot(v - ve, dir); if (rr < 0.) { v -= dir * rr; } touche = 1.; } } }
  // le corps
  let d = dot(y - s, n); let lim = -f.n.w; if (d < lim) { y += n * min(lim - d, .002 + (lim - d) * .2); let rr = dot(v - vs, n); if (rr < 0.) { v -= n * rr; } touche = 1.; }
  if (y.y < .025) { y.y = .025; v.y = max(v.y, 0.); touche = 1.; }
  if (touche > 0.) { let r = v - vs; let rn = dot(r, n) * n; v = vs + rn + (r - rn) * exp(-h * f.d.z); }
  F[i] = Part(vec4f(y, av), vec4f(v, 0.));
}`
const FIN = COMMUN + /* wgsl */`
@group(0) @binding(1) var<storage, read> E: array<Part>;
@group(0) @binding(2) var<storage, read> D: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> P: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> V: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> N: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> T: array<vec4f>;
fn pt(g: vec4u, r: i32, c0: i32) -> vec3f { var c = c0; let C = i32(g.z); if (g.w == 1u) { c = (c % C + C) % C; } return E[g.x + u32(r * C + c)].x.xyz; }
fn q(g: vec4u, r: i32, c: i32) -> vec3f { // au-delà du bord : point prolongé
  let R = i32(g.y); let C = i32(g.z); let r0 = clamp(r, 0, R - 1); var c0 = clamp(c, 0, C - 1); if (g.w == 1u) { c0 = c; }
  if (r0 == r && c0 == c) { return pt(g, r, c); } return 2. * pt(g, r0, c0) - pt(g, clamp(2 * r0 - r, 0, R - 1), 2 * c0 - c); }
fn B0(t: f32) -> vec4f { let u = 1. - t; return vec4f(u * u * u, 3. * t * t * t - 6. * t * t + 4., -3. * t * t * t + 3. * t * t + 3. * t + 1., t * t * t) / 6.; }
fn B1(t: f32) -> vec4f { let u = 1. - t; return vec4f(-u * u, 3. * t * t - 4. * t, -3. * t * t + 2. * t + 1., t * t) * .5; }
fn B2(t: f32) -> vec4f { return vec4f(1. - t, 3. * t - 2., 1. - 3. * t, t); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= G.nb.w) { return; } let d = D[i]; let g = G.pie[u32(d.z)];
  var r = i32(floor(d.x)); var c = i32(floor(d.y)); r = min(r, i32(g.y) - 2); if (g.w == 0u) { c = min(c, i32(g.z) - 2); } let a = d.x - f32(r); let b = d.y - f32(c);
  let a0 = B0(a); let a1 = B1(a); let a2 = B2(a); let b0 = B0(b); let b1 = B1(b); let b2 = B2(b);
  var p = vec3f(0.); var pr = vec3f(0.); var pc = vec3f(0.); var rr = vec3f(0.); var cc = vec3f(0.);
  for (var j = 0; j < 4; j++) { var l = vec3f(0.); var l1 = vec3f(0.); var l2 = vec3f(0.); for (var k = 0; k < 4; k++) { let w = q(g, r + j - 1, c + k - 1); l += w * b0[k]; l1 += w * b1[k]; l2 += w * b2[k]; }
    p += l * a0[j]; pr += l * a1[j]; rr += l * a2[j]; pc += l1 * a0[j]; cc += l2 * a0[j]; }
  let n = normalize(cross(pc, pr) + vec3f(0., 1e-9, 0.)); let lc = length(pc); let lr = length(pr);
  let creux = dot(cc, n) / max(lc * lc, 1e-7) + dot(rr, n) / max(lr * lr, 1e-7); let y = p + n * d.w;
  let av = P[i].xyz; P[i] = vec4f(y, 1.); V[i] = vec4f(select(av, y, G.nb.z == 1u), 1.); N[i] = vec4f(n, creux); T[i] = vec4f(pc / max(lc, 1e-6), lc);
}`
interface Tuyaux { peau: GPUComputePipeline; pas: GPUComputePipeline; fin: GPUComputePipeline }
let tuyaux: Tuyaux | null = null
function prepare(d: GPUDevice): Tuyaux { const f = (c: string, l: string) => d.createComputePipeline({ label: l, layout: 'auto', compute: { module: d.createShaderModule({ code: c, label: l }), entryPoint: 'main' } }); return tuyaux ??= { peau: f(PEAU, 'etoffe-peau'), pas: f(PAS, 'etoffe-pas'), fin: f(FIN, 'etoffe-fin') } }

export interface Reglage { raideur: number; pli: number; amorti: number; air: number; gonfle: number; vent: V3; /** taille du corps par rapport au patron */ echelle: number }
export class Etoffe {
  readonly geometrie = new BufferGeometry(); readonly n: number; readonly nd: number; readonly reglage: Reglage = { raideur: .24, pli: .0007, amorti: 1.6, air: .34, gonfle: .045, vent: [0, 0, 0], echelle: 1 }
  private u = new Float32Array(U_FLOTS); private uu = new Uint32Array(this.u.buffer); private aP: StorageBufferAttribute; private aV: StorageBufferAttribute; private aN: StorageBufferAttribute; private aT: StorageBufferAttribute
  private g: { d: GPUDevice; U: GPUBuffer; peau: GPUBindGroup; A: GPUBindGroup; B: GPUBindGroup; fin: GPUBindGroup } | null = null; private neuf = true; private temps = 0; private caps = new Float32Array(NCAP * 8); private capsAv = new Float32Array(NCAP * 8); private nc = 0; private prec: V3 = [0, 0, 0]; private vu = false; private tour: Q = [1, 0, 0, 0]; private tampons: GPUBuffer[] = []; private vCorps: V3 = [0, 0, 0]; mort = false
  constructor(readonly p: Patron) {
    this.n = p.rep.length / 4; this.nd = p.aff.length / 4; const s = () => new StorageBufferAttribute(new Float32Array(this.nd * 4), 4); this.aP = s(); this.aV = s(); this.aN = s(); this.aT = s()
    // tout au même endroit loin sous la piste tant que rien n'est calculé
    for (let i = 0; i < this.nd; i++) (this.aP.array as Float32Array)[i * 4 + 1] = (this.aV.array as Float32Array)[i * 4 + 1] = -50
    const G = this.geometrie; G.setAttribute('position', this.aP); G.setAttribute('normal', this.aN); G.setAttribute('avant', this.aV); G.setAttribute('tan', this.aT); for (const [k, [t, v]] of Object.entries(p.attr)) G.setAttribute(k, new BufferAttribute(v, t)); G.setIndex(new BufferAttribute(p.index, 1))
  }
  private branche() {
    if (this.g || !rendu) return this.g; const B = rendu.backend, d: GPUDevice | undefined = B?.device; if (!d) return null; const p = this.p, n = this.n, t = prepare(d), S = GPUBufferUsage.STORAGE, W = GPUBufferUsage.COPY_DST
    const tampon = (o: number, us: number, data?: ArrayBufferView) => { const b = d.createBuffer({ size: o, usage: us }); if (data) d.queue.writeBuffer(b, 0, data.buffer as ArrayBuffer, data.byteOffset, data.byteLength); this.tampons.push(b); return b }
    const inf = new Float32Array(n * 20), infU = new Uint32Array(inf.buffer); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const o = i * 20 + k; inf[o] = p.rep[i * 4 + k]; inf[o + 4] = p.nor[i * 4 + k]; infU[o + 8] = p.os[i * 4 + k]; inf[o + 12] = p.po[i * 4 + k]; inf[o + 16] = p.nais[i * 4 + k] }
    const U = tampon(U_FLOTS * 4, GPUBufferUsage.UNIFORM | W), I = tampon(inf.byteLength, S | W, inf), C = tampon(n * 48, S), E = tampon(n * 32, S | GPUBufferUsage.COPY_SRC), F = tampon(n * 32, S), L = tampon(p.liens.byteLength, S | W, p.liens), D = tampon(p.aff.byteLength, S | W, p.aff)
    const at = [this.aP, this.aV, this.aN, this.aT].map(a => { B.createStorageAttribute(a); return B.get(a).buffer as GPUBuffer }), lie = (q: GPUComputePipeline, ...b: GPUBuffer[]) => d.createBindGroup({ layout: q.getBindGroupLayout(0), entries: b.map((buffer, binding) => ({ binding, resource: { buffer } })) })
    p.pieces.forEach((q, i) => { const o = 24 + i * 4; this.uu[o] = p.pieces.slice(0, i).reduce((s, z) => s + z.R * z.C, 0); this.uu[o + 1] = q.R; this.uu[o + 2] = q.C; this.uu[o + 3] = q.boucle ? 1 : 0 })
    return this.g = { d, U, peau: lie(t.peau, U, I, C, E), A: lie(t.pas, U, I, C, E, F, L), B: lie(t.pas, U, I, C, F, E, L), fin: lie(t.fin, U, E, D, ...at) }
  }
  /** repart de la pose du corps (nouvelle passe, replacement) */
  replace() { this.neuf = true }
  /** déclare un obstacle (cylindre arrondi) pour l'image en cours, toujours dans le même ordre ; sens : 1 = pousse le tissu dehors, -1 = le plaque vers le corps */
  cap(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, sens: number) { if (this.nc >= NCAP) return; const c = this.caps, o = this.nc++ * 8; c[o] = ax; c[o + 1] = ay; c[o + 2] = az; c[o + 3] = r; c[o + 4] = bx; c[o + 5] = by; c[o + 6] = bz; c[o + 7] = sens }
  /** os = matrices « repos → monde » ; centre et q = position et rotation du tronc ; elan0 = vitesse connue du corps. Rien n'est alloué ici hors des objets de la carte graphique. */
  avance(os: Matrix4[], centre: V3, dt: number, elan0: V3, q: Q) {
    const nc = this.nc; this.nc = 0; if (this.mort) return; const pr = this.prec, dx = centre[0] - pr[0], dy = centre[1] - pr[1], dz = centre[2] - pr[2], t0 = this.tour
    // replacé d'un coup (plus de 60 cm ou de 40 degrés entre deux images) : on repart du repos
    if (this.vu && (dx * dx + dy * dy + dz * dz > .36 || Math.abs(q[0] * t0[0] + q[1] * t0[1] + q[2] * t0[2] + q[3] * t0[3]) < .94)) this.neuf = true
    if (this.vu && !this.neuf && dx === 0 && dy === 0 && dz === 0 && Math.abs(elan0[0]) + Math.abs(elan0[2]) > .5) dt = 0 // image arrêtée en pleine course : le tissu s'arrête aussi
    dt = Math.min(dt, .05); this.temps += dt; const v = this.vCorps, neuf = this.neuf; if (neuf || !this.vu) { v[0] = elan0[0]; v[1] = elan0[1]; v[2] = elan0[2] } else if (dt > 1e-5) { v[0] = dx / dt; v[1] = dy / dt; v[2] = dz / dt }
    pr[0] = centre[0]; pr[1] = centre[1]; pr[2] = centre[2]; t0[0] = q[0]; t0[1] = q[1]; t0[2] = q[2]; t0[3] = q[3]; this.vu = true
    const g = this.branche(), c = this.caps, ca = neuf ? c : this.capsAv; this.caps = this.capsAv; this.capsAv = c; if (!g) return
    const u = this.u, uu = this.uu, N = dt <= 1e-5 && !neuf ? 0 : Math.max(2, 2 * Math.ceil(dt / H0 / 2)), h = neuf ? H0 : dt / Math.max(1, N), r = this.reglage, el = this.elan ? 1 : 0
    u[0] = h; u[1] = neuf ? 1 : 1 / Math.max(1, N); u[2] = N && !neuf ? 1 / dt : 0; u[3] = r.echelle; uu[4] = this.n; uu[5] = nc; uu[6] = neuf ? 1 : 0; uu[7] = this.nd
    // à la naissance, le corps est immobile et c'est l'air qui défile
    u[8] = r.vent[0] - (neuf ? v[0] : 0); u[9] = r.vent[1]; u[10] = r.vent[2] - (neuf ? v[2] : 0); u[11] = this.temps; u[12] = v[0]; u[13] = v[1]; u[14] = v[2]
    u[16] = r.raideur / (H0 * H0); u[17] = r.pli / (H0 * H0); u[18] = r.amorti; u[19] = r.air; u[20] = v[0] * el; u[21] = v[1] * el; u[22] = v[2] * el; u[23] = r.gonfle; this.elan = false
    let o = 24 + NPIE * 4; for (let i = 0; i < nc; i++, o += 16) for (let k = 0; k < 8; k++) { u[o + k] = ca[i * 8 + k]; u[o + 8 + k] = c[i * 8 + k] }
    o = 24 + NPIE * 4 + NCAP * 16; for (let i = 0; i < os.length && i < NO; i++) { const e = os[i].elements; for (let k = 0; k < 16; k++) u[o++] = e[k] }
    // naissance : on laisse d'abord tomber le tissu dans un air épais, puis il vit sa vie
    if (neuf) { u[18] = 9; this.envoie(g, true, 520, false); u[18] = r.amorti; this.envoie(g, false, 420, true); this.neuf = false; this.elan = true } else this.envoie(g, N > 0, N, true)
  }
  private envoie(g: NonNullable<Etoffe['g']>, peau: boolean, K: number, fin: boolean) {
    const t = tuyaux!, w = Math.ceil(this.n / 64); g.d.queue.writeBuffer(g.U, 0, this.u.buffer as ArrayBuffer); const enc = g.d.createCommandEncoder(), c = enc.beginComputePass(); if (peau) { c.setPipeline(t.peau); c.setBindGroup(0, g.peau); c.dispatchWorkgroups(w) }
    if (K) { c.setPipeline(t.pas); for (let i = 0; i < K; i++) { c.setBindGroup(0, i % 2 ? g.B : g.A); c.dispatchWorkgroups(w) } } if (fin) { c.setPipeline(t.fin); c.setBindGroup(0, g.fin); c.dispatchWorkgroups(Math.ceil(this.nd / 64)) } c.end(); g.d.queue.submit([enc.finish()])
  }
  /** au premier pas après la naissance, le tissu prend la vitesse du corps */ private elan = false
  libere() { this.mort = true; for (const b of this.tampons) b.destroy(); this.tampons = []; this.geometrie.dispose() }
}
/** longueurs au repos des 12 liens d'une grille, d'après la pose de repos et l'ampleur (largeur en trop) de chaque rangée */
export function tisse(pieces: Piece[], rep: Float32Array, ampleur: (piece: number, r: number, c: number) => number, long: (piece: number, r: number) => number = () => 1): Float32Array {
  const n = rep.length / 4, L = new Float32Array(n * 24).fill(-1); let base = 0
  pieces.forEach((p, ip) => { const { R, C } = p, id = (r: number, c: number) => { if (p.boucle) c = (c + C) % C; return r < 0 || r >= R || c < 0 || c >= C ? -1 : base + r * C + c }, D = (a: number, b: number): V3 => [rep[b * 4] - rep[a * 4], rep[b * 4 + 1] - rep[a * 4 + 1], rep[b * 4 + 2] - rep[a * 4 + 2]], l = (a: V3) => Math.hypot(...a)
    const lc = (r: number, c: number) => { const a = id(r, c), b = id(r, c + 1); return b < 0 ? 0 : l(D(a, b)) * ampleur(ip, r, c) }, lr = (r: number, c: number) => { const a = id(r, c), b = id(r + 1, c); return b < 0 ? 0 : l(D(a, b)) * long(ip, r) }
    const diag = (r: number, c: number, desc: boolean) => { const A = id(r, c), B = id(r, c + 1), E = id(r + 1, c), F = id(r + 1, c + 1); if (A < 0 || B < 0 || E < 0 || F < 0) return 0; const h1 = D(A, B), h2 = D(E, F), v1 = D(A, E), v2 = D(B, F), f1 = ampleur(ip, r, c), f2 = ampleur(ip, r + 1, c), g = long(ip, r), H: V3 = [(h1[0] * f1 + h2[0] * f2) / 2, (h1[1] * f1 + h2[1] * f2) / 2, (h1[2] * f1 + h2[2] * f2) / 2], V: V3 = [(v1[0] + v2[0]) / 2 * g, (v1[1] + v2[1]) / 2 * g, (v1[2] + v2[2]) / 2 * g], q = desc ? 1 : -1; return l([V[0] + q * H[0], V[1] + q * H[1], V[2] + q * H[2]]) }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = id(r, c), w = (k: number, j: number, lo: number) => { if (j < 0 || j === i) return; L[(i * 12 + k) * 2] = j; L[(i * 12 + k) * 2 + 1] = lo }
      w(0, id(r, c - 1), lc(r, c - 1)); w(1, id(r, c + 1), lc(r, c)); w(2, id(r - 1, c), lr(r - 1, c)); w(3, id(r + 1, c), lr(r, c))
      // biais : une seule longueur par diagonale de case, la même vue des deux bouts (sinon le tissu se propulse tout seul)
      let k = 4; for (const dr of [-1, 1]) for (const dc of [-1, 1]) w(k++, id(r + dr, c + dc), diag(Math.min(r, r + dr), Math.min(c, c + dc), dr === dc))
      w(8, id(r, c - 2), lc(r, c - 1) + lc(r, c - 2)); w(9, id(r, c + 2), lc(r, c) + lc(r, c + 1)); w(10, id(r - 2, c), lr(r - 1, c) + lr(r - 2, c)); w(11, id(r + 2, c), lr(r, c) + lr(r + 1, c)) } base += R * C })
  return L
}
