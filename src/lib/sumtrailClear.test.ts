import { describe, expect, it } from 'vitest'
import { int, seeded } from './rng'
import {
  around, builtLevel, CLEAR_TARGETS, CLEAR_TIERS, clearLevel, clearMoves, clearSolver, clearStars, clearStats, fullMask, goodLevel, layout,
  MAX_CELLS, touchingAt, trailThrough, twinsAt, type ClearRules, type Shape,
} from './sumtrailClear'

// ---------------------------------------------------------------------------
// An independent brute force. It plays the rules literally on a grid of
// numbers (null for an empty place): it lists every line in drawing order,
// clears it, pops the twins, lets the columns fall, and searches every
// sequence of lines up to a depth. No sets, no bitmasks, no memo.
// ---------------------------------------------------------------------------

type Grid = (number | null)[]
const RULES: ClearRules[] = ['fall', 'still', 'split']

const near = (w: number) => (a: number, b: number) =>
  a !== b && Math.abs(Math.floor(a / w) - Math.floor(b / w)) <= 1 && Math.abs((a % w) - (b % w)) <= 1

/** Every line of two or more numbers adding to exactly the target, in drawing order. */
function lines(g: Grid, w: number, target: number): number[][] {
  const out: number[][] = []
  const close = near(w)
  const grow = (path: number[], sum: number) => {
    if (sum === target) { if (path.length >= 2) out.push(path); return }
    for (let q = 0; q < g.length; q++) {
      if (g[q] === null || path.includes(q) || !close(path[path.length - 1], q)) continue
      if (sum + g[q]! <= target) grow([...path, q], sum + g[q]!)
    }
  }
  g.forEach((v, p) => { if (v !== null && v <= target) grow([p], v) })
  return out
}

/** Clear a line: the line goes, its twins pop (unless split), then the columns fall (only under fall). */
function play(g: Grid, w: number, line: number[], rules: ClearRules): Grid {
  const close = near(w)
  const next = g.slice()
  const vals = line.map(p => g[p])
  if (rules !== 'split') {
    g.forEach((v, q) => {
      if (v !== null && !line.includes(q) && line.some(p => close(p, q)) && vals.includes(v)) next[q] = null
    })
  }
  for (const p of line) next[p] = null
  if (rules !== 'fall') return next
  const h = g.length / w
  const out: Grid = new Array(g.length).fill(null)
  for (let c = 0; c < w; c++) {
    const col: number[] = []
    for (let r = 0; r < h; r++) if (next[r * w + c] !== null) col.push(next[r * w + c]!)
    col.forEach((v, k) => { out[(h - col.length + k) * w + c] = v })
  }
  return out
}

/**
 * Fewest lines that empty the board, trying every sequence; Infinity if none
 * within half the cells (a line takes two or more). Grids already tried at a
 * depth are remembered by their numbers, only to keep it quick.
 */
function bruteFewest(board: Grid, w: number, target: number, rules: ClearRules): number {
  const tried = new Set<string>()
  const can = (g: Grid, depth: number): boolean => {
    if (g.every(v => v === null)) return true
    if (depth === 0) return false
    const key = `${depth}|${g.join(',')}`
    if (tried.has(key)) return false
    tried.add(key)
    return lines(g, w, target).some(l => can(play(g, w, l, rules), depth - 1))
  }
  for (let d = 0; d <= Math.floor(board.length / 2); d++) if (can(board, d)) return d
  return Infinity
}

const deal = (seed: number, n: number, hi: number) => {
  const rng = seeded(seed)
  return Array.from({ length: n }, () => int(rng, 1, hi))
}

/** The numbers on the board now, by place, from the solver's layout. */
const gridOf = (board: number[], left: number, shape: Shape, rules: ClearRules): Grid =>
  layout(left, shape, rules).map(c => (c >= 0 ? board[c] : null))

