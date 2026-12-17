import { describe, expect, it } from 'vitest'
import {
  afterWave, batchSize, budget, calc, canRelease, digitSum, driftMs, example, FAMILIES, familiesFor, factorCount, holdMs, isPrime, isqrt, isSquare, levelFor, lo,
  familyOf, makeWave, MIN, newPlan, nextRule, popPoints, readCost, RELEASE_GAP, RULES, show, tierCap, tierFor, typeKey, waveBonus, type Bubble, type ExprRule, type NumRule, type Plan, type Rule,
} from './pop'
import { seeded } from './rng'

// ---------- independent oracles: worked out by brute force, never by calling the rules ----------
const divisors = (n: number) => { let c = 0; for (let d = 1; d <= n; d++) if (n % d === 0) c++; return c }
const prime = (n: number) => divisors(n) === 2
const rootOf = (n: number) => { for (let a = 0; a <= n; a++) if (a * a === n) return a; return -1 }
const cubeRootOf = (n: number) => { for (let a = 0; a <= n; a++) if (a * a * a === n) return a; return -1 }
const multipleOf = (n: number, k: number) => { for (let m = 0; m <= n; m += k) if (m === n) return true; return false }
const digits = (n: number) => String(n).split('').map(Number)
const sumDigits = (n: number) => digits(n).reduce((a, d) => a + d, 0)
const isTriangle = (n: number) => { let t = 0; for (let k = 1; t < n; k++) t += k; return t === n }
const isPowerOf2 = (n: number) => { let p = 1; while (p < n) p *= 2; return p === n }
const commonFactor = (a: number, b: number) => { let g = 1; for (let d = 2; d <= Math.min(a, b); d++) if (a % d === 0 && b % d === 0) g = d; return g }
const remainderOf = (n: number, k: number) => { let r = n; while (r >= k) r -= k; return r }

const NUM = RULES.filter((r): r is NumRule => r.kind === 'num')
const EXPR = RULES.filter((r): r is ExprRule => r.kind === 'expr')

