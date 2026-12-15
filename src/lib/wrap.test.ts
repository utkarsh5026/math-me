import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  allMoves, apply, generate, hintMove, inverse, isSolved, levelKey, LEVELS, loops, movesLeft, RULES, shift, shiftCost, solvable,
  solve, solvedBoard, starsFor, swapsNeeded, swapsPerSlide, xpForBoard, type Board, type Move,
} from './wrap'

// ---------- an independent model ----------
// The board as a grid of rows; a slide rotates a row or column with array slices;
// parity comes from counting inversions (pairs out of order), not from loops.

const grid = (b: readonly number[], n: number) => Array.from({ length: n }, (_, r) => b.slice(r * n, r * n + n))
const flat = (g: number[][]) => g.flat()
function handSlide(b: readonly number[], n: number, m: Move) {
  const g = grid(b, n)
  const line = m.axis === 'row' ? g[m.index] : g.map(row => row[m.index])
  const moved = m.k === 1 ? [line[n - 1], ...line.slice(0, n - 1)] : [...line.slice(1), line[0]]
  if (m.axis === 'row') g[m.index] = moved
  else moved.forEach((t, r) => { g[r][m.index] = t })
  return flat(g)
}
const inversions = (b: readonly number[]) => { let c = 0; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (b[i] > b[j]) c++; return c }
const key = (b: readonly number[]) => b.join(',')

/** Distance from solved for every 3 × 3 board slides can reach, by a plain one-way BFS. */
const TABLE3 = (() => {
  const n = 3, dist = new Map<string, number>([[key(solvedBoard(n)), 0]])
  let frontier = [solvedBoard(n)]
  for (let d = 1; frontier.length; d++) {
    const next: number[][] = []
    for (const b of frontier) for (const m of allMoves(n)) {
      const nb = handSlide(b, n, m), k = key(nb)
      if (!dist.has(k)) { dist.set(k, d); next.push(nb) }
    }
    frontier = next
  }
  return dist
})()

/** Fewest moves by trying every sequence up to `max` moves (iterative deepening). */
function brute(start: readonly number[], n: number, max: number) {
  const ms = allMoves(n)
  const go = (b: readonly number[], left: number): boolean => isSolved(b) || (left > 0 && ms.some(m => go(handSlide(b, n, m), left - 1)))
  for (let d = 0; d <= max; d++) if (go(start, d)) return d
  return null
}
const scramble = (n: number, steps: number, seed: number) => {
  const r = seeded(seed), ms = allMoves(n)
  let b = solvedBoard(n)
  for (let i = 0; i < steps; i++) b = handSlide(b, n, ms[Math.floor(r() * ms.length)])
  return b
}
const runMoves = (b: readonly number[], n: number, ms: readonly Move[]) => ms.reduce((x, m) => handSlide(x, n, m), b.slice())

// ---------- moves ----------

describe('slides', () => {
  it('shift matches rotating the line by hand, for every move on every size', () => {
    for (const n of [2, 3, 4, 5]) {
      const b = scramble(n, 9, n)
      for (const m of allMoves(n)) expect(apply(b, n, m)).toEqual(handSlide(b, n, m))
    }
  })
  it('a shift of k cells is k single moves, and n cells is no change', () => {
    const b = scramble(4, 7, 3)
    expect(shift(b, 4, 'row', 2, 3)).toEqual(runMoves(b, 4, [1, 2, 3].map(() => ({ axis: 'row', index: 2, k: 1 }))))
    expect(shift(b, 4, 'col', 1, -2)).toEqual(runMoves(b, 4, [1, 2].map(() => ({ axis: 'col', index: 1, k: -1 }))))
    expect(shift(b, 4, 'row', 0, 4)).toEqual(b)
  })
  it('lists each line both ways, and inverse undoes a move', () => {
    expect(allMoves(3)).toHaveLength(12)
    expect(allMoves(5)).toHaveLength(20)
    const b = scramble(5, 6, 1)
    for (const m of allMoves(5)) expect(apply(apply(b, 5, m), 5, inverse(m))).toEqual(b)
  })
  it('counts a shift as the shorter way round', () => {
    expect([0, 1, 2, 3, 4].map(k => shiftCost(3, k))).toEqual([0, 1, 1, 0, 1])
    expect([0, 1, 2, 3, -1, -2].map(k => shiftCost(4, k))).toEqual([0, 1, 2, 1, 1, 2])
    expect(shiftCost(5, -7)).toBe(2)
  })
})

// ---------- the parity idea ----------

