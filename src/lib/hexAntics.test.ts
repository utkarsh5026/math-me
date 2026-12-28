import { describe, expect, it } from 'vitest'
import { empty, nbrs, PI, YOU, type Cell } from './hex'
import { scene, steps, type Antic } from './hexAntics'
import { seeded } from './rng'

const board = (...rows: string[]): Cell[] => [...rows.join('')].map(c => (c === 'y' ? YOU : c === 'p' ? PI : 0))
const many = (n: number, c: readonly Cell[]) => { const rng = seeded(4); return Array.from({ length: 600 }, () => scene(n, c, rng)) }

describe("what Hex's friends do between moves", () => {
  it('counts steps the way hexes touch', () => {
    for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) expect(steps(5, a, b) === 1).toBe(nbrs(5, a).includes(b))
    expect(steps(5, 0, 24)).toBe(8)
    expect(steps(5, 4, 20)).toBe(4)
  })
  it('has nobody to ask on an empty board, and one alone still finds something to do', () => {
    expect(scene(5, empty(5), seeded(1))).toEqual([])
    const c = empty(5); c[12] = YOU
    for (const s of many(5, c)) { expect(s).toHaveLength(1); expect(s[0].at).toBe(12); expect(nbrs(5, 12)).toContain(s[0].to) }
  })
  it('only ever asks somebody who is there, looks at another hex, and never gives one friend two things at once', () => {
    const c = board('yy.p', '.py.', '...y', 'p...')
    for (const s of many(4, c)) {
      expect(s.length).toBeGreaterThan(0)
      for (const p of s) { expect(c[p.at]).not.toBe(0); expect(p.to).not.toBe(p.at); expect(p.ms).toBeGreaterThan(0) }
      for (const p of s) for (const q of s) if (p !== q && p.at === q.at) expect(p.wait + p.ms <= q.wait || q.wait + q.ms <= p.wait).toBe(true)
    }
  })
  it('friends chat, rivals tease, and a lonely one calls the nearest friend', () => {
    const c = board('yy.p', '.py.', '...y', 'p...'), all = many(4, c)
    const by = (a: Antic) => all.filter(s => s.length > 1 && s[0].act === a)
    expect(by('talk').length).toBeGreaterThan(20)
    for (const [a, b] of by('talk')) { expect(c[a.at]).toBe(c[b.at]); expect(nbrs(4, a.at)).toContain(b.at) }
    expect(by('blep').length).toBeGreaterThan(20)
    for (const [a, b] of by('blep')) { expect(c[a.at]).not.toBe(c[b.at]); expect(nbrs(4, a.at)).toContain(b.at) }
    const d = board('.....', '.y...', '.....', '...y.', '...y.')
    const calls = many(5, d).filter(s => s.length === 2 && s[0].act === 'hop')
    expect(calls.length).toBeGreaterThan(20)
    for (const [a, b] of calls) expect([a.at, a.to, b.at, b.to]).toEqual([6, 18, 18, 6])
  })
  it('gets round to everything', () => {
    expect(new Set(many(4, board('yy.p', '.py.', '...y', 'p...')).flat().map(p => p.act)).size).toBe(9)
  })
})
