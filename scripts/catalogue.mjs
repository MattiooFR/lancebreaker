// Photographie chaque option de l'atelier sur une planche : node scripts/catalogue.mjs dossier serie
// séries : blasons, metaux, casques, cimiers, montures, robes, armes
import { chromium } from './navigateur.mjs'; import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'
const D = process.argv[2] ?? '/tmp/catalogue', S = process.argv[3] ?? 'blasons', V = '/tmp/brise-photo.verrou'; mkdirSync(D, { recursive: true })
const P = ['parti', 'coupe', 'ecartele', 'tranche', 'bande', 'fasce', 'pal', 'chevron', 'echiquete', 'losange', 'burele', 'plein'], M = ['lion', 'aigle', 'lys', 'cerf', 'sanglier', 'tour', 'loup', 'griffon', 'licorne', 'croix', 'rose', 'corbeau'], C = [['#a11d1b', '#17161a', '#d9a227'], ['#1f3f86', '#e6e3da', '#d9a227'], ['#1f5b34', '#e6e3da', '#d9a227'], ['#5b2160', '#d9a227', '#e6e3da']]
const armures = ['gothique', 'milanaise', 'mailles'], metaux = ['poli', 'brosse', 'noirci', 'bleui', 'dore', 'cuivre', 'rouille', 'peint'], casques = ['crapaud', 'heaume', 'bassinet', 'armet'], cimiers = ['aucun', 'plumes', 'panache', 'cornes', 'ailes', 'couronne', 'canard', 'etendard']
const SERIES = {
  blasons: [0, P.map((p, i) => ({ partition: p, meuble: M[i], c1: C[i % 4][0], c2: C[i % 4][1], c3: C[i % 4][2], capar: 'complet' }))],
  metaux: [1, metaux.map((m, i) => ({ metal: m, armure: armures[i % 3], surcot: false }))],
  casques: [2, casques.flatMap(c => ['cornes', 'etendard'].map((k, i) => ({ casque: c, cimier: k, metal: i ? 'noirci' : 'poli' })))],
  cimiers: [2, cimiers.map((c, i) => ({ cimier: c, casque: casques[(i + 2) % 4] }))],
  montures: [0, ['cheval', 'poney', 'vache', 'taureau'].flatMap(e => [{ espece: e, capar: 'aucun', chanfrein: false }, { espece: e, capar: 'croupe', chanfrein: true }])],
  robes: [0, ['uni', 'pie', 'pommele', 'zebre', 'leopard', 'balzanes', 'galaxie'].map((m, i) => ({ motif: m, capar: 'aucun', chanfrein: false, robe: ['#6b3a1c', '#8a4a20', '#a9a7a2', '#e2ddd2', '#c08a45', '#17140f', '#17140f'][i], corne: i === 3, tache: i === 3 || i === 4 ? '#1b1714' : '#e8e2d6' }))],
  armes: [3, null]
}
const vif = p => { try { process.kill(p, 0); return true } catch { return false } }; for (; ;) { try { mkdirSync(V); writeFileSync(V + '/pid', String(process.pid)); break } catch { let p = 0; try { p = +readFileSync(V + '/pid', 'utf8') } catch { } if (p && !vif(p)) rmSync(V, { recursive: true, force: true }); else await new Promise(r => setTimeout(r, 400)) } }
process.on('exit', () => rmSync(V, { recursive: true, force: true })); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await b.newPage({ viewport: { width: 1200, height: 750 } }), E = new Set(); p.on('console', m => { if (/error|warning/.test(m.type()) && !/powerPreference|404/.test(m.text())) E.add(m.text().slice(0, 300)) }); p.on('pageerror', e => E.add('PAGE ' + (e.stack ?? e).slice(0, 400))); p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) E.add('FICHIER ' + r.status() + ' ' + r.url()) })
const t0 = Date.now(); await p.goto('http://localhost:3150/index.html'); await p.waitForFunction('window.jeu && window.essai && !document.querySelector(".voile")', null, { timeout: 60000 }).catch(async () => { console.log('PAS CHARGÉ, resté sur', await p.locator('.voile').innerText().catch(() => '?'), [...E].join('\n')); process.exit(1) }); console.log('chargé en', ((Date.now() - t0) / 1000).toFixed(1), 's')
let [onglet, L] = SERIES[S]; if (!L) { const src = readFileSync('src/sim/modele.ts', 'utf8'), t = src.match(/type TypeLance = ([^\n]+)/)[1].match(/'[^']+'/g).map(x => x.slice(1, -1)), ecus = ['targe', 'ecu', 'rondache', 'pavois']; L = t.map((l, i) => ({ lance: l, ecu: ecus[i % 4] })) }
await p.locator('.onglets button').nth(onglet).click(); await p.waitForTimeout(900); await p.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)) { opacity: 0 !important }' }); const F = []
for (const [i, d] of L.entries()) { await p.evaluate(async d => { const J = window.jeu; window.__base ??= structuredClone(J.camps[0].look); await J.equipe({ ...structuredClone(window.__base), ...d }, null) }, d); await p.waitForTimeout(700); const f = `${D}/${S}-${String(i).padStart(2, '0')}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); F.push([f, Object.values(d).filter(x => typeof x === 'string' && x[0] !== '#').join(' ')]) }
await b.close(); rmSync(V, { recursive: true, force: true })
execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw
F=json.loads(sys.argv[1]); n=4; w,h=720,450; R=(len(F)+n-1)//n; o=Image.new('RGB',(n*w,R*h)); d=ImageDraw.Draw(o)
for i,(f,t) in enumerate(F):
    x,y=i%n*w,i//n*h; o.paste(Image.open(f).resize((w,h)),(x,y)); d.rectangle((x,y,x+8*len(t)+12,y+20),fill=(0,0,0)); d.text((x+6,y+4),t,fill=(255,255,255))
o.save(sys.argv[2],quality=88)`, JSON.stringify(F), `${D}/${S}.jpg`]); console.log(`${D}/${S}.jpg`, F.length, 'options', [...E].slice(0, 6).join('\n') || 'console propre')
