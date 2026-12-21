import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { comboMult, xpForAnswer } from './game'
import {
  best, bestKey, changeOf, changes, COINS, coinsFor, deal, fits, greedy, isTrap, judge, keepsCombo, levelTag, LEVELS, MOON_SETS,
  par, patienceMs, points, SHIFT, SHOP, SPECS, TRAP_RATE, WRONG_COST, wayText, xpFor,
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
    for (const level of LEVELS) expect(patienceMs(level, SPECS[level].par[0])).toBeGreaterThanOrEqual(12000)
    expect(SHIFT).toBe(10)
    expect(WRONG_COST).toBeGreaterThan(0)
    expect(WRONG_COST).toBeLessThan(1)
  })
})
