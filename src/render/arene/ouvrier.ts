/** Fil de travail du décor : lit et assemble les images sans bloquer le jeu, puis rend les tableaux sans les copier. */
import { assemble, type Travail } from './assemble'

addEventListener('message', async (e: MessageEvent<{ n: number; w: Travail }>) => {
  const { n, w } = e.data
  try { const r = await assemble(w); postMessage({ n, r }, { transfer: r.gris ? [r.d.buffer, r.gris.d.buffer] : [r.d.buffer] }) } catch (x) { postMessage({ n, e: x instanceof Error ? x.message : String(x) }) }
})
