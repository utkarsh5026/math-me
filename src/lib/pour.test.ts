import { describe as group, expect, it } from 'vitest'
import { amounts, jugMood, bestKey, describe, FULL_MARKS, gcd, generate, hasTarget, LEVELS, MOVES, par, pool, RULES, solve, starsFor, step, threeStars, xpForBoard, type Board, type Pair } from './pour'
import { seeded } from './rng'

// Independent helpers: the moves written out as plain arithmetic, and a depth-first search that tries every sequence.
function apply(a: number, b: number, [x, y]: Pair, k: number): Pair {
  switch (k) {
    case 0: return [a, y] // fill left
    case 1: return [x, b] // fill right
    case 2: return [0, y] // empty left
    case 3: return [x, 0] // empty right
    case 4: { const t = Math.min(x, b - y); return [x - t, y + t] } // left into right
    default: { const t = Math.min(y, a - x); return [x + t, y - t] } // right into left
  }
}
/** Fewest moves to the target by trying every sequence up to `limit` long, or null. */
function bruteMin(a: number, b: number, target: number, limit = 24): number | null {
  for (let depth = 0; depth <= limit; depth++) {
    const seen = new Map<string, number>()
    const go = (s: Pair, left: number): boolean => {
      if (s[0] === target || s[1] === target) return true
      if (left === 0) return false
      const k = s.join(), was = seen.get(k)
      if (was !== undefined && was >= left) return false
      seen.set(k, left)
      for (let m = 0; m < 6; m++) { const n = apply(a, b, s, m); if (n.join() !== s.join() && go(n, left - 1)) return true }
      return false
    }
    if (go([0, 0], depth)) return depth
  }
  return null
}
/** Every amount either jug can hold, by flooding the state space with the plain-arithmetic moves. */
function reachAll(a: number, b: number): number[] {
  const seen = new Set(['0,0']), queue: Pair[] = [[0, 0]], out = new Set([0])
  for (let q = 0; q < queue.length; q++) for (let m = 0; m < 6; m++) {
    const n = apply(a, b, queue[q], m)
    out.add(n[0]); out.add(n[1])
    if (!seen.has(n.join())) { seen.add(n.join()); queue.push(n) }
  }
  return [...out].sort((x, y) => x - y)
}
const replay = (caps: Pair, path: ReturnType<typeof solve>) => {
  let s: Pair = [0, 0]
  for (const m of path ?? []) { const n = step(caps, s, m); expect(n).not.toBeNull(); s = n! }
  return s
}

group('pour moves', () => {
  it('fill, empty and pour match plain arithmetic, and moves that change nothing are refused', () => {
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let x = 0; x <= a; x++) for (let y = 0; y <= b; y++) {
      MOVES.forEach((m, k) => {
        const want = apply(a, b, [x, y], k)
        const got = step([a, b], [x, y], m)
        if (want[0] === x && want[1] === y) expect(got).toBeNull()
        else expect(got).toEqual(want)
      })
    }
  })
  it('water is never created or lost by a pour', () => {
    expect(step([3, 5], [3, 4], { k: 'pour', i: 0 })).toEqual([2, 5])
    expect(step([3, 5], [0, 5], { k: 'pour', i: 1 })).toEqual([3, 2])
    expect(step([3, 5], [0, 4], { k: 'pour', i: 0 })).toBeNull()
  })
  it('hasTarget checks both jugs', () => {
    expect(hasTarget([4, 0], 4)).toBe(true)
    expect(hasTarget([0, 4], 4)).toBe(true)
    expect(hasTarget([3, 5], 4)).toBe(false)
  })
})

