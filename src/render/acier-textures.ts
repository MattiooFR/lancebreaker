// Petites matières répétables fabriquées au chargement (rien à télécharger). Le calcul (0,8 s) se fait dans des tâches de fond, lancées dès la lecture de ce fichier : la page n'est jamais figée.
// Convention : R et V = pente de la surface (0,5 = plat, ±PENTE), B et A = selon la matière. Une texture répétable par matière, avec ses versions réduites pour le lointain.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { PENTE, type Brute, type Recette } from './acier-calcul'
export { PENTE }
type Travail = { nom: Recette; args: number[]; ok: (b: Brute) => void; ko: (e: unknown) => void }
const file: Travail[] = [], libres: Worker[] = [], MAX = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)); let ouvriers = 0
/** fabrique une matière hors du fil principal */
export const calcule = (nom: Recette, ...args: number[]) => new Promise<Brute>((ok, ko) => { file.push({ nom, args, ok, ko }); sert() })
function sert() {
  while (file.length && (libres.length || ouvriers < MAX)) {
    const t = file.shift()!, ici = () => import('./acier-calcul').then(m => t.ok(m.fabrique(t.nom, t.args))).catch(t.ko); let w = libres.pop()
    if (!w) try { w = new Worker(new URL('./acier-calcul.worker.ts', import.meta.url), { type: 'module' }); ouvriers++ } catch { void ici(); continue }
    const o = w; o.onmessage = (e: MessageEvent<Brute>) => { t.ok(e.data); if (!file.length && ouvriers > 1) { o.terminate(); ouvriers-- } else libres.push(o); sert() }
    o.onerror = () => { o.terminate(); ouvriers--; void ici(); sert() } // tâche de fond refusée : on calcule sur place
    o.postMessage({ nom: t.nom, args: t.args })
  }
}
export function enTexture(b: Brute, aniso = 12) { const t = new DataTexture(b.d, b.n, b.h, RGBAFormat, UnsignedByteType); t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t }
const attentes: Promise<void>[] = []
/** une matière partagée ; demandée avant d'être prête, elle rend une image neutre remplie dès que le calcul arrive */
function une(nom: Recette, n: number) {
  let b: Brute | null = null, t: DataTexture | null = null; attentes.push(calcule(nom).then(r => { b = r; if (t) { (t.image.data as Uint8Array).set(r.d); t.needsUpdate = true } }))
  return () => { if (!t) { t = enTexture(b ?? { n, h: n, d: new Uint8Array(n * n * 4).fill(128) }); t.wrapS = t.wrapT = RepeatWrapping } return t }
}
// les plus longues d'abord
/** bois refendu : U en travers du fil (12 cm), V dans le fil (48 cm). R = teinte (0 clair, 1 sombre), V = pente en travers, B = nœuds, A = pores et gerces */
export const TBois = une('bois', 1024)
/** peinture à la détrempe sur apprêt, 40 cm : R = seuil d'écaillage, V = réseau de craquelures (1 = fente), B = coups de brosse, A = taches et poussière */
export const TPeinture = une('peinture', 1024)
/** acier poli à la main, 16 cm : B = voile (0 net, 1 mat), A = éraflures profondes */
export const TFin = une('fin', 1024)
/** cuir gras, 6 cm : B = relief (0 = pli), A = usure */
export const TCuir = une('cuir', 512)
/** planage au marteau et bosses, 55 cm : B = nuage de rouille, A = traces de doigts et d'huile */
export const TMartel = une('martel', 512)
/** mailles rivetées, 6 anneaux de large (4,2 cm) : B = relief, A = 1 métal, 0 vide */
export const TMaille = une('maille', 768)
/** toile de lin, 2,4 cm : B = relief, A = irrégularité du fil */
export const TToile = une('toile', 512)
/** gouttes de pluie, 7 cm : B = goutte, A = traînée */
export const TGoutte = une('goutte', 512)
/** toutes les matières sont calculées : à attendre avant d'équiper un cavalier */
export const pretes: Promise<unknown> = Promise.all(attentes)
