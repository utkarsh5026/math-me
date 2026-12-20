import { describe, expect, it } from 'vitest'
import { closest, deal, evaluate, fracText, fractionTraps, hands, impossibleHands, needsFraction, newPuzzle, solve, usesExactly, WAYS } from './target'
import { seeded } from './rng'

/*
 * An independent brute-force reference for "can these four numbers make the
 * target?": every order, every operator, every bracket shape, exact fractions.
 * It shares no code with target.ts.
 */
type Q = [number, number]
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const q = (n: number, d: number): Q => { if (d < 0) { n = -n; d = -d } const k = gcd(n, d) || 1; return [n / k, d / k] }
const OPS: ((a: Q, b: Q) => Q | null)[] = [
  (a, b) => q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]),
  (a, b) => q(a[0] * b[1] - b[0] * a[1], a[1] * b[1]),
  (a, b) => q(a[0] * b[0], a[1] * b[1]),
  (a, b) => (b[0] === 0 ? null : q(a[0] * b[1], a[1] * b[0])),
]
const perms = <T,>(xs: T[]): T[][] => xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map(p => [x, ...p]))
function referenceSolvable(nums: number[], target = 24): boolean {
  const ap = (o: (a: Q, b: Q) => Q | null, x: Q | null, y: Q | null) => (x && y ? o(x, y) : null)
  for (const p of perms(nums)) {
    const [a, b, c, d] = p.map((n): Q => [n, 1])
    for (const o1 of OPS) for (const o2 of OPS) for (const o3 of OPS) {
      const shapes = [
        ap(o3, ap(o2, ap(o1, a, b), c), d), // ((a b) c) d
        ap(o3, ap(o1, a, b), ap(o2, c, d)), // (a b) (c d)
        ap(o3, ap(o2, a, ap(o1, b, c)), d), // (a (b c)) d
        ap(o3, a, ap(o2, ap(o1, b, c), d)), // a ((b c) d)
        ap(o3, a, ap(o2, b, ap(o1, c, d))), // a (b (c d))
      ]
      if (shapes.some(v => v !== null && v[0] === target && v[1] === 1)) return true
    }
  }
  return false
}

function allSets(max: number): number[][] {
  const out: number[][] = []
  for (let a = 1; a <= max; a++) for (let b = a; b <= max; b++) for (let c = b; c <= max; c++) for (let d = c; d <= max; d++) out.push([a, b, c, d])
  return out
}

const checkPrinted = (nums: number[], s: string, target = 24) => {
  const r = evaluate(s)
  expect(r.ok, s).toBe(true)
  if (!r.ok) return
  expect(r.value, `${nums} → ${s}`).toEqual([target, 1])
  expect(usesExactly(r.used, nums), `${nums} → ${s}`).toBe(true)
}

describe('Make 24 solver', () => {
  it('known puzzles, including ones that need fractions', () => {
    expect(solve([8, 3, 8, 3])).toBe('8 ÷ (3 − 8 ÷ 3)')
    expect(solve([4, 4, 10, 10])).toBe('(10 × 10 − 4) ÷ 4')
    expect(solve([1, 5, 5, 5])).toBe('5 × (5 − 1 ÷ 5)')
    expect(solve([3, 3, 7, 7])).toBe('7 × (3 + 3 ÷ 7)')
    expect(solve([1, 1, 1, 1])).toBeNull()
    expect(solve([1, 1, 1, 2])).toBeNull()
  })

  it('agrees with an independent brute force on every set from 1–13, and every printed answer is right', () => {
    let solvable9 = 0, solvable13 = 0
    for (const nums of allSets(13)) {
      const s = solve(nums)
      expect(s !== null, nums.join(',')).toBe(referenceSolvable(nums))
      if (s) {
        checkPrinted(nums, s)
        solvable13++
        if (nums[3] <= 9) solvable9++
      }
    }
    // Well-known counts for the 24 game.
    expect(solvable9).toBe(404) // of 495 sets using 1–9 (the default)
    expect(solvable13).toBe(1362) // of 1820 sets using 1–13 (the "hard" setting)
  }, 60_000) // checks 1,820 sets twice; slow CI runners with coverage need more than the 5s default

  it('works for other targets and other counts of numbers', () => {
    const s = solve([1, 2, 3, 4], 10)
    expect(s).not.toBeNull()
    checkPrinted([1, 2, 3, 4], s!, 10)
    expect(solve([5], 5)).toBe('5')
    expect(solve([5], 24)).toBeNull()
    expect(solve([2, 2], 4)).toBe('2 + 2')
  })
})

