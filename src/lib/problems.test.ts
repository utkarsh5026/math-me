import { describe, expect, it } from 'vitest'
import { generate, generateMixed, MAX_LEVEL, MIN_LEVEL, OPS, type Op } from './problems'
import { seeded } from './rng'
import { parse, typeable } from '../test/math'

/*
 * These tables are copied from problems.ts on purpose. If someone changes a
 * range, these tests fail and the change has to be made here too, knowingly.
 */
type Range4 = [number, number, number, number]
const ADD: Range4[] = [
  [2, 9, 2, 9], [10, 49, 2, 9], [10, 49, 10, 49], [10, 99, 10, 99], [100, 499, 10, 99],
  [100, 999, 10, 99], [100, 999, 100, 999], [1000, 4999, 100, 999], [1000, 9999, 100, 999], [1000, 9999, 1000, 9999],
]
const MUL: Range4[] = [
  [2, 5, 2, 9], [2, 9, 2, 9], [2, 12, 2, 12], [10, 19, 2, 9], [10, 99, 2, 9],
  [10, 19, 10, 19], [10, 99, 10, 19], [100, 999, 2, 9], [10, 99, 10, 99], [100, 999, 10, 99],
]
const SQ: [number, number][] = [
  [2, 9], [2, 12], [2, 15], [11, 20], [11, 25], [21, 40], [26, 50], [41, 75], [51, 99], [90, 130],
]
const PCT: number[][] = [
  [10, 50], [10, 20, 50], [10, 20, 25, 50], [5, 10, 20, 25, 50, 75], [5, 15, 20, 25, 30, 75],
  [5, 15, 30, 40, 60, 75], [12, 15, 35, 45, 60, 80], [8, 12, 35, 45, 65, 85], [4, 8, 12, 16, 35, 65], [3, 7, 12, 17, 33, 66],
]

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1)
const N = 1500
const inRange = (x: number, lo: number, hi: number) => x >= lo && x <= hi
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

function sample(op: Op, level: number, n = N, seed = 1000 * level + op.length) {
  const rng = seeded(seed)
  return Array.from({ length: n }, () => generate(op, level, rng))
}

describe('every operation at every level', () => {
  it('has the six operations in a fixed order', () => {
    expect(OPS.map(o => o.id)).toEqual(['add', 'sub', 'mul', 'div', 'sq', 'pct'])
    expect(OPS.map(o => o.symbol)).toEqual(['+', '−', '×', '÷', 'x²', '%'])
    expect([MIN_LEVEL, MAX_LEVEL]).toEqual([1, 10])
  })

  for (const { id } of OPS) {
    it(`${id}: answer is whole, non-negative, typeable and matches the text`, () => {
      for (const l of LEVELS) for (const p of sample(id, l)) {
        const parsed = parse(p.text)
        expect(p.op, p.text).toBe(id)
        expect(parsed.kind, p.text).toBe(id)
        expect(parsed.value, p.text).toBe(p.answer)
        expect(typeable(p.answer), `${p.text} = ${p.answer}`).toBe(true)
      }
    })
  }
})

describe('operand ranges per level', () => {
  it('add: one operand from each range, shown in either order', () => {
    LEVELS.forEach((l, i) => {
      const [a1, a2, b1, b2] = ADD[i]
      let swapped = 0
      for (const p of sample('add', l)) {
        const { a, b } = parse(p.text)
        const straight = inRange(a, a1, a2) && inRange(b, b1, b2)
        const flipped = inRange(b, a1, a2) && inRange(a, b1, b2)
        expect(straight || flipped, `L${l} ${p.text}`).toBe(true)
        if (!straight) swapped++
      }
      // Both orders show up when the two ranges don't overlap.
      if (a1 > b2) expect(swapped, `L${l}`).toBeGreaterThan(0)
    })
  })

  it('sub: built backwards as (b + c) − b, so the answer c is in the second range', () => {
    LEVELS.forEach((l, i) => {
      const [a1, a2, b1, b2] = ADD[i]
      for (const p of sample('sub', l)) {
        const { a, b } = parse(p.text)
        expect(inRange(b, a1, a2), `L${l} ${p.text}`).toBe(true)
        expect(inRange(p.answer, b1, b2), `L${l} ${p.text}`).toBe(true)
        expect(a - b).toBe(p.answer)
        expect(p.answer).toBeGreaterThan(0)
      }
    })
  })

  it('mul: one factor from each range, shown in either order', () => {
    LEVELS.forEach((l, i) => {
      const [a1, a2, b1, b2] = MUL[i]
      for (const p of sample('mul', l)) {
        const { a, b } = parse(p.text)
        const ok = (inRange(a, a1, a2) && inRange(b, b1, b2)) || (inRange(b, a1, a2) && inRange(a, b1, b2))
        expect(ok, `L${l} ${p.text}`).toBe(true)
      }
    })
  })

  it('div: (a × b) ÷ b, divisor at least 2, always an exact whole quotient', () => {
    LEVELS.forEach((l, i) => {
      const [a1, a2, b1, b2] = MUL[i]
      for (const p of sample('div', l)) {
        const { a: dividend, b: divisor } = parse(p.text)
        expect(divisor, p.text).toBeGreaterThanOrEqual(2)
        expect(inRange(divisor, Math.max(2, b1), b2), `L${l} ${p.text}`).toBe(true)
        expect(inRange(p.answer, a1, a2), `L${l} ${p.text}`).toBe(true)
        expect(dividend % divisor, p.text).toBe(0)
        expect(dividend).toBe(p.answer * divisor)
      }
    })
  })

  it('sq: base is in range and every value in the range appears', () => {
    LEVELS.forEach((l, i) => {
      const [lo, hi] = SQ[i]
      const seen = new Set<number>()
      for (const p of sample('sq', l)) {
        const { a } = parse(p.text)
        expect(inRange(a, lo, hi), `L${l} ${p.text}`).toBe(true)
        seen.add(a)
      }
      expect(seen.size, `L${l}`).toBe(hi - lo + 1)
    })
  })

  it('pct: percent comes from the level list, the base keeps the answer whole, and the base stays capped', () => {
    LEVELS.forEach((l, i) => {
      const cap = i < 4 ? 400 : 1200
      const seenP = new Set<number>()
      for (const p of sample('pct', l)) {
        const { a: pct, b: n } = parse(p.text)
        expect(PCT[i], `L${l} ${p.text}`).toContain(pct)
        seenP.add(pct)
        const step = 100 / gcd(pct, 100)
        expect(n % step, p.text).toBe(0)
        expect(n, p.text).toBeGreaterThanOrEqual(step)
        expect(n, p.text).toBeLessThanOrEqual(step * Math.max(2, Math.floor(cap / step)))
      }
      expect([...seenP].sort((x, y) => x - y), `L${l}`).toEqual([...PCT[i]].sort((x, y) => x - y))
    })
  })
})

