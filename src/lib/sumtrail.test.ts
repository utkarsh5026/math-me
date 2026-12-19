import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  builtBoard, collapse, dropRows, fairTotals, fall, hits, huntBoard, HUNT_CAP, isTrail, LADDER_START, LADDER_CLOCK_KEY, LADDER_KEY, ladderBoard, ladderKey, ladderLift, ladderScore,
  ladderStart, N, neighbours, pickTarget, popXp, pops, RANGE, randomBoard, randomTrail, reachable, RUN, rungForWays, rungOf, RUNGS,
  solve, starCap, starsFor, step, touching, trailSum, xpForTarget,
} from './sumtrail'

// Independent helpers: row/column arithmetic written out, and a brute force
// that lists every trail on a small board by growing paths one cell at a time.
const nearIn = (n: number) => (a: number, b: number) =>
  a !== b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1
const near = nearIn(N)

/** Every trail of two or more cells on an n×n board, as [cells, total]. Only for small boards. Kept per board, since the tests ask often. */
const trailCache = new Map<string, [number[], number][]>()
function allTrails(board: number[], n: number): [number[], number][] {
  const key = `${n}:${board}`
  if (!trailCache.has(key)) trailCache.set(key, listTrails(board, n))
  return trailCache.get(key)!
}
function listTrails(board: number[], n: number): [number[], number][] {
  const close = nearIn(n)
  const out: [number[], number][] = []
  let frontier: number[][] = board.map((_, i) => [i])
  while (frontier.length) {
    const next: number[][] = []
    for (const p of frontier) for (let j = 0; j < n * n; j++) {
      if (p.includes(j) || !close(p[p.length - 1], j)) continue
      const q = [...p, j]
      out.push([q, q.reduce((s, c) => s + board[c], 0)])
      next.push(q)
    }
    frontier = next
  }
  return out
}
const setKey = (cells: number[]) => [...cells].sort((a, b) => a - b).join(',')

/** The brute-force answer for one target: par, the distinct longest trails, and the cells in some longest trail. */
function brute(board: number[], n: number, target: number) {
  const making = allTrails(board, n).filter(([, t]) => t === target).map(([c]) => c)
  const par = Math.max(0, ...making.map(c => c.length))
  const longest = making.filter(c => c.length === par)
  return { par, ways: new Set(longest.map(setKey)).size, cells: new Set(longest.flat()) }
}

/**
 * The longest trail on a 4×4 board that makes target, by trying every path.
 * Numbers are at least 1, so a path whose total reaches the target stops there.
 */
function longest4(board: number[], target: number): number {
  const used = Array<boolean>(N * N).fill(false)
  let best = 0
  const walk = (cell: number, len: number, total: number) => {
    if (total === target) { if (len >= 2) best = Math.max(best, len); return }
    if (total > target) return
    used[cell] = true
    for (let j = 0; j < N * N; j++) if (!used[j] && near(cell, j)) walk(j, len + 1, total + board[j])
    used[cell] = false
  }
  for (let i = 0; i < N * N; i++) walk(i, 1, board[i])
  return best
}