group('pour solver', () => {
  it('agrees with a brute-force search on every board with jugs up to 8 litres', () => {
    for (let a = 1; a <= 8; a++) for (let b = a; b <= 8; b++) for (let t = 1; t <= b; t++) {
      const path = solve([a, b], [0, 0], t)
      expect(path?.length ?? null).toBe(bruteMin(a, b, t))
      if (path) expect(hasTarget(replay([a, b], path), t)).toBe(true)
    }
  })
  it('a target can be made exactly when it is a multiple of gcd(a, b) no bigger than the bigger jug', () => {
    for (let a = 1; a <= 15; a++) for (let b = a; b <= 15; b++) {
      expect(amounts(a, b)).toEqual(reachAll(a, b))
      for (let t = 1; t <= b + 2; t++) expect(solve([a, b], [0, 0], t) !== null).toBe(t <= b && t % gcd(a, b) === 0)
    }
  })
  it('knows the classic pars', () => {
    expect(par([3, 5, 4])).toBe(6)
    expect(par([3, 5, 2])).toBe(2)
    expect(par([3, 5, 1])).toBe(4)
    expect(par([7, 11, 9])).toBe(16)
    expect(par([6, 10, 5])).toBeNull()
  })
  it('hints from the middle of a game: the next move of a shortest route from where you are', () => {
    const full = solve([3, 5], [0, 0], 4)!
    const after = step([3, 5], [0, 0], full[0])!
    expect(solve([3, 5], after, 4)!.length).toBe(full.length - 1)
    expect(solve([3, 5], [0, 4], 4)).toEqual([])
  })
  it('gcd', () => {
    expect(gcd(6, 10)).toBe(2)
    expect(gcd(9, 12)).toBe(3)
    expect(gcd(7, 11)).toBe(1)
    expect(gcd(5, 0)).toBe(5)
  })
})

group('pour boards', () => {
  it('every board in a pool fits its level: jug sizes, a fair target, par in range or provably impossible', () => {
    for (const level of LEVELS) {
      const r = RULES[level], { solvable, impossible } = pool(level)
      for (const [a, b, t] of [...solvable, ...impossible]) {
        expect(b).toBeGreaterThanOrEqual(r.big[0])
        expect(b).toBeLessThanOrEqual(r.big[1])
        expect(a).toBeGreaterThanOrEqual(2)
        expect(a).toBeLessThan(b)
        expect(t).toBeGreaterThan(0)
        expect(t).toBeLessThan(b)
        expect(t).not.toBe(a)
      }
      for (const board of solvable) {
        const p = par(board)!
        expect(p).toBeGreaterThanOrEqual(r.par[0])
        expect(p).toBeLessThanOrEqual(r.par[1])
      }
      // The reason a board can't be done is one the player can see: the target is not a multiple of gcd(a, b).
      for (const [a, b, t] of impossible) {
        expect(t % gcd(a, b)).not.toBe(0)
        expect(par([a, b, t])).toBeNull()
        if (level !== 'Easy') expect(b % a).not.toBe(0)
      }
    }
  })
  it('pools hold every candidate that fits, and agree with brute force where it is small enough', () => {
    // Rebuilt here from the gcd rule and the brute-force search, independently of solve().
    for (const level of ['Learn', 'Easy'] as const) {
      const want = { solvable: [] as Board[], impossible: [] as Board[] }
      const r = RULES[level]
      for (let b = r.big[0]; b <= r.big[1]; b++) for (let a = 2; a < b; a++) for (let t = 1; t < b; t++) {
        if (t === a) continue
        if (t % gcd(a, b) !== 0) { if (r.impossible > 0) want.impossible.push([a, b, t]); continue }
        const p = bruteMin(a, b, t)!
        if (p >= r.par[0] && p <= r.par[1]) want.solvable.push([a, b, t])
      }
      const { solvable, impossible } = pool(level)
      expect({ solvable, impossible }).toEqual(want)
    }
  })
  it('pool sizes, locked in: plenty of boards at every level', () => {
    const sizes = Object.fromEntries(LEVELS.map(l => [l, [pool(l).solvable.length, pool(l).impossible.length]]))
    expect(sizes).toEqual({ Learn: [13, 0], Easy: [44, 38], Medium: [75, 25], Hard: [123, 121] })
  })
  it('Learn is gentle: small jugs, a few moves, and every board can be done', () => {
    expect(pool('Learn').impossible).toEqual([])
    for (const b of pool('Learn').solvable) { expect(b[1]).toBeLessThanOrEqual(6); expect(par(b)).toBeLessThanOrEqual(4) }
    // Room to learn every move: some boards are two moves (fill and pour), some need the sink too.
    const pars = new Set(pool('Learn').solvable.map(b => par(b)))
    expect([...pars].sort()).toEqual([2, 4])
  })
  it('levels get harder: higher levels need more moves at best play', () => {
    const maxPar = (l: (typeof LEVELS)[number]) => Math.max(...pool(l).solvable.map(b => par(b)!))
    const minPar = (l: (typeof LEVELS)[number]) => Math.min(...pool(l).solvable.map(b => par(b)!))
    expect(maxPar('Learn')).toBeLessThanOrEqual(minPar('Easy'))
    expect(maxPar('Easy')).toBeLessThan(minPar('Medium'))
    expect(maxPar('Medium')).toBeLessThan(minPar('Hard'))
  })
  it('deals from the pools, the same way for the same seed, never the board just played', () => {
    for (const level of LEVELS) {
      const keys = new Set([...pool(level).solvable, ...pool(level).impossible].map(bestKey))
      const rng = seeded(7)
      let last: Board | undefined
      for (let k = 0; k < 500; k++) {
        const b = generate(level, rng, last)
        expect(keys.has(bestKey(b))).toBe(true)
        if (last) expect(bestKey(b)).not.toBe(bestKey(last))
        last = b
      }
      const run = (seed: number) => { const g = seeded(seed); return Array.from({ length: 20 }, () => generate(level, g)) }
      expect(run(42)).toEqual(run(42))
    }
  })
  it('threeStars counts different boards of a level with 3 stars, impossible ones included', () => {
    const hard = pool('Hard'), best: Record<string, number> = {}
    hard.solvable.slice(0, FULL_MARKS - 1).forEach(b => { best[bestKey(b)] = 3 })
    best[bestKey(hard.solvable[FULL_MARKS])] = 2 // not 3 stars
    best['pour:3-5-4'] = 3 // a Learn-sized board, not Hard
    expect(threeStars(best, 'Hard')).toBe(FULL_MARKS - 1)
    best[bestKey(hard.impossible[0])] = 3
    expect(threeStars(best, 'Hard')).toBe(FULL_MARKS)
    expect(threeStars({}, 'Learn')).toBe(0)
  })
  it('about the planned share of boards cannot be done, so "Can\'t be done" must be earned, not guessed', () => {
    for (const level of LEVELS) {
      const rng = seeded(2026), n = 4000
      let impossible = 0
      for (let k = 0; k < n; k++) if (par(generate(level, rng)) === null) impossible++
      expect(Math.abs(impossible / n - RULES[level].impossible)).toBeLessThan(0.03)
    }
  })
})