/** What each number rule should mean, read from its label (and, where it has one, the simpler rule its aha promises). */
function oracle(r: NumRule): (n: number) => boolean {
  let m = /^Multiples of (\d+)$/.exec(r.label)
  if (m) return n => multipleOf(n, +m![1])
  m = /^Factors of (\d+)$/.exec(r.label)
  if (m) return n => multipleOf(+m![1], n)
  m = /^Remainder (\d+) when ÷ (\d+)$/.exec(r.label)
  if (m) return n => remainderOf(n, +m![2]) === +m![1]
  switch (r.id) {
    case 'x2': return n => multipleOf(n, 2)
    case 'oddn': return n => !multipleOf(n, 2)
    case 'sq50': case 'sq': case 'fodd': return n => rootOf(n) >= 0
    case 'pr30': case 'pr': case 'pr100': case 'pr150': case 'fc2': return prime
    case 'p2': return isPowerOf2
    case 'cube': return n => cubeRootOf(n) >= 0
    case 'tri': return isTriangle
    case 'oddsq': return n => rootOf(n) >= 0 && rootOf(n) % 2 === 1
    case 'end5': return n => digits(n).at(-1) === 5
    case 'has7': return n => digits(n).includes(7)
    case 'ds10': return n => sumDigits(n) === 10
    case 'ds9': return n => sumDigits(n) === 9
    case 'pal': return n => String(n) === String(n).split('').reverse().join('')
    case 'up': return n => digits(n)[0] < digits(n)[1]
    case 'gt50': return n => n > 50
    case 'lt37': return n => n < 37
    case 'near50': return n => n < 75
    case 'even3': return n => multipleOf(n, 6)
    case 'x3n9': return n => multipleOf(n, 3) && !multipleOf(n, 9)
    case 'odd5': return n => digits(n).at(-1) === 5
    case 'x4x6': return n => multipleOf(n, 12)
    case 'evn4': return n => remainderOf(n, 4) === 2
    case 'f3': return n => rootOf(n) >= 0 && prime(rootOf(n))
    case 'fc4': return n => divisors(n) === 4
    case 'sh10': return n => multipleOf(n, 2) || multipleOf(n, 5)
    case 'cop12': return n => !multipleOf(n, 2) && !multipleOf(n, 3)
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
  const m = /^Equals (\d+)$/.exec(r.label)
  if (m) return t => { const [p, q] = readSum(t); return q === 1 && p === +m[1] }
  switch (r.id) {
    case 'end0': return t => { const [p] = readSum(t); return digits(p).at(-1) === 0 }
    case 'gt50s': return t => readSum(t)[0] > 50
    case 'odd': return t => { const [p, q] = readSum(t); return q === 1 && !multipleOf(p, 2) }
    case 'gt100': return t => { const [p, q] = readSum(t); return p > 100 * q }
    case 'm9': return t => multipleOf(readSum(t)[0], 9)
    case 'half': return t => { const [p, q] = readSum(t); return 2 * p === q }
    case 'lthalf': return t => { const [p, q] = readSum(t); return 2 * p < q }
    case 'two3': return t => { const [p, q] = readSum(t); return 3 * p === 2 * q }
  }
  throw new Error(`No oracle for ${r.id}`)
}

const range = (r: NumRule) => Array.from({ length: r.max - lo(r) + 1 }, (_, i) => i + lo(r))

/** Reads a sum's explanation and checks it is a true statement about the sum. */
function checkSumWhy(note: string, text: string, fits: boolean) {
  const [p, q] = readSum(text)
  let m = /^(.+) = (\d+)$/.exec(note)
  if (m && m[1] === text) { expect(q).toBe(1); expect(+m[2], note).toBe(p); return }
  m = /^([½⅔]) = (\d+)\/(\d+)$/.exec(note)
  if (m) {
    const [top, bottom] = m[1] === '½' ? [1, 2] : [2, 3]
    expect(+m[3]).toBe(q); expect(+m[2] * bottom).toBe(q * top); expect(+m[2]).not.toBe(p); expect(fits).toBe(false); return
  }
  m = /^([½⅔]) of (\d+) isn't whole$/.exec(note)
  if (m) { expect(+m[2]).toBe(q); expect(q % (m[1] === '½' ? 2 : 3)).not.toBe(0); expect(fits).toBe(false); return }
  m = /^(\d+) \+ (\d+) = (\d+)$/.exec(note)
  if (m) { expect([+m[1], +m[2], +m[3]]).toEqual([p, p, q]); expect(fits).toBe(true); return }
  m = /^(\d+) \+ (\d+) = (\d+) ([<≥]) (\d+)$/.exec(note)
  if (m) {
    expect([+m[1], +m[2], +m[3], +m[5]]).toEqual([p, p, 2 * p, q])
    expect(m[4] === '<' ? 2 * p < q : 2 * p >= q, note).toBe(true); return
  }
  m = /^(\d+)\/(\d+) = (\d+)\/(\d+)$/.exec(note)
  if (m) { expect([+m[1], +m[2]]).toEqual([p, q]); expect(p * +m[4]).toBe(q * +m[3]); return }
  throw new Error(`Unrecognised explanation for ${text}: ${note}`)
}

/** Reads an explanation and checks it is a true statement about n. */
function checkWhy(text: string, n: number, r: NumRule) {
  const ofN = (k: number) => expect(k, `${text} is about ${n}`).toBe(n)
  let m = /^(\d+) = (\d+) × (\d+) \+ (\d+)$/.exec(text)
  if (m) {
    const [a, b, q, rem] = m.slice(1).map(Number)
    expect(a, text).toBe(b * q + rem)
    expect(rem >= 0 && rem < b, text).toBe(true)
    expect(a === n || b === n, text).toBe(true)
    return
  }
  m = /^(\d+) = 1 × (\d+) only$/.exec(text)
  if (m) { ofN(+m[1]); expect(+m[2]).toBe(n); expect(prime(n), text).toBe(true); return }
  m = /^(\d+) = (\d+(?: × \d+)+)(, even)?$/.exec(text)
  if (m) {
    const fs = m[2].split(' × ').map(Number)
    expect(+m[1], text).toBe(fs.reduce((a, b) => a * b, 1))
    if (m[3]) { expect(fs[0], text).toBe(fs[1]); expect(fs[0] % 2, text).toBe(0) }
    expect([+m[1], ...fs]).toContain(n)
    return
  }
  m = /^(\d+)([²³]) = (\d+), (\d+)[²³] = (\d+)$/.exec(text)
  if (m) {
    const e = m[2] === '²' ? 2 : 3
    const [a, , a2, b, b2] = [+m[1], 0, +m[3], +m[4], +m[5]]
    expect([a ** e, a + 1, b ** e]).toEqual([a2, b, b2])
    expect(a2 < n && n < b2, text).toBe(true)
    return
  }
  m = /^(\d+) is odd$/.exec(text)
  if (m) { ofN(+m[1]); expect(n % 2).toBe(1); return }
  m = /^(\d+) is bigger than (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); expect(n > +m[2]).toBe(true); return }
  m = /^digits of (\d+) add to (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); expect(+m[2]).toBe(sumDigits(n)); return }
  m = /^digits of (\d+) (go up|go down|are the same)$/.exec(text)
  if (m) { ofN(+m[1]); const [a, b] = digits(n); expect(m[2] === 'go up' ? a < b : m[2] === 'go down' ? a > b : a === b, text).toBe(true); return }
  m = /^(\d+) has (\d+) factors$/.exec(text)
  if (m) { ofN(+m[1]); expect(+m[2], text).toBe(divisors(n)); return }
  m = /^(\d+): only ((?:\d+, )*\d+) and (\d+)$/.exec(text)
  if (m) {
    ofN(+m[1])
    const all = Array.from({ length: n }, (_, i) => i + 1).filter(d => n % d === 0)
    expect(all, text).toEqual([...m[2].split(', ').map(Number), +m[3]])
    return
  }
  m = /^(\d+) has odd factor (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); const o = +m[2]; expect(o % 2 === 1 && o > 1 && n % o === 0, text).toBe(true); return }
  m = /^(\d+) ends in (\d)$/.exec(text)
  if (m) { ofN(+m[1]); expect(digits(n).at(-1)).toBe(+m[2]); return }
  m = /^(no )?7 in (\d+)$/.exec(text)
  if (m) { ofN(+m[2]); expect(digits(n).includes(7)).toBe(!m[1]); return }
  m = /^(\d+) backwards is (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); expect(m[2]).toBe(String(n).split('').reverse().join('')); return }
  m = /^(\d+) ([<>=]) (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); const k = +m[3]; expect(m[2] === '<' ? n < k : m[2] === '>' ? n > k : n === k, text).toBe(true); return }
  m = /^(\d+) is (\d+) from 50, (\d+) from 100$/.exec(text)
  if (m) { ofN(+m[1]); expect([+m[2], +m[3]]).toEqual([Math.abs(n - 50), Math.abs(n - 100)]); return }
  m = /^(\d+) = 1 \+ 2 \+ … \+ (\d+)$/.exec(text)
  if (m) { ofN(+m[1]); let t = 0; for (let k = 1; k <= +m[2]; k++) t += k; expect(t, text).toBe(n); return }
  m = /^1 \+ … \+ (\d+) = (\d+), 1 \+ … \+ (\d+) = (\d+)$/.exec(text)
  if (m) {
    const [k, t, k1, t1] = m.slice(1).map(Number)
    let s = 0; for (let i = 1; i <= k; i++) s += i
    expect([s, k + 1, s + k + 1]).toEqual([t, k1, t1])
    expect(t < n && n < t1, text).toBe(true)
    return
  }
  m = /^(\d+) and (\d+) share (only 1|\d+)$/.exec(text)
  if (m) {
    ofN(+m[1])
    if (m[3] === 'only 1') expect(commonFactor(n, +m[2])).toBe(1)
    else { const g = +m[3]; expect(g > 1 && n % g === 0 && +m[2] % g === 0, text).toBe(true) }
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
    expect(has('e10', '4 + 5')).toBe(true)
    expect(has('gt100', '10 × 10')).toBe(true)
    expect(has('gt100', '9 × 11')).toBe(true)
    expect(has('odd', '7 + 9')).toBe(true)
    expect(has('odd', '7 × 12')).toBe(true)
    expect(has('half', '6/13')).toBe(true)
    expect(has('lthalf', '6/12')).toBe(true)
    expect(has('end0', '17 + 14')).toBe(true)
  })

  it('every number trap looks close but does not fit, and can appear', () => {
    for (const r of NUM) {
      expect(r.traps.length, r.id).toBeGreaterThanOrEqual(7)
      for (const n of r.traps) {
        expect(r.test(n), `${r.label} trap ${n}`).toBe(false)
        expect(n >= lo(r) && n <= r.max, `${r.label} trap ${n}`).toBe(true)
      }
    }
    // A few classics.
    const trap = (id: string, n: number) => (RULES.find(r => r.id === id) as NumRule).traps.includes(n)
    expect(trap('pr150', 91) && trap('pr150', 119) && trap('f12', 24) && trap('has7', 14) && trap('ds9', 99)).toBe(true)
  })

  it('every explanation is a true statement: why a miss misses, why a hit fits', () => {
    for (const r of NUM) for (const n of range(r)) checkWhy(r.test(n) ? r.fit(n) : r.why(n), n, r)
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

  it('the ahas hold', () => {
    const n = Array.from({ length: 149 }, (_, i) => i + 2)
    const upTo = (k: number) => n.filter(x => x <= k)
    expect(upTo(99).filter(x => digitSum(x) === 9).every(x => x % 9 === 0)).toBe(true)
    expect(digitSum(99)).toBe(18)
    expect(upTo(100).filter(x => factorCount(x) === 3)).toEqual([4, 9, 25, 49])
    expect(upTo(100).filter(x => factorCount(x) % 2 === 1)).toEqual([4, 9, 16, 25, 36, 49, 64, 81, 100])
    expect(upTo(50).filter(x => factorCount(x) === 2)).toEqual(upTo(50).filter(prime))
    expect(upTo(60).filter(x => x % 5 === 2).every(x => [2, 7].includes(x % 10))).toBe(true)
    expect(upTo(60).filter(x => x % 4 === 3).every(x => x % 2 === 1)).toBe(true)
    expect(upTo(100).filter(x => x % 2 === 1 && x % 5 === 0).every(x => x % 10 === 5)).toBe(true)
    // Odd + odd is even; odd × odd is odd; one even factor makes a product even.
    for (let a = 1; a < 30; a++) for (let b = 1; b < 30; b++) {
      expect((a + b) % 2 === 0).toBe(a % 2 === b % 2)
      expect((a * b) % 2 === 1).toBe(a % 2 === 1 && b % 2 === 1)
      expect((a + b) % 10 === 0).toBe(((a % 10) + (b % 10)) % 10 === 0)
    }
  })

  it('ids are unique, every rule is in a known family, and tiers run 1 to 4', () => {
    expect(new Set(RULES.map(r => r.id)).size).toBe(RULES.length)
    for (const r of RULES) {
      expect(FAMILIES.some(f => f.id === r.family), r.id).toBe(true)
      expect([1, 2, 3, 4]).toContain(r.tier)
    }
    // Lots of variety: every family has at least two tiers, and there are dozens of rules.
    for (const f of FAMILIES) expect(new Set(RULES.filter(r => r.family === f.id).map(r => r.tier)).size, f.id).toBeGreaterThanOrEqual(2)
    expect(RULES.length).toBeGreaterThanOrEqual(50)
  })

  it('a family only joins once the level allows its easiest tier', () => {
    for (const f of FAMILIES) {
      const easiest = Math.min(...RULES.filter(r => r.family === f.id).map(r => r.tier))
      expect(tierCap(f.from), f.id).toBeGreaterThanOrEqual(easiest)
    }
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

  it('caps the tier by level, and opens families as levels go up', () => {
    expect([1, 2, 3, 4, 5, 20].map(tierCap)).toEqual([1, 2, 3, 3, 4, 4])
    expect(familiesFor(1).map(f => f.id)).toEqual(['mult', 'digit', 'size', 'rem', 'eq'])
    expect(familiesFor(2).length).toBe(9)
    expect(familiesFor(4).length).toBe(FAMILIES.length)
  })
})

/** Plays `waves` waves with the given slips after each, returning every rule dealt. */
function deal(waves: number, slips: (i: number) => number, seed = 1) {
  const rng = seeded(seed)
  let plan: Plan = newPlan()
  const out: { rule: Rule; level: number; fresh: boolean; plan: Plan }[] = []
  for (let i = 0; i < waves; i++) {
    const level = levelFor(i)
    const next = nextRule(plan, level, rng)
    out.push({ rule: next.rule, level, fresh: next.fresh, plan: next.plan })
    plan = afterWave(next.plan, next.rule.family, slips(i))
  }
  return out
}

describe('Pop rule plan', () => {
  it('never deals a rule above the level cap, from a family not yet open, or the same family twice in a row', () => {
    for (const seed of [1, 2, 3]) for (const slips of [() => 0, () => 3, (i: number) => i % 3]) {
      const d = deal(200, slips, seed)
      d.forEach((x, i) => {
        expect(x.rule.tier, x.rule.id).toBeLessThanOrEqual(tierCap(x.level))
        expect(familiesFor(x.level).map(f => f.id)).toContain(x.rule.family)
        if (i) expect(x.rule.family).not.toBe(d[i - 1].rule.family)
      })
    }
  })

  it('introduces every open family first, with an example, then deals each family once per round', () => {
    const d = deal(60, () => 0)
    // Level 1's three waves meet three of level 1's five families.
    for (const x of d.slice(0, 3)) expect(familiesFor(1).map(f => f.id)).toContain(x.rule.family)
    expect(d.filter(x => x.fresh).length).toBe(FAMILIES.length)
    expect(new Set(d.filter(x => x.fresh).map(x => x.rule.family)).size).toBe(FAMILIES.length)
    // Once everything is open and met, every 13 waves in a row deal at most two of a family (a round ends, the next begins).
    const late = d.filter(x => !x.fresh).slice(-26)
    for (let i = 0; i + 13 <= late.length; i++) {
      const counts = new Map<string, number>()
      late.slice(i, i + 13).forEach(x => counts.set(x.rule.family, (counts.get(x.rule.family) ?? 0) + 1))
      for (const c of counts.values()) expect(c).toBeLessThanOrEqual(2)
    }
  })

  it('a clean wave moves its family up a tier, two slips move it down, one keeps it', () => {
    let p = newPlan()
    p = { ...p, tier: { mult: 2 } }
    expect(afterWave(p, 'mult', 0).tier.mult).toBe(3)
    expect(afterWave(p, 'mult', 1).tier.mult).toBe(2)
    expect(afterWave(p, 'mult', 2).tier.mult).toBe(1)
    expect(afterWave({ ...p, tier: { mult: 1 } }, 'mult', 5).tier.mult).toBe(1)
    expect(afterWave({ ...p, tier: { mult: 4 } }, 'mult', 0).tier.mult).toBe(4)
    // Primes start at tier 2 and never drop below it.
    expect(afterWave({ ...p, tier: { prime: 2 } }, 'prime', 3).tier.prime).toBe(2)
  })

  it('each family keeps its own tier: strong at one, shaky at another', () => {
    const d = deal(120, () => 0, 4)
    // Everything clean: by the late game every family sits at its hardest tier.
    const last = d.at(-1)!
    for (const f of FAMILIES) expect(tierFor(last.plan, f.id, 30), f.id).toBe(Math.max(...RULES.filter(r => r.family === f.id).map(r => r.tier)))
    // Messy waves on one family hold it down while a clean family climbs.
    let p = newPlan()
    for (let i = 0; i < 6; i++) { p = afterWave(p, 'mult', 0); p = afterWave(p, 'prime', 3) }
    expect(tierFor(p, 'mult', 30)).toBe(4)
    expect(tierFor(p, 'prime', 30)).toBe(2)
  })

  it('the tier is held under the level cap, and falls back to a tier the family has', () => {
    const p: Plan = { ...newPlan(), tier: { mult: 4, size: 4, combo: 4 } }
    expect(tierFor(p, 'mult', 1)).toBe(1)
    expect(tierFor(p, 'mult', 3)).toBe(3)
    expect(tierFor(p, 'size', 30)).toBe(3)
    expect(tierFor(newPlan(), 'combo', 3)).toBe(3)
    expect(tierFor(newPlan(), 'prime', 3)).toBe(2)
    // Asked below a family's easiest tier, it gives the easiest one.
    expect(tierFor(newPlan(), 'prime', 1)).toBe(2)
  })

  it("names each rule's family, and repeats a rule only when its tier has no other", () => {
    expect(familyOf(RULES[0]).name).toBe('Multiples')
    const open = familiesFor(30).map(f => f.id)
    const p: Plan = { tier: { size: 3 }, deck: ['size'], seen: open, prevFamily: 'mult', prevRule: 'near50' }
    expect(nextRule(p, 30, seeded(1)).rule.id).toBe('near50')
  })

  it('never repeats the last rule within a family, and a seed fixes the deal', () => {
    const d = deal(300, i => i % 4)
    d.forEach((x, i) => { if (i) expect(x.rule.id).not.toBe(d[i - 1].rule.id) })
    expect(deal(40, () => 1, 9).map(x => x.rule.id)).toEqual(deal(40, () => 1, 9).map(x => x.rule.id))
  })

  it('shows a real hit and a real trap as the example', () => {
    const rng = seeded(3)
    for (const r of RULES) for (let k = 0; k < 5; k++) {
      const e = example(r, rng)
      if (r.kind === 'num') { expect(oracle(r)(+e.hit), r.id).toBe(true); expect(r.traps).toContain(+e.miss) }
      else { expect(sumOracle(r)(e.hit), r.id).toBe(true); expect(sumOracle(r)(e.miss), r.id).toBe(false) }
    }
  })
})

describe('Pop reading budget', () => {
  it('a number costs 1, an easy sum 2, a harder sum 3', () => {
    expect(readCost()).toBe(1)
    expect(readCost({ a: 6, op: '+', b: 4 })).toBe(2)
    expect(readCost({ a: 7, op: '×', b: 8 })).toBe(2)
    expect(readCost({ a: 6, op: '/', b: 13 })).toBe(2)
    expect(readCost({ a: 40, op: '−', b: 16 })).toBe(3)
    expect(readCost({ a: 12, op: '×', b: 3 })).toBe(3)
    expect(readCost({ a: 96, op: '÷', b: 4 })).toBe(3)
  })

  it('the budget grows with the level, and a bubble counts while it is in its first 40% of the climb', () => {
    expect([1, 2, 3, 5, 9].map(budget)).toEqual([4, 5, 6, 8, 8])
    expect(holdMs(10000)).toBe(4000)
    expect(RELEASE_GAP).toBeGreaterThan(0)
  })

  it('only lets the next bubble up while the ones being read fit the budget', () => {
    const hold = 4000
    expect(canRelease([], 3, 4, hold)).toBe(true)
    expect(canRelease([{ cost: 3, age: 100 }], 3, 4, hold)).toBe(false)
    expect(canRelease([{ cost: 3, age: 100 }], 1, 4, hold)).toBe(true)
    expect(canRelease([{ cost: 2, age: 100 }, { cost: 2, age: 900 }], 2, 4, hold)).toBe(false)
    expect(canRelease([{ cost: 2, age: 100 }, { cost: 2, age: 4500 }], 2, 4, hold)).toBe(true)
    // A big bubble alone always gets a turn.
    expect(canRelease([{ cost: 3, age: 4100 }], 3, 2, hold)).toBe(true)
  })

  it('early sum waves show one or two sums at a time; numbers come a handful at a time', () => {
    // Releases a whole wave against a frozen clock, counting how many are on the budget at once.
    const most = (costs: number[], level: number) => {
      const live: { cost: number; age: number }[] = []
      for (const c of costs) if (canRelease(live, c, budget(level), 1000)) live.push({ cost: c, age: 0 })
      return live.length
    }
    for (const r of EXPR.filter(x => x.tier <= 3)) {
      const level = r.tier <= 2 ? r.tier : 3
      for (let k = 0; k < 20; k++) {
        const w = makeWave(r, level, seeded(k))
        expect(most(w.map(b => b.cost), level), r.id).toBeGreaterThanOrEqual(1)
        expect(most(w.map(b => b.cost), level), r.id).toBeLessThanOrEqual(level <= 2 ? 2 : 3)
      }
    }
    expect(most(Array(6).fill(1), 1)).toBe(4)
  })
})

/** The lowest level that can show a rule. */
const firstLevel = (r: Rule) => [1, 2, 3, 4, 5].find(l => tierCap(l) >= r.tier && FAMILIES.find(f => f.id === r.family)!.from <= l)!

/** A bubble shows something its rule can show, is flagged exactly, and explains itself truthfully. */
function checkBubble(r: Rule, b: Bubble) {
  if (r.kind === 'num') {
    const n = b.n!
    expect(b.text).toBe(String(n))
    expect(Number.isInteger(n) && n >= lo(r) && n <= r.max, `${r.label}: ${n}`).toBe(true)
    expect(b.hit, `${r.label}: ${n}`).toBe(oracle(r)(n))
    expect(b.cost).toBe(1)
    checkWhy(b.note, n, r)
  } else {
    expect(b.n).toBeUndefined()
    expect(r.pool.some(e => show(e) === b.text), b.text).toBe(true)
    expect(b.hit, `${r.label}: ${b.text}`).toBe(sumOracle(r)(b.text))
    expect([2, 3]).toContain(b.cost)
    checkSumWhy(b.note, b.text, b.hit)
  }
}

describe('Pop waves', () => {
  it('every batch is fair: the right size, all different, in range, flagged exactly, with hits and misses', () => {
    const rng = seeded(42)
    for (const r of RULES) for (let level = firstLevel(r); level <= firstLevel(r) + 6; level++) for (let k = 0; k < 15; k++) {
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
    expect(MIN).toBe(2)
  })
})