const smallBoards = (seed: number, count: number) => {
  const rng = seeded(seed)
  return Array.from({ length: count }, () => randomBoard(rng, 3))
}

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

  it('boards only hold whole numbers from 1 to 9', () => {
    const rng = seeded(1)
    for (let k = 0; k < 300; k++) {
      const b = randomBoard(rng)
      expect(b).toHaveLength(N * N)
      for (const v of b) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(RANGE[0]); expect(v).toBeLessThanOrEqual(RANGE[1]) }
    }
  })

  it('random trails have the asked length and are real trails, and can be told where to start', () => {
    const rng = seeded(2)
    for (let len = 1; len <= 8; len++) for (let k = 0; k < 100; k++) {
      const t = randomTrail(rng, len)
      expect(t).toHaveLength(len)
      expect(isTrail(t)).toBe(true)
    }
    for (let k = 0; k < 100; k++) expect(randomTrail(rng, 4, N, k % 16)[0]).toBe(k % 16)
  })

  it('gravity: in each column the numbers left fall to the bottom in order, and new numbers fill the top', () => {
    const rng = seeded(5)
    for (let k = 0; k < 400; k++) {
      const n = k % 2 ? N : 3
      const board = randomBoard(rng, n)
      const gone = new Set<number>()
      for (let i = 0; i < n * n; i++) if (rng() < 0.35) gone.add(i)
      const { board: next, src } = collapse(rng, board, gone, n)
      expect(src).toEqual(fall(gone, n))
      for (let col = 0; col < n; col++) {
        // Written out column by column, top to bottom.
        const kept: number[] = []
        for (let row = 0; row < n; row++) if (!gone.has(row * n + col)) kept.push(row * n + col)
        const fresh = n - kept.length
        for (let row = 0; row < n; row++) {
          const i = row * n + col
          if (row < fresh) {
            expect(src[i]).toBe(-1)
            expect(dropRows(src, i, n)).toBe(fresh)
          } else {
            expect(src[i]).toBe(kept[row - fresh])
            expect(next[i]).toBe(board[kept[row - fresh]])
          }
          expect(next[i]).toBeGreaterThanOrEqual(RANGE[0])
          expect(next[i]).toBeLessThanOrEqual(RANGE[1])
        }
      }
    }
    // Nothing gone, nothing moves.
    expect(fall([])).toEqual(Array.from({ length: N * N }, (_, i) => i))
  })

  it('twins: the numbers touching a trail that match one of its numbers pop, and nothing else', () => {
    const rng = seeded(6)
    for (let k = 0; k < 400; k++) {
      const board = randomBoard(rng)
      const trail = randomTrail(rng, 2 + (k % 6))
      const want = board.map((_, j) => j).filter(j =>
        !trail.includes(j) && trail.some(c => nearIn(N)(c, j)) && trail.some(c => board[c] === board[j]))
      expect(pops(board, trail)).toEqual(want)
    }
    // 2 3 2 / 5 2 9 / 1 6 2: the line 2-3 pops the 2s that touch it, not the 2 in the far corner.
    expect(pops([2, 3, 2, 5, 2, 9, 1, 6, 2], [0, 1], 3)).toEqual([2, 4])
    expect(pops([2, 3, 2, 5, 2, 9, 1, 6, 2], [0], 3)).toEqual([])
    expect(popXp(3)).toBe(3)
  })

  it('after gravity the next target is still fair: pickTarget works on any settled board', () => {
    const rng = seeded(7)
    let board = randomBoard(rng)
    for (let k = 0; k < 60; k++) {
      const { target } = pickTarget(rng, board, k % 9)
      const s = solve(rng, board, target)
      expect(trailSum(board, s.trail)).toBe(target)
      expect(fairTotals(board, 40).has(target)).toBe(true)
      board = collapse(rng, board, [...s.trail, ...pops(board, s.trail)]).board
    }
  })
})

describe('the ladder', () => {
  it('reachable agrees with brute force on 3×3 boards', () => {
    for (const board of smallBoards(21, 30)) for (let t = 2; t <= 45; t++) {
      expect(reachable(board, t, 3), `${t} on [${board}]`).toBe(allTrails(board, 3).some(([, tot]) => tot === t))
    }
  })

  it('every ladder board holds its target, from 10 up past 60', () => {
    const rng = seeded(8)
    for (let r = 0; r < 4; r++) {
      let board = ladderStart(rng)
      expect(reachable(board, LADDER_START)).toBe(true)
      for (let t = LADDER_START; t < 64; t++) {
        const s = solve(rng, board, t)
        expect(s.par, `${t} on [${board}]`).toBeGreaterThanOrEqual(2)
        const next = ladderBoard(rng, board, [...s.trail, ...pops(board, s.trail)], t + 1)
        expect(reachable(next.board, t + 1)).toBe(true)
        if (next.src) expect(next.src).toEqual(fall([...s.trail, ...pops(board, s.trail)]))
        board = next.board
      }
    }
  })

  it('a built board always holds its target, up to the most a board can hold', () => {
    const rng = seeded(9)
    for (const t of [10, 23, 47, 80, 97, 120, 144]) for (let k = 0; k < 20; k++) {
      const b = builtBoard(rng, t)
      expect(b.every(v => v >= RANGE[0] && v <= RANGE[1])).toBe(true)
      expect(reachable(b, t)).toBe(true)
    }
  })

  it('falls back to a fresh deal, then a built board, when no line can make the target', () => {
    // A source stuck at 0 deals only 1s, and a 2×2 board of 1s adds to at most 4, so 10 never fits.
    const zero = () => 0
    const start = ladderStart(zero, 2)
    expect(reachable(start, LADDER_START, 2)).toBe(true)
    const next = ladderBoard(zero, [1, 1, 1, 1], [0, 1], LADDER_START, 2)
    expect(next.src).toBeNull()
    expect(reachable(next.board, LADDER_START, 2)).toBe(true)
    // Gravity keeps a 2×2 of 1s (at most 4) for 200 tries, then a fresh deal of 9s makes 18 with a pair.
    let calls = 0
    const late = () => (calls++ < 2 * 200 ? 0 : 0.99)
    const fresh = ladderBoard(late, [1, 1, 1, 1], [0, 1], 18, 2)
    expect(fresh).toEqual({ board: [9, 9, 9, 9], src: null })
  })

  it('lifts: a hit goes up, a line of two or more that misses ends the round, one number is just a tap', () => {
    const board = [4, 7, 2, 5, 3, 9, 1, 6, 8, 1, 1, 1, 1, 1, 1, 1]
    expect(ladderLift(board, [0, 1], 11)).toBe('up')
    expect(ladderLift(board, [0, 1], 12)).toBe('miss')
    expect(ladderLift(board, [0], 12)).toBe('none')
    expect(ladderScore(LADDER_START)).toBe(0)
    expect(ladderScore(LADDER_START + 1)).toBe(LADDER_START)
    expect(ladderScore(31)).toBe(30)
    expect(ladderKey(false)).toBe(LADDER_KEY)
    expect(ladderKey(true)).toBe(LADDER_CLOCK_KEY)
  })
})

