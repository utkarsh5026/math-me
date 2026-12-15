import { describe, expect, it } from 'vitest'
import { batchSize, driftMs, isPrime, isqrt, isSquare, levelFor, makeWave, MIN, pickRule, popPoints, RULES, rulesFor, typeKey, waveBonus, type Rule } from './pop'
import { seeded } from './rng'

// ---------- independent oracles: worked out by brute force, never by calling the rules ----------
const divisors = (n: number) => { let c = 0; for (let d = 1; d <= n; d++) if (n % d === 0) c++; return c }
const prime = (n: number) => divisors(n) === 2
const rootOf = (n: number) => { for (let a = 0; a <= n; a++) if (a * a === n) return a; return -1 }
const multipleOf = (n: number, k: number) => { for (let m = 0; m <= n; m += k) if (m === n) return true; return false }

/** What each rule should mean, read from its label (and, for combined rules, the simpler rule its aha promises). */
function oracle(r: Rule): (n: number) => boolean {
  let m = /^Multiples of (\d+)$/.exec(r.label)
  if (m) return n => multipleOf(n, +m![1])
  m = /^Factors of (\d+)$/.exec(r.label)
  if (m) return n => multipleOf(+m![1], n)
  switch (r.id) {
    case 'x2': return n => multipleOf(n, 2)
    case 'sq': return n => rootOf(n) >= 0
    case 'pr': case 'pr100': return prime
    case 'even3': return n => multipleOf(n, 6)
    case 'x4x6': return n => multipleOf(n, 12)
    case 'x3n9': return n => multipleOf(n, 3) && !multipleOf(n, 9)
    case 'oddsq': return n => rootOf(n) >= 0 && rootOf(n) % 2 === 1
  }
  throw new Error(`No oracle for ${r.id}`)
}

const range = (r: Rule) => Array.from({ length: r.max - MIN + 1 }, (_, i) => i + MIN)

/** Reads an explanation and checks it is a true statement about n. */
function checkWhy(text: string, n: number, r: Rule, fits: boolean) {
  let m = /^(\d+) = (\d+) × (\d+) \+ (\d+)$/.exec(text)
  if (m) {
    const [a, b, q, rem] = m.slice(1).map(Number)
    expect(a, text).toBe(b * q + rem)
    expect(rem > 0 && rem < b, text).toBe(true)
    expect(fits, text).toBe(false)
    expect(a === n || b === n, text).toBe(true)
    return
  }
  m = /^(\d+) = (\d+) × (\d+)(, even| only)?$/.exec(text)
  if (m) {
    const [a, b, c] = m.slice(1, 4).map(Number)
    expect(a, text).toBe(b * c)
    if (m[4] === ' only') { expect(b, text).toBe(1); expect(prime(a), text).toBe(true) }
    if (m[4] === ', even') { expect(b, text).toBe(c); expect(b % 2, text).toBe(0) }
    // A miss shown as a product: a multiple of 9 in "3 but not 9", otherwise a composite in a primes wave.
    if (!fits && !m[4]) {
      if (r.id === 'x3n9') expect(b, text).toBe(9)
      else { expect(b > 1 && c > 1, text).toBe(true); expect(prime(n), text).toBe(false) }
    }
    expect([a, b, c]).toContain(n)
    return
  }
  m = /^(\d+)² = (\d+), (\d+)² = (\d+)$/.exec(text)
  if (m) {
    const [a, a2, b, b2] = m.slice(1).map(Number)
    expect([a * a, b, b * b]).toEqual([a2, a + 1, b2])
    expect(a2 < n && n < b2, text).toBe(true)
    return
  }
  m = /^(\d+) is odd$/.exec(text)
  if (m) { expect(+m[1]).toBe(n); expect(n % 2).toBe(1); return }
  throw new Error(`Unrecognised explanation for ${r.id}: ${text}`)
}

