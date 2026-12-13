import { describe, expect, it } from 'vitest'
import { bestKey, columns, moundRows, moundSpot, deal, heapOf, isCold, isEmpty, LEVEL, LEVELS, moves, nimSum, piMove, taken, winningMoves, xpForWin, type Heaps } from './nim'
import { seeded } from './rng'

// Independent helpers: who wins with perfect play, by trying every line of play to the end.
function firstPlayerWins(h: number[], memo = new Map<string, boolean>()): boolean {
  const key = [...h].sort((a, b) => a - b).join()
  const hit = memo.get(key)
  if (hit !== undefined) return hit
  let win = false
  for (let i = 0; i < h.length && !win; i++) for (let v = 0; v < h[i] && !win; v++) {
    const next = h.slice(); next[i] = v
    if (!firstPlayerWins(next, memo)) win = true
  }
  memo.set(key, win)
  return win
}
/** Every list of `count` heaps from 0 to max. */
function allHeaps(count: number, max: number): number[][] {
  let out: number[][] = [[]]
  for (let i = 0; i < count; i++) out = out.flatMap(h => Array.from({ length: max + 1 }, (_, v) => [...h, v]))
  return out
}
/** "Every 8-4-2-1 column even", counted column by column rather than with XOR. */
const columnsEven = (h: Heaps) => [8, 4, 2, 1].every(c => h.filter(v => Math.floor(v / c) % 2 === 1).length % 2 === 0)

describe('moves', () => {
  it('take at least one candy from exactly one heap', () => {
    for (const h of allHeaps(3, 5)) {
      const ms = moves(h)
      expect(ms).toHaveLength(h.reduce((a, b) => a + b, 0))
      for (const m of ms) {
        const changed = h.map((v, i) => v - m[i]).filter(d => d !== 0)
        expect(changed).toHaveLength(1)
        expect(changed[0]).toBeGreaterThan(0)
        expect(m.every(v => v >= 0)).toBe(true)
        expect(taken(h, m)).toBe(changed[0])
        expect(h[heapOf(h, m)] - m[heapOf(h, m)]).toBe(changed[0])
      }
    }
  })
  it('list the smallest take first, leftmost heap first', () => {
    expect(moves([2, 1])).toEqual([[1, 1], [2, 0], [0, 1]])
    for (const h of allHeaps(3, 4)) {
      const t = moves(h).map(m => taken(h, m))
      expect(t).toEqual([...t].sort((a, b) => a - b))
    }
  })
  it('run out only when every heap is empty', () => {
    for (const h of allHeaps(3, 3)) expect(moves(h).length === 0).toBe(isEmpty(h))
  })
})

describe('cold positions', () => {
  it('are exactly where the XOR is zero, which is every column even', () => {
    for (const h of allHeaps(4, 9)) expect(nimSum(h) === 0).toBe(columnsEven(h))
  })
  it('are exactly the positions the player to move loses, by full search', () => {
    const memo = new Map<string, boolean>()
    for (const h of [...allHeaps(3, 7), ...allHeaps(4, 9).filter((_, i) => i % 7 === 0)]) expect(isCold(h)).toBe(!firstPlayerWins(h, memo))
  })
  it("can't move to each other, and every other position moves to one", () => {
    for (const h of allHeaps(4, 6)) {
      if (isCold(h)) expect(winningMoves(h)).toEqual([])
      else expect(winningMoves(h).length).toBeGreaterThan(0)
    }
  })
  it('shows only the columns a level needs', () => {
    expect(columns(5)).toEqual([4, 2, 1])
    expect(columns(7)).toEqual([4, 2, 1])
    expect(columns(9)).toEqual([8, 4, 2, 1])
  })
})

