// Tâche de fond : fabrique une matière à la demande et rend ses octets sans les recopier.
import { fabrique, type Recette } from './acier-calcul'
const ici = self as unknown as { onmessage: (e: MessageEvent<{ nom: Recette; args: number[] }>) => void; postMessage(m: unknown, t: Transferable[]): void }
ici.onmessage = e => { const b = fabrique(e.data.nom, e.data.args); ici.postMessage(b, [b.d.buffer]) }