describe('levels', () => {
  const text = (level: number) => generate('add', level, seeded(1)).text
  it('levels below 1 act as level 1 and above 10 as level 10', () => {
    expect(text(0)).toBe(text(1))
    expect(text(-3)).toBe(text(1))
    expect(text(11)).toBe(text(10))
    expect(text(99)).toBe(text(10))
  })
  it('fractional levels (from the adaptive staircase) round to the nearest level', () => {
    expect(text(2.49)).toBe(text(2))
    expect(text(2.5)).toBe(text(3))
    expect(text(9.6)).toBe(text(10))
  })
})

describe('golden problems (exact current output for seed 42)', () => {
  const first3 = (op: Op, level: number) => { const r = seeded(42); return [0, 1, 2].map(() => generate(op, level, r).text) }
  it('matches what the generators produce today', () => {
    expect(first3('add', 1)).toEqual(['5 + 6', '3 + 7', '6 + 4'])
    expect(first3('add', 5)).toEqual(['50 + 340', '25 + 367', '66 + 209'])
    expect(first3('add', 10)).toEqual(['5034 + 6409', '2573 + 7027', '6622 + 3459'])
    expect(first3('sub', 1)).toEqual(['11 − 6', '15 − 8', '9 − 3'])
    expect(first3('sub', 5)).toEqual(['390 − 340', '510 − 440', '226 − 169'])
    expect(first3('sub', 10)).toEqual(['11443 − 6409', '15699 − 8672', '8312 − 2573'])
    expect(first3('mul', 1)).toEqual(['5 × 4', '3 × 4', '6 × 3'])
    expect(first3('mul', 5)).toEqual(['5 × 64', '3 × 70', '6 × 34'])
    expect(first3('mul', 10)).toEqual(['50 × 640', '25 × 702', '66 × 345'])
    expect(first3('div', 1)).toEqual(['20 ÷ 5', '35 ÷ 7', '12 ÷ 6'])
    expect(first3('div', 5)).toEqual(['320 ÷ 5', '602 ÷ 7', '150 ÷ 6'])
    expect(first3('div', 10)).toEqual(['32000 ÷ 50', '60690 ÷ 70', '14649 ÷ 57'])
    expect(first3('sq', 1)).toEqual(['6²', '5²', '8²'])
    expect(first3('sq', 5)).toEqual(['20²', '17²', '23²'])
    expect(first3('sq', 10)).toEqual(['114²', '108²', '124²'])
    expect(first3('pct', 1)).toEqual(['50% of 180', '50% of 268', '10% of 220'])
    expect(first3('pct', 5)).toEqual(['25% of 540', '75% of 804', '15% of 640'])
    expect(first3('pct', 10)).toEqual(['17% of 600', '66% of 850', '7% of 700'])
  })
})

describe('generateMixed', () => {
  it('only uses the chosen operations, and uses all of them', () => {
    const rng = seeded(11)
    const seen = new Set<string>()
    for (let k = 0; k < 2000; k++) {
      const p = generateMixed(['mul', 'pct'], 4, rng)
      expect(['mul', 'pct']).toContain(p.op)
      seen.add(p.op)
    }
    expect(seen.size).toBe(2)
  })
  it('a per-operation level map uses that level, and level 3 when an op is missing', () => {
    const rng = seeded(12)
    for (let k = 0; k < 2000; k++) {
      const p = generateMixed(['sq', 'add'], { sq: 10 }, rng)
      const { a, b } = parse(p.text)
      if (p.op === 'sq') expect(inRange(a, 90, 130), p.text).toBe(true)
      else expect(inRange(a, 10, 49) && inRange(b, 10, 49), p.text).toBe(true)
    }
  })
  it('is reproducible with a seed', () => {
    const run = () => { const r = seeded(77); return Array.from({ length: 50 }, () => generateMixed(['add', 'sub', 'mul', 'div'], 6, r)) }
    expect(run()).toEqual(run())
  })
})