describe('places', () => {
  it('touch side by side and corner to corner, on any width', () => {
    for (const w of [3, 4]) for (let a = 0; a < w * 3; a++) for (let b = 0; b < w * 3; b++) expect(touchingAt(a, b, w)).toBe(near(w)(a, b))
  })
  it('around lists exactly the touching places', () => {
    const shape = { w: 4, h: 3 }
    for (let p = 0; p < 12; p++) for (let q = 0; q < 12; q++) expect(!!(around(p, shape) & (1 << q))).toBe(touchingAt(p, q, 4))
    expect(around(0, { w: 3, h: 3 })).toBe((1 << 1) | (1 << 3) | (1 << 4))
  })
})

describe('layout', () => {
  const shape = { w: 3, h: 3 }
  it('starts with every number in its own place', () => {
    for (const r of RULES) expect(layout(fullMask(shape), shape, r)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('leaves holes where numbers went, unless they fall', () => {
    const left = fullMask(shape) & ~(1 << 7) & ~(1 << 2)
    expect(layout(left, shape, 'still')).toEqual([0, 1, -1, 3, 4, 5, 6, -1, 8])
    expect(layout(left, shape, 'split')).toEqual([0, 1, -1, 3, 4, 5, 6, -1, 8])
    // Middle column loses its bottom: 1 and 4 fall one row. Right column loses its top: nothing moves.
    expect(layout(left, shape, 'fall')).toEqual([0, -1, -1, 3, 1, 5, 6, 4, 8])
  })
  it('falling keeps each column in order and matches the brute force', () => {
    const rng = seeded(5)
    for (let k = 0; k < 200; k++) {
      const s = { w: 4, h: 3 }, board = Array.from({ length: 12 }, () => int(rng, 1, 9))
      const gone = Array.from({ length: 12 }, (_, i) => i).filter(() => rng() < 0.4)
      const left = gone.reduce((m, c) => m & ~(1 << c), fullMask(s))
      // Brute force: empty the gone places on the grid, then drop each column.
      const g: Grid = board.map((v, i) => (gone.includes(i) ? null : v))
      const fell = play(g, 4, [], 'fall')
      expect(gridOf(board, left, s, 'fall')).toEqual(fell)
    }
  })
})

describe('twins', () => {
  const shape = { w: 3, h: 3 }
  const board = [
    2, 3, 2,
    5, 2, 9,
    3, 1, 7,
  ]
  const at = layout(fullMask(shape), shape, 'fall')
  it('pop numbers touching the trail that equal one of its numbers', () => {
    // The trail 2 (centre) + 1 (below it): the 2s in the top corners touch the centre, so they pop. Nothing touching the 1 is a 1 or a 2.
    const trail = (1 << 4) | (1 << 7)
    expect(twinsAt(board, at, trail, shape, 'fall')).toBe((1 << 0) | (1 << 2))
  })
  it('never pop the trail itself, a lone number, empty places, or anything under split', () => {
    expect(twinsAt(board, at, 1 << 4, shape, 'fall')).toBe(0)
    expect(twinsAt(board, at, (1 << 0) | (1 << 1), shape, 'split')).toBe(0)
    const holes = layout(fullMask(shape) & ~(1 << 2), shape, 'still')
    expect(twinsAt(board, holes, (1 << 4) | (1 << 7), shape, 'still')).toBe(1 << 0)
  })
})

describe('clearMoves', () => {
  it('finds exactly the sets of places the brute force can draw, each once', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const shape = seed % 2 ? { w: 3, h: 3 } : { w: 4, h: 3 }, n = shape.w * shape.h
      const board = deal(seed, n, 6), target = 6 + (seed % 7)
      for (const rules of RULES) {
        const left = seed % 3 ? fullMask(shape) : fullMask(shape) & ~(1 << (seed % n)) & ~(1 << ((seed * 7) % n))
        const g = gridOf(board, left, shape, rules)
        const want = new Set(lines(g, shape.w, target).map(l => l.reduce((m, p) => m | (1 << p), 0)))
        const got = clearMoves(board, left, target, shape, rules)
        expect(new Set(got.map(m => m.trail))).toEqual(want)
        expect(got.length).toBe(want.size)
        for (const mv of got) {
          const path = trailThrough(mv.trail, shape)!
          // What leaves is the same as playing that line on the brute-force grid.
          const after = play(g, shape.w, path, rules === 'fall' ? 'still' : rules)
          const goneByPlace = g.map((v, p) => (v !== null && after[p] === null ? 1 : 0))
          const at = layout(left, shape, rules)
          let gone = 0
          goneByPlace.forEach((x, p) => { if (x) gone |= 1 << at[p] })
          expect(mv.gone).toBe(gone)
          expect(mv.pop & mv.trail).toBe(0)
        }
      }
    }
  })
})

describe('trailThrough', () => {
  it('draws a line through exactly the set, each step touching', () => {
    const shape = { w: 4, h: 3 }
    const path = trailThrough((1 << 0) | (1 << 5) | (1 << 2) | (1 << 1), shape)!
    expect([...path].sort((a, b) => a - b)).toEqual([0, 1, 2, 5])
    path.forEach((p, k) => { if (k) expect(touchingAt(path[k - 1], p, 4)).toBe(true) })
  })
  it('says null when no line covers the set', () => {
    expect(trailThrough((1 << 0) | (1 << 3), { w: 4, h: 3 })).toBeNull()
  })
})

describe('the solver', () => {
  it('matches the brute force on 3×3 boards, under every rule set', () => {
    let finite = 0
    for (let seed = 1; seed <= 40; seed++) {
      const board = deal(seed * 31, 9, seed % 2 ? 6 : 9)
      for (let target = CLEAR_TARGETS[0]; target <= 12; target++) for (const rules of RULES) {
        const par = clearSolver(board, target, { w: 3, h: 3 }, rules).left(fullMask({ w: 3, h: 3 }))
        expect(par).toBe(bruteFewest(board, 3, target, rules))
        if (par < Infinity) finite++
      }
    }
    // Both kinds are checked: boards that clear and boards that can't.
    expect(finite).toBeGreaterThan(100)
    expect(finite).toBeLessThan(40 * 7 * 3)
  })
  it('matches the brute force on 2×4 and 4×2 boards', () => {
    for (let seed = 1; seed <= 30; seed++) for (const shape of [{ w: 2, h: 4 }, { w: 4, h: 2 }]) {
      const board = deal(seed * 7 + shape.w, 8, 6), target = 6 + (seed % 5)
      for (const rules of RULES) expect(clearSolver(board, target, shape, rules).left(fullMask(shape))).toBe(bruteFewest(board, shape.w, target, rules))
    }
  })
  it('matches the brute force on the levels it deals, from every first move', () => {
    const rng = seeded(9)
    for (const rules of RULES) {
      const lv = clearLevel(rng, CLEAR_TIERS[1], rules)
      const shape = { w: lv.w, h: lv.h }, full = fullMask(shape)
      const s = clearSolver(lv.board, lv.target, shape, rules)
      expect(bruteFewest(lv.board, lv.w, lv.target, rules)).toBe(lv.par)
      for (const mv of s.moves(full)) {
        const g = play(gridOf(lv.board, full, shape, rules), lv.w, trailThrough(mv.trail, shape)!, rules)
        expect(1 + s.left(full & ~mv.gone)).toBe(1 + bruteFewest(g, lv.w, lv.target, rules))
      }
    }
  })
  it('best moves are exactly the first moves that keep par', () => {
    const lv = clearLevel(seeded(2), CLEAR_TIERS[2], 'fall')
    const shape = { w: lv.w, h: lv.h }, full = fullMask(shape)
    const s = clearSolver(lv.board, lv.target, shape, 'fall')
    const best = s.best(full)
    expect(best.length).toBeGreaterThan(0)
    for (const mv of s.moves(full)) expect(best.includes(mv)).toBe(1 + s.left(full & ~mv.gone) === lv.par)
    expect(s.positions()).toBeGreaterThan(0)
    expect(s.left(0)).toBe(0)
  })
  it('refuses boards too big for a 16-bit set', () => {
    expect(() => clearSolver(new Array(MAX_CELLS + 1).fill(1), 6, { w: 17, h: 1 }, 'fall')).toThrow()
  })
})

describe('stats', () => {
  it('count first moves that keep par and that strand the board', () => {
    const lv = clearLevel(seeded(4), CLEAR_TIERS[0], 'fall')
    const shape = { w: lv.w, h: lv.h }
    const st = clearStats(lv.board, lv.target, shape, 'fall')
    const s = clearSolver(lv.board, lv.target, shape, 'fall'), full = fullMask(shape)
    const results = s.moves(full).map(mv => 1 + s.left(full & ~mv.gone))
    expect(st).toEqual({
      par: lv.par, plain: lv.board.reduce((a, b) => a + b, 0) / lv.target, firsts: results.length,
      goodFirsts: results.filter(r => r === lv.par).length, deadFirsts: results.filter(r => r === Infinity).length,
    })
  })
})

describe('dealing levels', () => {
  it('every tier deals good levels with exactly its par, under every rule set', () => {
    const rng = seeded(12)
    for (const rules of RULES) for (const tier of CLEAR_TIERS) for (let k = 0; k < 4; k++) {
      const lv = clearLevel(rng, tier, rules)
      expect(lv.board).toHaveLength(tier.w * tier.h)
      expect(lv.board.every(v => v >= 1 && v <= tier.hi)).toBe(true)
      expect(lv.target).toBeGreaterThanOrEqual(CLEAR_TARGETS[0])
      expect(lv.target).toBeLessThanOrEqual(CLEAR_TARGETS[1])
      const st = clearStats(lv.board, lv.target, lv, rules)
      expect(st.par).toBe(tier.par)
      expect(lv.par).toBe(tier.par)
      expect(goodLevel(st, tier.par, rules)).toBe(true)
      // Twins matter: par beats clearing without them (split has no twins, so par is the plain count).
      if (rules === 'split') expect(st.par).toBe(st.plain)
      else expect(st.par).toBeLessThan(st.plain)
    }
  })
  it('is the same level for the same seed', () => {
    expect(clearLevel(seeded(77), CLEAR_TIERS[3], 'fall')).toEqual(clearLevel(seeded(77), CLEAR_TIERS[3], 'fall'))
  })
  it('falls back to a clearable deal, then to a built board', () => {
    // A par no 3×3 board has: every deal misses, so the first clearable one is used.
    const odd = { ...CLEAR_TIERS[0], par: 9 }
    const lv = clearLevel(seeded(3), odd, 'fall', 30)
    expect(lv.par).toBeGreaterThanOrEqual(2)
    expect(lv.par).toBeLessThan(Infinity)
    // No deals at all: the built board.
    for (const rules of RULES) for (const shape of [{ w: 3, h: 3 }, { w: 4, h: 3 }]) {
      const b = clearLevel(seeded(1), { ...CLEAR_TIERS[0], ...shape }, rules, 0)
      expect(b.par).toBeLessThan(Infinity)
      expect(b).toEqual(builtLevel(seeded(1), shape, rules))
      expect(b.board.every(v => v >= 1 && v <= 6)).toBe(true)
    }
  })
})

describe('stars', () => {
  it('3 at par, 2 one over, 1 otherwise', () => {
    expect(clearStars(3, 3)).toBe(3)
    expect(clearStars(4, 3)).toBe(2)
    expect(clearStars(6, 3)).toBe(1)
  })
})
