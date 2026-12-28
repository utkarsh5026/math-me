import { describe, expect, it } from 'vitest'
import { CLOSE_GAP, dominates, isClose, MAX_EXP, makePair, obvious, tipMotion, tipOf, type Pair, type Side } from './compare'
import { seeded } from './rng'

interface Read { kind: string; value: number; key?: number[] }

/** Reads a side's text on its own, checks its numbers are in range and works out its value. */
function read(s: Side): Read {
  let m = /^(\d+) × (\d+)$/.exec(s.text)
  if (m) { const a = +m[1], b = +m[2]; expect(a >= 11 && a <= 79 && b >= 11 && b <= 79, s.text).toBe(true); return { kind: 'product', value: a * b, key: [Math.min(a, b), Math.max(a, b)] } }
  m = /^(\d+)\/(\d+)$/.exec(s.text)
  if (m) {
    const n = +m[1], d = +m[2]; expect(d >= 3 && d <= 19 && n >= 1 && n < d, s.text).toBe(true)
    for (let k = 2; k <= n; k++) expect(n % k === 0 && d % k === 0, `${s.text} is in lowest terms`).toBe(false)
    return { kind: 'fraction', value: n / d, key: [n, -d] }
  }
  m = /^(\d+)% of (\d+)$/.exec(s.text)
  if (m) { const p = +m[1], n = +m[2]; expect([12, 15, 18, 22, 35, 40, 45, 65, 75]).toContain(p); expect(n >= 20 && n <= 240, s.text).toBe(true); return { kind: 'percent', value: (p * n) / 100, key: [p, n] } }
  m = /^(\d+)%$/.exec(s.text)
  if (m) { const p = +m[1]; expect(p >= 1 && p <= 99, s.text).toBe(true); return { kind: 'percent alone', value: p / 100 } }
  m = /^(\d+)\^(\d+)$/.exec(s.text)
  if (m) { const b = +m[1], e = +m[2]; expect(b >= 2 && b <= 9 && e >= 2 && e <= MAX_EXP[b], s.text).toBe(true); return { kind: 'power', value: b ** e, key: [b, e] } }
  m = /^(\d*)√(\d+)$/.exec(s.text)
  if (m) {
    const a = m[1] ? +m[1] : 1, n = +m[2]
    expect(Number.isInteger(Math.sqrt(n)), s.text).toBe(false)
    expect(a === 1 ? n >= 10 && n <= 400 : a >= 2 && a <= 6 && n >= 2 && n <= 15, s.text).toBe(true)
    return { kind: 'root', value: a * Math.sqrt(n), key: a === 1 ? undefined : [a, n] }
  }
  m = /^(\d+(?:\.5)?)$/.exec(s.text)
  if (m) return { kind: 'number', value: +m[1] }
  throw new Error(`Unrecognised side: ${s.text}`)
}

/** The kinds of the two sides, in a fixed order. */
const pairKind = (l: Read, r: Read) => [l.kind, r.kind].sort().join(' vs ')

const many = (seed: number, n: number, closeness?: number): Pair[] => { const rng = seeded(seed); return Array.from({ length: n }, () => makePair(rng, closeness)) }

