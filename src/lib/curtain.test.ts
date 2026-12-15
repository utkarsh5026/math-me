import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { apply, applyAll, distances, generate, isSorted, LEVELS, levelKey, moveLabel, movesFor, pool, RULES, solve, sortedRow, starsFor, xpForBoard, type Move } from './curtain'

// Independent model: the four moves written by hand, card by card, and a plain BFS from each row
// forward to sorted (no use of the "every move has an undo" shortcut the module relies on).
function handMove(a: readonly number[], m: Move): number[] {
  const n = a.length
  return a.map((_, j) => {
    if (m.k === 'left') return a[(j + 1) % n]
    if (m.k === 'right') return a[(j + n - 1) % n]
    if (m.k === 'rev') return a[n - 1 - j]
    return j === m.i ? a[m.i + 1] : j === m.i + 1 ? a[m.i] : a[j]
  })
}
function allRows(n: number): number[][] {
  if (n === 0) return [[]]
  return allRows(n - 1).flatMap(r => Array.from({ length: n }, (_, k) => [...r.slice(0, k), n, ...r.slice(k)]))
}
/** Fewest moves from `row` forward to the sorted row. */
function bruteMoves(row: number[]): number {
  const n = row.length, goal = sortedRow(n).join(), seen = new Set([row.join()])
  let layer = [row]
  for (let d = 0; ; d++) {
    if (layer.some(r => r.join() === goal)) return d
    const next: number[][] = []
    for (const r of layer) for (const m of movesFor(n)) {
      const b = handMove(r, m)
      if (!seen.has(b.join())) { seen.add(b.join()); next.push(b) }
    }
    layer = next
  }
}

describe('curtain: moves', () => {
  it('swaps neighbours, shifts the row round and reverses it, leaving the input alone', () => {
    const a = [3, 1, 4, 2, 5]
    expect(apply(a, { k: 'swap', i: 0 })).toEqual([1, 3, 4, 2, 5])
    expect(apply(a, { k: 'swap', i: 3 })).toEqual([3, 1, 4, 5, 2])
    expect(apply(a, { k: 'left' })).toEqual([1, 4, 2, 5, 3])
    expect(apply(a, { k: 'right' })).toEqual([5, 3, 1, 4, 2])
    expect(apply(a, { k: 'rev' })).toEqual([5, 2, 4, 1, 3])
    for (const m of movesFor(5)) expect(apply(a, m)).toEqual(handMove(a, m))
    expect(a).toEqual([3, 1, 4, 2, 5])
  })

  it('has n − 1 swaps plus the two shifts and Reverse, and every move has an undo among them', () => {
    expect(movesFor(4)).toHaveLength(6)
    expect(movesFor(6)).toHaveLength(8)
    const a = [2, 6, 1, 5, 3, 4]
    for (const m of movesFor(6)) expect(movesFor(6).some(u => apply(apply(a, m), u).join() === a.join())).toBe(true)
  })

  it('replays a list of moves and names each move', () => {
    expect(applyAll([2, 1, 3], [{ k: 'swap', i: 0 }, { k: 'rev' }])).toEqual([3, 2, 1])
    expect(applyAll([2, 1, 3], [])).toEqual([2, 1, 3])
    expect(movesFor(3).map(moveLabel)).toEqual(['Swap 1↔2', 'Swap 2↔3', '← Shift', 'Shift →', '⇆ Reverse'])
  })

  it('knows a sorted row', () => {
    expect(isSorted([1, 2, 3, 4])).toBe(true)
    expect(isSorted([1, 3, 2, 4])).toBe(false)
  })
})

describe('curtain: par and the solver', () => {
  it('matches a forward brute-force search on every row of 2 to 6 cards', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const d = distances(n)
      expect(d.size).toBe(allRows(n).length)
      for (const row of allRows(n)) {
        const par = bruteMoves(row), path = solve(row)
        expect(d.get(row.join())).toBe(par)
        expect(path).toHaveLength(par)
        expect(isSorted(applyAll(row, path))).toBe(true)
      }
    }
  })

  it('has the counts from ROADMAP.md: 17, 112 and 581 rows in range, and 7 moves at most on 6 cards', () => {
    expect(pool('Learn')).toHaveLength(17)
    expect(pool('Easy')).toHaveLength(112)
    expect(pool('Hard')).toHaveLength(581)
    expect([4, 5, 6].map(n => Math.max(...distances(n).values()))).toEqual([3, 4, 7])
  })

  it('sorts the example from the roadmap in two moves: Reverse, then one swap', () => {
    expect(solve([5, 4, 3, 1, 2])).toHaveLength(2)
    expect(solve([1, 2, 3, 4, 5])).toEqual([])
  })
})

describe('curtain: boards', () => {
  for (const level of LEVELS) {
    it(`${level} rows have the level's length and a par in range that the solver agrees with`, () => {
      const r = RULES[level], rng = seeded(level.length * 13)
      for (let t = 0; t < 60; t++) {
        const b = generate(level, rng)
        expect(b.level).toBe(level)
        expect([...b.row].sort((a, c) => a - c)).toEqual(sortedRow(r.n))
        expect(b.par).toBe(solve(b.row).length)
        expect(b.par).toBeGreaterThanOrEqual(r.par[0])
        expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(isSorted(b.row)).toBe(false)
      }
    })
  }

  it('gives the same row for the same seed, and never the one it was asked to avoid', () => {
    expect(generate('Hard', seeded(5))).toEqual(generate('Hard', seeded(5)))
    for (let s = 0; s < 30; s++) {
      const first = generate('Learn', seeded(s))
      expect(generate('Learn', seeded(s), first.row).row).not.toEqual(first.row)
    }
  })
})

describe('curtain: scoring', () => {
  it('uses the shared stars: 3 at par, 2 within two moves, 1 beyond, and at most 2 after a peek', () => {
    expect([starsFor(3, 3, false), starsFor(5, 3, false), starsFor(6, 3, false)]).toEqual([3, 2, 1])
    expect([starsFor(3, 3, true), starsFor(6, 3, true)]).toEqual([2, 1])
  })

  it('gives more XP on harder levels and for 3 stars, and tags levels', () => {
    expect([xpForBoard('Learn', 2), xpForBoard('Easy', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 100, 120])
    expect(levelKey('Easy')).toBe('curtain:Easy')
  })
})
