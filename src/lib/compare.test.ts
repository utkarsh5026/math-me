import { describe, expect, it } from 'vitest'
import { makePair, type Side } from './compare'
import { seeded } from './rng'

/** Reads a side's text on its own and works out its value. */
function kindAndValue(s: Side): { kind: string; value: number } {
  let m = /^(\d+) × (\d+)$/.exec(s.text)
  if (m) { const a = +m[1], b = +m[2]; expect(a >= 11 && a <= 79 && b >= 11 && b <= 79, s.text).toBe(true); return { kind: 'product', value: a * b } }
  m = /^(\d+)\/(\d+)$/.exec(s.text)
  if (m) { const n = +m[1], d = +m[2]; expect(d >= 3 && d <= 19 && n >= 1 && n < d, s.text).toBe(true); return { kind: 'fraction', value: n / d } }
  m = /^(\d+)% of (\d+)$/.exec(s.text)
  if (m) { const p = +m[1], n = +m[2]; expect([12, 15, 18, 22, 35, 40, 45, 65, 75]).toContain(p); expect(n >= 20 && n <= 240, s.text).toBe(true); return { kind: 'percent', value: (p * n) / 100 } }
  m = /^(\d+)\^(\d+)$/.exec(s.text)
  if (m) { const b = +m[1], e = +m[2]; expect(b >= 2 && b <= 9 && e >= 2 && e <= (b < 4 ? 10 : 5), s.text).toBe(true); return { kind: 'power', value: b ** e } }
  m = /^√(\d+)$/.exec(s.text)
  if (m) { const n = +m[1]; expect(n >= 10 && n <= 400, s.text).toBe(true); return { kind: 'root', value: Math.sqrt(n) } }
  throw new Error(`Unrecognised side: ${s.text}`)
}

describe('Which is bigger? pairs', () => {
  it('both sides are the same kind, their values match their text, and they are never equal', () => {
    const rng = seeded(9)
    const kinds = new Set<string>()
    for (let k = 0; k < 3000; k++) {
      const { left, right } = makePair(rng)
      const l = kindAndValue(left), r = kindAndValue(right)
      expect(l.kind, `${left.text} vs ${right.text}`).toBe(r.kind)
      expect(left.value).toBeCloseTo(l.value, 12)
      expect(right.value).toBeCloseTo(r.value, 12)
      expect(left.text).not.toBe(right.text)
      expect(left.value).not.toBe(right.value)
      kinds.add(l.kind)
    }
    expect([...kinds].sort()).toEqual(['fraction', 'percent', 'power', 'product', 'root'])
  })

  it('the two values are within 12% of each other (the default closeness)', () => {
    const rng = seeded(10)
    for (let k = 0; k < 3000; k++) {
      const { left, right } = makePair(rng)
      const ratio = Math.max(left.value, right.value) / Math.min(left.value, right.value)
      expect(ratio, `${left.text} vs ${right.text}`).toBeLessThanOrEqual(1.12 + 1e-9)
    }
  })

  it('a tighter closeness gives closer pairs', () => {
    const rng = seeded(11)
    for (let k = 0; k < 1000; k++) {
      const { left, right } = makePair(rng, 0.05)
      const ratio = Math.max(left.value, right.value) / Math.min(left.value, right.value)
      expect(ratio, `${left.text} vs ${right.text}`).toBeLessThanOrEqual(1.05 + 1e-9)
    }
  })

  it('is reproducible with a seed', () => {
    const run = () => { const r = seeded(5); return Array.from({ length: 30 }, () => makePair(r)) }
    expect(run()).toEqual(run())
  })
})
