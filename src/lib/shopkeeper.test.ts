import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { comboMult, xpForAnswer } from './game'
import {
  BEA, best, bestKey, changeOf, changes, COINS, coinsFor, deal, exactly, fits, FUSS, greedy, isTrap, judge, keepsCombo, levelTag, LEVELS, lineUp, meets,
  MOON_SETS, par, patienceMs, PIP_COINS, points, SHIFT, SHOP, SPECS, TRAP_RATE, WISH_MAX, WISH_SPOTS, WRONG_COST, wayText, wishesFor, wishWay, xpFor,
  type Kind, type Wish,
} from './shopkeeper'

/**
 * Brute force for the fewest coins, independent of the solver: try every way
 * to choose how many of each coin (each count up to amount / coin) and keep
 * the smallest total count that makes the amount exactly.
 */
function brute(coins: readonly number[], amount: number): number {
  let bestN = Infinity
  const go = (k: number, left: number, n: number) => {
    if (left === 0) { bestN = Math.min(bestN, n); return }
    if (k === coins.length || n >= bestN) return
    for (let m = Math.floor(left / coins[k]); m >= 0; m--) go(k + 1, left - m * coins[k], n + m)
  }
  go(0, amount, 0)
  return bestN
}
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const ALL_SETS = [COINS, ...MOON_SETS]

describe('Shopkeeper: the coin solver', () => {
  it('finds the fewest coins for every amount up to 120, checked by brute force', () => {
    for (const coins of ALL_SETS) {
      for (let a = 0; a <= 120; a++) {
        const way = best(coins, a)
        expect(sum(way), `${coins} ${a}`).toBe(a)
        expect(way.every(c => coins.includes(c))).toBe(true)
        expect(way.length, `${coins} ${a}`).toBe(brute(coins, a))
        expect(par(coins, a)).toBe(way.length)
        expect([...way].sort((x, y) => y - x)).toEqual(way)
      }
    }
  })

  it('knows the well-known ones', () => {
    expect(best([1, 3, 4], 6)).toEqual([3, 3])
    expect(greedy([1, 3, 4], 6)).toEqual([4, 1, 1])
    expect(best(COINS, 13)).toEqual([10, 2, 1])
    expect(best(COINS, 99)).toEqual([50, 20, 20, 5, 2, 2])
    expect(best([1, 7, 10], 14)).toEqual([7, 7])
    expect(best(COINS, 0)).toEqual([])
    expect(wayText([3, 3])).toBe('3 + 3')
  })

  it('biggest-first always makes the amount, and is never better than par', () => {
    for (const coins of ALL_SETS) for (let a = 0; a <= 120; a++) {
      const g = greedy(coins, a)
      expect(sum(g)).toBe(a)
      expect(g.length).toBeGreaterThanOrEqual(par(coins, a))
      expect(isTrap(coins, a)).toBe(g.length > par(coins, a))
    }
  })

  it('everyday coins have no traps, and every Moon set has some', () => {
    for (let a = 0; a <= 200; a++) expect(isTrap(COINS, a)).toBe(false)
    for (const coins of MOON_SETS) expect(changes('Hard', coins).some(a => isTrap(coins, a)), String(coins)).toBe(true)
    expect(isTrap([1, 3, 4], 6)).toBe(true)
    expect(isTrap([1, 3, 4], 7)).toBe(false)
  })
})