describe('Pop rules', () => {
  it('every rule means what its label says, on every number it can show', () => {
    for (const r of RULES) {
      const o = oracle(r)
      for (const n of range(r)) expect(r.test(n), `${r.label}: ${n}`).toBe(o(n))
    }
  })

  it('every trap looks close but does not fit, and can appear', () => {
    for (const r of RULES) {
      expect(r.traps.length).toBeGreaterThanOrEqual(7)
      for (const n of r.traps) {
        expect(r.test(n), `${r.label} trap ${n}`).toBe(false)
        expect(n >= MIN && n <= r.max, `${r.label} trap ${n}`).toBe(true)
      }
    }
  })

  it('every explanation is a true statement: why a miss misses, why a hit fits', () => {
    for (const r of RULES) for (const n of range(r)) {
      if (r.test(n)) checkWhy(r.fit(n), n, r, true)
      else checkWhy(r.why(n), n, r, false)
    }
  })

  it('has enough hits and misses for the biggest batch', () => {
    for (const r of RULES) {
      const hits = range(r).filter(r.test).length
      expect(hits, r.label).toBeGreaterThanOrEqual(4)
      expect(range(r).length - hits, r.label).toBeGreaterThanOrEqual(batchSize(99))
    }
  })

  it('ids are unique and the combined rules carry their aha', () => {
    expect(new Set(RULES.map(r => r.id)).size).toBe(RULES.length)
    expect(RULES.filter(r => r.aha).map(r => r.id)).toEqual(['even3', 'x4x6', 'oddsq'])
  })
})

describe('Pop levels', () => {
  it('ramps 3 waves to a level, bigger and faster batches', () => {
    expect([0, 1, 2, 3, 5, 6, 30].map(levelFor)).toEqual([1, 1, 1, 2, 2, 3, 11])
    expect([1, 2, 3, 5, 6, 20].map(batchSize)).toEqual([6, 7, 8, 10, 10, 10])
    expect([1, 2, 3, 6, 7, 30].map(driftMs)).toEqual([8000, 7400, 6800, 5000, 4500, 4500])
  })

  it('level 1 draws only level-1 rules; later levels widen the pool and never come back empty', () => {
    expect(rulesFor(1).map(r => r.id)).toEqual(['x2', 'x5', 'x10'])
    expect(rulesFor(2).every(r => r.level <= 2)).toBe(true)
    expect(rulesFor(4).every(r => r.level === 3 || r.level === 4)).toBe(true)
    expect(rulesFor(5).some(r => r.level === 3)).toBe(true)
    for (let lv = 1; lv <= 30; lv++) expect(rulesFor(lv).length, `level ${lv}`).toBeGreaterThanOrEqual(3)
    expect(rulesFor(30).length).toBe(RULES.filter(r => r.level >= 3).length)
  })

  it('never repeats the last rule, and a seed fixes the pick', () => {
    const rng = seeded(7)
    let prev: string | undefined
    for (let i = 0; i < 300; i++) {
      const r = pickRule(levelFor(i), rng, prev)
      expect(r.id).not.toBe(prev)
      expect(rulesFor(levelFor(i))).toContain(r)
      prev = r.id
    }
    expect(pickRule(4, seeded(3)).id).toBe(pickRule(4, seeded(3)).id)
    expect(rulesFor(1)).toContain(pickRule(1))
  })
})

