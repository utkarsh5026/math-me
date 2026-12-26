import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  angleOf, compare, compose, copies, elOf, generate, groupOf, isFlip, isMirror, LEVELS, levelKey, makeBoard, matrixOf, PIECE_NAME,
  piecesFor, proof, RULES, solve, solved, starsFor, stepOf, symmetry, usable, wedgeOf, xpForBoard, type Board, type PieceId, type Sides,
} from './kaleidoscope'

type Mat = readonly [number, number, number, number]
const mul = (x: Mat, y: Mat): Mat => [x[0] * y[0] + x[1] * y[2], x[0] * y[1] + x[1] * y[3], x[2] * y[0] + x[3] * y[2], x[2] * y[1] + x[3] * y[3]]
const close = (a: Mat, b: Mat) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
const SIDES: Sides[] = [4, 6]
const els = (n: Sides) => Array.from({ length: 2 * n }, (_, e) => e)

/** Every subset of a list. */
const powerset = <T,>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map(s => [...s, x])], [[]])

describe('the window\'s symmetries', () => {
  it('composes elements exactly as their matrices multiply, and every element is a different matrix', () => {
    for (const n of SIDES) {
      for (const x of els(n)) for (const y of els(n)) expect(close(matrixOf(n, compose(n, x, y)), mul(matrixOf(n, x), matrixOf(n, y))), `${n}: ${x}·${y}`).toBe(true)
      const keys = new Set(els(n).map(e => matrixOf(n, e).join()))
      expect(keys.size).toBe(2 * n)
      expect(matrixOf(n, 0)).toEqual([1, 0, 0, 1])
    }
  })

  it('makes mirrors that fix their own line and flip, and turns that turn by their angle', () => {
    for (const n of SIDES) for (const p of piecesFor(n)) {
      const m = matrixOf(n, elOf(n, p)), a = (angleOf(n, p) * Math.PI) / 180
      const det = m[0] * m[3] - m[1] * m[2]
      if (isMirror(p)) {
        expect(det).toBeCloseTo(-1)
        expect(isFlip(n, elOf(n, p))).toBe(true)
        expect(m[0] * Math.cos(a) + m[1] * Math.sin(a)).toBeCloseTo(Math.cos(a))
        expect(m[2] * Math.cos(a) + m[3] * Math.sin(a)).toBeCloseTo(Math.sin(a))
      } else {
        expect(det).toBeCloseTo(1)
        expect(isFlip(n, elOf(n, p))).toBe(false)
        expect(m[0]).toBeCloseTo(Math.cos(a))
        expect(m[2]).toBeCloseTo(Math.sin(a))
      }
    }
  })

  it('sends the tile to a different wedge for every element, the one wedgeOf names', () => {
    for (const n of SIDES) {
      const t = Math.tan(Math.PI / n), cx = 2 / 3, cy = t / 3
      const seen = new Set<number>()
      for (const e of els(n)) {
        const m = matrixOf(n, e), x = m[0] * cx + m[1] * cy, y = m[2] * cx + m[3] * cy
        const w = Math.floor((((Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / n)))
        expect(wedgeOf(n, e), `${n}: ${e}`).toBe(w)
        seen.add(w)
      }
      expect(seen.size).toBe(2 * n)
    }
  })

  it('lists the pieces: every mirror, and turns up to a half turn, with their names', () => {
    expect(piecesFor(4)).toEqual(['m0', 'm1', 'm2', 'm3', 't1', 't2'])
    expect(piecesFor(6)).toHaveLength(9)
    expect(stepOf('m3')).toBe(3)
    expect([angleOf(4, 'm1'), angleOf(4, 't1'), angleOf(6, 'm1'), angleOf(6, 't3')]).toEqual([45, 90, 30, 180])
    expect(PIECE_NAME(4, 'm2')).toBe('mirror at 90°')
    expect(PIECE_NAME(4, 't1')).toBe('quarter turn')
    expect(PIECE_NAME(4, 't2')).toBe('half turn')
    expect(PIECE_NAME(6, 't1')).toBe('sixth of a turn')
    expect(PIECE_NAME(6, 't2')).toBe('third of a turn')
    expect(PIECE_NAME(6, 't3')).toBe('half turn')
  })
})

describe('copies', () => {
  it('shows just the tile with no pieces, and the whole group the pieces make', () => {
    expect(groupOf(4, [])).toEqual([0])
    expect(groupOf(4, ['m2'])).toEqual([0, 6])
    expect(groupOf(4, ['m2', 'm0'])).toEqual([0, 2, 4, 6])
    expect(groupOf(4, ['m0', 'm1'])).toHaveLength(8)
    expect(groupOf(4, ['t1'])).toEqual([0, 1, 2, 3])
    expect(groupOf(6, ['t2', 't3'])).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('is closed, and each copy is its piece applied to the copy it came from', () => {
    for (const n of SIDES) for (const ps of powerset(piecesFor(n)).filter(s => s.length <= 3)) {
      const cs = copies(n, ps), set = new Set(cs.map(c => c.e))
      expect(set.size).toBe(cs.length)
      for (const a of set) for (const b of set) expect(set.has(compose(n, a, b))).toBe(true)
      for (const c of cs.slice(1)) {
        expect(compose(n, elOf(n, c.via!), c.from)).toBe(c.e)
        expect(c.depth).toBe(cs.find(x => x.e === c.from)!.depth + 1)
      }
    }
  })

  it('makes every subgroup of the square (10) and of the hexagon (16) from some pieces', () => {
    for (const [n, count] of [[4, 10], [6, 16]] as const) {
      const groups = new Set(powerset(piecesFor(n)).map(s => groupOf(n, s).join()))
      expect(groups.size).toBe(count)
    }
  })

  it('names a pattern\'s mirror lines and how many ways it turns onto itself', () => {
    expect(symmetry(4, groupOf(4, ['m0', 'm1']))).toEqual({ mirrors: ['m0', 'm1', 'm2', 'm3'], turns: 4 })
    expect(symmetry(4, groupOf(4, ['t1']))).toEqual({ mirrors: [], turns: 4 })
    expect(symmetry(6, groupOf(6, ['m1']))).toEqual({ mirrors: ['m1'], turns: 1 })
  })
})

describe('matching and the solver', () => {
  const b = makeBoard('Easy', 4, ['m0', 'm2'], piecesFor(4))

  it('matches only the exact target, and counts extra and missing panes', () => {
    expect(solved(b, ['m0', 'm2'])).toBe(true)
    expect(solved(b, ['m0', 't2'])).toBe(true)
    expect(solved(b, ['m0'])).toBe(false)
    expect(solved(b, ['m0', 'm1'])).toBe(false)
    expect(compare(b, ['m0'])).toEqual({ extra: [], missing: [2, 6] })
    expect(compare(b, ['m0', 'm1'])).toEqual({ extra: [1, 3, 5, 7], missing: [] })
  })

  it('uses only pieces that are symmetries of the target, and carries on from pieces laid', () => {
    expect(usable(b)).toEqual(['m0', 'm2', 't2'])
    expect(b.par).toBe(2)
    expect(solve(b, ['m2'])).toHaveLength(1)
    expect(solve(b, ['m0', 'm2'])).toEqual([])
    expect(solve(b, ['m1'])).toBeNull()
  })

  it('matches a brute-force search over every set of tray pieces', () => {
    const rng = seeded(7)
    for (let i = 0; i < 300; i++) {
      const n: Sides = rng() < 0.5 ? 4 : 6, all = piecesFor(n)
      const target = groupOf(n, all.filter(() => rng() < 0.25))
      const tray = all.filter(() => rng() < 0.6)
      const board: Board = { level: 'Hard', n, target, tray, par: null }
      const best = powerset(tray).filter(s => solved(board, s)).reduce<number | null>((m, s) => (m === null || s.length < m ? s.length : m), null)
      const got = solve(board)
      expect(got?.length ?? null, `${n} ${target} ${tray}`).toBe(best)
      if (got) expect(solved(board, got)).toBe(true)
      // From any usable start, the rest it finds finishes the target in as few pieces as brute force allows.
      const start = usable(board).filter(() => rng() < 0.4)
      const rest = solve(board, start)
      const bestRest = powerset(tray.filter(p => !start.includes(p))).filter(s => solved(board, [...start, ...s])).reduce<number | null>((m, s) => (m === null || s.length < m ? s.length : m), null)
      expect(rest?.length ?? null).toBe(bestRest)
    }
  })

  it('proves impossible boards with the pieces that fit', () => {
    const cant = makeBoard('Easy', 4, ['t1'], ['m0', 'm2', 't2'])
    expect(cant.par).toBeNull()
    expect(proof(cant)).toEqual({ fit: ['t2'], misfit: ['m0', 'm2'], makes: 2, need: 4, flips: 0 })
    expect(proof(b).makes).toBe(b.target.length)
  })
})

describe('boards', () => {
  it('every level deals fair boards: par in range from the solver, or a proof', () => {
    for (const level of LEVELS) {
      const R = RULES[level], rng = seeded(level.length * 31)
      let cant = 0
      for (let i = 0; i < 150; i++) {
        const b = generate(level, rng)
        expect(b.n).toBe(R.n)
        expect(b.tray.length).toBeGreaterThanOrEqual(R.tray[0])
        expect(b.tray.length).toBeLessThanOrEqual(R.tray[1])
        expect(b.target).toEqual(groupOf(b.n, symmetryPieces(b)))
        expect(b.target.length).toBeGreaterThan(1)
        const path = solve(b)
        if (b.par === null) {
          cant++
          expect(path).toBeNull()
          expect(usable(b).length).toBeGreaterThan(0)
          const p = proof(b)
          expect(p.makes).toBeLessThan(p.need)
        } else {
          expect(path!.length).toBe(b.par)
          expect(b.par).toBeGreaterThanOrEqual(R.par[0])
          expect(b.par).toBeLessThanOrEqual(R.par[1])
        }
      }
      if (level === 'Learn') expect(cant).toBe(0)
      else expect(cant).toBeGreaterThan(0)
    }
  })

  it('is the same for the same seed, and never repeats the board just played', () => {
    expect(generate('Easy', seeded(3))).toEqual(generate('Easy', seeded(3)))
    const rng = seeded(11)
    let prev = generate('Learn', rng)
    for (let i = 0; i < 60; i++) {
      const next = generate('Learn', rng, prev)
      expect(next.target.join() === prev.target.join() && next.tray.join() === prev.tray.join()).toBe(false)
      prev = next
    }
  })

  it('scores with the shared kit and tags by level', () => {
    expect(starsFor(2, 2, false)).toBe(3)
    expect(starsFor(3, 2, true)).toBe(2)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Hard', 1)).toBe(100)
    expect(levelKey('Easy')).toBe('kaleidoscope:Easy')
  })
})

/** The target's own mirrors and turns, as pieces: they make the target, so a dealt target is a real pattern. */
function symmetryPieces(b: Board): PieceId[] {
  return piecesFor(b.n).filter(p => b.target.includes(elOf(b.n, p)))
}
