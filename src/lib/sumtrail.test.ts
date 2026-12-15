import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { bestKey, hits, isTrail, N, neighbours, pickTarget, RANGE, randomBoard, randomTrail, refill, step, touching, TRAIL_LEN, trailSum, xpForTrail, type Level } from './sumtrail'

// Independent helpers: row/column arithmetic written out, and a brute-force list of every trail.
const rc = (i: number) => [Math.floor(i / N), i % N] as const
const near = (a: number, b: number) => {
  const [ra, ca] = rc(a), [rb, cb] = rc(b)
  return a !== b && Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1
}
/**
 * Whether some trail of minLen..maxLen cells adds up to target, found by trying every path.
 * Every board number is at least 1, so a path whose total already reaches the target can't
 * grow into it, and the search stops at the first trail that works. (Listing every reachable
 * sum instead was slow enough under coverage to time the test out on CI.)
 */
function canMake(board: number[], target: number, minLen: number, maxLen: number): boolean {
  const used = Array<boolean>(N * N).fill(false)
  const walk = (cell: number, len: number, total: number): boolean => {
    if (len >= minLen && total === target) return true
    if (len === maxLen || total >= target) return false
    used[cell] = true
    for (let j = 0; j < N * N; j++) {
      if (!used[j] && near(cell, j) && walk(j, len + 1, total + board[j])) { used[cell] = false; return true }
    }
    used[cell] = false
    return false
  }
  for (let i = 0; i < N * N; i++) if (walk(i, 1, board[i])) return true
  return false
}
const LEVELS: Level[] = ['small', 'big']

describe('sum trail board', () => {
  it('touching means next to each other, diagonals included, and matches the row/column check for every pair', () => {
    for (let a = 0; a < N * N; a++) for (let b = 0; b < N * N; b++) expect(touching(a, b)).toBe(near(a, b))
    expect(touching(0, 5)).toBe(true) // diagonal
    expect(touching(3, 4)).toBe(false) // end of one row and start of the next
    expect(neighbours(0)).toEqual([1, 4, 5])
    expect(neighbours(5)).toHaveLength(8)
  })

  it('a trail is distinct, touching, on-board cells', () => {
    expect(isTrail([0, 5, 10, 15])).toBe(true)
    expect(isTrail([6])).toBe(true)
    expect(isTrail([])).toBe(false)
    expect(isTrail([0, 2])).toBe(false)
    expect(isTrail([0, 1, 0])).toBe(false)
    expect(isTrail([3, 4])).toBe(false)
    expect(isTrail([15, 16])).toBe(false)
    expect(isTrail([-1, 0])).toBe(false)
    expect(isTrail([0.5, 1])).toBe(false)
  })

  it('boards only hold numbers in the chosen range', () => {
    const rng = seeded(1)
    for (const level of LEVELS) for (let k = 0; k < 200; k++) {
      const b = randomBoard(rng, level)
      expect(b).toHaveLength(N * N)
      for (const v of b) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(RANGE[level][0]); expect(v).toBeLessThanOrEqual(RANGE[level][1]) }
    }
  })

  it('random trails have the asked length and are real trails', () => {
    const rng = seeded(2)
    for (let len = 1; len <= 8; len++) for (let k = 0; k < 100; k++) {
      const t = randomTrail(rng, len)
      expect(t).toHaveLength(len)
      expect(new Set(t).size).toBe(len)
      t.forEach((c, i) => { if (i) expect(near(t[i - 1], c)).toBe(true) })
    }
  })

  it('every target can be made: its trail is real, the right length, and a brute-force search finds the same sum', () => {
    const rng = seeded(3)
    for (const level of LEVELS) for (let k = 0; k < 300; k++) {
      const board = randomBoard(rng, level)
      const { target, trail } = pickTarget(rng, board, level)
      const [lo, hi] = TRAIL_LEN[level]
      expect(trail.length).toBeGreaterThanOrEqual(lo)
      expect(trail.length).toBeLessThanOrEqual(hi)
      trail.forEach((c, i) => { if (i) expect(near(trail[i - 1], c)).toBe(true) })
      expect(trail.reduce((s, i) => s + board[i], 0)).toBe(target)
      expect(canMake(board, target, 2, hi)).toBe(true)
      expect(hits(board, trail, target)).toBe(true)
    }
  })

  it('no single number on the board ever equals the target', () => {
    const rng = seeded(6)
    for (const level of LEVELS) for (let k = 0; k < 500; k++) {
      const board = randomBoard(rng, level)
      const { target } = pickTarget(rng, board, level)
      expect(board).not.toContain(target)
    }
  })

  it('still finds a fair target on boards where most trail totals are already numbers on the board', () => {
    const rng = seeded(7)
    // Every number from 1 to 9 is on these boards, and small totals are common, so random trails often miss.
    const boards = [
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7],
      [1, 1, 1, 1, 1, 9, 1, 1, 1, 1, 1, 1, 2, 3, 4, 5],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 20],
    ]
    for (const board of boards) for (let k = 0; k < 200; k++) {
      const { target, trail } = pickTarget(rng, board, 'small')
      expect(board).not.toContain(target)
      expect(isTrail(trail)).toBe(true)
      expect(trailSum(board, trail)).toBe(target)
    }
  })

  it('when every random trail lands on a number on the board, the target comes from a trail through the biggest number', () => {
    // An rng stuck at 0 always draws the same two-cell trail, cells 0 and 1, whose total (2) is on this board.
    const stuck = () => 0
    const board = [1, 1, 2, 1, 1, 1, 1, 1, 1, 9, 1, 1, 1, 1, 1, 1]
    const { target, trail } = pickTarget(stuck, board, 'small')
    expect(trail[0]).toBe(9)
    expect(isTrail(trail)).toBe(true)
    expect(target).toBe(trailSum(board, trail))
    expect(target).toBeGreaterThan(9)
    expect(board).not.toContain(target)
  })

  it('a trail can be told where to start', () => {
    const rng = seeded(8)
    for (let k = 0; k < 100; k++) {
      const start = k % (N * N)
      const t = randomTrail(rng, 4, N, start)
      expect(t[0]).toBe(start)
      expect(isTrail(t)).toBe(true)
    }
  })

  it('targets stay mental-maths sized', () => {
    const rng = seeded(4)
    for (const level of LEVELS) for (let k = 0; k < 300; k++) {
      const { target } = pickTarget(rng, randomBoard(rng, level), level)
      expect(target).toBeGreaterThanOrEqual(2)
      expect(target).toBeLessThanOrEqual(RANGE[level][1] * TRAIL_LEN[level][1])
    }
  })

  it('refill changes only the cleared cells, and keeps new numbers in range', () => {
    const rng = seeded(5)
    for (const level of LEVELS) for (let k = 0; k < 200; k++) {
      const board = randomBoard(rng, level)
      const cleared = randomTrail(rng, 3)
      const next = refill(rng, board, cleared, level)
      next.forEach((v, i) => {
        if (!cleared.includes(i)) expect(v).toBe(board[i])
        expect(v).toBeGreaterThanOrEqual(RANGE[level][0])
        expect(v).toBeLessThanOrEqual(RANGE[level][1])
      })
    }
  })

  it('the same seed gives the same board and target', () => {
    const a = seeded(99), b = seeded(99)
    const ba = randomBoard(a, 'small'), bb = randomBoard(b, 'small')
    expect(ba).toEqual(bb)
    expect(pickTarget(a, ba, 'small')).toEqual(pickTarget(b, bb, 'small'))
  })
})

