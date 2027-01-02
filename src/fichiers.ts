// Chercher un fichier du jeu : le seul endroit qui le demande au réseau. Une ligne coupée ou un serveur débordé font attendre le chargement, ils ne le font plus échouer.
// Après un échec, la porte se ferme : un seul fichier à la fois essaie, de plus en plus espacé, pendant que les autres attendent. Le premier octet reçu, par n'importe lequel, relance tout le monde.

/** ce fichier n'existe pas : attendre n'y changera rien */
export class Absent extends Error { }

/** ms avant la première nouvelle demande, la deuxième… ; la dernière pause se répète. Un peu de hasard, pour que tous les joueurs ne reviennent pas ensemble. */
const PAUSES = [500, 1000, 2000, 4000, 5000], pause = (n: number) => dort(PAUSES[Math.min(n, PAUSES.length - 1)] * (.75 + Math.random() / 2))
/** ms sans un octet, tous fichiers confondus : on prévient le joueur ; puis une demande de plus, qui oblige Chrome à vérifier sa connexion (il lui donne 10 s) sans rien perdre si elle revit ; puis on abandonne tout, la connexion est morte sans que le navigateur le dise */
const PREVIENT = 3000, SONDE = 11000, MUETTE = 22000, /** patience de celui qui essaie seul */ ESSAI = 10000, TIC = 500

let demandes = 0, montre: ReturnType<typeof setInterval> | undefined, vu = 0, /** temps d'attente ; une page figée par son propre travail n'est pas une ligne muette */ temps = 0, octet = 0, mauvaise = false, sonde = false
let fermee = false, /** celui qui essaie pendant que la porte est fermée */ eclaireur: object | null = null, rates = 0; const file: (() => void)[] = []
const essais = new Set<{ c: AbortController; debut: number }>(), dormeurs = new Set<() => void>(), suivent = new Set<(mauvaise: boolean) => void>()

/** octets annoncés et reçus depuis l'ouverture de la page : une jauge compare deux instants */
export const lus = { annonces: 0, recus: 0 }
/** tenue quand la ligne ne porte plus rien depuis un moment : un fichier en appelle parfois un autre, juste après */
export async function libre() { for (let n = 0; n < 3; n = essais.size || dormeurs.size ? 0 : n + 1) await new Promise(z => setTimeout(z, 50)) }
/** la ligne devient mauvaise, ou redevient bonne */
export const surLigne = (f: (mauvaise: boolean) => void) => { suivent.add(f) }
const annonce = (m: boolean) => { if (m !== mauvaise) { mauvaise = m; for (const f of suivent) f(m) } }
const recu = () => { octet = temps; sonde = false; annonce(false); if (fermee) { fermee = false; eclaireur = null; rates = 0; for (const f of file.splice(0)) f() } }
function tic() {
  const n = performance.now(); temps += Math.min(n - vu, 2 * TIC); vu = n
  if (!sonde && !fermee && temps - octet >= SONDE) { sonde = true; void fetch('', { method: 'HEAD', cache: 'no-store' }).then(recu, () => { }) }
  for (const e of [...essais]) if (temps - Math.max(octet, e.debut) >= (fermee ? ESSAI : MUETTE)) e.c.abort()
  annonce(temps - octet >= PREVIENT)
}
// le réseau revient : l'éclaireur n'attend pas la fin de sa pause
globalThis.addEventListener?.('online', () => { for (const f of [...dormeurs]) f() })
const dort = (ms: number) => new Promise<void>(ok => { const f = () => { clearTimeout(w); dormeurs.delete(f); ok() }, w = setTimeout(f, ms); dormeurs.add(f) })

async function essaie(url: string): Promise<Response> {
  const e = { c: new AbortController(), debut: temps }; let reste = 0; essais.add(e)
  try {
    const r = await fetch(url, { signal: e.c.signal }), type = r.headers.get('content-type') ?? '', encore = r.status >= 500 || r.status === 408 || r.status === 429
    if (encore) { void r.body?.cancel(); throw new Error(`${url} : ${r.status}`) }
    recu(); if (!r.ok || /html/.test(type) /* le serveur de développement répond la page d'accueil à la place d'un fichier absent */) { void r.body?.cancel(); throw new Absent(`Fichier absent : ${url} (${r.status})`) }
    reste = +(r.headers.get('content-length') ?? 0); lus.annonces += reste; const b: BlobPart[] = []; if (r.body) for (const l = r.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; b.push(value); lus.recus += value.length; reste -= value.length; recu() }
    return new Response(new Blob(b, { type }), { headers: { 'content-type': type } })
  } finally { essais.delete(e); lus.annonces -= reste /* coupé en route, il sera annoncé de nouveau ; servi serré, il a donné plus que prévu */ }
}

/** La réponse, entière et bonne : `.blob()`, `.json()` et `.arrayBuffer()` n'échouent plus en route. N'échoue que si le fichier n'existe pas. */
export async function prends(url: string): Promise<Response> {
  if (!demandes++) { vu = performance.now(); octet = temps; montre = setInterval(tic, TIC) }
  try {
    const moi = {}; let absent = false
    for (let n = 0; ; n++) {
      if (n) await pause(n - 1) // chacun sa pause : un fichier toujours en panne insiste de moins en moins, sans gêner les autres
      while (fermee) { if (eclaireur) { await new Promise<void>(ok => file.push(ok)); continue } eclaireur = moi; if (rates++) await pause(rates - 2); break }
      try { return await essaie(url) } catch (e) {
        if (e instanceof Absent) { if (absent) throw e; absent = true; n = 0; continue } // une seconde chance, le temps qu'une mise en ligne finisse
        fermee = true; if (eclaireur === moi) { eclaireur = null; file.shift()?.() }
      }
    }
  } finally { if (!--demandes) { clearInterval(montre); annonce(false) } }
}