describe('Shopkeeper: shops and customers', () => {
  it('names a shop for every level', () => {
    expect(LEVELS.map(l => SHOP[l])).toEqual(['Corner shop', 'Market', 'Moon market'])
    expect(SPECS.Medium.show).toBe(false)
    expect(SPECS.Easy.show && SPECS.Hard.show).toBe(true)
  })

  it('lists only changes in range and in par range; the Market leaves out multiples of 5', () => {
    for (const level of LEVELS) for (const coins of level === 'Hard' ? MOON_SETS : [COINS]) {
      const list = changes(level, coins), s = SPECS[level]
      expect(list.length).toBeGreaterThan(8)
      for (const a of list) {
        expect(a).toBeGreaterThanOrEqual(s.lo)
        expect(a).toBeLessThanOrEqual(s.hi)
        expect(par(coins, a)).toBeGreaterThanOrEqual(s.par[0])
        expect(par(coins, a)).toBeLessThanOrEqual(s.par[1])
        if (level === 'Medium') expect(a % 5).not.toBe(0)
      }
    }
  })

  it('deals customers who need change in the shop’s range, never the same change twice running', () => {
    const rng = seeded(7)
    for (const level of LEVELS) {
      const coins = coinsFor(level, rng)
      expect(level === 'Hard' ? MOON_SETS.includes(coins) : coins === COINS).toBe(true)
      let prev = 0
      for (let k = 0; k < 400; k++) {
        const c = deal(level, coins, prev, rng), ch = changeOf(c)
        expect(changes(level, coins)).toContain(ch)
        expect(SPECS[level].notes).toContain(c.paid)
        expect(c.bill).toBeGreaterThanOrEqual(1)
        expect(ch).not.toBe(prev)
        prev = ch
      }
    }
  })

  it('makes about half the Moon market’s customers traps', () => {
    const rng = seeded(3)
    let traps = 0
    const n = 2000
    for (let k = 0; k < n; k++) {
      const coins = MOON_SETS[k % MOON_SETS.length]
      if (isTrap(coins, changeOf(deal('Hard', coins, 0, rng)))) traps++
    }
    expect(traps / n).toBeGreaterThan(TRAP_RATE - 0.05)
    expect(traps / n).toBeLessThan(TRAP_RATE + 0.05)
  })

  it('still deals when a shop has no traps to give', () => {
    const c = deal('Hard', COINS, 0, () => 0)
    expect(changes('Hard', COINS)).toContain(changeOf(c))
  })

  it('is the same for the same seed', () => {
    const a = deal('Medium', COINS, 0, seeded(42)), b = deal('Medium', COINS, 0, seeded(42))
    expect(a).toEqual(b)
    expect(coinsFor('Hard', seeded(5))).toEqual(coinsFor('Hard', seeded(5)))
    expect(levelTag('Hard')).toBe('shop:Hard')
    expect(bestKey('Easy')).toBe('shop:Easy')
  })
})

/** Every way to make `amount` with exactly n coins, by brute force: pick coins one at a time, never bigger than the last. */
function allWays(coins: readonly number[], amount: number, n: number, most = Infinity): number[][] {
  if (n === 0) return amount === 0 ? [[]] : []
  return coins.filter(c => c <= most && c <= amount).flatMap(c => allWays(coins, amount - c, n - 1, c).map(w => [c, ...w]))
}

