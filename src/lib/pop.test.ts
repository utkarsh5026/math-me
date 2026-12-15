import { describe, expect, it } from 'vitest'
import { batchSize, calc, digitSum, driftMs, factorCount, isPrime, isqrt, isSquare, levelFor, makeWave, MIN, pickRule, popPoints, RULES, rulesFor, show, typeKey, waveBonus, type Bubble, type ExprRule, type NumRule, type Rule } from './pop'
import { seeded } from './rng'

// ---------- independent oracles: worked out by brute force, never by calling the rules ----------
const divisors = (n: number) => { let c = 0; for (let d = 1; d <= n; d++) if (n % d === 0) c++; return c }
const prime = (n: number) => divisors(n) === 2
const rootOf = (n: number) => { for (let a = 0; a <= n; a++) if (a * a === n) return a; return -1 }
const multipleOf = (n: number, k: number) => { for (let m = 0; m <= n; m += k) if (m === n) return true; return false }

const NUM = RULES.filter((r): r is NumRule => r.kind === 'num')
const EXPR = RULES.filter((r): r is ExprRule => r.kind === 'expr')

/** What each number rule should mean, read from its label (and, where it has one, the simpler rule its aha promises). */
function oracle(r: NumRule): (n: number) => boolean {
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
    case 'ds9': return n => String(n).split('').reduce((a, d) => a + Number(d), 0) === 9
    case 'f3': return n => rootOf(n) >= 0 && prime(rootOf(n))
    case 'fodd': return n => rootOf(n) >= 0
  }
  throw new Error(`No oracle for ${r.id}`)
}

/** Reads a sum off a bubble on its own and works out its exact value as a fraction [top, bottom]. */
function readSum(text: string): [number, number] {
  let m = /^(\d+) ([+−×÷]) (\d+)$/.exec(text)
  if (m) {
    const a = +m[1], b = +m[3]
    if (m[2] === '+') return [a + b, 1]
    if (m[2] === '−') return [a - b, 1]
    if (m[2] === '×') return [a * b, 1]
    expect(a % b, `${text} divides exactly`).toBe(0)
    return [a / b, 1]
  }
  m = /^(\d+)\/(\d+)$/.exec(text)
  if (m) return [+m[1], +m[2]]
  throw new Error(`Unrecognised sum: ${text}`)
}

/** What each sum rule should mean, from its label. */
function sumOracle(r: ExprRule): (text: string) => boolean {
  switch (r.id) {
    case 'e24': return t => { const [p, q] = readSum(t); return q === 1 && p === 24 }
    case 'odd': return t => { const [p, q] = readSum(t); return q === 1 && p % 2 === 1 }
    case 'gt100': return t => { const [p, q] = readSum(t); return p > 100 * q }
    case 'half': return t => { const [p, q] = readSum(t); return 2 * p === q }
  }
  throw new Error(`No oracle for ${r.id}`)
}

const range = (r: NumRule) => Array.from({ length: r.max - MIN + 1 }, (_, i) => i + MIN)

/** Reads a sum's explanation and checks it is a true statement about the sum. */
function checkSumWhy(note: string, text: string, fits: boolean) {
  const [p, q] = readSum(text)
  let m = /^(.+) = (\d+)$/.exec(note)
  if (m && m[1] === text) { expect(q).toBe(1); expect(+m[2], note).toBe(p); return }
  m = /^½ = (\d+)\/(\d+)$/.exec(note)
  if (m) { expect(+m[2]).toBe(q); expect(2 * +m[1]).toBe(q); expect(+m[1]).not.toBe(p); expect(fits).toBe(false); return }
  m = /^½ of (\d+) isn't whole$/.exec(note)
  if (m) { expect(+m[1]).toBe(q); expect(q % 2).toBe(1); expect(fits).toBe(false); return }
  m = /^(\d+) \+ (\d+) = (\d+)$/.exec(note)
  if (m) { expect([+m[1], +m[2], +m[3]]).toEqual([p, p, q]); expect(fits).toBe(true); return }
  throw new Error(`Unrecognised explanation for ${text}: ${note}`)
}

