/** Répartit la lecture des images entre quelques fils de travail, renvoyés dès qu'il n'y a plus rien à lire. */
import { assemble, type Lot, type Travail } from './assemble'

interface Ouvrier { w: Worker; charge: number }
const NOMBRE = Math.min(4, Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 4) - 2))
const attente = new Map<number, { ok: (l: Lot) => void; non: (e: Error) => void; o: Ouvrier; poids: number; w: Travail }>()
let equipe: Ouvrier[] = [], numero = 0, repos = 0, sansFil = false

function solde(n: number): { ok: (l: Lot) => void; non: (e: Error) => void } | undefined {
  const a = attente.get(n); if (!a) return
  attente.delete(n); a.o.charge -= a.poids
  if (!attente.size) { clearTimeout(repos); repos = setTimeout(() => { if (attente.size) return; for (const o of equipe) o.w.terminate(); equipe = [] }, 2000) as unknown as number }
  return a
}

function embauche(): Ouvrier {
  const o: Ouvrier = { w: new Worker(new URL('./ouvrier.ts', import.meta.url), { type: 'module' }), charge: 0 }
  o.w.onmessage = (m: MessageEvent<{ n: number; r?: Lot; e?: string }>) => { const a = solde(m.data.n); if (m.data.r) a?.ok(m.data.r); else a?.non(new Error(m.data.e)) }
  // un navigateur qui refuse le fil de travail lit les images sur place : plus lent, même résultat
  o.w.onerror = () => { sansFil = true; for (const [n, a] of [...attente]) if (a.o === o) { solde(n); assemble(a.w).then(a.ok, a.non) } }
  return o
}

export function lis(w: Travail): Promise<Lot> {
  if (sansFil || typeof Worker === 'undefined') return assemble(w)
  const poids = 'ciel' in w ? w.ciel.size : w.couches.reduce((s, [a, b]) => s + a.size + (b?.size ?? 0), 0)
  let o = equipe.find((x) => x.charge === 0)
  if (!o) { if (equipe.length < NOMBRE) equipe.push(o = embauche()); else o = equipe.reduce((x, y) => (y.charge < x.charge ? y : x)) }
  const n = numero++; o.charge += poids
  return new Promise((ok, non) => { attente.set(n, { ok, non, o, poids, w }); o.w.postMessage({ n, w }) })
}
