import { describe as group, expect, it } from 'vitest'
import { lastPour, amounts, jugMood, bestKey, describe, FULL_MARKS, gcd, gcdOf, generate, hasTarget, LEVELS, MOVES, movesFor, PAIR_LEVELS, pairCan, pairReasons, pairsTrap, par, parsFrom, pool, RULES, solve, starsFor, step, threeStars, xpForBoard, type Board, type Pair } from './pour'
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
  it('every board in a two-jug pool fits its level: jug sizes, a fair target, par in range or provably impossible', () => {
    for (const level of PAIR_LEVELS) {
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
    expect(sizes).toEqual({ Learn: [13, 0], Easy: [44, 38], Medium: [75, 25], Hard: [123, 121], Trio: [71, 236] })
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

// Three jugs, written out independently: every move as plain arithmetic, and a flood of the state space.
type Trip = [number, number, number]
function apply3(caps: Trip, s: Trip, k: number): Trip {
  const n: Trip = [...s]
  if (k < 3) n[k] = caps[k] // fill
  else if (k < 6) n[k - 3] = 0 // empty
  else { const [i, j] = [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]][k - 6], t = Math.min(s[i], caps[j] - s[j]); n[i] -= t; n[j] += t }
  return n
}
/** Fewest moves from empty jugs to each amount in a single jug (by flooding), or undefined for amounts never seen. */
function flood3(caps: Trip): Map<number, number> {
  const dist = new Map([['0,0,0', 0]]), queue: Trip[] = [[0, 0, 0]], first = new Map<number, number>()
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q], d = dist.get(s.join())!
    for (const v of s) if (!first.has(v)) first.set(v, d)
    for (let k = 0; k < 12; k++) { const n = apply3(caps, s, k); if (!dist.has(n.join())) { dist.set(n.join(), d + 1); queue.push(n) } }
  }
  return first
}

