// Une tenue retirée ne reste pas en mémoire : three oublie chacune de ses pièces, même celles dont la forme et la matière servent encore.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene } from 'three/webgpu'
import { expect, test, vi } from 'vitest'
import { Partie } from '../src/jeu/partie'
/* la partie lit l'adresse de la page dès son chargement */ vi.hoisted(() => { Object.assign(globalThis, { location: { search: '' } }) })
test('chaque pièce retirée est rendue, ce qui sert encore à l’écran est gardé', () => {
  const rendus: string[] = [], suit = <T extends { addEventListener: (t: any, f: () => void) => void }>(o: T, n: string) => { o.addEventListener('dispose', () => rendus.push(n)); return o }, piece = (n: string, g: BoxGeometry, m: MeshBasicMaterial) => suit(new Mesh(g, m), n)
  const forme = suit(new BoxGeometry(), 'forme partagée'), matiere = suit(new MeshBasicMaterial(), 'matière partagée'), scene = new Scene(), vieux = new Group(), tete = new Group()
  scene.add(piece('pièce en place', forme, matiere)); tete.add(piece('pièce partagée', forme, matiere)); vieux.add(piece('pièce à lui', suit(new BoxGeometry(), 'forme à lui'), suit(new MeshBasicMaterial(), 'matière à lui')), tete)
  const p = Object.assign(Object.create(Partie.prototype), { scene }); p.vide([vieux]); expect(rendus.sort()).toEqual(['forme à lui', 'matière à lui', 'pièce partagée', 'pièce à lui'].sort())
})
