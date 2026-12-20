import { describe, expect, it } from 'vitest'
import { int, seeded } from './rng'
import {
  around, builtLevel, CLEAR_KEY, CLEAR_RUN, CLEAR_TARGETS, CLEAR_TIERS, clearLevel, clearLift, clearMoves, clearSolver, clearStars, clearState, clearStats, clearStep,
  clearXp, fullMask, goodLevel, layout, lineThrough, listOf, maskOf, MAX_CELLS, moveFor, touchingAt, twinsAt, valuesAt,
} from './sumtrailClear'

// ---------------------------------------------------------------------------
// An independent brute force. It plays the rules literally on a grid of
// numbers (null for an empty place): it lists every line in drawing order,
// clears it, pops the twins, lets the columns fall, and tries every sequence
// of lines up to a depth. No sets or bitmasks, no solver code.
// ---------------------------------------------------------------------------

type Grid = (number | null)[]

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

/** The places a line clears before anything falls: the line and its twins. */
function clears(g: Grid, w: number, line: number[]): number[] {
  const close = near(w)
  const vals = line.map(p => g[p])
  const twins = g.flatMap((v, q) => (v !== null && !line.includes(q) && line.some(p => close(p, q)) && vals.includes(v) ? [q] : []))
  return [...line, ...twins]
}

/** Empty those places, then let every column drop to the bottom in order. */
function drop(g: Grid, w: number, gone: number[]): Grid {
  const h = g.length / w
  const out: Grid = new Array(g.length).fill(null)
  for (let c = 0; c < w; c++) {
    const col: number[] = []
    for (let r = 0; r < h; r++) if (!gone.includes(r * w + c) && g[r * w + c] !== null) col.push(g[r * w + c]!)
    col.forEach((v, k) => { out[(h - col.length + k) * w + c] = v })
  }
  return out
}
const play = (g: Grid, w: number, line: number[]) => drop(g, w, clears(g, w, line))

/**
 * Fewest lines that empty the board, trying every sequence; Infinity if none
 * within half the cells (a line takes two or more). Grids already tried at a
 * depth are remembered by their numbers, only to keep it quick.
 */
function bruteFewest(board: Grid, w: number, target: number): number {
  const tried = new Set<string>()
  const can = (g: Grid, depth: number): boolean => {
    if (g.every(v => v === null)) return true
    if (depth === 0) return false
    const key = `${depth}|${g.join(',')}`
    if (tried.has(key)) return false
    tried.add(key)
    return lines(g, w, target).some(l => can(play(g, w, l), depth - 1))
  }
  for (let d = 0; d <= Math.floor(board.length / 2); d++) if (can(board, d)) return d
  return Infinity
}

const deal = (seed: number, n: number, hi: number) => {
  const rng = seeded(seed)
  return Array.from({ length: n }, () => int(rng, 1, hi))
}
const S33 = { w: 3, h: 3 }, S43 = { w: 4, h: 3 }

describe('places', () => {
  it('touch side by side and corner to corner, on any width', () => {
    for (const w of [3, 4]) for (let a = 0; a < w * 3; a++) for (let b = 0; b < w * 3; b++) expect(touchingAt(a, b, w)).toBe(near(w)(a, b))
  })
  it('around lists exactly the touching places', () => {
    for (let p = 0; p < 12; p++) for (let q = 0; q < 12; q++) expect(!!(around(p, S43) & (1 << q))).toBe(touchingAt(p, q, 4))
    expect(around(0, S33)).toBe((1 << 1) | (1 << 3) | (1 << 4))
  })
  it('masks and lists go both ways', () => {
    expect(listOf(maskOf([7, 0, 3]))).toEqual([0, 3, 7])
    expect(listOf(0)).toEqual([])
    expect(fullMask(S43)).toBe(4095)
  })
})

