import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { bestKey, chasePlan, darkBoard, encore, goodnight, windDown, hint, isDark, litCount, loopBack, par, press, reach, scramble, SIZES, solve, xpForBoard, quietPatterns, proof, unclearable, deal, canBeUnclearable, starsFor } from './glow'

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
  it('XP is the kit rule with a bonus that rises with size', () => {
    expect(xpForBoard(3, 1)).toBe(50)
    expect(xpForBoard(4, 2)).toBe(90)
    expect(xpForBoard(5, 3)).toBe(170)
    expect(bestKey(4)).toBe('glow:4')
  })

  it('stars are the kit rule against exact par', () => {
    expect(starsFor(5, 5, false)).toBe(3)
    expect(starsFor(7, 5, false)).toBe(2)
    expect(starsFor(8, 5, false)).toBe(1)
    expect(starsFor(5, 5, true)).toBe(2) // a last hint, Pi's solve or a wrong claim
    expect(starsFor(0, null, false)).toBe(3) // a right "Can't be done"
  })
})

describe('Glow: going round in circles', () => {
  it('finds how many presses ago the board was the same', () => {
    const n = 3, start = toBoard(0b101010101, n)
    const a = press(start, n, 4)!, b = press(a, n, 0)!
    const history = [start, a, b]
    expect(loopBack(history, press(b, n, 0)!)).toBe(2) // undid the last press: back to a
    expect(loopBack(history, press(a, n, 4)!)).toBe(3) // back to the start
    expect(loopBack(history, press(b, n, 8)!)).toBeNull()
    expect(loopBack([], start)).toBeNull()
  })

  it('a loop always means every bulb was flipped an even number of times', () => {
    const rng = seeded(7)
    for (const n of SIZES) for (let t = 0; t < 200; t++) {
      const history = [scramble(rng, n)], pressed: number[] = []
      for (let k = 0; k < 30; k++) {
        const pos = Math.floor(rng() * n * n), next = press(history[history.length - 1], n, pos)!
        pressed.push(pos)
        const back = loopBack(history, next)
        if (back !== null) {
          // The last `back` presses flipped every bulb an even number of times.
          const flips = Array(n * n).fill(0)
          for (const q of pressed.slice(-back)) for (const c of reach(q, n)) flips[c]++
          expect(flips.every(f => f % 2 === 0)).toBe(true)
        }
        history.push(next)
      }
    }
  })
})

describe('Glow: hints', () => {
  it('is null on a dark board and on one that cannot be cleared', () => {
    expect(hint(darkBoard(4), 4)).toBeNull()
    const min = bruteMin(4)
    const stuck = Array.from({ length: 1 << 16 }, (_, m) => m).find(m => !min.has(m))!
    expect(hint(toBoard(stuck, 4), 4)).toBeNull()
  })

  it('every 3×3 board: the hinted press is one step closer to dark, and left is the true minimum', () => {
    const min = bruteMin(3)
    for (const [mask, m] of min) {
      if (mask === 0) continue
      const b = toBoard(mask, 3), h = hint(b, 3)!
      expect(h.left).toBe(m)
      expect(h.row).toBe(Math.floor(h.cell / 3))
      expect(min.get(Number.parseInt(press(b, 3, h.cell)!.slice().reverse().join(''), 2))).toBe(m - 1)
    }
  })

  it('on 4×4 and 5×5, following the hints clears the board in exactly par presses', () => {
    const rng = seeded(11)
    for (const n of [4, 5]) for (let t = 0; t < 100; t++) {
      let b = scramble(rng, n)
      const p = par(b, n)!
      for (let k = 0; k < p; k++) {
        const h = hint(b, n)!
        expect(h.left).toBe(p - k)
        b = press(b, n, h.cell)!
      }
      expect(isDark(b)).toBe(true)
      expect(hint(b, n)).toBeNull()
    }
  })
})

