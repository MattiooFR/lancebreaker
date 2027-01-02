// Les écus du menu sont une image toute faite : elle doit suivre les armes des adversaires.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { TOURNOI } from '../src/jeu/adversaires'
import fait from './ecus.json'
const REFAIRE = 'écus du menu périmés, les refaire : npm run dev, puis node scripts/ecus.mjs'
test('l’image des écus du menu montre les armes des six adversaires', () => { expect(TOURNOI.map(({ look: l }) => [l.partition, l.meuble, l.c1, l.c2, l.c3].join(' ')), REFAIRE).toEqual(fait.armes) })
test('elle vient des figures d’aujourd’hui', () => { for (const [f, h] of Object.entries(fait.fichiers)) expect(createHash('sha256').update(readFileSync(`public/etoffes/${f}`)).digest('hex'), `${f} : ${REFAIRE}`).toBe(h) })