describe('layout and gravity', () => {
  it('starts with every number in its own place', () => {
    expect(layout(fullMask(S33), S33)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('drops each column to the bottom in order', () => {
    // Middle column loses its bottom: its two numbers fall one row. Right column loses its top: nothing moves.
    const left = fullMask(S33) & ~(1 << 7) & ~(1 << 2)
    expect(layout(left, S33)).toEqual([0, -1, -1, 3, 1, 5, 6, 4, 8])
    expect(valuesAt([1, 2, 3, 4, 5, 6, 7, 8, 9], left, S33)).toEqual([1, null, null, 4, 2, 6, 7, 5, 9])
  })
  it('matches the brute force on random boards', () => {
    const rng = seeded(5)
    for (let k = 0; k < 200; k++) {
      const board = Array.from({ length: 12 }, () => int(rng, 1, 9))
      const gone = Array.from({ length: 12 }, (_, i) => i).filter(() => rng() < 0.4)
      const left = gone.reduce((m, c) => m & ~(1 << c), fullMask(S43))
      expect(valuesAt(board, left, S43)).toEqual(drop(board, 4, gone))
    }
  })
})

describe('twins', () => {
  const board = [
    2, 3, 2,
    5, 2, 9,
    3, 1, 7,
  ]
  const at = layout(fullMask(S33), S33)
  it('pop numbers touching the line that equal one of its numbers', () => {
    // The line 2 (centre) + 1 (below it): the 2s in the top corners touch the centre, so they pop. Nothing touching the 1 is a 1 or a 2.
    expect(twinsAt(board, at, (1 << 4) | (1 << 7), S33)).toBe((1 << 0) | (1 << 2))
  })
  it('never pop for a lone number, and never from an empty place', () => {
    expect(twinsAt(board, at, 1 << 4, S33)).toBe(0)
    // With the top-left 2 gone, its place is empty: only the other corner 2 pops.
    const at2 = layout(fullMask(S33) & ~(1 << 0), S33)
    expect(at2[0]).toBe(-1)
    expect(twinsAt(board, at2, (1 << 4) | (1 << 7), S33)).toBe(1 << 2)
  })
  it('moveFor names the cells that leave, line and twins', () => {
    const mv = moveFor(board, fullMask(S33), (1 << 4) | (1 << 7), S33)
    expect(mv).toEqual({ line: (1 << 4) | (1 << 7), pop: (1 << 0) | (1 << 2), gone: (1 << 0) | (1 << 2) | (1 << 4) | (1 << 7) })
  })
})

describe('clearMoves', () => {
  it('finds exactly the sets of places the brute force can draw, each once, with what leaves', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const shape = seed % 2 ? S33 : S43, n = shape.w * shape.h
      const board = deal(seed, n, seed % 3 ? 6 : 9), target = 6 + (seed % 7)
      const left = seed % 3 ? fullMask(shape) : fullMask(shape) & ~(1 << (seed % n)) & ~(1 << ((seed * 7) % n))
      const g = valuesAt(board, left, shape)
      const want = new Set(lines(g, shape.w, target).map(maskOf))
      const got = clearMoves(board, left, target, shape)
      expect(new Set(got.map(m => m.line))).toEqual(want)
      expect(got.length).toBe(want.size)
      const at = layout(left, shape)
      for (const mv of got) {
        const path = lineThrough(mv.line, shape)!
        expect(maskOf(clears(g, shape.w, path).map(p => at[p]))).toBe(mv.gone)
        expect(mv.pop & mv.line).toBe(0)
      }
    }
  })
  it('never counts a single number, even one equal to the target', () => {
    const board = [6, 9, 9, 9, 9, 9, 9, 9, 9]
    expect(clearMoves(board, fullMask(S33), 6, S33)).toEqual([])
  })
})

describe('lineThrough', () => {
  it('draws a line through exactly the set, each step touching', () => {
    const path = lineThrough(maskOf([0, 5, 2, 1]), S43)!
    expect([...path].sort((a, b) => a - b)).toEqual([0, 1, 2, 5])
    path.forEach((p, k) => { if (k) expect(touchingAt(path[k - 1], p, 4)).toBe(true) })
  })
  it('says null when no line covers the set', () => {
    expect(lineThrough(maskOf([0, 3]), S43)).toBeNull()
  })
})

describe('the solver', () => {
  it("matches the brute force on 3×3 boards, both ones that clear and ones that can't", () => {
    let finite = 0, total = 0
    for (let seed = 1; seed <= 40; seed++) {
      const board = deal(seed * 31, 9, seed % 2 ? 6 : 9)
      for (let target = CLEAR_TARGETS[0]; target <= 12; target++) {
        const par = clearSolver(board, target, S33).left(fullMask(S33))
        expect(par).toBe(bruteFewest(board, 3, target))
        total++
        if (par < Infinity) finite++
      }
    }
    expect(finite).toBeGreaterThan(40)
    expect(finite).toBeLessThan(total)
  })
  it('matches the brute force on 2×4 and 4×2 boards', () => {
    for (let seed = 1; seed <= 30; seed++) for (const shape of [{ w: 2, h: 4 }, { w: 4, h: 2 }]) {
      const board = deal(seed * 7 + shape.w, 8, 6), target = 6 + (seed % 5)
      expect(clearSolver(board, target, shape).left(fullMask(shape))).toBe(bruteFewest(board, shape.w, target))
    }
  })
  it('matches the brute force from every first line of dealt levels', () => {
    const rng = seeded(9)
    for (const tier of CLEAR_TIERS.slice(0, 2)) {
      const lv = clearLevel(rng, tier)
      const shape = { w: lv.w, h: lv.h }, full = fullMask(shape)
      const s = clearSolver(lv.board, lv.target, shape)
      expect(bruteFewest(lv.board, lv.w, lv.target)).toBe(lv.par)
      for (const mv of s.moves(full)) {
        const g = play(valuesAt(lv.board, full, shape), lv.w, lineThrough(mv.line, shape)!)
        expect(s.left(full & ~mv.gone)).toBe(bruteFewest(g, lv.w, lv.target))
      }
    }
  })
  it('best moves are exactly the first lines that keep par', () => {
    const lv = clearLevel(seeded(2), CLEAR_TIERS[2])
    const shape = { w: lv.w, h: lv.h }, full = fullMask(shape)
    const s = clearSolver(lv.board, lv.target, shape)
    const best = s.best(full)
    expect(best.length).toBeGreaterThan(0)
    for (const mv of s.moves(full)) expect(best.includes(mv)).toBe(1 + s.left(full & ~mv.gone) === lv.par)
    expect(s.left(0)).toBe(0)
  })
  it('refuses boards too big for a 16-bit set', () => {
    expect(() => clearSolver(new Array(MAX_CELLS + 1).fill(1), 6, { w: 17, h: 1 })).toThrow()
  })
})

describe('stats', () => {
  it('count the first lines that keep par and the ones that strand the board', () => {
    const lv = clearLevel(seeded(4), CLEAR_TIERS[0])
    const shape = { w: lv.w, h: lv.h }, full = fullMask(shape)
    const st = clearStats(lv.board, lv.target, shape)
    const s = clearSolver(lv.board, lv.target, shape)
    const results = s.moves(full).map(mv => 1 + s.left(full & ~mv.gone))
    expect(st).toEqual({
      par: lv.par, plain: lv.board.reduce((a, b) => a + b, 0) / lv.target, firsts: results.length,
      goodFirsts: results.filter(r => r === lv.par).length, deadFirsts: results.filter(r => r === Infinity).length,
    })
  })
})

describe('dealing levels', () => {
  it('a run is the four tiers, growing from 3×3 to 4×3', () => {
    expect(CLEAR_RUN).toBe(4)
    expect(CLEAR_TIERS.map(t => [t.w, t.h, t.par])).toEqual([[3, 3, 2], [3, 3, 3], [4, 3, 3], [4, 3, 4]])
  })
  it('every tier deals good levels with exactly its par', () => {
    const rng = seeded(12)
    for (const tier of CLEAR_TIERS) for (let k = 0; k < 5; k++) {
      const lv = clearLevel(rng, tier)
      expect(lv.board).toHaveLength(tier.w * tier.h)
      expect(lv.board.every(v => v >= 1 && v <= tier.hi)).toBe(true)
      expect(lv.target).toBeGreaterThanOrEqual(CLEAR_TARGETS[0])
      expect(lv.target).toBeLessThanOrEqual(CLEAR_TARGETS[1])
      const st = clearStats(lv.board, lv.target, lv)
      expect(lv.par).toBe(tier.par)
      expect(goodLevel(st, tier.par)).toBe(true)
      // Twins matter: par beats clearing without them, and some first line loses par.
      expect(st.par).toBeLessThan(st.plain)
      expect(st.goodFirsts).toBeLessThan(st.firsts)
    }
  })
  it('is the same level for the same seed', () => {
    expect(clearLevel(seeded(77), CLEAR_TIERS[3])).toEqual(clearLevel(seeded(77), CLEAR_TIERS[3]))
  })
  it('falls back to a clearable deal, then to a built board', () => {
    // A par no 3×3 board has: every deal misses, so the first clearable one is used.
    const lv = clearLevel(seeded(3), { ...CLEAR_TIERS[0], par: 9 }, 30)
    expect(lv.par).toBeGreaterThanOrEqual(2)
    expect(lv.par).toBeLessThan(Infinity)
    // No deals at all: the built board, which always clears, row by row from the top at most.
    for (const shape of [S33, S43]) {
      const b = clearLevel(seeded(1), { ...CLEAR_TIERS[0], ...shape }, 0)
      expect(b).toEqual(builtLevel(seeded(1), shape))
      expect(b.par).toBeLessThanOrEqual(shape.h * Math.floor(shape.w / 2))
      expect(b.par).toBe(bruteFewest(b.board, shape.w, b.target))
      expect(b.board.every(v => v >= 1 && v <= 6)).toBe(true)
    }
  })
})

describe('drawing', () => {
  const board = [5, 6, 1, 5, 3, 4, 4, 4, 1]
  const vals = valuesAt(board, fullMask(S33), S33)
  it('joins touching numbers, undoes by drawing back, snaps past the target', () => {
    expect(clearStep(vals, [], 0, 10, 3)).toEqual({ kind: 'ignore' })
    expect(clearStep(vals, [3], 3, 10, 3)).toEqual({ kind: 'ignore' })
    expect(clearStep(vals, [3], 7, 10, 3)).toEqual({ kind: 'extend', chain: [3, 7], sum: 9 })
    expect(clearStep(vals, [3, 7], 3, 10, 3)).toEqual({ kind: 'undo', chain: [3] })
    expect(clearStep(vals, [3, 7, 4], 3, 10, 3)).toEqual({ kind: 'ignore' })
    expect(clearStep(vals, [3], 2, 10, 3)).toEqual({ kind: 'ignore' })
    expect(clearStep(vals, [3, 7], 4, 10, 3)).toEqual({ kind: 'over', chain: [3, 7, 4], sum: 12 })
  })
  it('ignores empty places', () => {
    const holes = valuesAt(board, fullMask(S33) & ~(1 << 0), S33)
    expect(holes[0]).toBeNull()
    expect(clearStep(holes, [4], 0, 10, 3)).toEqual({ kind: 'ignore' })
  })
  it('a lift clears only a real line that makes the target', () => {
    const full = fullMask(S33)
    expect(clearLift(board, full, [3], 10, S33)).toBeNull()
    expect(clearLift(board, full, [3, 7, 3], 10, S33)).toBeNull()
    expect(clearLift(board, full, [3, 8], 10, S33)).toBeNull()
    expect(clearLift(board, full, [3, 7], 10, S33)).toBeNull()
    expect(clearLift(board, full & ~(1 << 0), [0, 4], 10, S33)).toBeNull()
    const mv = clearLift(board, full, [3, 7, 8], 10, S33)!
    expect(listOf(mv.pop)).toEqual([0, 5, 6])
    expect(mv.after).toBe(full & ~maskOf([0, 3, 5, 6, 7, 8]))
    expect(valuesAt(board, mv.after, S33)).toEqual([null, null, null, null, 6, null, null, 3, 1])
  })
})

describe('scoring', () => {
  it('3 stars at par, 2 one over, 1 otherwise; XP as a target on the climb', () => {
    expect([clearStars(3, 3), clearStars(4, 3), clearStars(6, 3)]).toEqual([3, 2, 1])
    expect([clearXp(3), clearXp(2), clearXp(1)]).toEqual([25, 10, 5])
    expect(CLEAR_KEY).toBe('sumtrail:clear')
  })
  it('the card says cleared, par still in reach, par gone, or stuck', () => {
    expect(clearState(2, 0, 2)).toBe('cleared')
    expect(clearState(1, Infinity, 2)).toBe('stuck')
    expect(clearState(1, 1, 2)).toBe('par')
    expect(clearState(2, 1, 2)).toBe('over')
  })
})
