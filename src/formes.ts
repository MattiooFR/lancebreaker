// Les formes (.glb) et les listes de points (.bin) : vite.config.ts les serre par gzip dans dist, sous le même nom, parce que l'hébergeur ne comprime pas ces types. En développement elles restent telles quelles.
import { prends } from './fichiers'
/** le fichier déplié ; un serveur qui l'a déjà déplié, ou jamais serré, ne gêne pas */
export async function octets(url: string): Promise<ArrayBuffer> {
  const b = await (await prends(url)).arrayBuffer(), [x, y] = new Uint8Array(b, 0, Math.min(2, b.byteLength))
  return x === 0x1f && y === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b
}
