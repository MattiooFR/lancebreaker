/** `vu` : l'atelier est à l'écran ; avant, derrière le voile, rien ne sert de ralentir le chargement. `presse` : on attend l'adversaire derrière une jauge ; son arrivée passe avant la fluidité. */
export const cadence = { vu: false, presse: false }
const message = () => new Promise<void>(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok() }; c.port2.postMessage(0) })
/** Rend la main entre deux gros morceaux de calcul et laisse passer une image : on habille un cavalier pendant que l'atelier est à l'écran, et une image figée se voit.
 *  Page cachée, aucune image ne vient : un message suffit. Dans le casque, celles de la fenêtre s'arrêtent : d'où la minuterie. */
export const cede = () => !cadence.vu || cadence.presse || document.hidden ? message() : new Promise<void>(ok => { const m = setTimeout(ok, 100); requestAnimationFrame(() => { clearTimeout(m); void message().then(ok) }) })