describe('Pop waves', () => {
  it('every batch is fair: the right size, all different, in range, flagged exactly, with hits and misses', () => {
    const rng = seeded(42)
    for (const r of RULES) for (let level = r.level; level <= r.level + 6; level++) for (let k = 0; k < 15; k++) {
      const w = makeWave(r, level, rng)
      const ns = w.map(b => b.n)
      expect(w.length).toBe(batchSize(level))
      expect(new Set(ns).size).toBe(ns.length)
      for (const b of w) {
        expect(Number.isInteger(b.n) && b.n >= MIN && b.n <= r.max, `${r.label}: ${b.n}`).toBe(true)
        expect(b.hit, `${r.label}: ${b.n}`).toBe(oracle(r)(b.n))
      }
      const hits = w.filter(b => b.hit).length
      expect(hits).toBeGreaterThanOrEqual(2)
      expect(w.length - hits).toBeGreaterThanOrEqual(2)
      expect(w.filter(b => b.golden).length).toBeLessThanOrEqual(1)
    }
  })

  it('mixes in near-miss traps', () => {
    const rng = seeded(5)
    const r = RULES.find(x => x.id === 'pr')!
    let traps = 0
    for (let k = 0; k < 50; k++) {
      const w = makeWave(r, 6, rng)
      traps += w.filter(b => !b.hit && (r.traps.includes(b.n) || w.some(h => h.hit && Math.abs(h.n - b.n) === 1))).length
      expect(w.filter(b => !b.hit && r.traps.includes(b.n)).length).toBeGreaterThanOrEqual(1)
    }
    expect(traps).toBeGreaterThanOrEqual(50 * 3)
  })

  it('golden bubbles: none at level 1, then about one batch in three, as often a trap as a hit', () => {
    const rng = seeded(11)
    const x7 = RULES.find(x => x.id === 'x7')!
    for (let k = 0; k < 200; k++) expect(makeWave(RULES[0], 1, rng).some(b => b.golden)).toBe(false)
    let golden = 0, goldenHits = 0
    for (let k = 0; k < 3000; k++) {
      const g = makeWave(x7, 3, rng).find(b => b.golden)
      if (g) { golden++; if (g.hit) goldenHits++ }
    }
    expect(golden / 3000).toBeGreaterThan(0.28)
    expect(golden / 3000).toBeLessThan(0.39)
    expect(goldenHits / golden).toBeGreaterThan(0.4)
    expect(goldenHits / golden).toBeLessThan(0.6)
  })

  it('a seed fixes the batch', () => {
    expect(makeWave(RULES[3], 2, seeded(9))).toEqual(makeWave(RULES[3], 2, seeded(9)))
    expect(makeWave(RULES[0], 1).length).toBe(6)
  })
})

describe('Pop scoring', () => {
  it('10 × combo per right pop, doubled when golden', () => {
    expect([1, 2, 3, 6, 10].map(r => popPoints(r, false))).toEqual([10, 10, 20, 30, 40])
    expect(popPoints(3, true)).toBe(40)
  })

  it('a clean wave earns 20 plus up to 30 for speed; a messy one earns nothing', () => {
    expect(waveBonus(false, 100, 8000)).toBe(0)
    expect(waveBonus(true, 0, 8000)).toBe(50)
    expect(waveBonus(true, -5, 8000)).toBe(50)
    expect(waveBonus(true, 4000, 8000)).toBe(35)
    expect(waveBonus(true, 8000, 8000)).toBe(20)
    expect(waveBonus(true, 9000, 8000)).toBe(20)
  })
})

describe('Pop keyboard', () => {
  it('pops a bubble as soon as its number is typed', () => {
    expect(typeKey('', '7', [7, 14, 21])).toEqual({ buf: '', pop: 7 })
    expect(typeKey('', '2', [7, 14, 21])).toEqual({ buf: '2' })
    expect(typeKey('2', '1', [7, 14, 21])).toEqual({ buf: '', pop: 21 })
  })

  it('waits when a longer number starts the same way, and Enter pops the shorter one', () => {
    expect(typeKey('', '3', [3, 36])).toEqual({ buf: '3' })
    expect(typeKey('3', '6', [3, 36])).toEqual({ buf: '', pop: 36 })
    expect(typeKey('3', 'Enter', [3, 36])).toEqual({ buf: '', pop: 3 })
    expect(typeKey('4', 'Enter', [3, 36])).toEqual({ buf: '' })
  })

  it('a key that leads nowhere starts again, and other keys are ignored', () => {
    expect(typeKey('2', '3', [21, 3])).toEqual({ buf: '', pop: 3 })
    expect(typeKey('2', '9', [21, 3])).toEqual({ buf: '' })
    expect(typeKey('2', 'x', [21])).toEqual({ buf: '2' })
    expect(typeKey('', '5', [])).toEqual({ buf: '' })
  })
})

describe('Pop number helpers', () => {
  it('match brute force', () => {
    for (let n = 0; n <= 400; n++) {
      expect(isPrime(n), `${n}`).toBe(prime(n))
      expect(isqrt(n) ** 2 <= n && (isqrt(n) + 1) ** 2 > n).toBe(true)
      expect(isSquare(n)).toBe(rootOf(n) >= 0)
    }
  })
})
