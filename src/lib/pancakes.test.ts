import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { flip, gapList, gaps, generate, isSorted, LEVELS, levelKey, RULES, solve, starsFor, xpForBoard } from './pancakes'

// Independent model: a flip written by hand, position by position, and a plain BFS over every
// ordering of the stack. No gap counting: the tests compare the solver against this.
function handFlip(s: readonly number[], k: number): number[] {
  const out: number[] = []
  for (let i = 0; i < s.length; i++) out.push(i <= k ? s[k - i] : s[i])
  return out
}
/** Fewest flips from every stack of n pancakes to the sorted one (flips are their own undo, so BFS from sorted). */
function bruteDistances(n: number) {
  const sorted = Array.from({ length: n }, (_, i) => i + 1)
  const dist = new Map([[sorted.join(), 0]])
  const queue = [sorted]
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q], d = dist.get(s.join())!
    for (let k = 1; k < n; k++) {
      const t = handFlip(s, k)
      if (!dist.has(t.join())) { dist.set(t.join(), d + 1); queue.push(t) }
    }
  }
  return dist
}
const replay = (s: readonly number[], path: readonly number[]) => path.reduce<number[]>((t, k) => flip(t, k), [...s])

describe('pancakes: flips and gaps', () => {
  it('flips the top part over and leaves the rest', () => {
    expect(flip([3, 1, 2, 5, 4], 2)).toEqual([2, 1, 3, 5, 4])
    expect(flip([3, 1, 2], 0)).toEqual([3, 1, 2])
    expect(flip([1, 2, 3], 2)).toEqual([3, 2, 1])
    const s = [4, 2, 5, 1, 3]
    for (let k = 0; k < 5; k++) {
      expect(flip(s, k)).toEqual(handFlip(s, k))
      expect(flip(flip(s, k), k)).toEqual(s) // a flip undoes itself
    }
    expect(s).toEqual([4, 2, 5, 1, 3]) // and never changes its input
  })

  it('counts a gap under each pancake whose neighbour below, or the plate, is not one size away', () => {
    expect(gapList([1, 2, 3, 4])).toEqual([])
    expect(gapList([4, 3, 2, 1])).toEqual([3]) // only the plate: 1 sits on it
    expect(gapList([2, 1, 3])).toEqual([1]) // 1 on 3
    expect(gaps([3, 1, 4, 2])).toBe(4)
  })

  it('has no gaps exactly when the stack is sorted', () => {
    for (const n of [3, 4, 5, 6]) for (const k of bruteDistances(n).keys()) {
      const s = k.split(',').map(Number)
      expect(gaps(s) === 0).toBe(isSorted(s))
    }
  })

  it('closes or opens at most one gap per flip, so the gaps are a floor on the flips', () => {
    for (const n of [3, 4, 5, 6, 7]) for (const [k, d] of bruteDistances(n)) {
      const s = k.split(',').map(Number)
      expect(gaps(s)).toBeLessThanOrEqual(d)
      for (let f = 0; f < n; f++) expect(Math.abs(gaps(flip(s, f)) - gaps(s))).toBeLessThanOrEqual(1)
    }
  })
})

describe('pancakes: the solver', () => {
  it('finds a shortest sort for every stack of 2 to 6 pancakes, and samples of 7 and 8', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const [k, d] of bruteDistances(n)) {
      const s = k.split(',').map(Number), p = solve(s)
      expect(p).toHaveLength(d)
      expect(isSorted(replay(s, p))).toBe(true)
      for (const f of p) expect(f).toBeGreaterThanOrEqual(1)
    }
    for (const n of [7, 8]) {
      const all = [...bruteDistances(n)], rng = seeded(n)
      for (let t = 0; t < 150; t++) {
        const [k, d] = all[Math.floor(rng() * all.length)], s = k.split(',').map(Number), p = solve(s)
        expect(p).toHaveLength(d)
        expect(isSorted(replay(s, p))).toBe(true)
      }
    }
  })

  it('needs at most 3, 4, 5, 7 and 8 flips for 3 to 7 pancakes (the known pancake numbers)', () => {
    expect([3, 4, 5, 6, 7].map(n => Math.max(...bruteDistances(n).values()))).toEqual([3, 4, 5, 7, 8])
  })

  it('returns no flips for a sorted stack', () => {
    expect(solve([1, 2, 3, 4, 5])).toEqual([])
  })
})

describe('pancakes: boards', () => {
  for (const level of LEVELS) {
    it(`${level} stacks have the level's size and par, and par is never below the gaps`, () => {
      const r = RULES[level], rng = seeded(level.length * 7)
      for (let t = 0; t < 40; t++) {
        const b = generate(level, rng)
        expect(b.level).toBe(level)
        expect([...b.stack].sort((a, c) => a - c)).toEqual(Array.from({ length: r.n }, (_, i) => i + 1))
        expect(b.par).toBe(solve(b.stack).length)
        expect(b.par).toBeGreaterThanOrEqual(r.par[0])
        expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(b.gaps).toBe(gaps(b.stack))
        expect(b.par).toBeGreaterThanOrEqual(b.gaps)
      }
    })
  }

  it('checks Learn par against the brute-force search', () => {
    const d = bruteDistances(5), rng = seeded(11)
    for (let t = 0; t < 60; t++) { const b = generate('Learn', rng); expect(b.par).toBe(d.get(b.stack.join())) }
  })

  it('gives the same stack for the same seed, and never the one it was asked to avoid', () => {
    expect(generate('Easy', seeded(5))).toEqual(generate('Easy', seeded(5)))
    const first = generate('Learn', seeded(3))
    expect(generate('Learn', seeded(3), first.stack).stack).not.toEqual(first.stack)
  })
})

describe('pancakes: scoring', () => {
  it('gives 3 stars at par, 2 within two flips, 1 beyond, and at most 2 after the next-flip hint', () => {
    expect([starsFor(5, 5, false), starsFor(4, 5, false), starsFor(7, 5, false), starsFor(8, 5, false)]).toEqual([3, 3, 2, 1])
    expect([starsFor(5, 5, true), starsFor(8, 5, true)]).toEqual([2, 1])
  })

  it('gives more XP on harder levels and for 3 stars, and tags levels', () => {
    expect([xpForBoard('Learn', 2), xpForBoard('Easy', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 100, 120])
    expect(levelKey('Hard')).toBe('pancakes:Hard')
  })
})
