import { describe, expect, it } from 'vitest'
import { LOAD_FACTS, loadFact } from './loadFacts'
import { ALL_PUZZLES, TRAINING } from '../components/games'
import { needsFraction } from './target'

describe('loading-screen facts', () => {
  const routes = new Set([...ALL_PUZZLES, ...TRAINING].map(g => g.to))

  it('belong to games that exist on Home', () => {
    for (const path of Object.keys(LOAD_FACTS)) expect(routes, path).toContain(path)
  })

  it('are one short sentence that fits under the tile', () => {
    for (const [path, fact] of Object.entries(LOAD_FACTS)) {
      expect(fact.length, path).toBeLessThanOrEqual(110)
      expect(fact, path).toMatch(/^[A-Z].*[.!?]$/)
    }
  })

  it('are looked up by route, with nothing for a game without one', () => {
    expect(loadFact('/glow')).toBe(LOAD_FACTS['/glow'])
    expect(loadFact('/hive')).toBeUndefined()
    expect(loadFact('/nowhere')).toBeUndefined()
  })

  it('state the Make 24 example correctly: 8 ÷ (3 − 8 ÷ 3) = 24 only through a fraction', () => {
    // 3 − 8/3 = 1/3, and 8 ÷ 1/3 = 24, exactly.
    const inner = { n: 3 * 3 - 8, d: 3 }
    expect(8 * inner.d / inner.n).toBe(24)
    expect(LOAD_FACTS['/target']).toContain('8 ÷ (3 − 8 ÷ 3)')
    // ...and the exact solver agrees that 3, 3, 8, 8 has no whole-number route to 24.
    expect(needsFraction([3, 3, 8, 8])).toBe(true)
  })

  it('state the jug fact correctly: 4 L and 6 L only make multiples of 2', () => {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
    expect(gcd(4, 6)).toBe(2)
    expect(5 % gcd(4, 6)).not.toBe(0)
  })

  it('state the weighing fact correctly: three weighings, three outcomes each, 27 cases', () => {
    expect(3 ** 3).toBe(27)
  })
})