describe('swaps and parity', () => {
  it('reads the loops of a board (the worked example: 5 2 9 / 8 1 6 / 4 3 7)', () => {
    const b = [5, 2, 9, 8, 1, 6, 4, 3, 7].map(t => t - 1)
    expect(loops(b).map(l => l.length).sort()).toEqual([2, 5])
    expect(swapsNeeded(b)).toBe(5)
    expect(loops(solvedBoard(3))).toEqual([])
  })
  it('the swap count always has the parity of the inversion count', () => {
    for (let s = 0; s < 200; s++) {
      const r = seeded(s), b = solvedBoard(4)
      for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] }
      expect(swapsNeeded(b) % 2).toBe(inversions(b) % 2)
    }
  })
  it('a slide is n − 1 swaps: it keeps the parity on odd boards and flips it on even ones', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      expect(swapsPerSlide(n)).toBe(n - 1)
      const b = scramble(n, 11, 7 * n)
      for (const m of allMoves(n)) expect((inversions(handSlide(b, n, m)) - inversions(b)) % 2 === 0).toBe(n % 2 === 1)
    }
  })
  it('on 3 × 3 slides reach exactly the even half: all 9!/2 boards, and no odd one', () => {
    expect(TABLE3.size).toBe(181440)
    for (const k of TABLE3.keys()) if (inversions(k.split(',').map(Number)) % 2) throw new Error(`odd board reached: ${k}`)
  })
  it('solvable: always on even boards, on odd ones exactly when the swap count is even', () => {
    const odd = [1, 0, 2, 3, 4, 5, 6, 7, 8]
    expect(solvable(odd, 3)).toBe(false)
    expect(solvable(solvedBoard(3), 3)).toBe(true)
    const odd4 = [1, 0, ...solvedBoard(4).slice(2)]
    expect(solvable(odd4, 4)).toBe(true)
    expect(solve(odd4, 4)?.moves.length).toBeGreaterThan(0)
  })
})

// ---------- exact par ----------

describe('solve', () => {
  it('matches a plain BFS over the whole 3 × 3 space, and its moves really sort the board', () => {
    for (let s = 0; s < 120; s++) {
      const b = scramble(3, 3 + (s % 9), s), sol = solve(b, 3)!
      expect(sol.par).toBe(TABLE3.get(key(b)))
      expect(sol.moves).toHaveLength(sol.par)
      expect(isSolved(runMoves(b, 3, sol.moves))).toBe(true)
    }
  })
  it('matches brute force on small 4 × 4 and 5 × 5 scrambles', () => {
    for (let s = 0; s < 12; s++) {
      for (const n of [4, 5]) {
        const b = scramble(n, 1 + (s % 4), 100 * n + s), sol = solve(b, n)!
        expect(sol.par).toBe(brute(b, n, 4))
        expect(isSolved(runMoves(b, n, sol.moves))).toBe(true)
      }
    }
  })
  it('gives 0 for a solved board, and null for an impossible one or one past maxDepth', () => {
    expect(solve(solvedBoard(5), 5)).toEqual({ par: 0, moves: [] })
    expect(solve([1, 0, 2, 3, 4, 5, 6, 7, 8], 3)).toBeNull()
    const far = [...TABLE3].find(([, d]) => d === 8)![0].split(',').map(Number)
    expect(solve(far, 3, 7)).toBeNull()
    expect(solve(far, 3, 8)?.par).toBe(8)
    expect(solve(scramble(3, 8, 5), 3, 0)).toBeNull()
  })
})

// ---------- boards ----------