describe('drawing a trail', () => {
  // 1 2 3 4
  // 5 6 7 8
  // 9 1 2 3
  // 4 5 6 7
  const board = [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7]

  it('joins a touching cell and keeps the running total', () => {
    expect(step(board, [0], 5, 20)).toEqual({ kind: 'extend', chain: [0, 5], sum: 7 })
    expect(step(board, [0, 5], 10, 20)).toEqual({ kind: 'extend', chain: [0, 5, 10], sum: 9 })
  })

  it('ignores cells that do not touch, are already in the trail, or are the end of it', () => {
    expect(step(board, [0], 2, 20)).toEqual({ kind: 'ignore' })
    expect(step(board, [0, 1, 5], 0, 20)).toEqual({ kind: 'ignore' })
    expect(step(board, [0, 1], 1, 20)).toEqual({ kind: 'ignore' })
    expect(step(board, [], 1, 20)).toEqual({ kind: 'ignore' })
    expect(step(board, [3], 4, 20)).toEqual({ kind: 'ignore' }) // row wrap is not touching
  })

  it('drawing back onto the cell before the end undoes one step', () => {
    expect(step(board, [0, 1, 5], 1, 20)).toEqual({ kind: 'undo', chain: [0, 1] })
  })

  it('passing the target is an overshoot; landing on it is not', () => {
    expect(step(board, [6], 7, 15)).toEqual({ kind: 'extend', chain: [6, 7], sum: 15 })
    expect(step(board, [6], 7, 14)).toEqual({ kind: 'over', chain: [6, 7], sum: 15 })
  })

  it('a hit needs two or more numbers that make the target exactly', () => {
    expect(hits(board, [6, 7], 15)).toBe(true)
    expect(hits(board, [6, 7], 14)).toBe(false)
    expect(hits(board, [8], 9)).toBe(false)
    expect(trailSum(board, [0, 1, 2])).toBe(6)
  })
})

describe('sum trail scoring', () => {
  it('pays 5 XP per number, times the combo multiplier', () => {
    expect(xpForTrail(2, 1)).toBe(10)
    expect(xpForTrail(3, 2)).toBe(15)
    expect(xpForTrail(3, 3)).toBe(30) // x2 from 3 in a row
    expect(xpForTrail(4, 6)).toBe(60) // x3
    expect(xpForTrail(5, 10)).toBe(100) // x4
  })

  it('keeps a separate best per numbers and time setting', () => {
    expect(bestKey('small', 60)).toBe('sumtrail:small:60s')
    expect(bestKey('big', 90)).toBe('sumtrail:big:90s')
    expect(bestKey('small', 0)).toBe('sumtrail:small:calm')
  })
})