/** Reads an explanation and checks it is a true statement about n. */
function checkWhy(text: string, n: number, r: NumRule, fits: boolean) {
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
  m = /^digits of (\d+) add to (\d+)$/.exec(text)
  if (m) { expect(+m[1]).toBe(n); expect(+m[2]).toBe(String(n).split('').reduce((a, d) => a + Number(d), 0)); expect(+m[2] === 9, text).toBe(fits); return }
  m = /^(\d+) has (\d+) factors$/.exec(text)
  if (m) { expect(+m[1]).toBe(n); expect(+m[2], text).toBe(divisors(n)); return }
  m = /^(\d+): only 1, (\d+) and (\d+)$/.exec(text)
  if (m) {
    const all = Array.from({ length: n }, (_, i) => i + 1).filter(d => n % d === 0)
    expect(all, text).toEqual([1, +m[2], +m[3]])
    expect(+m[3]).toBe(n)
    return
  }
  throw new Error(`Unrecognised explanation for ${r.id}: ${text}`)
}

describe('Pop rules', () => {
  it('every number rule means what its label says, on every number it can show', () => {
    for (const r of NUM) {
      const o = oracle(r)
      for (const n of range(r)) expect(r.test(n), `${r.label}: ${n}`).toBe(o(n))
    }
  })

  it('every sum rule means what its label says, on every sum it can show, worked out independently', () => {
    for (const r of EXPR) {
      const o = sumOracle(r)
      expect(new Set(r.pool.map(show)).size, r.label).toBe(r.pool.length)
      for (const e of r.pool) expect(r.test(e), `${r.label}: ${show(e)}`).toBe(o(show(e)))
    }
  })

  it('every sum shown is small, whole and readable', () => {
    for (const r of EXPR) for (const e of r.pool) {
      expect(Number.isInteger(e.a) && Number.isInteger(e.b) && e.a >= 1 && e.b >= 1, show(e)).toBe(true)
      expect(e.a <= 120 && e.b <= 30, show(e)).toBe(true)
      if (e.op !== '/') { expect(readSum(show(e))[0], show(e)).toBe(calc(e)); expect(calc(e) >= 0, show(e)).toBe(true) }
      else expect(e.a < e.b, show(e)).toBe(true)
    }
  })

  it('every sum trap looks close but does not fit', () => {
    for (const r of EXPR) {
      const near = r.pool.filter(r.near)
      expect(near.length, r.label).toBeGreaterThanOrEqual(7)
      for (const e of near) expect(r.test(e), `${r.label} trap ${show(e)}`).toBe(false)
    }
    // The classic traps are in there.
    const has = (id: string, text: string) => { const r = EXPR.find(x => x.id === id)!; return r.pool.some(e => show(e) === text && r.near(e)) }
    expect(has('e24', '5 × 5')).toBe(true)
    expect(has('gt100', '10 × 10')).toBe(true)
    expect(has('gt100', '9 × 11')).toBe(true)
    expect(has('odd', '7 + 9')).toBe(true)
    expect(has('odd', '7 × 12')).toBe(true)
    expect(has('half', '6/13')).toBe(true)
  })

  it('every number trap looks close but does not fit, and can appear', () => {
    for (const r of NUM) {
      expect(r.traps.length).toBeGreaterThanOrEqual(7)
      for (const n of r.traps) {
        expect(r.test(n), `${r.label} trap ${n}`).toBe(false)
        expect(n >= MIN && n <= r.max, `${r.label} trap ${n}`).toBe(true)
      }
    }
  })

  it('every explanation is a true statement: why a miss misses, why a hit fits', () => {
    for (const r of NUM) for (const n of range(r)) {
      if (r.test(n)) checkWhy(r.fit(n), n, r, true)
      else checkWhy(r.why(n), n, r, false)
    }
    for (const r of EXPR) for (const e of r.pool) checkSumWhy(r.test(e) ? r.fit(e) : r.why(e), show(e), r.test(e))
  })

  it('has enough hits and misses for the biggest batch', () => {
    for (const r of RULES) {
      const all = r.kind === 'num' ? range(r).map(n => r.test(n)) : r.pool.map(e => r.test(e))
      const hits = all.filter(Boolean).length
      expect(hits, r.label).toBeGreaterThanOrEqual(4)
      expect(all.length - hits, r.label).toBeGreaterThanOrEqual(batchSize(99))
    }
  })

  it("the new rules' ahas hold: digit sum 9 is a multiple of 9 (but 99 isn't in), 3 factors are prime squares, odd factor counts are squares", () => {
    const n = Array.from({ length: 98 }, (_, i) => i + 2)
    expect(n.filter(x => digitSum(x) === 9).every(x => x % 9 === 0)).toBe(true)
    expect(digitSum(99)).toBe(18)
    expect(n.filter(x => factorCount(x) === 3)).toEqual([4, 9, 25, 49])
    expect(n.filter(x => factorCount(x) % 2 === 1)).toEqual([4, 9, 16, 25, 36, 49, 64, 81])
  })

  it('sum rules start at level 3, and the new number rules at levels 4 and 6', () => {
    const at = (id: string) => RULES.find(r => r.id === id)!.level
    expect(['e24', 'odd', 'gt100', 'half'].map(at)).toEqual([3, 4, 5, 5])
    expect(['ds9', 'f3', 'fodd'].map(at)).toEqual([4, 6, 6])
    expect(rulesFor(2).every(r => r.kind === 'num')).toBe(true)
  })

  it('ids are unique and the combined rules carry their aha', () => {
    expect(new Set(RULES.map(r => r.id)).size).toBe(RULES.length)
    expect(RULES.filter(r => r.aha).map(r => r.id)).toEqual(['ds9', 'odd', 'even3', 'x4x6', 'oddsq', 'f3', 'fodd'])
  })
})

