import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { bestKey, darkBoard, isDark, litCount, par, press, reach, scramble, SIZES, solve, xpForSolve } from './glow'

/**
 * Independent check: for small boards, try every set of presses (2^n² of
 * them), work out the board each set makes from dark by direct neighbour
 * flips, and record the fewest presses that reach each board. Presses are
 * their own inverse, so "presses that make board B from dark" are exactly the
 * "presses that clear B".
 */
function bruteMin(n: number): Map<number, number> {
  const N = n * n, min = new Map<number, number>()
  for (let set = 0; set < 1 << N; set++) {
    let board = 0, count = 0
    for (let p = 0; p < N; p++) if ((set >> p) & 1) {
      count++
      const r = Math.floor(p / n), c = p % n
      for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = c + dc
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) board ^= 1 << (rr * n + cc)
      }
    }
    if (!min.has(board) || count < min.get(board)!) min.set(board, count)
  }
  return min
}
const toBoard = (mask: number, n: number) => Array.from({ length: n * n }, (_, i) => (mask >> i) & 1)
const apply = (b: number[], n: number, cells: number[]) => cells.reduce((x, p) => press(x, n, p)!, b)

describe('Glow: pressing', () => {
  it('sizes are 3, 4 and 5', () => expect([...SIZES]).toEqual([3, 4, 5]))

  it('a press flips the cell and its up/down/left/right neighbours only', () => {
    expect(press(darkBoard(3), 3, 4)).toEqual([0, 1, 0, 1, 1, 1, 0, 1, 0]) // centre: a plus
    expect(press(darkBoard(3), 3, 0)).toEqual([1, 1, 0, 1, 0, 0, 0, 0, 0]) // corner: three cells
    expect(press(darkBoard(3), 3, 1)).toEqual([1, 1, 1, 0, 1, 0, 0, 0, 0]) // edge: four cells
    expect(reach(24, 5).sort((a, b) => a - b)).toEqual([19, 23, 24])
  })

  it('pressing twice undoes it, and order never matters', () => {
    const r = seeded(5)
    for (const n of SIZES) for (let k = 0; k < 50; k++) {
      const b = scramble(r, n), p = Math.floor(r() * n * n), q = Math.floor(r() * n * n)
      expect(press(press(b, n, p)!, n, p)).toEqual(b)
      expect(press(press(b, n, p)!, n, q)).toEqual(press(press(b, n, q)!, n, p))
    }
  })

  it('off-board or mismatched input is refused', () => {
    expect(press(darkBoard(3), 3, -1)).toBeNull()
    expect(press(darkBoard(3), 3, 9)).toBeNull()
    expect(press(darkBoard(3), 3, 1.5)).toBeNull()
    expect(press(darkBoard(4), 3, 0)).toBeNull()
    expect(solve(darkBoard(4), 3)).toBeNull()
  })

  it('counts lights and knows a dark board', () => {
    expect(litCount([1, 0, 1, 1])).toBe(3)
    expect(isDark(darkBoard(5))).toBe(true)
    expect(isDark(press(darkBoard(5), 5, 12)!)).toBe(false)
  })
})

describe('Glow: solver and par', () => {
  for (const n of [3, 4]) it(`matches a brute force on every ${n}×${n} board`, () => {
    const min = bruteMin(n)
    for (let mask = 0; mask < 1 << (n * n); mask++) {
      const b = toBoard(mask, n), s = solve(b, n)
      if (!min.has(mask)) { expect(s).toBeNull(); continue }
      expect(s!.length).toBe(min.get(mask))
      expect(isDark(apply(b, n, s!))).toBe(true)
    }
    // 3×3: every board is solvable. 4×4: only 1 in 16 (4 free unknowns).
    expect(min.size).toBe(n === 3 ? 512 : 4096)
  })

  it('5×5: the solution clears the board and is never longer than the presses that made it', () => {
    const r = seeded(11)
    for (let k = 0; k < 300; k++) {
      const made: number[] = []
      let b = darkBoard(5)
      for (let p = 0; p < 25; p++) if (r() < 0.5) { made.push(p); b = press(b, 5, p)! }
      const s = solve(b, 5)!
      expect(isDark(apply(b, 5, s))).toBe(true)
      expect(s.length).toBeLessThanOrEqual(made.length)
      expect(par(b, 5)).toBe(s.length)
    }
  })

  it('5×5: a single lit corner cannot be cleared', () => {
    const b = darkBoard(5); b[0] = 1
    expect(solve(b, 5)).toBeNull()
    expect(par(b, 5)).toBeNull()
  })

  it('a dark board has par 0', () => {
    for (const n of SIZES) expect(solve(darkBoard(n), n)).toEqual([])
  })
})

describe('Glow: scrambles', () => {
  it('are never dark, always solvable, and only 0s and 1s', () => {
    const r = seeded(42)
    for (const n of SIZES) for (let k = 0; k < 200; k++) {
      const b = scramble(r, n)
      expect(b).toHaveLength(n * n)
      expect(b.every(v => v === 0 || v === 1)).toBe(true)
      expect(isDark(b)).toBe(false)
      expect(par(b, n)).toBeGreaterThan(0)
    }
  })

  it('retry until not dark (an rng that presses nothing, then everything)', () => {
    let calls = 0
    const rng = () => (calls++ < 9 ? 0.9 : 0.1)
    expect(scramble(rng, 3)).toEqual(apply(darkBoard(3), 3, [0, 1, 2, 3, 4, 5, 6, 7, 8]))
  })

  it('are reproducible with a seed (locked in)', () => {
    for (const n of SIZES) expect(scramble(seeded(9), n)).toEqual(scramble(seeded(9), n))
    expect(scramble(seeded(1), 3)).toEqual([1, 1, 0, 0, 0, 0, 0, 1, 0])
  })
})

describe('Glow: rewards', () => {
  it('XP rises with size, par and a new best', () => {
    expect(xpForSolve(3, false, false)).toBe(40)
    expect(xpForSolve(4, false, false)).toBe(80)
    expect(xpForSolve(5, true, true)).toBe(190)
    expect(bestKey(4)).toBe('glow:4')
  })
})