describe('the exact search, against brute force on 3×3 boards', () => {
  const boards = [...smallBoards(11, 40), [1, 1, 1, 1, 1, 1, 1, 1, 1], [9, 9, 9, 9, 9, 9, 9, 9, 9], [1, 9, 1, 9, 1, 9, 1, 9, 1]]

  it('par, the number of different longest trails and the cells no longest trail uses are all exact', () => {
    let checked = 0
    for (const board of boards) {
      const totals = new Set(allTrails(board, 3).map(([, t]) => t))
      for (const target of [...totals, 0, 1, 200]) {
        const b = brute(board, 3, target)
        const s = solve(seeded(target), board, target, 3)
        expect(s.par, `${target} on [${board}]`).toBe(b.par)
        expect(s.parWays).toBe(b.ways)
        expect(s.dead).toEqual(board.map((_, i) => i).filter(i => !b.cells.has(i)))
        if (b.par) {
          expect(isTrail(s.trail, 3)).toBe(true)
          expect(s.trail).toHaveLength(b.par)
          expect(trailSum(board, s.trail)).toBe(target)
        } else expect(s.trail).toEqual([])
        checked++
      }
    }
    expect(checked).toBeGreaterThan(500)
  })

  it('a fair total is made by three or more numbers, by no pair and no single number, with the right count of longest trails', () => {
    for (const board of boards) {
      const all = allTrails(board, 3)
      const pairs = new Set(all.filter(([c]) => c.length === 2).map(([, t]) => t))
      const triples = new Set(all.filter(([c]) => c.length >= 3).map(([, t]) => t))
      const want = [...triples].filter(t => t <= 30 && !pairs.has(t) && !board.includes(t)).sort((a, b) => a - b)
      const got = fairTotals(board, 30, 3)
      expect([...got.keys()].sort((a, b) => a - b)).toEqual(want)
      for (const [t, w] of got) expect(w).toBe(brute(board, 3, t).ways)
    }
  })

  it('a trail and the same cells in another order are one longest trail, not several', () => {
    // 1 1 1 / 1 1 1 / 1 1 1: the only trail making 9 uses all nine cells, in many orders.
    const s = solve(seeded(1), [1, 1, 1, 1, 1, 1, 1, 1, 1], 9, 3)
    expect(s.par).toBe(9)
    expect(s.parWays).toBe(1)
    expect(s.dead).toEqual([])
  })

  it('the trail shown is picked at random among the longest ones and drawn in random order', () => {
    // On a board of 1s, 3 is made by any three touching cells in a row: many sets, each in several orders.
    const board = [1, 1, 1, 1, 1, 1, 1, 1, 1]
    const shown = new Set<string>()
    for (let seed = 0; seed < 200; seed++) shown.add(solve(seeded(seed), board, 3, 3).trail.join(','))
    expect(shown.size).toBeGreaterThan(20)
  })
})