describe('generate', () => {
  it('keeps every level to its size and par range, with par checked independently on 3 × 3', () => {
    for (const level of ['Learn', 'Easy', 'Medium'] as const) {
      const { n, par: [lo, hi] } = RULES[level]
      for (let s = 0; s < 40; s++) {
        const b = generate(level, seeded(s))
        expect(b.n).toBe(n)
        expect([...b.tiles].sort((x, y) => x - y)).toEqual(solvedBoard(n))
        expect(isSolved(b.tiles)).toBe(false)
        if (b.par === null) continue
        expect(b.par).toBeGreaterThanOrEqual(lo)
        expect(b.par).toBeLessThanOrEqual(hi)
        expect(isSolved(runMoves(b.tiles, n, b.solution))).toBe(true)
        if (n === 3) expect(b.par).toBe(TABLE3.get(key(b.tiles)))
      }
    }
  })
  it('deals Hard 5 × 5 boards in range whose solution sorts them', () => {
    for (let s = 0; s < 6; s++) {
      const b = generate('Hard', seeded(s)), [lo, hi] = RULES.Hard.par
      expect(b.n).toBe(5)
      const base = b.swapped ? b.tiles.map((t, i) => (i === b.swapped![0] ? b.tiles[b.swapped![1]] : i === b.swapped![1] ? b.tiles[b.swapped![0]] : t)) : b.tiles
      expect(isSolved(runMoves(base, 5, b.solution))).toBe(true)
      expect(b.solution.length).toBeGreaterThanOrEqual(lo)
      expect(b.solution.length).toBeLessThanOrEqual(hi)
    }
  }, 30000)
  it('makes impossible boards only on Easy and Hard, about a quarter of them, each with an odd swap count', () => {
    for (const level of LEVELS) {
      const boards = Array.from({ length: level === 'Hard' ? 8 : level === 'Medium' ? 40 : 120 }, (_, s) => generate(level, seeded(1000 + s)))
      const cant = boards.filter(b => b.par === null)
      for (const b of cant) {
        expect(inversions(b.tiles) % 2).toBe(1)
        expect(solvable(b.tiles, b.n)).toBe(false)
        expect(b.swapped).not.toBeNull()
      }
      for (const b of boards.filter(x => x.par !== null)) expect(inversions(b.tiles) % 2 === 0 || b.n % 2 === 0).toBe(true)
      if (RULES[level].impossible === 0) expect(cant).toHaveLength(0)
      else if (level === 'Easy') { expect(cant.length).toBeGreaterThan(15); expect(cant.length).toBeLessThan(50) }
    }
    expect(RULES.Learn.impossible).toBe(0)
    expect(RULES.Medium.impossible).toBe(0)
  }, 30000)
  it('is fixed for a fixed seed, and never deals the board to avoid', () => {
    expect(generate('Easy', seeded(42))).toEqual(generate('Easy', seeded(42)))
    const first = generate('Learn', seeded(9))
    for (let s = 0; s < 30; s++) expect(generate('Learn', seeded(9), first).tiles).not.toEqual(first.tiles)
  })
})

describe('hints and the wrong-claim count', () => {
  const easy = (tiles: number[], solution: Move[] = []): Board => ({ level: 'Easy', n: 3, tiles, par: TABLE3.get(key(tiles)) ?? null, solution, swapped: null })
  it('points at a move that brings a nearby board one step closer', () => {
    for (let s = 0; s < 30; s++) {
      const b = scramble(3, 6, 500 + s), d = TABLE3.get(key(b))!
      if (d === 0 || d > RULES.Easy.par[1]) continue
      const m = hintMove(easy(b), b, [])!
      expect(TABLE3.get(key(handSlide(b, 3, m)))).toBe(d - 1)
      expect(movesLeft(easy(b), b)).toBe(d)
    }
  })
  it('falls back to taking back the last move when the board is beyond par range', () => {
    const far = [...TABLE3].find(([, d]) => d === 8)![0].split(',').map(Number)
    const last: Move = { axis: 'col', index: 2, k: 1 }
    expect(hintMove(easy(far), far, [last])).toEqual({ axis: 'col', index: 2, k: -1 })
    const sol: Move = { axis: 'row', index: 0, k: -1 }
    expect(hintMove(easy(far, [sol]), far, [])).toEqual(sol)
    expect(hintMove(easy(far), far, [])).toBeNull()
    expect(movesLeft(easy(far), far)).toBeNull()
  })
  it('has no move on a solved board or one that can’t be done', () => {
    expect(hintMove(easy(solvedBoard(3)), solvedBoard(3), [])).toBeNull()
    const odd = [1, 0, 2, 3, 4, 5, 6, 7, 8]
    expect(hintMove(easy(odd), odd, [])).toBeNull()
    expect(movesLeft(easy(odd), odd)).toBeNull()
  })
})

describe('scoring', () => {
  it('uses the shared stars and XP rules, with 20/40/70 by level', () => {
    expect(starsFor(6, 6, false)).toBe(3)
    expect(starsFor(8, 6, false)).toBe(2)
    expect(starsFor(9, 6, false)).toBe(1)
    expect(starsFor(0, null, true)).toBe(2)
    expect([xpForBoard('Learn', 1), xpForBoard('Easy', 3), xpForBoard('Medium', 2), xpForBoard('Hard', 3)]).toEqual([30, 70, 70, 120])
    expect(levelKey('Hard')).toBe('wrap:Hard')
  })
})
