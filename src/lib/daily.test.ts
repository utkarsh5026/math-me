import { describe, expect, it } from 'vitest'
import { dailySet } from '../pages/Daily'
import { parse, typeable } from '../test/math'

const days = (from: string, n: number) => {
  const start = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)))
  return Array.from({ length: n }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10))
}

describe('daily challenge set', () => {
  it('is exactly what everyone gets for 2026-12-13', () => {
    expect(dailySet('2026-12-13').map(p => `${p.text} = ${p.answer}`)).toEqual([
      '50 − 47 = 3', '4 + 29 = 33', '45 − 38 = 7', '51 − 45 = 6', '65 − 34 = 31',
      '58 − 17 = 41', '67 − 36 = 31', '17² = 289', '90 ÷ 9 = 10', '6 × 14 = 84',
      '174 ÷ 2 = 87', '5% of 500 = 25', '297 ÷ 3 = 99', '350 − 284 = 66', '22² = 484',
      '906 − 813 = 93', '40% of 1085 = 434', '12% of 1200 = 144', '576 ÷ 18 = 32', '598 + 102 = 700',
    ])
  })

  it('is the same every time for the same day', () => {
    expect(dailySet('2027-02-28')).toEqual(dailySet('2027-02-28'))
  })

  it('changes from one day to the next', () => {
    const a = dailySet('2026-12-13').map(p => p.text)
    const b = dailySet('2026-12-14').map(p => p.text)
    expect(a).not.toEqual(b)
  })

  it('every day for a year: 20 distinct, correct, typeable problems from the six operations', () => {
    for (const day of days('2026-01-01', 366)) {
      const set = dailySet(day)
      expect(set, day).toHaveLength(20)
      expect(new Set(set.map(p => p.text)).size, day).toBe(20)
      for (const p of set) {
        expect(['add', 'sub', 'mul', 'div', 'sq', 'pct'], day).toContain(p.op)
        expect(parse(p.text).value, `${day} ${p.text}`).toBe(p.answer)
        expect(typeable(p.answer), `${day} ${p.text}`).toBe(true)
      }
    }
  })
})