describe('Glow: Pi solves by chasing the lights', () => {
  const check = (b: number[], n: number) => {
    const plan = chasePlan(b, n)!
    let x = b
    plan.steps.forEach((s, i) => {
      if (s.kind === 'seed') {
        expect(s.pos).toBeLessThan(n) // top row only, and all before any chase press
        expect(plan.steps.slice(0, i).every(t => t.kind === 'seed')).toBe(true)
      } else {
        expect(s.pos).toBeGreaterThanOrEqual(n)
        expect(x[s.pos - n]).toBe(1) // forced: the bulb right above is lit
      }
      x = press(x, n, s.pos)!
    })
    expect(isDark(x)).toBe(true)
    expect(new Set(plan.steps.map(s => s.pos)).size).toBe(plan.steps.length) // no bulb twice
    expect(plan.steps.length).toBe(par(b, n))
    expect(plan.tried).toBe(1 << n)
    return plan
  }

  it('every 3×3 board: clears in exactly par, and exactly one top row works', () => {
    for (const [mask, m] of bruteMin(3)) {
      const plan = check(toBoard(mask, 3), 3)
      expect(plan.steps.length).toBe(m)
      expect(plan.working).toBe(1)
    }
  })

  it('every clearable 4×4 board works from 16 top rows, and par matches brute force', () => {
    const min = bruteMin(4)
    let k = 0
    for (const [mask, m] of min) {
      if (k++ % 37) continue // a spread-out sample of the 4,096 clearable boards
      const plan = check(toBoard(mask, 4), 4)
      expect(plan.steps.length).toBe(m)
      expect(plan.working).toBe(16)
    }
  })

  it('5×5 boards: 4 of the 32 top rows work, and the plan meets par', () => {
    const rng = seeded(5)
    for (let t = 0; t < 200; t++) expect(check(scramble(rng, 5), 5).working).toBe(4)
  })

  it('is null on a board that cannot be cleared, and empty on a dark one', () => {
    const min = bruteMin(4)
    const stuck = Array.from({ length: 1 << 16 }, (_, m) => m).find(m => !min.has(m))!
    expect(chasePlan(toBoard(stuck, 4), 4)).toBeNull()
    expect(chasePlan(darkBoard(3), 3)!.steps).toEqual([])
    expect(chasePlan([1, 0], 3)).toBeNull()
  })
})

describe('Glow: the encore after a solve', () => {
  it('only the bulbs pressed an odd number of times, each at its step of the wave (row + column), in wave order', () => {
    // 3×3, odd at 8 (step 4), 1 (step 1), 3 (step 1) and 0 (step 0); one diagonal rings together, lower position first.
    expect(encore([1, 1, 0, 1, 0, 0, 0, 0, 1], 3)).toEqual([{ pos: 0, step: 0 }, { pos: 1, step: 1 }, { pos: 3, step: 1 }, { pos: 8, step: 4 }])
    expect(encore(Array(16).fill(0), 4)).toEqual([])
  })
  it('a solve plays the same encore whatever order it was pressed in, and extra pairs of presses add nothing', () => {
    const rng = seeded(87)
    for (const n of SIZES) for (let t = 0; t < 40; t++) {
      const b = scramble(rng, n), s = solve(b, n)!
      const tally = (seq: number[]) => { const odd = Array(n * n).fill(0); seq.forEach(p => { odd[p] ^= 1 }); return odd }
      const shuffled = [...s].reverse(), x = Math.floor(rng() * n * n)
      const long = [x, ...shuffled, x]
      let board = b
      long.forEach(p => { board = press(board, n, p)! })
      expect(isDark(board)).toBe(true)
      expect(encore(tally(long), n)).toEqual(encore(tally(s), n))
      expect(encore(tally(s), n).map(e => e.pos).sort((p, q) => p - q)).toEqual([...s].sort((p, q) => p - q))
    }
  })
  it('winds down like a music box: every step waits longer than the one before', () => {
    expect(windDown(0)).toBe(0)
    const gaps = Array.from({ length: 8 }, (_, k) => windDown(k + 1) - windDown(k))
    expect(gaps[0]).toBeCloseTo(90)
    gaps.slice(1).forEach((g, i) => expect(g / gaps[i]).toBeCloseTo(1.2))
  })
  it('sings goodnight in time with the wave, softer and softer, and rests after the last light', () => {
    const { notes, rest } = goodnight([1, 1, 0, 1, 0, 0, 0, 0, 1], 3)
    expect(notes).toEqual([{ pos: 0, ms: 0, left: 1 }, { pos: 1, ms: windDown(1), left: 0.75 }, { pos: 3, ms: windDown(1), left: 0.75 }, { pos: 8, ms: windDown(4), left: 0 }])
    expect(rest).toBeGreaterThan(windDown(4))
    // One tap in the first corner, and a board nobody had to tap.
    expect(goodnight([1, 0, 0, 0, 0, 0, 0, 0, 0], 3).notes).toEqual([{ pos: 0, ms: 0, left: 1 }])
    expect(goodnight(Array(9).fill(0), 3).notes).toEqual([])
  })
})