group('pour with three jugs', () => {
  it('fill, empty and every pour match plain arithmetic, and moves that change nothing are refused', () => {
    const moves = movesFor(3)
    expect(moves).toHaveLength(12)
    for (const caps of [[2, 3, 5], [3, 4, 4], [1, 5, 6]] as Trip[])
      for (let x = 0; x <= caps[0]; x++) for (let y = 0; y <= caps[1]; y++) for (let z = 0; z <= caps[2]; z++) {
        moves.forEach((m, k) => {
          const s: Trip = [x, y, z], want = apply3(caps, s, k), got = step(caps, s, m)
          if (want.join() === s.join()) expect(got).toBeNull()
          else {
            expect(got).toEqual(want)
            if (m.k === 'pour') expect(got!.reduce((p, q) => p + q)).toBe(x + y + z) // a pour never creates or loses water
          }
        })
      }
  })
  it('the solver and the one-search pars agree with an independent flood on every set of jugs up to 9 litres', () => {
    for (let c = 1; c <= 9; c++) for (let b = 1; b <= c; b++) for (let a = 1; a <= b; a++) {
      const caps: Trip = [a, b, c], first = flood3(caps), pars = parsFrom(caps)
      for (let t = 1; t <= c; t++) {
        const want = first.get(t) ?? null
        expect(pars[t]).toBe(want)
        const path = solve(caps, [0, 0, 0], t)
        expect(path?.length ?? null).toBe(want)
        if (path) { let s: Trip = [0, 0, 0]; for (const m of path) s = step(caps, s, m)!; expect(hasTarget(s, t)).toBe(true) }
      }
    }
  })
  it('an amount can be made exactly when it is a multiple of the gcd of all three, no bigger than the biggest jug', () => {
    // The fact behind every impossible Trio board and its reveal, checked by brute force up to the level's biggest jug.
    for (let c = 1; c <= RULES.Trio.big[1]; c++) for (let b = 1; b <= c; b++) for (let a = 1; a <= b; a++) {
      const made = [...flood3([a, b, c]).keys()].sort((x, y) => x - y)
      expect(made).toEqual(amounts(a, b, c))
    }
  })
  it('the trap: 6, 10 and 15 make 1 litre together, though every pair of them shares a factor', () => {
    expect(gcdOf([6, 10, 15])).toBe(1)
    expect(pairsTrap([6, 10, 15])).toBe(true)
    expect(pairsTrap([4, 6, 9])).toBe(false) // 4 and 9 share nothing
    expect(pairsTrap([4, 6, 12])).toBe(false) // all three share 2: no trap, the gcd alone says no
    expect(pairsTrap([6, 10])).toBe(false)
    expect(par([6, 10, 15, 1])).toBe(4)
    for (const pair of [[6, 10], [6, 15], [10, 15]]) expect(par([...pair, 1])).toBeNull()
    expect(pairReasons([6, 10, 15], 1).map(r => `${r.pair}:${r.why}:${r.g}`)).toEqual(['6,10:step:2', '6,15:step:3', '10,15:step:5'])
    expect(pairReasons([4, 6, 12], 10).map(r => r.why)).toEqual(['small', 'step', 'step'])
    expect(pairReasons([3, 5, 8], 4).map(r => r.why)).toEqual(['can', 'can', 'can'])
  })
  it('pairCan is the two-jug rule, checked against the two-jug solver', () => {
    for (let x = 1; x <= 12; x++) for (let y = 1; y <= 12; y++) for (let t = 1; t <= 14; t++) expect(pairCan(x, y, t)).toBe(solve([x, y], [0, 0], t) !== null)
  })
  it('every Trio board fits: three different jugs, the third is never a spare, par in range or impossible by the gcd', () => {
    const r = RULES.Trio, { solvable, impossible } = pool('Trio')
    for (const [a, b, c, t] of [...solvable, ...impossible]) {
      expect(c).toBeGreaterThanOrEqual(r.big[0])
      expect(c).toBeLessThanOrEqual(r.big[1])
      expect(2 <= a && a < b && b < c).toBe(true)
      expect(t > 0 && t < c && t !== a && t !== b).toBe(true)
    }
    for (const board of solvable) {
      const [a, b, c, t] = board, p = par(board)!
      if (!pairsTrap([a, b, c])) { expect(p).toBeGreaterThanOrEqual(r.par[0]); expect(p).toBeLessThanOrEqual(r.par[1]) }
      // No two jugs alone can make it, checked with the two-jug solver.
      for (const pair of [[a, b], [a, c], [b, c]]) expect(par([...pair, t])).toBeNull()
    }
    for (const [a, b, c, t] of impossible) {
      expect(t % gcdOf([a, b, c])).not.toBe(0)
      expect(par([a, b, c, t])).toBeNull()
      expect(c % a && c % b && b % a).toBeTruthy()
    }
    // Every trap board is in: 6-10-15, 10-12-15 and 10-15-18, five targets each.
    const traps = solvable.filter(b => pairsTrap(b.slice(0, 3))).map(b => b.join('-'))
    expect(traps).toEqual(['6-10-15-1', '6-10-15-7', '6-10-15-11', '6-10-15-13', '6-10-15-14', '10-12-15-1', '10-12-15-7', '10-12-15-11', '10-12-15-13', '10-12-15-14', '10-15-18-1', '10-15-18-7', '10-15-18-11', '10-15-18-13', '10-15-18-17'])
  })
  it('Trio boards get their own best-score keys, apart from the two-jug boards', () => {
    expect(bestKey([6, 10, 15, 1])).toBe('pour:6-10-15-1')
    expect(bestKey([3, 5, 4])).toBe('pour:3-5-4')
    const trio = pool('Trio').keys
    for (const l of PAIR_LEVELS) for (const k of pool(l).keys) expect(trio.has(k)).toBe(false)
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
    expect(xpForBoard('Trio', 3)).toBe(110)
  })
  it('describes moves in plain words', () => {
    expect(describe([3, 5], { k: 'fill', i: 1 })).toBe('Fill the 5 L jug')
    expect(describe([3, 5], { k: 'empty', i: 0 })).toBe('Empty the 3 L jug')
    expect(describe([3, 5], { k: 'pour', i: 0 })).toBe('Pour the 3 L into the 5 L')
    expect(describe([6, 10, 15], { k: 'pour', i: 2, j: 0 })).toBe('Pour the 15 L into the 6 L')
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

group('lastPour (the "where to look" hint)', () => {
  it('makes the target in one pour, on every board of every level', () => {
    for (const level of LEVELS) {
      const { solvable, impossible } = pool(level)
      for (const b of [...solvable, ...impossible]) {
        const caps = b.slice(0, -1), t = b[b.length - 1]
        const p = lastPour(caps, caps.map(() => 0), t)!
        expect(p.i).not.toBe(p.j)
        for (const [v, c] of [[p.from, caps[p.i]], [p.to, caps[p.j]]]) expect(v >= 0 && v <= c).toBe(true)
        const moved = Math.min(p.from, caps[p.j] - p.to)
        expect(moved).toBeGreaterThan(0)
        expect([p.from - moved, p.to + moved]).toContain(t)
      }
    }
  })

  it('is the end of a shortest route when there is one', () => {
    for (const b of pool('Easy').solvable) {
      const caps = b.slice(0, -1), t = b[2], p = lastPour(caps, [0, 0], t)!
      const before = [0, 0]; before[p.i] = p.from; before[p.j] = p.to
      const there = bfsTo(caps, before)
      expect(there).toBe(par(b)! - 1)
    }
  })

  it('has nothing to say when one fill does it or the target is there', () => {
    expect(lastPour([3, 5], [0, 0], 5)).toBeNull()
    expect(lastPour([3, 5], [0, 4], 4)).toBeNull()
  })
})

/** Fewest moves from empty jugs to exactly this pair of amounts, with the hand-written moves. */
function bfsTo([a, b]: readonly number[], goal: readonly number[]): number | null {
  let edge: Pair[] = [[0, 0]]
  const seen = new Set(['0,0'])
  for (let d = 0; edge.length; d++) {
    if (edge.some(s => s.join() === goal.join())) return d
    edge = edge.flatMap(s => [0, 1, 2, 3, 4, 5].map(k => apply(a, b, s, k))).filter(s => !seen.has(s.join()) && !!seen.add(s.join()))
  }
  return null
}