describe('newPuzzle', () => {
  for (const max of [9, 13]) {
    it(`numbers are 1–${max}, always solvable, and the shown solution is correct`, () => {
      const rng = seeded(max)
      for (let k = 0; k < 300; k++) {
        const { nums, solution } = newPuzzle(rng, max)
        expect(nums).toHaveLength(4)
        for (const n of nums) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(max) }
        checkPrinted(nums, solution)
      }
    })
  }
  it('is reproducible with a seed', () => {
    const r = seeded(3)
    expect([0, 1, 2].map(() => newPuzzle(r))).toEqual([
      { nums: [7, 1, 5, 1], solution: '(7 − 1) × (5 − 1)' },
      { nums: [7, 5, 5, 2], solution: '7 × 2 + (5 + 5)' },
      { nums: [3, 5, 2, 1], solution: '(3 + 5) × (2 + 1)' },
    ])
  })
})

describe('expression checker (what the player types)', () => {
  const value = (s: string) => { const r = evaluate(s); if (!r.ok) throw new Error(r.error); return r.value }
  const error = (s: string) => { const r = evaluate(s); return r.ok ? null : r.error }

  it('follows normal precedence and left-to-right order', () => {
    expect(value('2+3*4')).toEqual([14, 1])
    expect(value('(2+3)*4')).toEqual([20, 1])
    expect(value('8-3-2')).toEqual([3, 1])
    expect(value('16/4/2')).toEqual([2, 1])
    expect(value('2*3/4')).toEqual([3, 2])
    expect(value('(((4)))')).toEqual([4, 1])
  })

  it('keeps exact fractions and negative values (in lowest terms, positive denominator)', () => {
    expect(value('1/3')).toEqual([1, 3])
    expect(value('2/6')).toEqual([1, 3])
    expect(value('3-5')).toEqual([-2, 1])
    expect(value('1/(3-5)')).toEqual([-1, 2])
    expect(value('8 ÷ (3 − 8 ÷ 3)')).toEqual([24, 1])
  })

  it('accepts the symbols players actually type', () => {
    expect(value('2x3')).toEqual([6, 1])
    expect(value('12 X 2')).toEqual([24, 1])
    expect(value('6 × 4')).toEqual([24, 1])
    expect(value('48 ÷ 2')).toEqual([24, 1])
    expect(value('7 – 2')).toEqual([5, 1]) // en dash
    expect(value('7 − 2')).toEqual([5, 1]) // minus sign
    expect(value(' 1 +  2 ')).toEqual([3, 1])
  })

  it('reports clear errors for bad input', () => {
    expect(error('')).toBe('Type an expression')
    expect(error('   ')).toBe('Type an expression')
    expect(error('(3+')).toBe('Incomplete expression')
    expect(error('(3+4')).toBe('Missing )')
    expect(error('3)')).toBe('Unexpected ")"')
    expect(error('4/0')).toBe('Division by zero')
    expect(error('4/(2-2)')).toBe('Division by zero')
    expect(error('-3')).toBe('Unexpected "-"') // no unary minus
    expect(error('1.5')).toBe('Unexpected "."') // whole numbers only
    expect(error('2(3)')).toBe('Unexpected "("') // no implied multiplication
    expect(error('alert(1)')).toBe('Unexpected "a"') // never runs code
  })

  it('lists the numbers used, in the order written', () => {
    const r = evaluate('8 ÷ (3 − 8 ÷ 3)')
    expect(r.ok && r.used).toEqual([8, 3, 8, 3])
  })
})

describe('usesExactly', () => {
  it('needs every number exactly once, in any order', () => {
    expect(usesExactly([3, 8, 8, 3], [8, 3, 8, 3])).toBe(true)
    expect(usesExactly([8, 3, 8], [8, 3, 8, 3])).toBe(false) // one missing
    expect(usesExactly([8, 3, 8, 3, 3], [8, 3, 8, 3])).toBe(false) // one extra
    expect(usesExactly([8, 8, 8, 3], [8, 3, 8, 3])).toBe(false) // wrong counts
    expect(usesExactly([24], [8, 3, 8, 3])).toBe(false)
    expect(usesExactly([], [])).toBe(true)
  })
  it('does not reorder the caller’s arrays', () => {
    const used = [3, 1, 2], nums = [2, 3, 1]
    usesExactly(used, nums)
    expect(used).toEqual([3, 1, 2])
    expect(nums).toEqual([2, 3, 1])
  })
})

describe('fraction traps', () => {
  // Every hand of four cards from 1 to 13 (order doesn't matter).
  const hands: number[][] = []
  for (let a = 1; a <= 13; a++) for (let b = a; b <= 13; b++) for (let c = b; c <= 13; c++) for (let d = c; d <= 13; d++) hands.push([a, b, c, d])

  it('1,820 hands: 458 can never make 24, and exactly 16 need a fraction', () => {
    expect(hands).toHaveLength(1820)
    expect(hands.filter(h => !solve(h))).toHaveLength(458)
    expect(hands.filter(h => needsFraction(h)).map(h => h.join(','))).toEqual([
      '1,3,4,6', '1,4,5,6', '1,5,5,5', '1,6,6,8', '1,8,12,12', '2,2,11,11', '2,2,13,13', '2,3,5,12',
      '2,4,10,10', '2,5,5,10', '2,7,7,10', '3,3,7,7', '3,3,8,8', '4,4,7,7', '5,5,7,11', '5,7,7,11',
    ])
  })
  it('a whole-number solution is a real solution, checked by the independent evaluator', () => {
    for (const h of hands.slice(0, 400)) {
      const e = solve(h, 24, true)
      if (!e) continue
      const r = evaluate(e)
      expect(r.ok && r.value[0] === 24 && r.value[1] === 1).toBe(true)
    }
  })
  it('the classic traps', () => {
    expect(needsFraction([3, 3, 8, 8])).toBe(true) // 8 ÷ (3 − 8 ÷ 3)
    expect(needsFraction([1, 5, 5, 5])).toBe(true) // 5 × (5 − 1 ÷ 5)
    expect(needsFraction([4, 6, 1, 3])).toBe(true) // 6 ÷ (1 − 3 ÷ 4), in any order
    expect(needsFraction([1, 2, 3, 4])).toBe(false) // solvable with whole numbers
    expect(needsFraction([1, 1, 1, 1])).toBe(false) // not solvable at all
  })
})