describe('Pi', () => {
  it('always plays a winning move when it has one and never slips', () => {
    for (const h of allHeaps(3, 6)) {
      if (isEmpty(h)) continue
      const m = piMove(h, 0)!
      expect(moves(h).some(x => x.join() === m.join())).toBe(true)
      expect(isCold(m)).toBe(!isCold(h))
    }
  })
  it('takes the smallest move when it slips or has no winning move', () => {
    expect(piMove([1, 2, 3], 0)).toEqual([0, 2, 3]) // cold: no winning move
    expect(piMove([3, 5, 7], 1)).toEqual([2, 5, 7]) // always slips
    expect(piMove([3, 5, 7], 0)).toEqual([2, 5, 7]) // and here the smallest move happens to win
    expect(piMove([3, 4, 5], 0)).toEqual([1, 4, 5])
  })
  it('slips only when the roll is below the slip chance', () => {
    expect(piMove([3, 4, 5], 0.5, () => 0.49)).toEqual([2, 4, 5])
    expect(piMove([3, 4, 5], 0.5, () => 0.5)).toEqual([1, 4, 5])
  })
  it('has nothing to play when the heaps are empty', () => {
    expect(piMove([0, 0, 0], 0)).toBeNull()
  })
})

describe('deals', () => {
  it('fit the level, warm for a normal duel and cold for a tricky one', () => {
    const rng = seeded(5)
    for (const l of LEVELS) {
      const { heaps, max } = LEVEL[l]
      for (let i = 0; i < 300; i++) for (const tricky of [false, true]) {
        const h = deal(l, tricky, rng)
        expect(h).toHaveLength(heaps)
        expect(h.every(v => v >= 1 && v <= max)).toBe(true)
        expect(isCold(h)).toBe(tricky)
      }
    }
  })
  it('are the same for the same seed', () => {
    expect(deal('Medium', false, seeded(3))).toEqual(deal('Medium', false, seeded(3)))
    expect(deal('Hard', true, seeded(42))).toEqual(deal('Hard', true, seeded(42)))
  })
  it('can always be won by moving first, even against a Pi that never slips', () => {
    const rng = seeded(9)
    for (let i = 0; i < 100; i++) {
      let h: number[] = deal('Hard', false, rng)
      for (;;) {
        h = winningMoves(h)[0]
        if (isEmpty(h)) break
        h = piMove(h, 0)!
        expect(isEmpty(h)).toBe(false)
      }
    }
  })
})

describe('mounds', () => {
  it('stack in rows of 3 and 2, every candy resting on the row below', () => {
    expect(Array.from({ length: 9 }, (_, i) => moundSpot(i))).toEqual([
      { half: 0, row: 0 }, { half: 2, row: 0 }, { half: 4, row: 0 },
      { half: 1, row: 1 }, { half: 3, row: 1 },
      { half: 0, row: 2 }, { half: 2, row: 2 }, { half: 4, row: 2 },
      { half: 1, row: 3 },
    ])
    for (let n = 1; n <= 9; n++) {
      const spots = Array.from({ length: n }, (_, i) => moundSpot(i))
      expect(new Set(spots.map(p => `${p.half},${p.row}`)).size).toBe(n)
      for (const p of spots) if (p.row > 0) {
        const below = spots.filter(q => q.row === p.row - 1 && Math.abs(q.half - p.half) === 1)
        expect(below.length).toBeGreaterThan(0)
      }
    }
  })
  it('needs as many rows as the top candy is high', () => {
    expect([0, 1, 3, 4, 5, 6, 8, 9].map(moundRows)).toEqual([0, 1, 1, 2, 2, 3, 3, 4])
  })
})

describe('levels and scoring', () => {
  it('keeps the heap counts, sizes and slip chances', () => {
    expect(LEVELS).toEqual(['Easy', 'Medium', 'Hard'])
    expect(LEVEL).toEqual({ Easy: { heaps: 3, max: 5, slip: 1 / 3 }, Medium: { heaps: 3, max: 7, slip: 1 / 6 }, Hard: { heaps: 4, max: 9, slip: 0 } })
  })
  it('gives XP by level, with a bonus for winning without coaching', () => {
    expect(LEVELS.map(l => [xpForWin(l, false), xpForWin(l, true)])).toEqual([[70, 50], [90, 70], [120, 100]])
  })
  it('saves the best streak per level', () => {
    expect(bestKey('Easy')).toBe('nim:Easy')
  })
})
