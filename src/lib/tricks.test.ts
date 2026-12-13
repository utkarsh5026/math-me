import { describe, expect, it } from 'vitest'
import { TRICKS, trickById } from './tricks'
import { seeded } from './rng'
import { exampleAnswer, parse, typeable } from '../test/math'

const N = 2000
const samples = (id: string, seed = 21) => {
  const t = trickById(id)!
  const rng = seeded(seed)
  return Array.from({ length: N }, () => t.gen(rng))
}
const within = (x: number, lo: number, hi: number) => x >= lo && x <= hi

describe('trick catalogue', () => {
  it('has the 12 tricks in a fixed order with unique ids', () => {
    expect(TRICKS.map(t => t.id)).toEqual([
      'times-11', 'square-5', 'near-100', 'diff-squares', 'times-5-25', 'complements',
      'double-halve', 'percent-swap', 'times-9', 'compensation', 'square-near', 'cross-multiply',
    ])
    expect(new Set(TRICKS.map(t => t.id)).size).toBe(TRICKS.length)
  })
  it('trickById finds each trick and returns undefined for unknown ids', () => {
    for (const t of TRICKS) expect(trickById(t.id)).toBe(t)
    expect(trickById('nope')).toBeUndefined()
  })
  it('every worked example ends with the right answer', () => {
    for (const t of TRICKS) {
      expect(exampleAnswer(t.example.steps), `${t.id}: ${t.example.problem}`).toBe(parse(t.example.problem).value)
    }
  })
  it('every trick has an explanation, an identity and steps', () => {
    for (const t of TRICKS) {
      expect(t.why.length, t.id).toBeGreaterThan(0)
      expect(t.identity.length, t.id).toBeGreaterThan(0)
      expect(t.example.steps.length, t.id).toBeGreaterThan(0)
      expect(['Starter', 'Core', 'Advanced']).toContain(t.level)
    }
  })
})

describe('every trick drill problem', () => {
  for (const t of TRICKS) {
    it(`${t.id}: answer is whole, non-negative, typeable and matches the text`, () => {
      for (const p of samples(t.id)) {
        expect(p.op).toBe('trick')
        expect(parse(p.text).value, `${t.id} ${p.text}`).toBe(p.answer)
        expect(typeable(p.answer), `${t.id} ${p.text}`).toBe(true)
      }
    })
  }
})

describe('each trick only makes problems the trick applies to', () => {
  it('times-11: two-digit number × 11', () => {
    for (const p of samples('times-11')) {
      const { kind, a, b } = parse(p.text)
      expect([kind, b]).toEqual(['mul', 11])
      expect(within(a, 12, 99), p.text).toBe(true)
    }
  })
  it('square-5: squares of 15 … 195 ending in 5', () => {
    for (const p of samples('square-5')) {
      const { kind, a } = parse(p.text)
      expect(kind).toBe('sq')
      expect(a % 10, p.text).toBe(5)
      expect(within(a, 15, 195), p.text).toBe(true)
    }
  })
  it('near-100: both factors within 12 of 100, on the same side', () => {
    let above = 0
    for (const p of samples('near-100')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      const both = (lo: number, hi: number) => within(a, lo, hi) && within(b, lo, hi)
      expect(both(88, 99) || both(101, 112), p.text).toBe(true)
      if (a > 100) above++
    }
    expect(above).toBeGreaterThan(0)
    expect(above).toBeLessThan(N / 2) // about 30% above
  })
  it('diff-squares: (m − d)(m + d) around a round m, d from 1 to 9', () => {
    for (const p of samples('diff-squares')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      const m = (a + b) / 2, d = (b - a) / 2
      expect(m % 10, p.text).toBe(0)
      expect(within(m, 20, 100), p.text).toBe(true)
      expect(within(d, 1, 9), p.text).toBe(true)
    }
  })
  it('times-5-25: × 5, 25 or 50', () => {
    for (const p of samples('times-5-25')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      expect([5, 25, 50]).toContain(b)
      expect(within(a, 12, b === 25 ? 242 : 400), p.text).toBe(true)
    }
  })
  it('complements: 100, 1000 or 10000 minus a number between a tenth of it and itself', () => {
    for (const p of samples('complements')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('sub')
      expect([100, 1000, 10000]).toContain(a)
      expect(within(b, a / 10 + 1, a - 1), p.text).toBe(true)
      expect(p.answer).toBeGreaterThan(0)
    }
  })
  it('double-halve: an even factor and one ending in 5', () => {
    for (const p of samples('double-halve')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      expect(a % 2, p.text).toBe(0)
      expect(within(a, 8, 48), p.text).toBe(true)
      expect([15, 25, 35, 45, 55, 65, 75, 85, 95, 125]).toContain(b)
    }
  })
  it('percent-swap: x% of an easy number (10, 20, 25, 50)', () => {
    for (const p of samples('percent-swap')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('pct')
      expect([10, 20, 25, 50]).toContain(b)
      expect(within(a, 1, 100), p.text).toBe(true)
    }
  })
  it('times-9: × 9, 19, 49, 99 or 999', () => {
    for (const p of samples('times-9')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      expect([9, 19, 49, 99, 999]).toContain(b)
      expect(within(a, 12, b === 999 ? 99 : 199), p.text).toBe(true)
    }
  })
  it('compensation: add or subtract a number just under a hundred, never going negative', () => {
    let subs = 0
    for (const p of samples('compensation')) {
      const { kind, a, b } = parse(p.text)
      expect(['add', 'sub']).toContain(kind)
      expect(within(a, 120, 950), p.text).toBe(true)
      expect(within(b % 100, 96, 99), p.text).toBe(true)
      expect(within(b, 96, 899), p.text).toBe(true)
      if (kind === 'sub') { subs++; expect(a, p.text).toBeGreaterThan(b) }
    }
    expect(subs).toBeGreaterThan(0)
  })
  it('square-near: within 3 of a round number, never the round number itself', () => {
    for (const p of samples('square-near')) {
      const { kind, a } = parse(p.text)
      expect(kind).toBe('sq')
      const off = a - Math.round(a / 10) * 10
      expect([-3, -2, -1, 1, 2, 3], p.text).toContain(off)
      expect(within(a, 17, 93), p.text).toBe(true)
    }
  })
  it('cross-multiply: two-digit × two-digit', () => {
    for (const p of samples('cross-multiply')) {
      const { kind, a, b } = parse(p.text)
      expect(kind).toBe('mul')
      expect(within(a, 12, 99) && within(b, 12, 99), p.text).toBe(true)
    }
  })
})

describe('the algebra each trick teaches', () => {
  it('holds for every case the drills can produce', () => {
    for (let a = 1; a <= 19; a++) expect((10 * a + 5) ** 2).toBe(100 * a * (a + 1) + 25)
    for (let x = -12; x <= 12; x++) for (let y = -12; y <= 12; y++) expect((100 - x) * (100 - y)).toBe(100 * (100 - x - y) + x * y)
    for (let m = 20; m <= 100; m += 10) for (let d = 1; d <= 9; d++) expect((m - d) * (m + d)).toBe(m * m - d * d)
    for (let n = 12; n <= 199; n++) expect(n * 99).toBe(n * 100 - n)
    for (let n = 1; n <= 9999; n += 37) expect(1000 - (n % 1000)).toBe(999 - (n % 1000) + 1)
  })
})