describe('Shopkeeper: wishes', () => {
  it('knows whether the coins are how they want them', () => {
    const five: Wish = { k: 'count', n: 5 }
    expect(meets(null, [10, 2])).toBe(true)
    expect(meets(five, [10, 2])).toBe(false)
    expect(meets(five, [5, 2, 2, 2, 1])).toBe(true)
    expect(meets(BEA, [10, 2, 2])).toBe(false)
    expect(meets(BEA, [10, 2, 2, 2, 2])).toBe(true)
    expect(meets(FUSS, [10, 5, 1])).toBe(false)
    expect(meets(FUSS, [10, 2, 2, 2])).toBe(true)
  })

  it('finds a way with exactly n coins whenever there is one, checked by brute force', () => {
    for (const coins of [COINS, ...MOON_SETS, [5, 7]]) for (let a = 1; a <= 30; a++) for (let n = 1; n <= 6; n++) {
      const way = exactly(coins, a, n)
      expect(way !== null, `${coins}: ${a} in ${n}`).toBe(allWays(coins, a, n).length > 0)
      if (way) { expect(way).toHaveLength(n); expect(sum(way)).toBe(a); expect(way.every(c => coins.includes(c))).toBe(true) }
    }
  })

  it('finds the fewest coins that meet each wish, checked by brute force', () => {
    for (const wish of [BEA, FUSS]) for (let a = 1; a <= 45; a++) {
      const way = wishWay(COINS, a, wish)
      let fewest = 0
      for (let n = 1; n <= 9 && !fewest; n++) if (allWays(COINS, a, n).some(w => meets(wish, w))) fewest = n
      expect(way?.length ?? 0, `${JSON.stringify(wish)} ${a}`).toBe(fewest)
      if (way) { expect(sum(way)).toBe(a); expect(meets(wish, way)).toBe(true); expect([...way].sort((x, y) => y - x)).toEqual(way) }
    }
    expect(wishWay(COINS, 13, null)).toEqual([10, 2, 1])
    expect(wishWay(COINS, 12, { k: 'count', n: 5 })).toEqual([5, 2, 2, 2, 1])
    expect(wishWay(COINS, 18, BEA)).toEqual([10, 2, 2, 2, 2])
    expect(wishWay(COINS, 16, FUSS)).toEqual([10, 2, 2, 2])
    // Three 2s don't fit in 5, a shop may have no 2s, and without 1s the rest may not be payable.
    expect(wishWay(COINS, 5, BEA)).toBeNull()
    expect(wishWay([1, 3, 4], 9, BEA)).toBeNull()
    expect(wishWay([1, 3], 5, { k: 'no', coin: 1 })).toBeNull()
  })

  it('only offers a wish that can be met, that biggest-first gets wrong, and that fits the slots', () => {
    for (const level of ['Easy', 'Medium'] as const) for (const kind of ['kid', 'rider', 'fuss'] as const) {
      const list = changes(level, COINS).filter(a => wishesFor(kind, COINS, a).length)
      expect(list.length, `${level} ${kind}`).toBeGreaterThan(12)
      for (const a of list) for (const w of wishesFor(kind, COINS, a)) {
        expect(meets(w, greedy(COINS, a))).toBe(false)
        const way = wishWay(COINS, a, w)!
        expect(judge(COINS, a, way, w)).toBe('par')
        expect(way.length).toBeLessThanOrEqual(WISH_MAX)
        if (w.k === 'count') { expect(w.n).toBeGreaterThanOrEqual(PIP_COINS[0]); expect(w.n).toBeLessThanOrEqual(PIP_COINS[1]) }
      }
    }
    expect(wishesFor('plain', COINS, 13)).toEqual([])
  })

  it('deals each regular a wish of their own, with the change in the shop’s range', () => {
    const rng = seeded(11), shape: Record<Kind, Wish['k'] | undefined> = { plain: undefined, kid: 'count', rider: 'have', fuss: 'no' }
    for (const level of ['Easy', 'Medium'] as const) for (const kind of ['plain', 'kid', 'rider', 'fuss'] as const) {
      let prev = 0
      for (let k = 0; k < 200; k++) {
        const c = deal(level, COINS, prev, rng, kind), a = changeOf(c)
        expect(c.kind).toBe(kind)
        expect(c.wish?.k).toBe(shape[kind])
        expect(changes(level, COINS)).toContain(a)
        expect(a).not.toBe(prev)
        if (c.wish) expect(wishesFor(kind, COINS, a)).toContainEqual(c.wish)
        prev = a
      }
    }
    // A shop with nothing to suit them: they come as a plain customer.
    expect(deal('Hard', [1, 3, 4], 0, rng, 'rider')).toMatchObject({ kind: 'plain', wish: null })
  })

  it('lines up the same number of wishes in the same places every shift, Pip first, and none in the Moon market', () => {
    for (const level of ['Easy', 'Medium'] as const) for (let seed = 1; seed <= 40; seed++) {
      const line = lineUp(level, seeded(seed))
      expect(line).toHaveLength(SHIFT)
      expect(line.flatMap((k, i) => (k === 'plain' ? [] : [i]))).toEqual([...WISH_SPOTS])
      expect(line[0]).toBe('plain')
      expect(line[WISH_SPOTS[0]]).toBe('kid')
      expect(['kid', 'rider', 'fuss'].map(k => line.filter(x => x === k).length)).toEqual([3, 2, 2])
    }
    expect(lineUp('Hard').every(k => k === 'plain')).toBe(true)
  })

  it('scores a perfect shift the same whoever comes', () => {
    const perfect = (seed: number) => {
      const rng = seeded(seed)
      let combo = 0, prev = 0, tips = 0
      for (const kind of lineUp('Easy', rng)) {
        const c = deal('Easy', COINS, prev, rng, kind); prev = changeOf(c)
        expect(judge(COINS, prev, wishWay(COINS, prev, c.wish)!, c.wish)).toBe('par')
        tips += points('par', ++combo, !!c.wish)
      }
      return tips
    }
    for (let seed = 1; seed <= 30; seed++) expect(perfect(seed)).toBe(330)
  })

  it('judges a wish: the right total isn’t enough, any way of meeting an exact count is par', () => {
    const five: Wish = { k: 'count', n: 5 }
    expect(judge(COINS, 13, [10, 2, 1], five)).toBeNull()
    expect(judge(COINS, 13, [5, 5, 1, 1, 1], five)).toBe('par')
    expect(judge(COINS, 13, [5, 2, 2, 2, 2], five)).toBe('par')
    expect(judge(COINS, 18, [10, 5, 2, 1], BEA)).toBeNull()
    expect(judge(COINS, 18, [10, 2, 2, 2, 2], BEA)).toBe('par')
    expect(judge(COINS, 18, [10, 2, 2, 2, 1, 1], BEA)).toBe('over')
    expect(judge(COINS, 16, [10, 5, 1], FUSS)).toBeNull()
    expect(judge(COINS, 16, [10, 2, 2, 1, 1], FUSS)).toBe('over')
  })
})

