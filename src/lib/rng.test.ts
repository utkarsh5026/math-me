import { describe, expect, it } from 'vitest'
import { hashSeed, int, pick, seeded, shuffle } from './rng'

describe('seeded (mulberry32)', () => {
  it('produces the same known sequence for a given seed', () => {
    const r = seeded(1)
    expect([r(), r(), r(), r(), r()]).toEqual([
      0.6270739405881613, 0.002735721180215478, 0.5274470399599522, 0.9810509674716741, 0.9683778982143849,
    ])
  })
  it('two generators with the same seed stay in step', () => {
    const a = seeded(123456), b = seeded(123456)
    for (let k = 0; k < 1000; k++) expect(a()).toBe(b())
  })
  it('different seeds give different sequences', () => {
    const a = seeded(1), b = seeded(2)
    expect([a(), a(), a()]).not.toEqual([b(), b(), b()])
  })
  it('always returns a number in [0, 1)', () => {
    const r = seeded(99)
    for (let k = 0; k < 20000; k++) {
      const x = r()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})

describe('hashSeed (FNV-1a)', () => {
  it('matches known values', () => {
    expect(hashSeed('')).toBe(2166136261)
    expect(hashSeed('a')).toBe(3826002220)
    expect(hashSeed('2026-12-13')).toBe(3206617932)
    expect(hashSeed('mathme:2026-12-13')).toBe(2483252280)
  })
  it('returns an unsigned 32-bit integer', () => {
    for (const s of ['x', 'mathme:2000-01-01', 'a much longer string with spaces', '日本']) {
      const h = hashSeed(s)
      expect(Number.isInteger(h)).toBe(true)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(2 ** 32)
    }
  })
  it('neighbouring dates hash differently', () => {
    expect(hashSeed('mathme:2026-12-13')).not.toBe(hashSeed('mathme:2026-12-14'))
  })
})

describe('int, pick and shuffle', () => {
  it('int is inclusive at both ends and reaches every value', () => {
    const r = seeded(5)
    const seen = new Set<number>()
    for (let k = 0; k < 5000; k++) {
      const n = int(r, 3, 9)
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThanOrEqual(3)
      expect(n).toBeLessThanOrEqual(9)
      seen.add(n)
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9])
  })
  it('int with lo === hi always returns that value', () => {
    const r = seeded(5)
    for (let k = 0; k < 50; k++) expect(int(r, 7, 7)).toBe(7)
  })
  it('pick only returns members and reaches all of them', () => {
    const r = seeded(8)
    const xs = ['a', 'b', 'c', 'd'] as const
    const seen = new Set<string>()
    for (let k = 0; k < 2000; k++) { const x = pick(r, xs); expect(xs).toContain(x); seen.add(x) }
    expect(seen.size).toBe(xs.length)
  })
  it('shuffle returns a permutation and leaves the input alone', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8]
    const out = shuffle(seeded(4), xs)
    expect(xs).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect([...out].sort((a, b) => a - b)).toEqual(xs)
  })
  it('shuffle is deterministic for a seed', () => {
    expect(shuffle(seeded(4), [1, 2, 3, 4, 5, 6])).toEqual(shuffle(seeded(4), [1, 2, 3, 4, 5, 6]))
  })
})