group('pour scoring', () => {
  it('stars: 3 at par, 2 within two moves, 1 after that, capped at 2 when Pi helped', () => {
    expect(starsFor(6, 6, false)).toBe(3)
    expect(starsFor(8, 6, false)).toBe(2)
    expect(starsFor(9, 6, false)).toBe(1)
    expect(starsFor(6, 6, true)).toBe(2)
    expect(starsFor(9, 6, true)).toBe(1)
    expect(starsFor(0, null, false)).toBe(3)
  })
  it('XP per board', () => {
    expect(xpForBoard('Learn', 1)).toBe(30)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Easy', 2)).toBe(50)
    expect(xpForBoard('Medium', 3)).toBe(90)
    expect(xpForBoard('Hard', 3)).toBe(120)
  })
  it('describes moves in plain words', () => {
    expect(describe([3, 5], { k: 'fill', i: 1 })).toBe('Fill the 5 L jug')
    expect(describe([3, 5], { k: 'empty', i: 0 })).toBe('Empty the 3 L jug')
    expect(describe([3, 5], { k: 'pour', i: 0 })).toBe('Pour the 3 L into the 5 L')
  })
})

group('pour jug faces', () => {
  const base = { amount: 2, cap: 5, lifted: false, flow: null, oops: false, end: null } as const
  it('the resting face follows how full the jug is', () => {
    expect(jugMood({ ...base, amount: 0 })).toBe('sleepy')
    expect(jugMood({ ...base, amount: 2 })).toBe('calm')
    expect(jugMood({ ...base, amount: 5 })).toBe('full')
  })
  it('what the jug is doing wins over how full it is', () => {
    expect(jugMood({ ...base, amount: 0, lifted: true })).toBe('lifted')
    expect(jugMood({ ...base, lifted: true, flow: 'out' })).toBe('pouring')
    expect(jugMood({ ...base, amount: 5, flow: 'in' })).toBe('gulping')
    expect(jugMood({ ...base, amount: 5, lifted: true, oops: true })).toBe('oops')
  })
  it('a solve beats everything: the jug holding the target beams, the other cheers', () => {
    expect(jugMood({ ...base, oops: true, flow: 'in', end: 'won' })).toBe('won')
    expect(jugMood({ ...base, amount: 0, end: 'cheer' })).toBe('happy')
  })
})
