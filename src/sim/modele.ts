// Décrit le monde physique : deux cavaliers articulés, deux montures, deux lances, la lice et le sol.
import { gelules } from './flancs'
import { MONTURES, type Espece } from './allure'
import { BOUT, DIR, IO, MASSE, membre, OS, PARENT, PLI, TETE } from './pose'
import { add, axe, conj, irot, mul, norm, qmul, rot, ry, sub, type Q, type V3 } from './math'
export type TypeLance = 'courtoisie' | 'guerre' | 'legere' | 'acier' | 'masse' | 'marteau' | 'epee' | 'balai' | 'baguette'
/** Toutes les armes se règlent ici, et seulement ici.
 *  avant, arriere : longueurs de part et d'autre de la main (m) ; masse (kg) ; rupture : force que le bois supporte (N) ; ecrase : ce qu'il s'écrase avant d'éclater (m) ; tenue : durée qu'il supporte à pleine charge (s) ;
 *  flexion : force de travers qui la casse (N) ; souple : raideur en travers (N/m), le bois plie ; accroche : la pointe mord (haut) ou ripe (bas) ; choc : ce que l'adversaire reçoit, 1 = la vraie vie ; recul : ce que le porteur reçoit */
export interface Lance { nom: string; avant: number; arriere: number; masse: number; rupture: number; ecrase: number; tenue: number; flexion: number; accroche: number; souple: number; choc: number; recul: number; brise: boolean }
export const LANCES: Record<TypeLance, Lance> = {
  courtoisie: { nom: 'Lance de courtoisie', avant: 3.3, arriere: .72, masse: 4.6, rupture: 5600, ecrase: 0.075, tenue: 0.0138, flexion: 1900, accroche: 1.9, souple: 14000, choc: 8, recul: 1, brise: true },
  guerre: { nom: 'Lance de guerre', avant: 3.3, arriere: .75, masse: 6.2, rupture: 7600, ecrase: 0.05, tenue: 0.0185, flexion: 2900, accroche: 1.5, souple: 18000, choc: 5, recul: 1, brise: true },
  legere: { nom: 'Lance légère', avant: 3.45, arriere: .62, masse: 3.1, rupture: 3500, ecrase: 0.05, tenue: 0.006, flexion: 1100, accroche: 1.1, souple: 9000, choc: 4.6, recul: 1, brise: true },
  acier: { nom: 'Lance d’acier', avant: 3.1, arriere: .8, masse: 8.4, rupture: 12500, ecrase: 2, tenue: 9, flexion: 99000, accroche: 0.85, souple: 30000, choc: 2.1, recul: 1, brise: false },
  masse: { nom: 'Masse d’armes', avant: 1.05, arriere: .22, masse: 3.4, rupture: 9000, ecrase: 2, tenue: 9, flexion: 99000, accroche: .6, souple: 40000, choc: 2, recul: 1, brise: false },
  marteau: { nom: 'Marteau de guerre', avant: 1.15, arriere: .3, masse: 3.8, rupture: 8900, ecrase: 2, tenue: 9, flexion: 99000, accroche: .8, souple: 40000, choc: 2.6, recul: 1, brise: false },
  epee: { nom: 'Épée', avant: 1.25, arriere: .2, masse: 1.9, rupture: 8600, ecrase: 2, tenue: 9, flexion: 99000, accroche: .35, souple: 16000, choc: 1.4, recul: 1, brise: false },
  balai: { nom: 'Balai', avant: 2.6, arriere: .5, masse: 1.4, rupture: 1500, ecrase: 0.035, tenue: 0.006, flexion: 500, accroche: 1.1, souple: 5000, choc: 5, recul: 1, brise: true },
  baguette: { nom: 'Baguette de pain géante', avant: 2.9, arriere: .5, masse: 2.4, rupture: 1700, ecrase: 0.07, tenue: 0.012, flexion: 420, accroche: 1.2, souple: 4000, choc: 4, recul: 1, brise: true },
}
export interface Equipement { espece: Espece; taille: number; lance: TypeLance; poids: number; /** ce que l'armure encaisse avant de céder : 1 = harnois de plates */ solide?: number }
export const VOIE = .73, LICE = 46, HAUT_LICE = 1.32
/** mode à outrance : demi-largeur du passage ouvert au milieu de la barrière */
export const PASSAGE = 2.3
/** l'épée que chacun porte au côté : garde de la main, pointe, pommeau (m) ; début du tranchant */
export const EPEE = { pointe: .98, pommeau: .17, talon: .10, rayon: .012, masse: 1.35, /** centre de gravité devant la main ; inertie en travers et autour de la lame (la garde en croix fait l'essentiel) */ centre: .15, travers: .10, axe: .012 }
/** ce qu'une lame peut détacher : os emportés, dans l'ordre */
export const MORCEAUX = { tete: ['tete'], brasD: ['avantD', 'mainD'], brasG: ['avantG', 'mainG'], jambeD: ['tibiaD', 'piedD'], jambeG: ['tibiaG', 'piedG'] } as const
export type Morceau = keyof typeof MORCEAUX
export const LISTE = Object.keys(MORCEAUX) as Morceau[]
/** garde de l'écu, à pied : place de la main gauche et direction du coude, vues du buste au repos */
export const GARDE_ECU: V3 = [-.10, 1.24, -.44], COUDE_ECU: V3 = [-1, -.62, .15]
/** l'écu au bras : sa place vue de l'avant-bras, pour qu'il fasse face quand on se met en garde ; le poing serre la poignée au dos, 5 cm derrière la planche */
export const ecuAuBras = (): { p: V3; q: Q } => { const [q1, a] = membre('brasG', 'avantG', GARDE_ECU, COUDE_ECU), b = IO.brasG, v = IO.avantG, Q2 = qmul(q1, axe(PLI.avantG, a)), coude = add(TETE[b], rot(q1, sub(TETE[v], TETE[b]))), main = add(coude, rot(Q2, sub(BOUT[v], TETE[v]))), F = ry(.38), poing = add(main, mul(norm(sub(main, coude)), .055)), centre = add(poing, rot(F, [-.03, -.02, -.072])); return { p: irot(Q2, sub(sub(centre, rot(F, [0, -.03, -.045])), coude)), q: qmul(conj(Q2), F) } }
const n = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x).toFixed(5), t = (...a: number[]) => a.map(n).join(' '), d3 = (a: readonly number[], b: readonly number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** amplitude des rotules, et raideur [N·m/rad], frein [N·m·s/rad], couple maximal */
export const MUSCLE: Record<string, [number, number, number, number]> = {
  ventre: [.55, 1500, 95, 520], torse: [.55, 1500, 95, 520], cou: [.36, 330, 17, 130], tete: [.42, 330, 15, 130], bras: [2.1, 260, 17, 150], avant: [2.5, 190, 11, 120], main: [1.1, 60, 3.4, 40], cuisse: [1.7, 520, 38, 330], tibia: [2.35, 330, 20, 240], pied: [.7, 90, 4, 70], ecu: [.5, 420, 26, 320],
}
const forme: Record<string, (m: number, a: string) => string> = {
  bassin: (m, a) => `<geom type="capsule" fromto="-.08 .02 0 .08 .02 0" size=".135" mass="${n(m)}" ${a}/>`, ventre: (m, a) => `<geom type="capsule" fromto="-.06 .07 0 .06 .07 0" size=".13" mass="${n(m)}" ${a}/>`,
  torse: (m, a) => `<geom name="@torse" type="ellipsoid" pos="0 .115 -.012" size=".205 .235 .165" mass="${n(m)}" ${a}/>`, cou: (m, a) => `<geom type="capsule" fromto="0 0 0 0 .07 0" size=".075" mass="${n(m)}" ${a}/>`, tete: (m, a) => `<geom type="ellipsoid" pos="0 .095 -.015" size=".125 .165 .155" mass="${n(m)}" ${a}/>`,
}
const rayon: Record<string, number> = { bras: .066, avant: .056, main: .062, cuisse: .088, tibia: .066 }
export const ECU: V3 = [-.215, 1.355, -.20]
export function xml(E: [Equipement, Equipement], outrance = false) {
  const EB = ecuAuBras()
  const cav = (c: string, k: number) => {
    const g = 1 + k, bl = 8 << 1 - k, a = `class="cav" group="${g}" conaffinity="${bl}"`, jambe = (t: string) => /cuisse|tibia|pied/.test(t) ? a.replace(/conaffinity="\d+"/, `conaffinity="${bl | 4}"`) : a, enf = (i: number): string => {
      const nom = OS[i], pere = PARENT[i], type = nom.replace(/[DG]$/, ''), p = pere < 0 ? TETE[i] : d3(TETE[i], TETE[pere]), mu = MUSCLE[type], m = MASSE[i] * (.55 + .45 * E[k].poids); let j = ''
      if (pere < 0) j = `<freejoint name="${c}${nom}"/>`
      else if (PLI[nom]) j = `<joint name="${c}${nom}" type="hinge" axis="${t(...PLI[nom])}" range="-.06 ${mu[0]}" damping="${mu[2]}" armature=".03"/>`
      else j = `<joint name="${c}${nom}" type="ball" range="0 ${mu[0]}" damping="${mu[2]}" armature="${nom === 'main' + nom.slice(-1) ? .012 : .02}"${nom === 'cou' || nom === 'tete' ? ' solreflimit=".006 1" solimplimit=".95 .995 .01"' : ''}/>`
      const b = d3(BOUT[i], TETE[i]), corps = forme[type] ? forme[type](m, a).replace('@', c) : type === 'pied' ? `<geom type="box" pos="${t(b[0] * .5, -.085, -.065)}" size=".05 .035 .14" mass="${n(m)}" ${jambe(type)}/>` : type === 'main' ? `<geom type="sphere" pos="${t(b[0] * .8, b[1] * .8, b[2] * .8)}" size=".062" mass="${n(m)}" ${a}/>` : `<geom type="capsule" fromto="0 0 0 ${t(...b)}" size="${rayon[type]}" mass="${n(m)}" ${jambe(type)}/>`
      const ecu = nom === 'torse' ? `<body name="${c}ecu" pos="${t(...d3(ECU, TETE[i]))}"><joint name="${c}ecu" type="ball" range="0 .5" damping="${MUSCLE.ecu[2]}" armature=".06"/><geom name="${c}ecu" type="ellipsoid" pos="0 -.03 -.045" size=".19 .25 .05" mass="4.2" class="ecu" group="${g}" conaffinity="${bl}"/></body>` : ''
      const bras = outrance && nom === 'avantG' ? `<body name="${c}ecuB" pos="${t(...EB.p)}" quat="${t(...EB.q)}"><geom name="${c}ecuB" type="ellipsoid" pos="0 -.03 -.045" size=".19 .25 .05" mass=".02" class="ecu" group="5"/></body>` : ''
      return `<body name="${c}${nom}" pos="${t(...p)}">${j}${corps}${ecu}${bras}${OS.map((_, q) => PARENT[q] === i ? enf(q) : '').join('')}</body>`
    }; return enf(0)
  }
  const mont = (c: string, k: number) => {
    const e = E[k], m = MONTURES[e.espece], s = e.taille, o = Object.fromEntries(m.os.map(b => [b.nom, b])), C = centre(e), M = m.masse * s ** 3, g = `class="mont" group="${3 + k}" conaffinity="${8 << 1 - k}"`, r = o.dos.rayon * s * .93, f = (p: number[]) => t(...d3(p.map(x => x * s), C)), cou = o.enc1.tete.map(x => x * s), te = o.tete.tete.map(x => x * s)
    return `<body name="${c}tronc" pos="${t(...C)}"><freejoint name="${c}tronc"/><geom type="capsule" fromto="${f([0, o.dos.tete[1], o.garrot.bout[2] + .1])} ${f([0, o.dos.tete[1], o.bassin.tete[2] - .02])}" size="${n(r)}" mass="${n(M * .86)}" class="mont" group="5" contype="0" conaffinity="0"/>${gelules(e.espece).map(([y, R, a, b], i) => `<geom name="${c}tronc${i}" type="capsule" fromto="${f([0, m.siege[1] + y, m.siege[2] + a])} ${f([0, m.siege[1] + y, m.siege[2] + b + .001])}" size="${n((R - .012) * s)}" mass="0" ${g}/>`).join('')}
<body name="${c}encolure" pos="${t(...d3(cou, C))}"><joint name="${c}encolure" type="ball" range="0 .9" damping="${n(M * 1.0)}" armature=".5"/><geom type="capsule" fromto="0 0 0 ${t(...d3(te, cou))}" size="${n(o.enc2.rayon * s * .8)}" mass="${n(M * .09)}" ${g.replace(/group="."/, 'group="5"').replace(/conaffinity="\d+"/, 'conaffinity="0"')}/>
<body name="${c}crane" pos="${t(...d3(te, cou))}"><joint name="${c}crane" type="ball" range="0 .7" damping="${n(M * .16)}" armature=".2"/><geom type="capsule" fromto="0 0 0 ${t(...d3(o.tete.bout.map(x => x * s), te))}" size="${n(o.tete.rayon * s * .8)}" mass="${n(M * .05)}" ${g.replace(/group="."/, 'group="5"').replace(/conaffinity="\d+"/, 'conaffinity="0"')}/></body></body></body>`
  }
  const lan = (c: string, k: number) => { const l = LANCES[E[k].lance], p = BOUT[IO.mainD], h = l.avant < 1.5; return `<body name="${c}lance" pos="${t(...p)}"><freejoint name="${c}lance"/><geom name="${c}lance" type="capsule" fromto="0 0 ${n(l.arriere)} 0 0 ${n(-l.avant + (h ? .12 : .42))}" size=".021" mass="${n(l.masse * (h ? .45 : .74))}" class="lance" contype="${8 << k}"/><geom type="sphere" pos="0 0 ${h ? n(-l.avant + .1) : '.12'}" size=".05" mass="${n(l.masse * (h ? .55 : .26))}" class="lance" contype="64"/></body>` }
  // l'épée, et des membres de rechange qui attendent sous terre : le moteur ne sait pas détacher un os en cours de route, on lui en prête un
  const lame = (c: string) => `<body name="${c}epee" pos="${t(...BOUT[IO.mainD])}"> <freejoint name="${c}epee"/><inertial pos="0 0 ${n(-EPEE.centre)}" mass="${n(EPEE.masse)}" diaginertia="${n(EPEE.travers)} ${n(EPEE.travers)} ${n(EPEE.axe)}"/><geom name="${c}epee" type="capsule" fromto="0 0 ${n(-EPEE.talon)} 0 0 ${n(-EPEE.pointe + EPEE.rayon)}" size="${n(EPEE.rayon)}" class="lance"/><geom type="sphere" pos="0 0 ${n(EPEE.pommeau - .03)}" size=".028" class="lance"/></body>`
  const reste = (c: string, k: number) => LISTE.map((m, q) => { const os = MORCEAUX[m], un = (i: number, dedans: string, tete: string, p: string) => { const nom = OS[i], type = nom.replace(/[DG]$/, ''), M = MASSE[i], b = d3(BOUT[i], TETE[i]), a = 'class="cav" group="5"'; const g = forme[type] ? forme[type](M, a) : type === 'pied' ? `<geom type="box" pos="${t(b[0] * .5, -.085, -.065)}" size=".05 .035 .14" mass="${n(M)}" ${a}/>` : type === 'main' ? `<geom type="sphere" pos="${t(b[0] * .8, b[1] * .8, b[2] * .8)}" size=".062" mass="${n(M)}" ${a}/>` : `<geom type="capsule" fromto="0 0 0 ${t(...b)}" size="${rayon[type]}" mass="${n(M)}" ${a}/>`; return `<body name="${c}X${nom}" pos="${p}" gravcomp="1">${tete}${g}${dedans}</body>` }
    const [a, b] = os.map(o => IO[o]); return un(a, b === undefined ? '' : un(b, '', '', t(...d3(TETE[b], TETE[a]))), `<freejoint name="${c}X${m}" />`, `${3 + q} -30 ${3 + k * 2}`) }).join('')
  const barre = outrance ? [-1, 1].map(q => `<geom name="lice${q > 0 ? 'B' : 'A'}" type="box" pos="0 ${HAUT_LICE / 2} ${n(q * (LICE + PASSAGE) / 2)}" size=".05 ${HAUT_LICE / 2} ${n((LICE - PASSAGE) / 2)}" contype="1" conaffinity="0"/>`).join('') : `<geom name="lice" type="box" pos="0 ${HAUT_LICE / 2} 0" size=".05 ${HAUT_LICE / 2} ${LICE}" contype="1" conaffinity="0"/>`
  return `<mujoco><compiler angle="radian" autolimits="true"/><size memory="24M"/><option timestep=".002" gravity="0 -9.81 0" integrator="implicitfast" iterations="12" ls_iterations="8" cone="pyramidal"/>
<default><default class="cav"><geom contype="0" conaffinity="0" friction=".7 .02 .004" solref=".012 1" solimp=".9 .97 .004"/></default><default class="ecu"><geom contype="0" conaffinity="0" friction=".6 .02 .004" solref=".012 1"/></default><default class="mont"><geom contype="4" conaffinity="0" friction=".55 .01 .001" solref=".03 1.2" solimp=".7 .95 .03"/></default><default class="lance"><geom group="5" contype="0" conaffinity="0" friction=".6 .02 .003" solref=".01 1"/></default></default>
<worldbody><geom name="sol" type="plane" zaxis="0 1 0" size="300 300 1" contype="1" conaffinity="0" friction=".95 .03 .01"/>${barre}
${(['A', 'B'] as const).map((c, k) => cav(c, k) + mont(c, k) + lan(c, k) + (outrance ? lame(c) + reste(c, k) : '')).join('\n')}</worldbody>
<contact>${['A', 'B'].map(c => ['ventre', 'bassin', 'brasG', 'avantG'].map(x => `<exclude body1="${c}ecu" body2="${c}${x}"/>`).join('') + `<exclude body1="${c}torse" body2="${c}tete"/><exclude body1="${c}bassin" body2="${c}torse"/><exclude body1="${c}cuisseD" body2="${c}cuisseG"/><exclude body1="${c}ventre" body2="${c}cuisseD"/><exclude body1="${c}ventre" body2="${c}cuisseG"/><exclude body1="${c}ventre" body2="${c}brasD"/><exclude body1="${c}ventre" body2="${c}brasG"/>`).join('')}</contact>
<equality>${['A', 'B'].map(c => `<connect name="${c}prise" body1="${c}mainD" body2="${c}lance" anchor="${t(...d3(BOUT[IO.mainD], TETE[IO.mainD]))}" solref=".005 1" solimp=".9 .98 .003"/>` + (outrance ? `<connect name="${c}poignee" active="false" body1="${c}mainD" body2="${c}epee" anchor="${t(...d3(BOUT[IO.mainD], TETE[IO.mainD]))}" solref=".005 1" solimp=".9 .98 .003"/>` : '')).join('')}</equality></mujoco>`
}
export function centre(e: Equipement): V3 { const o = Object.fromEntries(MONTURES[e.espece].os.map(b => [b.nom, b])), s = e.taille; return [0, o.dos.tete[1] * s, (o.garrot.bout[2] + o.bassin.tete[2]) / 2 * s] }
export { DIR }