describe('Shopkeeper: serving and scoring', () => {
  it('bounces a coin that would give too much, only then', () => {
    expect(fits(8, [5], 2)).toBe(true)
    expect(fits(8, [5], 3)).toBe(true)
    expect(fits(8, [5], 5)).toBe(false)
  })

  it('hands over only on the exact change, at par or over it', () => {
    expect(judge([1, 3, 4], 6, [3, 3])).toBe('par')
    expect(judge([1, 3, 4], 6, [4, 1, 1])).toBe('over')
    expect(judge([1, 3, 4], 6, [4, 1])).toBeNull()
    expect(judge(COINS, 13, [10, 2, 1])).toBe('par')
    expect(judge(COINS, 13, [5, 5, 2, 1])).toBe('over')
    expect(judge(COINS, 13, [10, 5])).toBeNull()
  })

  it('tips 10 at par, 15 when biggest-first would lose, times the combo; 3 over par; nothing when they walk off', () => {
    for (const combo of [0, 1, 3, 6, 12]) {
      expect(points('par', combo, false)).toBe(10 * comboMult(combo))
      expect(points('par', combo, true)).toBe(15 * comboMult(combo))
      expect(points('over', combo, true)).toBe(3)
      expect(points('gone', combo, false)).toBe(0)
    }
    expect(keepsCombo('par')).toBe(true)
    expect(keepsCombo('over')).toBe(false)
    expect(keepsCombo('gone')).toBe(false)
  })

  it('gives XP like the other Training modes', () => {
    expect(xpFor('par', 2, 900)).toBe(xpForAnswer(2, 900))
    expect(xpFor('over', 2, 900)).toBe(5)
    expect(xpFor('gone', 2, 900)).toBe(0)
  })

  it('gives more patience for more coins, and more in the Market', () => {
    expect(patienceMs('Easy', 3)).toBeGreaterThan(patienceMs('Easy', 2))
    expect(patienceMs('Medium', 3)).toBeGreaterThan(patienceMs('Easy', 3))
    expect(patienceMs('Hard', 2)).toBe(13000)
    expect(patienceMs('Easy', 4, true)).toBe(patienceMs('Easy', 4) + 8000)
    for (const level of LEVELS) expect(patienceMs(level, SPECS[level].par[0])).toBeGreaterThanOrEqual(12000)
    expect(SHIFT).toBe(10)
    expect(WRONG_COST).toBeGreaterThan(0)
    expect(WRONG_COST).toBeLessThan(1)
  })
})