describe('Pop levels', () => {
  it('ramps 3 waves to a level, bigger and faster batches', () => {
    expect([0, 1, 2, 3, 5, 6, 30].map(levelFor)).toEqual([1, 1, 1, 2, 2, 3, 11])
    expect([1, 2, 3, 5, 6, 20].map(batchSize)).toEqual([6, 7, 8, 10, 10, 10])
    expect([1, 2, 3, 6, 7, 30].map(l => driftMs(l))).toEqual([8000, 7400, 6800, 5000, 4500, 4500])
  })

  it('sums float a quarter longer, since reading them takes longer', () => {
    expect([3, 4, 5, 7, 30].map(l => driftMs(l, true))).toEqual([8500, 7750, 7000, 5625, 5625])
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

/** A bubble shows something its rule can show, is flagged exactly, and explains itself truthfully. */
function checkBubble(r: Rule, b: Bubble) {
  if (r.kind === 'num') {
    const n = b.n!
    expect(b.text).toBe(String(n))
    expect(Number.isInteger(n) && n >= MIN && n <= r.max, `${r.label}: ${n}`).toBe(true)
    expect(b.hit, `${r.label}: ${n}`).toBe(oracle(r)(n))
    checkWhy(b.note, n, r, b.hit)
  } else {
    expect(b.n).toBeUndefined()
    expect(r.pool.some(e => show(e) === b.text), b.text).toBe(true)
    expect(b.hit, `${r.label}: ${b.text}`).toBe(sumOracle(r)(b.text))
    checkSumWhy(b.note, b.text, b.hit)
  }
}

describe('Pop waves', () => {
  it('every batch is fair: the right size, all different, in range, flagged exactly, with hits and misses', () => {
    const rng = seeded(42)
    for (const r of RULES) for (let level = r.level; level <= r.level + 6; level++) for (let k = 0; k < 15; k++) {
      const w = makeWave(r, level, rng)
      const texts = w.map(b => b.text)
      expect(w.length).toBe(batchSize(level))
      expect(new Set(texts).size).toBe(texts.length)
      for (const b of w) checkBubble(r, b)
      const hits = w.filter(b => b.hit).length
      expect(hits).toBeGreaterThanOrEqual(2)
      expect(w.length - hits).toBeGreaterThanOrEqual(2)
      expect(w.filter(b => b.golden).length).toBeLessThanOrEqual(1)
    }
  })

  it('mixes in near-miss traps', () => {
    const rng = seeded(5)
    const r = NUM.find(x => x.id === 'pr')!
    let traps = 0
    for (let k = 0; k < 50; k++) {
      const w = makeWave(r, 6, rng)
      traps += w.filter(b => !b.hit && (r.traps.includes(b.n!) || w.some(h => h.hit && Math.abs(h.n! - b.n!) === 1))).length
      expect(w.filter(b => !b.hit && r.traps.includes(b.n!)).length).toBeGreaterThanOrEqual(1)
    }
    expect(traps).toBeGreaterThanOrEqual(50 * 3)
  })

  it('sum waves mix in their near misses too', () => {
    const rng = seeded(8)
    for (const r of EXPR) for (let k = 0; k < 30; k++) {
      const w = makeWave(r, 6, rng)
      const near = w.filter(b => r.pool.some(e => show(e) === b.text && r.near(e))).length
      expect(near, r.label).toBeGreaterThanOrEqual(Math.round(batchSize(6) * 0.3))
    }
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
