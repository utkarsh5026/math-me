import { describe, expect, it } from 'vitest'
import { bestKey, coldSquares, deal, distance, isCold, isCorner, LEVEL, LEVELS, MAX_N, moves, piMove, winningMoves, xpForWin, type Pos } from './corner'
import { seeded } from './rng'

// Independent helpers. The cold squares of Wythoff's game, built from the
// classic pairing rule with whole numbers only: a_k is the smallest number not
// used yet, and b_k = a_k + k.
function coldPairs(limit: number): Set<string> {
  const used = new Set<number>(), out = new Set<string>()
  for (let k = 0, a = 0; a < limit; k++) {
    while (used.has(a)) a++
    const b = a + k
    used.add(a); used.add(b)
    out.add(`${a},${b}`); out.add(`${b},${a}`)
  }
  return out
}
/** Who wins with perfect play, by trying every line of play to the end. */
function firstPlayerWins(x: number, y: number, memo = new Map<string, boolean>()): boolean {
  const k = `${x},${y}`
  const hit = memo.get(k)
  if (hit !== undefined) return hit
  let win = false
  for (let d = 1; d <= Math.max(x, y) && !win; d++) {
    if (d <= x && !firstPlayerWins(x - d, y, memo)) win = true
    if (d <= y && !firstPlayerWins(x, y - d, memo)) win = true
    if (d <= x && d <= y && !firstPlayerWins(x - d, y - d, memo)) win = true
  }
  memo.set(k, win)
  return win
}
const all = (n: number): Pos[] => Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n)] as const)

describe('moves', () => {
  it('slides left, down or diagonally down-left, any distance, staying on the board', () => {
    for (const [x, y] of all(MAX_N)) {
      const ms = moves([x, y])
      const want = x + y + Math.min(x, y)
      expect(ms).toHaveLength(want)
      for (const [a, b] of ms) {
        expect(a >= 0 && b >= 0).toBe(true)
        const dx = x - a, dy = y - b
        expect(dx === 0 && dy > 0 || dy === 0 && dx > 0 || dx === dy && dx > 0).toBe(true)
      }
      expect(new Set(ms.map(p => p.join())).size).toBe(ms.length)
    }
  })
  it('lists the smallest steps first', () => {
    expect(moves([2, 1])).toEqual([[1, 1], [2, 0], [1, 0], [0, 1]])
    for (const p of all(MAX_N)) {
      const d = moves(p).map(q => distance(p, q))
      expect(d).toEqual([...d].sort((a, b) => a - b))
    }
  })
  it('has no moves only at the corner', () => {
    for (const p of all(MAX_N)) expect(moves(p).length === 0).toBe(isCorner(p))
  })
})

describe('cold squares', () => {
  it('match the classic pairing rule on the largest board', () => {
    const pairs = coldPairs(MAX_N)
    for (const [x, y] of all(MAX_N)) expect(isCold([x, y])).toBe(pairs.has(`${x},${y}`))
  })
  it('are exactly the squares the player to move loses from, by full search', () => {
    const memo = new Map<string, boolean>()
    for (const [x, y] of all(MAX_N)) expect(isCold([x, y])).toBe(!firstPlayerWins(x, y, memo))
  })
  it("can't reach each other, and every other square reaches one", () => {
    for (const p of all(MAX_N)) {
      if (isCold(p)) expect(winningMoves(p)).toEqual([])
      else expect(winningMoves(p).length).toBeGreaterThan(0)
    }
  })
  it('are listed nearest the corner first, and only those on the board', () => {
    expect(coldSquares(8)).toEqual([[0, 0], [1, 2], [2, 1], [3, 5], [5, 3], [4, 7], [7, 4]])
    for (const l of LEVELS) {
      const n = LEVEL[l].n, list = coldSquares(n)
      expect(list.every(([x, y]) => x < n && y < n && isCold([x, y]))).toBe(true)
      expect(list).toHaveLength(all(n).filter(isCold).length)
    }
  })
  it('refuses squares off the largest board', () => {
    expect(() => isCold([MAX_N, 0])).toThrow(RangeError)
    expect(() => isCold([0, -1])).toThrow(RangeError)
  })
})

describe('Pi', () => {
  it('always plays a winning move when it has one and never slips', () => {
    for (const p of all(MAX_N)) {
      if (isCorner(p)) continue
      const m = piMove(p, 0)!
      expect(moves(p).some(q => q.join() === m.join())).toBe(true)
      expect(isCold(m)).toBe(!isCold(p))
    }
  })
  it('takes the smallest step when it slips or has no winning move', () => {
    expect(piMove([5, 3], 0)).toEqual([4, 3]) // cold: no winning move
    expect(piMove([5, 5], 1)).toEqual([4, 5]) // always slips
    expect(piMove([5, 5], 0)).toEqual([3, 5]) // the nearest cold square, not the corner
  })
  it('slips only when the roll is below the slip chance', () => {
    expect(piMove([4, 4], 0.5, () => 0.49)).toEqual([3, 4])
    expect(piMove([4, 4], 0.5, () => 0.5)).toEqual([0, 0])
  })
  it('has nothing to play at the corner', () => {
    expect(piMove([0, 0], 0)).toBeNull()
  })
})

describe('deals', () => {
  it('start in the far half, warm for a normal duel and cold for a tricky one', () => {
    const rng = seeded(7)
    for (const l of LEVELS) {
      const n = LEVEL[l].n, lo = Math.floor(n / 2)
      for (let i = 0; i < 200; i++) for (const tricky of [false, true]) {
        const p = deal(n, tricky, rng)
        expect(p[0] >= lo && p[0] < n && p[1] >= lo && p[1] < n).toBe(true)
        expect(isCold(p)).toBe(tricky)
      }
    }
  })
  it('are the same for the same seed', () => {
    expect(deal(11, false, seeded(3))).toEqual(deal(11, false, seeded(3)))
    expect(deal(14, true, seeded(42))).toEqual(deal(14, true, seeded(42)))
  })
  it('are always winnable for the player who chooses well, even against a Pi that never slips', () => {
    // Normal start: the player moves first and keeps handing Pi cold squares.
    const rng = seeded(11)
    for (let i = 0; i < 100; i++) {
      let p = deal(14, false, rng)
      for (;;) {
        p = winningMoves(p)[0]
        if (isCorner(p)) break
        p = piMove(p, 0)!
        expect(isCorner(p)).toBe(false)
      }
    }
  })
})

describe('levels and scoring', () => {
  it('keeps the board sizes and slip chances', () => {
    expect(LEVELS).toEqual(['Easy', 'Medium', 'Hard'])
    expect(LEVEL).toEqual({ Easy: { n: 8, slip: 1 / 3 }, Medium: { n: 11, slip: 1 / 6 }, Hard: { n: 14, slip: 0 } })
    expect(Math.max(...LEVELS.map(l => LEVEL[l].n))).toBe(MAX_N)
  })
  it('gives XP by level, with a bonus for winning without coaching', () => {
    expect(LEVELS.map(l => [xpForWin(l, false), xpForWin(l, true)])).toEqual([[70, 50], [90, 70], [120, 100]])
  })
  it('saves the best streak per level', () => {
    expect(bestKey('Hard')).toBe('corner:Hard')
  })
  it('counts the squares a move passes', () => {
    expect(distance([5, 5], [2, 2])).toBe(3)
    expect(distance([5, 5], [5, 1])).toBe(4)
  })
})
