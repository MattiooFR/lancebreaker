import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
// 26/12/2026 : les essais automatiques prenaient la vraie souris de Mathieu pendant qu'il travaillait.
test('aucun script n’ouvre Chrome sans simuler la capture de la souris', () => {
  const nus = readdirSync('scripts').filter(f => f.endsWith('.mjs') && f !== 'navigateur.mjs' && /playwright/.test(readFileSync('scripts/' + f, 'utf8')))
  expect(nus).toEqual([])
})
