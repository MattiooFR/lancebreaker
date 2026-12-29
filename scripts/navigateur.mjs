// Chrome d'essai pour tous les scripts. Le jeu capture la souris à chaque course et Chrome, même invisible, prend alors la VRAIE souris du Mac :
// elle sautait pendant que Mathieu travaillait (26/12/2026). Ici la capture est simulée dans la page. Ne jamais importer playwright-core directement dans un script.
import { chromium as brut } from 'playwright-core'
const simule = () => {
  if (window.captures !== undefined) return; window.captures = 0; let el = null; const dit = () => queueMicrotask(() => document.dispatchEvent(new Event('pointerlockchange')))
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el })
  Element.prototype.requestPointerLock = function () { el = this; window.captures++; dit(); return Promise.resolve() }
  Document.prototype.exitPointerLock = () => { if (el) { el = null; dit() } }
}
export const chromium = { ...brut, launch: async o => {
  const b = await brut.launch(o), page = b.newPage.bind(b), ctx = b.newContext.bind(b)
  // Les essais cherchent les textes français : le jeu suit la langue du navigateur, on la fixe.
  b.newPage = async a => { const p = await page({ locale: 'fr-FR', ...a }); await p.addInitScript(simule); return p }
  b.newContext = async a => { const c = await ctx({ locale: 'fr-FR', ...a }); await c.addInitScript(simule); return c }
  return b
} }