describe('targets for a run', () => {
  it('has ten targets, climbing 3-3-3-1 through the rungs, with the hunt last', () => {
    expect(RUN).toBe(10)
    expect(Array.from({ length: RUN }, (_, k) => rungOf(k))).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3])
    expect(RUNGS[3].ways).toEqual([1, 1])
    // The rungs split every count of longest trails between them, with no gaps or overlaps.
    for (let w = 1; w <= 60; w++) expect(RUNGS.filter(r => w >= r.ways[0] && w <= r.ways[1])).toHaveLength(1)
    expect([1, 2, 3, 4, 10, 11, 500].map(rungForWays)).toEqual([3, 2, 2, 1, 1, 0, 0])
  })

  it('every target is fair: a real trail of three or more makes it, and no single number or touching pair does', () => {
    const rng = seeded(3)
    for (let k = 0; k < 60; k++) {
      const board = randomBoard(rng)
      const { target } = pickTarget(rng, board, k % RUN)
      expect(board).not.toContain(target)
      for (let a = 0; a < N * N; a++) for (let b = a + 1; b < N * N; b++) if (near(a, b)) expect(board[a] + board[b]).not.toBe(target)
      const s = solve(rng, board, target)
      expect(s.par).toBeGreaterThanOrEqual(3)
      expect(isTrail(s.trail)).toBe(true)
      expect(trailSum(board, s.trail)).toBe(target)
    }
  })

  it('par on a real board matches a brute-force search for the longest trail', () => {
    const rng = seeded(4)
    for (let k = 0; k < 15; k++) {
      const board = randomBoard(rng)
      const { target } = pickTarget(rng, board, k % RUN)
      expect(solve(rng, board, target).par, `${target} on [${board}]`).toBe(longest4(board, target))
    }
  })

  it('a target sits on its rung when it says so, and the hunt never goes over 32', () => {
    const rng = seeded(6)
    let onRung = 0
    for (let k = 0; k < 80; k++) {
      const i = k % RUN
      const board = randomBoard(rng)
      const { target, rung } = pickTarget(rng, board, i)
      const s = solve(rng, board, target)
      const r = RUNGS[rung]
      if (rung === rungOf(i)) {
        onRung++
        expect(target).toBeGreaterThanOrEqual(r.target[0])
        expect(target).toBeLessThanOrEqual(r.target[1])
        expect(s.parWays).toBeGreaterThanOrEqual(r.ways[0])
        expect(s.parWays).toBeLessThanOrEqual(r.ways[1])
      }
      if (i === RUN - 1) expect(target).toBeLessThanOrEqual(HUNT_CAP)
    }
    expect(onRung).toBeGreaterThan(60) // most boards have a target on the rung asked for
  })

  it('the hunt is dealt a board where its target has exactly one longest trail, from 22 to 32', () => {
    const rng = seeded(7)
    for (let k = 0; k < 30; k++) {
      const board = huntBoard(rng)
      const { target, rung } = pickTarget(rng, board, RUN - 1)
      expect(rung).toBe(3)
      expect(target).toBeGreaterThanOrEqual(22)
      expect(target).toBeLessThanOrEqual(HUNT_CAP)
      expect(solve(rng, board, target).parWays).toBe(1)
    }
  })

  it('still finds a fair target on boards with no target on any rung', () => {
    const rng = seeded(8)
    for (const board of [Array(16).fill(1), Array(16).fill(9), [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 1]]) {
      for (let k = 0; k < RUN; k++) {
        const { target } = pickTarget(rng, board, k)
        expect(board).not.toContain(target)
        const s = solve(rng, board, target)
        expect(s.par).toBeGreaterThanOrEqual(3)
        expect(trailSum(board, s.trail)).toBe(target)
      }
    }
  })

  it('the same seed gives the same board, target and shown trail', () => {
    const a = seeded(99), b = seeded(99)
    const ba = randomBoard(a), bb = randomBoard(b)
    expect(ba).toEqual(bb)
    const ta = pickTarget(a, ba, 9), tb = pickTarget(b, bb, 9)
    expect(ta).toEqual(tb)
    expect(solve(a, ba, ta.target)).toEqual(solve(b, bb, tb.target))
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
  it('3 stars at par, 2 one short, 1 otherwise', () => {
    expect(starsFor(7, 7)).toBe(3)
    expect(starsFor(6, 7)).toBe(2)
    expect(starsFor(5, 7)).toBe(1)
    expect(starsFor(3, 7)).toBe(1)
  })

  it('hint 1 is free; hint 2 caps a target at 2 stars and hint 3 at 1', () => {
    expect([0, 1, 2, 3].map(starCap)).toEqual([3, 3, 2, 1])
    expect(starsFor(7, 7, 1)).toBe(3)
    expect(starsFor(7, 7, 2)).toBe(2)
    expect(starsFor(7, 7, 3)).toBe(1)
    expect(starsFor(6, 7, 2)).toBe(2)
    expect(starsFor(5, 7, 3)).toBe(1)
  })

  it('pays 5 XP per star, and 10 more for 3 stars', () => {
    expect([1, 2, 3].map(xpForTarget)).toEqual([5, 10, 25])
    expect(RUN * xpForTarget(3)).toBe(250) // a perfect run
  })
})