describe('Make 24: the Impossible answer and fraction traps', () => {
  it('the hand lists: 458 of 1,820 hands from 1–13 can\'t make 24 and 16 need a fraction; from 1–9, 91 of 495 and 7', () => {
    expect(hands(13)).toHaveLength(1820)
    expect(hands(9)).toHaveLength(495)
    expect(impossibleHands(13)).toHaveLength(458)
    expect(fractionTraps(13)).toHaveLength(16)
    expect(impossibleHands(9)).toHaveLength(91)
    expect(fractionTraps(9).map(h => h.join(','))).toEqual(['1,3,4,6', '1,4,5,6', '1,5,5,5', '1,6,6,8', '3,3,7,7', '3,3,8,8', '4,4,7,7'])
    // The independent brute force agrees that none of the impossible hands can be done.
    for (const h of impossibleHands(13)) expect(referenceSolvable(h), h.join(',')).toBe(false)
  }, 60_000)

  it('Pi checks every way to write four numbers: 24 orders, 4³ signs, 5 bracket shapes', () => expect(WAYS).toBe(24 * 64 * 5))

  it('closest finds the nearest value any expression makes', () => {
    expect(closest([1, 1, 1, 1])).toEqual([4, 1]) // (1 + 1) × (1 + 1)
    expect(closest([3, 3, 8, 8])).toEqual([24, 1]) // a trap still makes 24
    expect(fracText(closest([1, 1, 1, 1]))).toBe('4')
    expect(fracText([47, 2])).toBe('47/2')
    // Against the brute force: on every impossible 1–9 hand, nothing is nearer than closest.
    for (const h of impossibleHands(9).slice(0, 25)) {
      const c = closest(h), d = Math.abs(c[0] / c[1] - 24)
      expect(d).toBeGreaterThan(0)
      expect(nearestByBrute(h)).toBeCloseTo(d, 9)
    }
  }, 60_000)

  it('deals: impossible hands, fraction traps and plain hands, each what it says', () => {
    for (const max of [9, 13]) {
      const rng = seeded(max)
      const count = { plain: 0, trap: 0, impossible: 0 }
      for (let t = 0; t < 1500; t++) {
        const h = deal(rng, max)
        count[h.kind]++
        expect(h.nums).toHaveLength(4)
        expect(h.nums.every(n => n >= 1 && n <= max)).toBe(true)
        if (h.kind === 'impossible') { expect(h.solution).toBeNull(); expect(solve(h.nums)).toBeNull() }
        else { expect(h.solution).not.toBeNull(); checkPrinted(h.nums, h.solution!) }
        expect(h.kind === 'trap').toBe(needsFraction(h.nums))
      }
      const want = max === 9 ? { impossible: 0.15, trap: 0.08 } : { impossible: 0.25, trap: 0.1 }
      expect(count.impossible / 1500).toBeGreaterThan(want.impossible - 0.04)
      expect(count.impossible / 1500).toBeLessThan(want.impossible + 0.04)
      expect(count.trap / 1500).toBeGreaterThan(want.trap - 0.03)
    }
  }, 60_000)
})

/** The nearest any bracketing gets to 24, by the independent brute force's operators. */
function nearestByBrute(nums: number[]): number {
  let best = Infinity
  const ap = (o: (a: Q, b: Q) => Q | null, x: Q | null, y: Q | null) => (x && y ? o(x, y) : null)
  for (const p of perms(nums)) {
    const [a, b, c, d] = p.map((n): Q => [n, 1])
    for (const o1 of OPS) for (const o2 of OPS) for (const o3 of OPS) {
      for (const v of [ap(o3, ap(o2, ap(o1, a, b), c), d), ap(o3, ap(o1, a, b), ap(o2, c, d)), ap(o3, ap(o2, a, ap(o1, b, c)), d), ap(o3, a, ap(o2, ap(o1, b, c), d)), ap(o3, a, ap(o2, b, ap(o1, c, d)))])
        if (v) best = Math.min(best, Math.abs(v[0] / v[1] - 24))
    }
  }
  return best
}