describe('Which is bigger? pairs', () => {
  it('values match their text, the sides differ, and every kind of pair turns up', () => {
    const kinds = new Map<string, number>()
    for (const { left, right } of many(9, 4000)) {
      const l = read(left), r = read(right)
      expect(left.value).toBeCloseTo(l.value, 12)
      expect(right.value).toBeCloseTo(r.value, 12)
      expect(left.text).not.toBe(right.text)
      expect(left.value).not.toBe(right.value)
      const k = pairKind(l, r)
      kinds.set(k, (kinds.get(k) ?? 0) + 1)
    }
    expect([...kinds.keys()].sort()).toEqual([
      'fraction vs fraction', 'fraction vs percent alone', 'number vs root', 'percent vs percent', 'power vs power', 'power vs product', 'product vs product', 'root vs root',
    ])
    // No kind is starved: each of the seven makers gets a fair share (roots split theirs in two, and two powers close enough are rarer).
    for (const [k, n] of kinds) expect(n, k).toBeGreaterThan(k.includes('root') ? 100 : 150)
  })

  it('is never obvious: one side never wins in every part', () => {
    for (const { left, right } of many(12, 4000)) {
      const l = read(left), r = read(right)
      if (l.key && r.key && l.kind === r.kind) expect(obvious(l, r), `${left.text} vs ${right.text}`).toBe(false)
    }
  })

  it('a fraction against a percentage never uses a fraction everyone knows by heart', () => {
    for (const { left, right } of many(16, 3000)) {
      const l = read(left), r = read(right)
      if (pairKind(l, r) !== 'fraction vs percent alone') continue
      const d = +(l.kind === 'fraction' ? left : right).text.split('/')[1]
      expect([2, 3, 4, 5, 10]).not.toContain(d)
    }
  })

  it('two powers never share a base or an exponent', () => {
    for (const { left, right } of many(13, 3000)) {
      const l = read(left), r = read(right)
      if (l.kind === 'power' && r.kind === 'power') { expect(l.key![0]).not.toBe(r.key![0]); expect(l.key![1]).not.toBe(r.key![1]) }
    }
  })

  it('the two values are within 12% of each other (the default closeness)', () => {
    for (const { left, right } of many(10, 3000)) {
      const ratio = Math.max(left.value, right.value) / Math.min(left.value, right.value)
      expect(ratio, `${left.text} vs ${right.text}`).toBeLessThanOrEqual(1.12 + 1e-9)
    }
  })

  it('a tighter closeness gives closer pairs', () => {
    for (const { left, right } of many(11, 1000, 0.05)) {
      const ratio = Math.max(left.value, right.value) / Math.min(left.value, right.value)
      expect(ratio, `${left.text} vs ${right.text}`).toBeLessThanOrEqual(1.05 + 1e-9)
    }
  })

  it('the bigger side is on the left about half the time', () => {
    const lefts = many(14, 2000).filter(p => p.left.value > p.right.value).length
    expect(lefts).toBeGreaterThan(900)
    expect(lefts).toBeLessThan(1100)
  })

  it('falls back to a fixed close pair when nothing can fit (a closeness of 0)', () => {
    const p = makePair(seeded(1), 0)
    expect(p.left.text).toBe('2^7')
    expect(p.right.text).toBe('5^3')
  })

  it('is reproducible with a seed', () => {
    expect(many(5, 30)).toEqual(many(5, 30))
  })
})

describe('obvious', () => {
  it('catches a side that wins in every part', () => {
    expect(dominates([25, 47], [23, 47])).toBe(true) // 25 × 47 against 23 × 47
    expect(dominates([23, 47], [25, 30])).toBe(false)
    expect(obvious({ key: [5, -9] }, { key: [5, -11] })).toBe(true) // 5/9 against 5/11
    expect(obvious({ key: [3, 7] }, { key: [2, 7] })).toBe(true) // 3^7 against 2^7
    expect(obvious({ key: [2, 7] }, { key: [5, 3] })).toBe(false) // 2^7 against 5^3
    expect(obvious({ key: [2, 10] }, {})).toBe(false) // a power against a product has no shared parts
  })
})

describe('the tip', () => {
  const pair = (a: number, b: number): Pair => ({ left: { text: 'a', value: a }, right: { text: 'b', value: b } })

  it('grows in a straight line with the gap, from 0 to 1 at 12%', () => {
    expect(tipOf(pair(100, 100.0001))).toBeCloseTo(0, 3)
    expect(tipOf(pair(100, 106))).toBeCloseTo(0.5, 6)
    expect(tipOf(pair(112, 100))).toBeCloseTo(1, 6)
    expect(tipOf(pair(130, 100))).toBe(1)
  })

  it('hangs only under 1.5%: 0.62 against 0.625 hangs, 621 against 675 does not', () => {
    expect(isClose(pair(0.62, 0.625))).toBe(true)
    expect(isClose(pair(621, 675))).toBe(false)
    expect(isClose(pair(100, 100 * (1 + CLOSE_GAP) + 0.01))).toBe(false)
  })

  it('about 1 pair in 10 is close', () => {
    const close = many(15, 4000).filter(p => isClose(p)).length / 4000
    expect(close).toBeGreaterThan(0.05)
    expect(close).toBeLessThan(0.2)
  })
})

describe('how the scales move', () => {
  it('a clear gap slams far and fast, a hair creeps a little', () => {
    const slam = tipMotion(1, false), creep = tipMotion(0.05, false)
    expect(slam.angle).toBeCloseTo(14, 6)
    expect(slam.land).toBeCloseTo(0.12, 6)
    expect(creep.angle).toBeLessThan(2)
    expect(creep.land).toBeGreaterThan(0.5)
  })

  it('only a close call hangs, and nothing goes out of range', () => {
    expect(tipMotion(0.1, true).hold - tipMotion(0.1, false).hold).toBeCloseTo(0.45, 6)
    expect(tipMotion(-1, false)).toEqual(tipMotion(0, false))
    expect(tipMotion(3, false)).toEqual(tipMotion(1, false))
  })

  it('lands well inside the 250 ms the next pair has, or creeps no longer than about half a second', () => {
    for (let t = 0; t <= 1; t += 0.05) expect(tipMotion(t, false).land).toBeLessThanOrEqual(0.55 + 1e-9)
    expect(tipMotion(0.8, false).land).toBeLessThan(0.25)
  })
})
