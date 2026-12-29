// La liste des sons du jeu, lue dans docs/SONS.md : nom -> { boucle }.
import { readFileSync } from 'node:fs'
export const attendus = () => new Map([...readFileSync(new URL('../docs/SONS.md', import.meta.url), 'utf8').matchAll(/^\| `([a-z0-9-]+)` \| (yes)?/gm)].map(m => [m[1], { boucle: !!m[2] }]))
