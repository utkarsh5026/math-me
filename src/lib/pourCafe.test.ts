import { describe, expect, it } from 'vitest'
import { CAFE_LEVELS, CAFE_RULES, cafeStep, cost, isServe, makeShift, nearest, oneAtATime, piByOrder, sayMove, shiftKey, solveShift, START, xpForShift, type CafeMove, type CafeState, type Shift } from './pourCafe'
import { boardXp } from './puzzle'
import { seeded } from './rng'

// Independent helpers: the six jug moves written out as plain arithmetic, a
// depth-first search over every move sequence for par, and one-at-a-time play
// by plain breadth-first search.
type P = [number, number]
function apply([a, b]: P, [x, y]: P, k: number): P {
  switch (k) {
    case 0: return [a, y]
    case 1: return [x, b]
    case 2: return [0, y]
    case 3: return [x, 0]
    case 4: { const t = Math.min(x, b - y); return [x - t, y + t] }
    default: { const t = Math.min(y, a - x); return [x + t, y - t] }
  }
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** Fewest paid moves for the shift, trying every sequence of up to `limit` paid moves (serves are free). */
function bruteShift(caps: P, orders: number[], limit = 30): number | null {
  for (let depth = 0; depth <= limit; depth++) {
    const seen = new Map<string, number>()
    const go = (s: P, i: number, left: number): boolean => {
      if (i === orders.length) return true
      const k = `${s},${i}`, was = seen.get(k)
      if (was !== undefined && was >= left) return false
      seen.set(k, left)
      for (const j of [0, 1]) if (s[j] === orders[i]) { const n: P = [s[0], s[1]]; n[j] = 0; if (go(n, i + 1, left)) return true }
      if (left === 0) return false
      for (let m = 0; m < 6; m++) { const n = apply(caps, s, m); if (String(n) !== String(s) && go(n, i, left - 1)) return true }
      return false
    }
    if (go([0, 0], 0, depth)) return depth
  }
  return null
}

/** Shortest distance from `s` to every pair of amounts, by plain breadth-first search. */
function distances(caps: P, s: P): Map<string, number> {
  const d = new Map([[String(s), 0]]), q: P[] = [s]
  for (let h = 0; h < q.length; h++) for (let m = 0; m < 6; m++) {
    const n = apply(caps, q[h], m)
    if (!d.has(String(n))) { d.set(String(n), d.get(String(q[h]))! + 1); q.push(n) }
  }
  return d
}
/** One order at a time, the best way: each order by a shortest route from where you are. */
function bruteGreedy(caps: P, orders: number[], s: P = [0, 0], i = 0): number {
  if (i === orders.length) return 0
  const d = distances(caps, s)
  const near = Math.min(...[...d].filter(([k]) => k.split(',').map(Number).includes(orders[i])).map(([, v]) => v))
  let best = Infinity
  for (const [k, v] of d) {
    if (v !== near) continue
    const h = k.split(',').map(Number) as P
    for (const j of [0, 1]) if (h[j] === orders[i]) { const n: P = [h[0], h[1]]; n[j] = 0; best = Math.min(best, bruteGreedy(caps, orders, n, i + 1)) }
  }
  return near + best
}

/** Plays a route from the start and returns where it ends and what it cost. */
function play(sh: Shift, path: readonly CafeMove[]): { st: CafeState; paid: number } {
  let st = START, paid = 0
  for (const m of path) { const n = cafeStep(sh, st, m); expect(n, JSON.stringify(m)).not.toBeNull(); st = n!; paid += cost(m) }
  return { st, paid }
}

/** Small random shifts with every order reachable. */
function smallShifts(n: number): Shift[] {
  const rng = seeded(42), out: Shift[] = []
  while (out.length < n) {
    const b = 3 + Math.floor(rng() * 5), a = 1 + Math.floor(rng() * (b - 1)), g = gcd(a, b)
    const vals: number[] = []
    for (let v = g; v <= b; v += g) vals.push(v)
    const len = 1 + Math.floor(rng() * 3)
    out.push({ caps: [a, b], orders: Array.from({ length: len }, () => vals[Math.floor(rng() * vals.length)]) })
  }
  return out
}

describe('Café moves', () => {
  const sh: Shift = { caps: [3, 5], orders: [3, 2] }

  it('fill, empty and pour follow Pour; a jug move leaves the queue alone', () => {
    expect(cafeStep(sh, START, { k: 'fill', i: 0 })).toEqual({ s: [3, 0], served: 0 })
    expect(cafeStep(sh, { s: [3, 0], served: 0 }, { k: 'pour', i: 0 })).toEqual({ s: [0, 3], served: 0 })
    expect(cafeStep(sh, { s: [0, 3], served: 1 }, { k: 'empty', i: 1 })).toEqual({ s: [0, 0], served: 1 })
    expect(cafeStep(sh, START, { k: 'empty', i: 0 })).toBeNull()
  })

  it('a serve only works on an exact match, empties that jug and moves the queue on', () => {
    expect(cafeStep(sh, { s: [3, 5], served: 0 }, { k: 'serve', i: 0 })).toEqual({ s: [0, 5], served: 1 })
    expect(cafeStep(sh, { s: [3, 5], served: 0 }, { k: 'serve', i: 1 })).toBeNull() // 5 L is not 3 L
    expect(cafeStep(sh, { s: [2, 2], served: 0 }, { k: 'serve', i: 0 })).toBeNull() // too little
    expect(cafeStep(sh, { s: [0, 2], served: 1 }, { k: 'serve', i: 1 })).toEqual({ s: [0, 0], served: 2 })
    expect(cafeStep(sh, { s: [0, 0], served: 0 }, { k: 'serve', i: 0 })).toBeNull()
  })

  it('nothing moves once every customer is served', () => {
    for (const m of [{ k: 'fill', i: 0 }, { k: 'serve', i: 0 }] as CafeMove[]) expect(cafeStep(sh, { s: [0, 0], served: 2 }, m)).toBeNull()
  })

  it('serving is free and every other move costs one', () => {
    expect(cost({ k: 'serve', i: 1 })).toBe(0)
    expect(isServe({ k: 'serve', i: 1 })).toBe(true)
    for (const k of ['fill', 'empty', 'pour'] as const) { expect(cost({ k, i: 0 })).toBe(1); expect(isServe({ k, i: 0 })).toBe(false) }
  })
})

describe('par for a shift', () => {
  it('matches a brute force over every move sequence on small jugs, and its route is real', () => {
    for (const sh of smallShifts(160)) {
      const sol = solveShift(sh)!
      expect(sol.par, JSON.stringify(sh)).toBe(bruteShift(sh.caps, sh.orders))
      const { st, paid } = play(sh, sol.path)
      expect(st.served).toBe(sh.orders.length)
      expect(paid).toBe(sol.par)
    }
  })

  it('can start partway through a shift', () => {
    const sh: Shift = { caps: [3, 5], orders: [3, 4] }
    // From scratch 4 L takes 6 moves (fill 5, pour, empty 3, pour, fill 5, pour), so 3 L comes free along the way.
    expect(solveShift(sh)!.par).toBe(bruteShift(sh.caps, sh.orders))
    expect(solveShift(sh, { s: [0, 4], served: 1 })).toEqual({ par: 0, path: [{ k: 'serve', i: 1 }] })
    expect(solveShift(sh, { s: [0, 0], served: 2 })).toEqual({ par: 0, path: [] })
  })

  it('is null when an order can never be made', () => {
    expect(solveShift({ caps: [2, 4], orders: [2, 3] })).toBeNull()
    expect(nearest([2, 4], [0, 0], 3)).toEqual([Infinity, []])
  })

  it('one order at a time matches a brute force, and never beats par', () => {
    for (const sh of smallShifts(160)) {
      const g = oneAtATime(sh)
      expect(g, JSON.stringify(sh)).toBe(bruteGreedy(sh.caps, sh.orders))
      expect(g).toBeGreaterThanOrEqual(solveShift(sh)!.par)
    }
  })

  it('a shift where planning matters: fill the big jug for 3 L and 2 L is left for the next customer', () => {
    // One at a time: fill the 3 L jug and serve (1 move), then 2 L from scratch (2 moves). Planning: fill 5, pour into 3 (2 moves).
    const sh: Shift = { caps: [3, 5], orders: [3, 2] }
    expect(solveShift(sh)!.par).toBe(2)
    expect(oneAtATime(sh)).toBe(3)
  })
})

/** makeShift('Easy', seeded(1)).shift, locked in so the generator can't drift unnoticed. */
const SEED_EASY_1: Shift = { caps: [3, 5], orders: [3, 5, 1] }

describe('making shifts', () => {
  for (const level of CAFE_LEVELS) {
    it(`${level}: jugs, orders and par in range, every order reachable, and planning always matters`, () => {
      const r = CAFE_RULES[level], rng = seeded(level.length * 101)
      for (let n = 0; n < 25; n++) {
        const { shift, par, path, greedy } = makeShift(level, rng)
        const [a, b] = shift.caps, g = gcd(a, b)
        expect(b).toBeGreaterThanOrEqual(r.big[0]); expect(b).toBeLessThanOrEqual(r.big[1])
        expect(a).toBeGreaterThanOrEqual(2); expect(a).toBeLessThan(b)
        expect(shift.orders).toHaveLength(r.orders)
        shift.orders.forEach((o, k) => {
          expect(o % g).toBe(0); expect(o).toBeGreaterThan(0); expect(o).toBeLessThanOrEqual(b)
          if (k) expect(o).not.toBe(shift.orders[k - 1])
        })
        expect(par).toBeGreaterThanOrEqual(r.par[0]); expect(par).toBeLessThanOrEqual(r.par[1])
        expect(play(shift, path)).toEqual({ st: { s: expect.any(Array), served: r.orders }, paid: par })
        expect(greedy).toBe(bruteGreedy(shift.caps, shift.orders))
        expect(greedy).toBeGreaterThan(par)
      }
    })
  }

  it('a fixed seed gives a fixed shift', () => {
    const a = makeShift('Normal', seeded(7)), b = makeShift('Normal', seeded(7))
    expect(a).toEqual(b)
    expect(makeShift('Easy', seeded(1)).shift).toEqual(SEED_EASY_1)
  })

  it('gives up loudly instead of looping forever', () => {
    expect(() => makeShift('Hard', seeded(3), 0)).toThrow(/no Hard shift/)
  })
})

describe('the end of a shift', () => {
  it("Pi's shift, order by order, adds up to par and shows what Pi kept", () => {
    const sh: Shift = { caps: [3, 5], orders: [3, 2] }
    const { par, path } = solveShift(sh)!
    expect(piByOrder(sh, path)).toEqual([{ moves: 2, left: [0, 2] }, { moves: 0, left: [0, 0] }])
    expect(par).toBe(2)
  })

  it('XP is the Hard board bonus, with the 3-star bonus', () => {
    for (const s of [1, 2, 3]) expect(xpForShift(s)).toBe(boardXp(70, s))
    expect(xpForShift(3)).toBeGreaterThan(xpForShift(2))
  })

  it('names a shift and its moves', () => {
    const sh: Shift = { caps: [3, 5], orders: [4, 2, 5] }
    expect(shiftKey(sh)).toBe('cafe:3-5:4-2-5')
    expect(sayMove(sh, { k: 'fill', i: 1 })).toBe('fill the 5 L jug')
    expect(sayMove(sh, { k: 'empty', i: 0 })).toBe('empty the 3 L jug')
    expect(sayMove(sh, { k: 'pour', i: 1 })).toBe('pour the 5 L jug into the 3 L jug')
    expect(sayMove(sh, { k: 'serve', i: 0 })).toBe('serve from the 3 L jug')
  })
})