describe('Glow: boards that can\'t be cleared', () => {
  it('3×3 has no quiet patterns, 4×4 has 15 and 5×5 has 3, and each one changes nothing', () => {
    expect(quietPatterns(3)).toEqual([])
    expect(quietPatterns(4)).toHaveLength(15)
    expect(quietPatterns(5)).toHaveLength(3)
    for (const n of SIZES) for (const q of quietPatterns(n)) {
      expect(apply(darkBoard(n), n, q)).toEqual(darkBoard(n))
      // Every press flips an even number of a quiet pattern's cells: the invariant the reveal shows.
      for (let p = 0; p < n * n; p++) expect(reach(p, n).filter(c => q.includes(c)).length % 2).toBe(0)
    }
  })

  it('a board can be cleared exactly when no quiet pattern has an odd count awake (every 3×3 and 4×4 board)', () => {
    for (const n of [3, 4]) {
      const min = bruteMin(n)
      let stuck = 0
      for (let mask = 0; mask < 1 << (n * n); mask++) {
        const b = toBoard(mask, n), p = proof(b, n)
        expect(p === null, `${n}: ${mask}`).toBe(min.has(mask))
        expect(solve(b, n) === null).toBe(!min.has(mask))
        if (p) { stuck++; expect(p.awake % 2).toBe(1); expect(p.awake).toBe(p.cells.filter(c => b[c]).length) }
      }
      expect(stuck).toBe(n === 3 ? 0 : 65536 - 4096) // 15 in 16 of all 4×4 patterns can't be cleared
    }
  }, 60_000)

  it('agrees with the solver on random 5×5 boards', () => {
    const rng = seeded(31)
    for (let t = 0; t < 400; t++) {
      const b = Array.from({ length: 25 }, () => (rng() < 0.5 ? 1 : 0))
      expect(proof(b, 5) === null).toBe(solve(b, 5) !== null)
    }
  })

  it('unclearable boards really can\'t be cleared, and only come on 4×4 and 5×5', () => {
    const rng = seeded(5)
    expect(unclearable(rng, 3)).toBeNull()
    expect(canBeUnclearable(3)).toBe(false)
    for (const n of [4, 5]) for (let t = 0; t < 100; t++) {
      const b = unclearable(rng, n)!
      expect(b).toHaveLength(n * n)
      expect(isDark(b)).toBe(false)
      expect(solve(b, n)).toBeNull()
      expect(par(b, n)).toBeNull()
      expect(proof(b, n)).not.toBeNull()
      expect(chasePlan(b, n)).toBeNull()
    }
  })

  it('deals: every 3×3 board clears; about one 4×4 or 5×5 board in four doesn\'t', () => {
    const rng = seeded(77)
    for (let t = 0; t < 200; t++) expect(par(deal(rng, 3), 3)).not.toBeNull()
    for (const n of [4, 5]) {
      let stuck = 0
      for (let t = 0; t < 2000; t++) { const b = deal(rng, n); expect(isDark(b)).toBe(false); if (par(b, n) === null) stuck++ }
      expect(stuck).toBeGreaterThan(400)
      expect(stuck).toBeLessThan(600)
    }
  })
})
