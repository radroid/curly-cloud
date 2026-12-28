import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '../../..')
const source = readFileSync(join(__dirname, 'finder.tsx'), 'utf8')

describe('the Finder', () => {
  it('lists only files that are in public/', () => {
    const paths = [...source.matchAll(/kind: 'file',.*?path: '([^']+)'/g)].map((m) => m[1])
    expect(paths.length).toBeGreaterThan(10)
    expect(paths.filter((p) => !existsSync(join(root, 'public', p)))).toEqual([])
  })
})
