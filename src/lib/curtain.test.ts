import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { apply, applyAll, between, distances, generate, isSorted, LEVELS, levelKey, moveLabel, movesFor, TRICK_MOVES, pool, RULES, shuffleShow, solve, sortedRow, starsFor, undoes, xpForBoard, type Move } from './curtain'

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
/** Fewest moves from `row` forward to `to` (the sorted row by default). */
function bruteMoves(row: number[], to: readonly number[] = sortedRow(row.length)): number {
  const n = row.length, goal = to.join(), seen = new Set([row.join()])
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

  it('has exact par on all 5,040 rows of 7 cards (Expert): a certificate on every row, and brute force on a sample', () => {
    // d is the true distance when: sorted is 0; every other row has a move (written by hand) to a row one
    // closer, so it can be sorted in d moves; and no move ever gets more than one closer, so it can't be done in fewer.
    const d = distances(7)
    expect(d.size).toBe(5040)
    expect(d.get(sortedRow(7).join())).toBe(0)
    for (const row of allRows(7)) {
      const at = d.get(row.join())!, next = movesFor(7).map(m => d.get(handMove(row, m).join())!)
      for (const v of next) expect(v).toBeGreaterThanOrEqual(at - 1)
      if (at > 0) expect(next).toContain(at - 1)
    }
    const rng = seeded(77)
    for (let t = 0; t < 12; t++) {
      const row = allRows(7)[Math.floor(rng() * 5040)], path = solve(row)
      expect(path).toHaveLength(bruteMoves(row))
      expect(isSorted(applyAll(row, path))).toBe(true)
    }
  })

  it('Expert deals 7 cards with par 4–6: 3,188 rows in range, and the worst 7-card row needs 8', () => {
    expect(RULES.Expert).toEqual({ n: 7, par: [4, 6] })
    expect(pool('Expert')).toHaveLength(3188)
    expect(Math.max(...distances(7).values())).toBe(8)
  })

  it('sorts the example from the roadmap in two moves: Reverse, then one swap', () => {
    expect(solve([5, 4, 3, 1, 2])).toHaveLength(2)
    expect(solve([1, 2, 3, 4, 5])).toEqual([])
  })
})

describe("curtain: Ip's trick", () => {
  it('knows which move cancels the one before it', () => {
    expect(undoes({ k: 'swap', i: 1 }, { k: 'swap', i: 1 })).toBe(true)
    expect(undoes({ k: 'swap', i: 1 }, { k: 'swap', i: 2 })).toBe(false)
    expect(undoes({ k: 'rev' }, { k: 'rev' })).toBe(true)
    expect(undoes({ k: 'left' }, { k: 'right' })).toBe(true)
    expect(undoes({ k: 'right' }, { k: 'left' })).toBe(true)
    expect(undoes({ k: 'left' }, { k: 'left' })).toBe(false)
    for (const n of [4, 5, 6]) for (const a of movesFor(n)) for (const b of movesFor(n)) {
      const row = sortedRow(n)
      expect(undoes(a, b), `${moveLabel(a)} then ${moveLabel(b)}`).toBe(applyAll(row, [a, b]).join() === row.join())
    }
  })

  it('measures the fewest moves between any two rows, matching a forward brute-force search', () => {
    for (const n of [3, 4]) for (const a of allRows(n)) for (const b of allRows(n)) expect(between(a, b)).toBe(bruteMoves(a, b))
    const rng = seeded(11)
    for (let t = 0; t < 40; t++) {
      const a = generate('Hard', rng).shown, b = generate('Hard', rng).row
      expect(between([...a], [...b])).toBe(bruteMoves([...a], b))
    }
  })

  it('makes a trick of k moves with no move undoing the last, that is a shortest way to the row it makes', () => {
    const rng = seeded(3)
    for (const n of [4, 5, 6, 7]) for (const k of n === 7 ? [1, 2, 3, 4] : [1, 2, 3]) for (let t = 0; t < (n === 7 ? 8 : 25); t++) {
      const start = generate(n === 4 ? 'Learn' : n === 5 ? 'Easy' : n === 6 ? 'Hard' : 'Expert', rng).shown
      const tr = shuffleShow(start, k, rng)!
      expect(tr.trick).toHaveLength(k)
      expect(applyAll(start, tr.trick)).toEqual(tr.row)
      expect(bruteMoves([...start], tr.row)).toBe(k)
      for (let i = 1; i < k; i++) expect(undoes(tr.trick[i - 1], tr.trick[i])).toBe(false)
      expect(isSorted(tr.row)).toBe(false)
    }
  })

  it('gives up with null when no trick can fit', () => {
    expect(shuffleShow([2, 1, 3], 1, seeded(1), () => false, 20)).toBeNull()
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
        expect(pool(level)).toContain(b.shown.join())
        expect(b.trick).toHaveLength(TRICK_MOVES[level])
        expect(applyAll(b.shown, b.trick)).toEqual(b.row)
        expect(between(b.shown, b.row)).toBe(TRICK_MOVES[level])
      }
    })
  }

  it('deals Expert rows fast: 200 boards well under a second', () => {
    distances(7)
    const rng = seeded(9), t0 = performance.now()
    for (let t = 0; t < 200; t++) generate('Expert', rng)
    expect(performance.now() - t0).toBeLessThan(1000)
  })

  it('gives the same board for the same seed, and never shows the row it was asked to avoid', () => {
    expect(generate('Hard', seeded(5))).toEqual(generate('Hard', seeded(5)))
    for (let s = 0; s < 30; s++) {
      const first = generate('Learn', seeded(s))
      expect(generate('Learn', seeded(s), first.shown).shown).not.toEqual(first.shown)
    }
  })
})

describe('curtain: scoring', () => {
  it('uses the shared stars: 3 at par, 2 within two moves, 1 beyond, and at most 2 after a peek', () => {
    expect([starsFor(3, 3, false), starsFor(5, 3, false), starsFor(6, 3, false)]).toEqual([3, 2, 1])
    expect([starsFor(3, 3, true), starsFor(6, 3, true)]).toEqual([2, 1])
  })

  it("gives more XP on harder levels, 10 for each of Ip's moves and more for 3 stars, and tags levels", () => {
    expect(TRICK_MOVES).toEqual({ Learn: 1, Easy: 2, Hard: 3, Expert: 4 })
    expect([xpForBoard('Learn', 2), xpForBoard('Easy', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([40, 80, 130, 150])
    expect([xpForBoard('Expert', 2), xpForBoard('Expert', 3)]).toEqual([190, 210])
    expect(levelKey('Easy')).toBe('curtain:Easy')
  })
})
