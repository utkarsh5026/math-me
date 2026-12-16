import { comboMult } from './game'
import { int, shuffle, type Rng } from './rng'

/**
 * Pop (Training): bubbles carrying numbers or small sums float up, and each
 * wave has a rule ("Multiples of 7", "Primes", "Equals 24"). Pop every bubble
 * that fits; a wrong pop costs a heart, a right one that gets away breaks the
 * combo.
 *
 * Rules come in families (multiples, factors, primes, special numbers,
 * digits, size, remainders, combined rules, factor counts, shared factors,
 * sum targets, sum shortcuts, fractions), and every family has tiers from 1
 * (easy) to 4 (hard): "Even numbers" up to "Multiples of 13"; "Equals 10" up
 * to "Equals 36". A run deals the families like a shuffled deck, so the
 * waves keep changing, and each family keeps its own tier, which climbs after
 * a clean wave and drops after a messy one, so a player strong at multiples
 * but shaky on primes gets hard multiples and easy primes in the same run.
 * The level caps the tier, so the first minute stays gentle.
 *
 * Bubbles don't all come at once: each one has a reading cost (a number is
 * 1, a sum 2 or 3) and a new bubble only floats up while the ones still
 * being read fit the level's reading budget. Early sum waves show one or two
 * sums at a time.
 *
 * Every wave mixes real hits with near-miss traps (49 next to 48, 91 in a
 * primes wave), so tapping everything loses hearts and careful checking wins.
 */

interface RuleBase {
  id: string
  label: string
  /** The family this rule belongs to (see FAMILIES). */
  family: string
  /** How hard this rule is inside its family: 1 (easy) to 4 (hard). */
  tier: number
  /** The simpler rule (or the reason) hiding inside, revealed after its wave. */
  aha?: string
}

/** A rule about whole numbers: each bubble carries one number. */
export interface NumRule extends RuleBase {
  kind: 'num'
  /** Bubbles carry whole numbers from `min` (default MIN) up to `max`. */
  min?: number
  max: number
  test: (n: number) => boolean
  /** Why a number does NOT fit, shown on a wrong pop: "91 = 7 × 13". */
  why: (n: number) => string
  /** Why a number fits, shown when a right one gets away: "49 = 7 × 7". */
  fit: (n: number) => string
  /** Numbers that look like they fit but don't. Each one fails `test` and lies in min..max. */
  traps: readonly number[]
}

/** A sum shown on a bubble. `/` is a fraction a/b; ÷ only ever divides exactly. */
export type Op = '+' | '−' | '×' | '÷' | '/'
export interface Expr { a: number; op: Op; b: number }

/** A rule about sums: each bubble carries a small sum like "4 × 6", drawn from a fixed pool. */
export interface ExprRule extends RuleBase {
  kind: 'expr'
  pool: readonly Expr[]
  test: (e: Expr) => boolean
  /** Sums that look like they fit but don't (each one fails `test`). */
  near: (e: Expr) => boolean
  why: (e: Expr) => string
  fit: (e: Expr) => string
}

export type Rule = NumRule | ExprRule

export const MIN = 2
export const lo = (r: NumRule) => r.min ?? MIN

export function isPrime(n: number): boolean {
  if (n < 2) return false
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false
  return true
}

/** The integer square root, found by counting up (no floating point). */
export function isqrt(n: number): number {
  let r = 0
  while ((r + 1) * (r + 1) <= n) r++
  return r
}
export const isSquare = (n: number) => isqrt(n) ** 2 === n
/** The integer cube root, found by counting up. */
export function icbrt(n: number): number {
  let r = 0
  while ((r + 1) ** 3 <= n) r++
  return r
}

/** Adds up the digits of a whole number. */
export const digitSum = (n: number) => { let s = 0; for (let m = n; m > 0; m = Math.floor(m / 10)) s += m % 10; return s }
/** Every factor of n, 1 and n included, found by trying every number up to n. */
export const factorsOf = (n: number) => { const f: number[] = []; for (let d = 1; d <= n; d++) if (n % d === 0) f.push(d); return f }
/** Counts the factors of n (1 and n included). */
export const factorCount = (n: number) => factorsOf(n).length
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
/** The k-th triangle number, 1 + 2 + … + k. */
export const tri = (k: number) => (k * (k + 1)) / 2
const reverse = (n: number) => Number(String(n).split('').reverse().join(''))

/** How a sum is written on a bubble: "4 × 6", or "7/14" for a fraction. */
export const show = (e: Expr) => (e.op === '/' ? `${e.a}/${e.b}` : `${e.a} ${e.op} ${e.b}`)
/** The whole-number value of + − × ÷ sums (÷ pools only hold exact divisions). */
export function calc(e: Expr): number {
  switch (e.op) {
    case '+': return e.a + e.b
    case '−': return e.a - e.b
    case '×': return e.a * e.b
    default: return e.a / e.b
  }
}
const nums = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const grid = (op: Op, as: number[], bs: number[]) => as.flatMap(a => bs.map(b => ({ a, op, b })))
const divs = (bs: number[], qs: number[]) => bs.flatMap(b => qs.map(q => ({ a: b * q, op: '÷' as const, b })))
const fracs = (amax: number, bmax: number) => nums(1, amax).flatMap(a => nums(a + 1, bmax).map(b => ({ a, op: '/' as const, b })))
const worked = (e: Expr) => `${show(e)} = ${calc(e)}`

const leastFactor = (n: number) => { let d = 2; while (n % d) d++; return d }
const divRem = (n: number, k: number) => `${n} = ${k} × ${Math.floor(n / k)} + ${n % k}`
const between = (n: number) => { const a = isqrt(n); return `${a}² = ${a * a}, ${a + 1}² = ${(a + 1) ** 2}` }
const betweenCubes = (n: number) => { const a = icbrt(n); return `${a}³ = ${a ** 3}, ${a + 1}³ = ${(a + 1) ** 3}` }
/** "12: only 1, 2, 3, 4, 6 and 12". */
const only = (n: number) => { const f = factorsOf(n); return `${n}: only ${f.slice(0, -1).join(', ')} and ${f[f.length - 1]}` }
const product = (n: number) => `${n} = ${factorsOf(n).length === 2 ? `1 × ${n} only` : `${leastFactor(n)} × ${n / leastFactor(n)}`}`
const cmp = (n: number, k: number) => `${n} ${n < k ? '<' : n > k ? '>' : '='} ${k}`

function num(r: Omit<NumRule, 'kind'>): NumRule { return { kind: 'num', ...r } }
function expr(r: Omit<ExprRule, 'kind'>): ExprRule { return { kind: 'expr', ...r } }

function multiples(k: number, tier: number, max: number, traps: number[], label = `Multiples of ${k}`): NumRule {
  return num({ id: `x${k}`, family: 'mult', label, tier, max, traps, test: n => n % k === 0, why: n => divRem(n, k), fit: n => `${n} = ${k} × ${n / k}` })
}

/** Factors of N. With max above N, multiples of N sneak in as traps (24 in "Factors of 12"). */
function factors(N: number, tier: number, traps: number[], max = N): NumRule {
  return num({ id: `f${N}`, family: 'fact', label: `Factors of ${N}`, tier, max, traps, test: n => N % n === 0,
    why: n => (n > N ? `${n} is bigger than ${N}` : divRem(N, n)), fit: n => `${N} = ${n} × ${N / n}` })
}

function primes(id: string, tier: number, max: number, traps: number[]): NumRule {
  return num({ id, family: 'prime', label: 'Primes', tier, max, traps, test: isPrime, why: product, fit: product })
}

function remainder(k: number, r: number, tier: number, max: number, traps: number[], aha?: string): NumRule {
  return num({ id: `r${k}`, family: 'rem', label: `Remainder ${r} when ÷ ${k}`, tier, max, traps, aha, test: n => n % k === r, why: n => divRem(n, k), fit: n => divRem(n, k) })
}

function target(T: number, tier: number, pool: Expr[]): ExprRule {
  return expr({ id: `e${T}`, family: 'eq', label: `Equals ${T}`, tier, pool, test: e => calc(e) === T, near: e => calc(e) !== T && Math.abs(calc(e) - T) <= 3, why: worked, fit: worked })
}

/** Every rule, by family and tier. */
export const RULES: readonly Rule[] = [
  // ---- Multiples ----
  multiples(2, 1, 40, [9, 11, 15, 21, 25, 27, 33, 39], 'Even numbers'),
  multiples(5, 1, 60, [14, 24, 26, 36, 49, 51, 54, 56]),
  multiples(10, 1, 100, [19, 21, 35, 45, 55, 65, 89, 95]),
  multiples(3, 2, 45, [13, 20, 22, 25, 28, 31, 32, 35]),
  multiples(4, 2, 48, [6, 10, 14, 18, 22, 26, 30, 34, 42]),
  multiples(6, 3, 72, [9, 15, 16, 21, 26, 27, 33, 34]),
  multiples(7, 3, 84, [17, 22, 27, 37, 47, 48, 50, 57, 64, 67]),
  multiples(8, 3, 96, [12, 18, 20, 28, 36, 44, 52, 60]),
  multiples(9, 3, 99, [19, 21, 29, 33, 39, 49, 57, 87]),
  multiples(11, 4, 99, [12, 21, 32, 43, 54, 65, 76, 87, 98]),
  multiples(12, 4, 96, [16, 18, 28, 30, 40, 42, 54, 64]),
  multiples(13, 4, 130, [14, 25, 27, 38, 40, 51, 53, 63, 77, 93, 103, 113]),
  multiples(15, 4, 150, [25, 35, 40, 50, 55, 65, 70, 85, 95, 100, 115, 125]),

  // ---- Factors ----
  factors(12, 1, [5, 7, 8, 9, 10, 18, 24, 36], 36),
  factors(20, 1, [3, 6, 8, 12, 15, 16, 30, 40], 40),
  factors(24, 2, [5, 7, 9, 10, 16, 18, 20]),
  factors(30, 2, [4, 7, 8, 9, 12, 18, 20, 25]),
  factors(36, 3, [5, 7, 8, 10, 16, 24, 27]),
  factors(48, 3, [5, 7, 9, 10, 14, 18, 36]),
  factors(60, 3, [7, 8, 9, 14, 16, 18, 24, 40, 45]),
  factors(72, 4, [5, 7, 10, 14, 16, 27, 32, 48, 54]),
  factors(96, 4, [5, 7, 9, 10, 18, 20, 36, 40, 64, 72]),

  // ---- Primes ----
  primes('pr30', 2, 30, [4, 6, 9, 15, 21, 25, 27]),
  primes('pr', 3, 60, [9, 15, 21, 25, 27, 33, 35, 39, 49, 51, 57]),
  primes('pr100', 4, 100, [39, 51, 57, 63, 69, 77, 81, 87, 91, 93]),
  primes('pr150', 4, 150, [51, 57, 87, 91, 111, 117, 119, 121, 133, 143]),

  // ---- Special numbers ----
  num({ id: 'sq50', family: 'special', label: 'Squares', tier: 1, max: 50, traps: [8, 10, 15, 24, 26, 35, 48, 50], test: isSquare, why: between, fit: n => `${n} = ${isqrt(n)} × ${isqrt(n)}` }),
  num({ id: 'sq', family: 'special', label: 'Squares', tier: 2, max: 100, traps: [15, 24, 26, 35, 48, 50, 63, 65, 80, 99], test: isSquare, why: between, fit: n => `${n} = ${isqrt(n)} × ${isqrt(n)}` }),
  num({ id: 'p2', family: 'special', label: 'Powers of 2', tier: 3, max: 130, traps: [6, 10, 12, 24, 30, 48, 62, 66, 96, 100], test: n => (n & (n - 1)) === 0,
    why: n => { let o = n; while (o % 2 === 0) o /= 2; return `${n} has odd factor ${o}` }, fit: n => `${n} = ${Array(Math.log2(n)).fill(2).join(' × ')}`,
    aha: 'Powers of 2 double each time: 2, 4, 8, 16, 32, 64, 128. Any odd factor spoils it.' }),
  num({ id: 'cube', family: 'special', label: 'Cubes', tier: 3, max: 130, traps: [9, 16, 25, 26, 28, 36, 63, 65, 81, 100, 124, 126], test: n => icbrt(n) ** 3 === n,
    why: betweenCubes, fit: n => `${n} = ${icbrt(n)} × ${icbrt(n)} × ${icbrt(n)}` }),
  num({ id: 'tri', family: 'special', label: 'Triangle numbers', tier: 4, max: 100, traps: [4, 8, 9, 16, 20, 25, 30, 40, 50, 60, 64], test: n => tri(isqrt(2 * n)) === n,
    why: n => { let k = 1; while (tri(k + 1) < n) k++; return `1 + … + ${k} = ${tri(k)}, 1 + … + ${k + 1} = ${tri(k + 1)}` },
    fit: n => `${n} = 1 + 2 + … + ${isqrt(2 * n)}`,
    aha: 'Triangle numbers stack up like bowling pins: 1, 1 + 2, 1 + 2 + 3… Each one adds the next number.' }),
  num({ id: 'oddsq', family: 'special', label: 'Odd squares', tier: 4, max: 100, traps: [4, 15, 16, 27, 35, 36, 45, 64, 100],
    test: n => n % 2 === 1 && isSquare(n), why: n => (isSquare(n) ? `${n} = ${isqrt(n)} × ${isqrt(n)}, even` : between(n)), fit: n => `${n} = ${isqrt(n)} × ${isqrt(n)}`,
    aha: 'Odd squares come from odd numbers: 3², 5², 7², 9².' }),

  // ---- Digits ----
  num({ id: 'end5', family: 'digit', label: 'Ends in 5', tier: 1, max: 99, traps: [50, 51, 52, 53, 54, 56, 57, 58, 59, 46, 64], test: n => n % 10 === 5, why: n => `${n} ends in ${n % 10}`, fit: n => `${n} ends in 5` }),
  num({ id: 'has7', family: 'digit', label: 'Has a 7 in it', tier: 1, max: 99, traps: [14, 21, 28, 35, 42, 49, 56, 63, 68, 86],
    test: n => String(n).includes('7'), why: n => `no 7 in ${n}`, fit: n => `7 in ${n}` }),
  num({ id: 'ds10', family: 'digit', label: 'Digits add to 10', tier: 2, max: 99, traps: [18, 29, 36, 47, 56, 65, 74, 83, 92, 11, 20],
    test: n => digitSum(n) === 10, why: n => `digits of ${n} add to ${digitSum(n)}`, fit: n => `digits of ${n} add to ${digitSum(n)}` }),
  num({ id: 'ds9', family: 'digit', label: 'Digits add to 9', tier: 3, max: 99, traps: [19, 29, 39, 49, 79, 91, 92, 97, 99],
    test: n => digitSum(n) === 9, why: n => `digits of ${n} add to ${digitSum(n)}`, fit: n => `digits of ${n} add to ${digitSum(n)}`,
    aha: 'Digits that add to 9 always make a multiple of 9. But 99 is a multiple of 9 whose digits add to 18!' }),
  num({ id: 'pal', family: 'digit', label: 'Same both ways', tier: 3, min: 10, max: 200, traps: [12, 21, 34, 43, 100, 102, 110, 112, 120, 190, 199],
    test: n => reverse(n) === n, why: n => `${n} backwards is ${String(n).split('').reverse().join('')}`, fit: n => `${n} backwards is ${n}` }),
  num({ id: 'up', family: 'digit', label: 'Digits go up', tier: 4, min: 10, max: 99, traps: [11, 21, 22, 31, 33, 43, 54, 65, 76, 87, 98],
    test: n => Math.floor(n / 10) < n % 10,
    why: n => (Math.floor(n / 10) === n % 10 ? `digits of ${n} are the same` : `digits of ${n} go down`), fit: n => `digits of ${n} go up` }),

  // ---- Size ----
  num({ id: 'gt50', family: 'size', label: 'Bigger than 50', tier: 1, max: 100, traps: [44, 45, 46, 47, 48, 49, 50, 15, 25], test: n => n > 50, why: n => cmp(n, 50), fit: n => cmp(n, 50) }),
  num({ id: 'lt37', family: 'size', label: 'Smaller than 37', tier: 2, max: 80, traps: [37, 38, 39, 40, 41, 73, 63, 47], test: n => n < 37, why: n => cmp(n, 37), fit: n => cmp(n, 37) }),
  num({ id: 'near50', family: 'size', label: 'Closer to 50 than to 100', tier: 3, max: 120, traps: [75, 76, 77, 78, 79, 80, 85, 90, 110],
    test: n => Math.abs(n - 50) < Math.abs(n - 100), why: n => `${n} is ${Math.abs(n - 50)} from 50, ${Math.abs(n - 100)} from 100`, fit: n => `${n} is ${Math.abs(n - 50)} from 50, ${Math.abs(n - 100)} from 100`,
    aha: '75 is exactly halfway between 50 and 100, so everything below 75 is closer to 50.' }),

  // ---- Remainders ----
  num({ id: 'oddn', family: 'rem', label: 'Odd numbers', tier: 1, max: 40, traps: [10, 12, 14, 16, 20, 22, 30, 32, 38], test: n => n % 2 === 1, why: n => divRem(n, 2), fit: n => divRem(n, 2) }),
  remainder(3, 1, 2, 45, [3, 6, 9, 12, 14, 15, 20, 21, 27]),
  remainder(5, 2, 3, 60, [3, 8, 13, 18, 20, 23, 25, 28], 'Remainder 2 when ÷ 5 means the last digit is 2 or 7.'),
  remainder(4, 3, 4, 60, [5, 6, 9, 10, 13, 14, 17, 21], 'Even numbers never leave 3. The ones that do go up in 4s: 3, 7, 11, 15…'),

  // ---- Combined rules ----
  num({ id: 'even3', family: 'combo', label: 'Even and a multiple of 3', tier: 3, max: 72, traps: [8, 9, 14, 15, 16, 20, 21, 26, 27, 33],
    test: n => n % 2 === 0 && n % 3 === 0, why: n => (n % 2 ? `${n} is odd` : divRem(n, 3)), fit: n => `${n} = 6 × ${n / 6}`,
    aha: 'Even and a multiple of 3 is just a multiple of 6.' }),
  num({ id: 'x3n9', family: 'combo', label: 'Multiples of 3, but not of 9', tier: 3, max: 60, traps: [9, 10, 18, 20, 27, 36, 45, 54],
    test: n => n % 3 === 0 && n % 9 !== 0, why: n => (n % 3 ? divRem(n, 3) : `${n} = 9 × ${n / 9}`), fit: n => `${n} = 3 × ${n / 3}` }),
  num({ id: 'odd5', family: 'combo', label: 'Odd and a multiple of 5', tier: 3, max: 100, traps: [10, 20, 30, 40, 50, 60, 51, 53, 57],
    test: n => n % 2 === 1 && n % 5 === 0, why: n => (n % 2 ? divRem(n, 5) : `${n} = 2 × ${n / 2}`), fit: n => `${n} = 5 × ${n / 5}`,
    aha: 'Odd multiples of 5 all end in 5. Ending in 0 means even.' }),
  num({ id: 'x4x6', family: 'combo', label: 'Multiples of 4 and of 6', tier: 4, max: 96, traps: [8, 16, 18, 20, 28, 30, 32, 42, 54],
    test: n => n % 4 === 0 && n % 6 === 0, why: n => (n % 4 ? divRem(n, 4) : divRem(n, 6)), fit: n => `${n} = 12 × ${n / 12}`,
    aha: 'A multiple of 4 and of 6 is a multiple of 12, not only of 24.' }),
  num({ id: 'evn4', family: 'combo', label: 'Even, but not a multiple of 4', tier: 4, max: 60, traps: [4, 8, 12, 16, 20, 24, 28, 3, 5, 7],
    test: n => n % 2 === 0 && n % 4 !== 0, why: n => (n % 2 ? `${n} is odd` : `${n} = 4 × ${n / 4}`), fit: n => divRem(n, 4),
    aha: 'Even but not a multiple of 4 is every other even number: 2, 6, 10, 14… they leave 2 when ÷ 4.' }),

  // ---- Factor counts ----
  num({ id: 'fc2', family: 'count', label: 'Exactly 2 factors', tier: 3, max: 50, traps: [9, 15, 21, 25, 27, 33, 35, 39, 49],
    test: n => factorCount(n) === 2, why: n => `${n} has ${factorCount(n)} factors`, fit: only,
    aha: 'Exactly 2 factors means only 1 and itself: those are the primes!' }),
  num({ id: 'f3', family: 'count', label: 'Exactly 3 factors', tier: 4, max: 100, traps: [6, 8, 10, 15, 16, 27, 36, 64, 81],
    test: n => factorCount(n) === 3, why: n => `${n} has ${factorCount(n)} factors`, fit: only,
    aha: 'Exactly 3 factors means 1, p and p²: only the squares of primes.' }),
  num({ id: 'fodd', family: 'count', label: 'An odd number of factors', tier: 4, max: 100, traps: [8, 12, 18, 24, 27, 32, 48, 50, 99],
    test: n => factorCount(n) % 2 === 1, why: n => `${n} has ${factorCount(n)} factors`, fit: n => `${n} has ${factorCount(n)} factors`,
    aha: 'Factors come in pairs (2 × 18, 3 × 12). Only a square has one that pairs with itself, so these are the squares.' }),
  num({ id: 'fc4', family: 'count', label: 'Exactly 4 factors', tier: 4, max: 50, traps: [4, 9, 12, 16, 18, 20, 24, 25, 36, 49],
    test: n => factorCount(n) === 4, why: n => `${n} has ${factorCount(n)} factors`, fit: only }),

  // ---- Shared factors ----
  num({ id: 'sh10', family: 'share', label: 'Shares a factor with 10', tier: 3, max: 60, traps: [3, 7, 9, 11, 13, 21, 27, 33, 49],
    test: n => gcd(n, 10) > 1, why: n => `${n} and 10 share only 1`, fit: n => `${n} and 10 share ${gcd(n, 10)}`,
    aha: '10 = 2 × 5, so sharing a factor with 10 means even or a multiple of 5.' }),
  num({ id: 'cop12', family: 'share', label: 'No common factor with 12', tier: 4, max: 60, traps: [9, 15, 21, 27, 33, 39, 4, 8, 10, 14],
    test: n => gcd(n, 12) === 1, why: n => `${n} and 12 share ${gcd(n, 12)}`, fit: n => `${n} and 12 share only 1`,
    aha: '12 = 2 × 2 × 3, so no common factor means not even and not a multiple of 3.' }),

  // ---- Sum targets ----
  target(10, 1, [...grid('+', nums(1, 9), nums(1, 9)), ...grid('−', nums(11, 19), nums(1, 9))]),
  target(20, 2, [...grid('+', nums(5, 15), nums(5, 15)), ...grid('−', nums(21, 35), nums(2, 15)), ...grid('×', nums(2, 10), nums(2, 5))]),
  target(24, 3, [...grid('×', nums(2, 12), nums(2, 12)), ...grid('+', nums(6, 18), nums(6, 18)), ...grid('−', nums(25, 40), nums(2, 16)), ...divs(nums(2, 4), nums(6, 30))]),
  target(36, 4, [...grid('×', nums(2, 12), nums(2, 12)), ...grid('+', nums(12, 30), nums(12, 26)), ...grid('−', nums(40, 60), nums(4, 24)), ...divs(nums(2, 3), nums(20, 40))]),

  // ---- Sum shortcuts: rules a pattern answers faster than working out ----
  expr({ id: 'end0', family: 'short', label: 'Answer ends in 0', tier: 1, pool: grid('+', nums(2, 29), nums(2, 29)),
    test: e => calc(e) % 10 === 0, near: e => calc(e) % 10 === 1 || calc(e) % 10 === 9, why: worked, fit: worked,
    aha: 'Only the last digits matter: 7 + 3 makes 10, so 27 + 43 ends in 0 too.' }),
  expr({ id: 'gt50s', family: 'short', label: 'Answer bigger than 50', tier: 2, pool: grid('+', nums(15, 40), nums(10, 30)),
    test: e => calc(e) > 50, near: e => calc(e) >= 46 && calc(e) <= 50, why: worked, fit: worked }),
  expr({ id: 'odd', family: 'short', label: 'Odd answer', tier: 3,
    pool: [...grid('×', nums(3, 15), nums(3, 15)), ...grid('+', nums(3, 29), nums(3, 29))],
    test: e => calc(e) % 2 === 1, near: e => (e.op === '+' ? e.a % 2 === 1 && e.b % 2 === 1 : e.a % 2 !== e.b % 2), why: worked, fit: worked,
    aha: 'Odd × odd is odd, but one even number makes a product even, and odd + odd is even. No need to work it out!' }),
  expr({ id: 'gt100', family: 'short', label: 'Bigger than 100', tier: 4,
    pool: grid('×', nums(6, 15), nums(6, 15)).filter(e => calc(e) >= 80 && calc(e) <= 130),
    test: e => calc(e) > 100, near: e => calc(e) >= 90 && calc(e) <= 100, why: worked, fit: worked }),
  expr({ id: 'm9', family: 'short', label: 'Answer is a multiple of 9', tier: 4, pool: grid('+', nums(10, 50), nums(10, 30)),
    test: e => calc(e) % 9 === 0, near: e => calc(e) % 9 === 1 || calc(e) % 9 === 8, why: worked, fit: worked,
    aha: 'A multiple of 9 has digits that add to a multiple of 9: 27 + 45 = 72, and 7 + 2 = 9.' }),

  // ---- Fractions ----
  expr({ id: 'half', family: 'frac', label: 'Equal to ½', tier: 2, pool: fracs(12, 24),
    test: e => 2 * e.a === e.b, near: e => 2 * e.a !== e.b && Math.abs(2 * e.a - e.b) <= 2,
    why: e => (e.b % 2 ? `½ of ${e.b} isn't whole` : `½ = ${e.b / 2}/${e.b}`), fit: e => `${e.a} + ${e.a} = ${e.b}` }),
  expr({ id: 'lthalf', family: 'frac', label: 'Less than ½', tier: 3, pool: fracs(12, 24),
    test: e => 2 * e.a < e.b, near: e => 2 * e.a >= e.b && 2 * e.a - e.b <= 1,
    why: e => `${e.a} + ${e.a} = ${2 * e.a} ≥ ${e.b}`, fit: e => `${e.a} + ${e.a} = ${2 * e.a} < ${e.b}`,
    aha: 'Double the top: if it is still smaller than the bottom, the fraction is less than ½.' }),
  expr({ id: 'two3', family: 'frac', label: 'Equal to ⅔', tier: 4, pool: fracs(16, 24),
    test: e => 3 * e.a === 2 * e.b, near: e => 3 * e.a !== 2 * e.b && Math.abs(3 * e.a - 2 * e.b) <= 2,
    why: e => (e.b % 3 ? `⅔ of ${e.b} isn't whole` : `⅔ = ${(2 * e.b) / 3}/${e.b}`), fit: e => `${e.a}/${e.b} = 2/3` }),
]

/** A family of rules, and the level it joins the game at. Its tiers are the tiers of its rules. */
export interface Family { id: string; name: string; from: number }
export const FAMILIES: readonly Family[] = [
  { id: 'mult', name: 'Multiples', from: 1 },
  { id: 'digit', name: 'Digits', from: 1 },
  { id: 'size', name: 'Size', from: 1 },
  { id: 'rem', name: 'Remainders', from: 1 },
  { id: 'eq', name: 'Sums', from: 1 },
  { id: 'fact', name: 'Factors', from: 2 },
  { id: 'special', name: 'Special numbers', from: 2 },
  { id: 'short', name: 'Shortcuts', from: 2 },
  { id: 'frac', name: 'Fractions', from: 2 },
  { id: 'prime', name: 'Primes', from: 3 },
  { id: 'combo', name: 'Two rules', from: 3 },
  { id: 'count', name: 'Factor count', from: 4 },
  { id: 'share', name: 'Shared factors', from: 4 },
]
export const familyOf = (r: Rule) => FAMILIES.find(f => f.id === r.family)!
const tiersOf = (family: string) => [...new Set(RULES.filter(r => r.family === family).map(r => r.tier))].sort((a, b) => a - b)

/** Three waves to a level, starting at level 1 (waves count from 0). */
export const levelFor = (wave: number) => 1 + Math.floor(wave / 3)
/** The hardest tier a level allows: 1 at level 1, 2 at level 2, 3 at levels 3–4, then 4. */
export const tierCap = (level: number) => (level <= 2 ? level : level <= 4 ? 3 : 4)
/** The families in play at a level. */
export const familiesFor = (level: number) => FAMILIES.filter(f => f.from <= level)
/** Bubbles in a batch: 6 at level 1, one more per level, up to 10. */
export const batchSize = (level: number) => Math.min(10, 5 + level)
/**
 * How long a bubble takes to float off the top: 8 seconds at level 1, 0.6s
 * quicker per level, never under 4.5s. Sums get a quarter longer, since reading
 * "40 − 16" takes longer than reading "24": the challenge stays in the thinking.
 */
export const driftMs = (level: number, sums = false) => Math.max(4500, 8000 - 600 * (level - 1)) * (sums ? 1.25 : 1)

/**
 * The run's rule plan: each family's own tier (its staircase), the shuffled
 * deck of families still to deal, and which families the player has seen.
 */
export interface Plan { tier: Record<string, number>; deck: string[]; seen: string[]; prevFamily?: string; prevRule?: string }
export const newPlan = (): Plan => ({ tier: {}, deck: [], seen: [], prevFamily: undefined, prevRule: undefined })

/** A family's tier right now: its own staircase, held under the level's cap, and never below its easiest tier. */
export function tierFor(plan: Plan, family: string, level: number): number {
  const tiers = tiersOf(family)
  const want = Math.min(plan.tier[family] ?? tiers[0], tierCap(level))
  // The hardest tier the family has at or below `want` (or its easiest one).
  return [...tiers].reverse().find(t => t <= want) ?? tiers[0]
}

/**
 * The next wave's rule. A family the player hasn't met yet comes first (and
 * `fresh` says so, to show an example); otherwise the next family off a
 * shuffled deck of the level's families, never the same family twice in a
 * row. The rule is one of that family's rules at its current tier, never the
 * same rule as last time.
 */
export function nextRule(plan: Plan, level: number, rng: Rng = Math.random): { rule: Rule; plan: Plan; fresh: boolean } {
  const open = familiesFor(level).map(f => f.id)
  const unseen = open.filter(f => !plan.seen.includes(f))
  let family: string
  let deck = plan.deck.filter(f => open.includes(f))
  if (unseen.length) family = unseen[int(rng, 0, unseen.length - 1)]
  else {
    if (!deck.length) {
      deck = shuffle(rng, open)
      if (deck.length > 1 && deck[0] === plan.prevFamily) deck.push(deck.shift()!)
    }
    family = deck[0]
    deck = deck.slice(1)
  }
  const t = tierFor(plan, family, level)
  const pool = RULES.filter(r => r.family === family && r.tier === t)
  const fresh = pool.filter(r => r.id !== plan.prevRule)
  const choices = fresh.length ? fresh : pool
  const rule = choices[int(rng, 0, choices.length - 1)]
  return {
    rule,
    fresh: unseen.length > 0,
    plan: { tier: { ...plan.tier, [family]: t }, deck, seen: plan.seen.includes(family) ? plan.seen : [...plan.seen, family], prevFamily: family, prevRule: rule.id },
  }
}

/** After a wave: a clean one moves its family up a tier, two or more slips (wrong pops or escapes) move it down. */
export function afterWave(plan: Plan, family: string, slips: number): Plan {
  const tiers = tiersOf(family)
  const cur = plan.tier[family] ?? tiers[0]
  const next = slips === 0 ? Math.min(tiers[tiers.length - 1], cur + 1) : slips >= 2 ? Math.max(tiers[0], cur - 1) : cur
  return { ...plan, tier: { ...plan.tier, [family]: next } }
}

/**
 * A bubble: what it shows, whether it fits, the line explaining why it does
 * or doesn't ("91 = 7 × 13", "7 × 8 = 56"), and how much reading it takes.
 * Number bubbles also keep their number, so it can be typed.
 */
export interface Bubble { text: string; hit: boolean; golden: boolean; note: string; cost: number; n?: number }

/** One shown example of a rule, a hit and a near miss, for a family the player is meeting for the first time. */
export function example(rule: Rule, rng: Rng = Math.random): { hit: string; miss: string } {
  if (rule.kind === 'num') {
    const hits = nums(lo(rule), rule.max).filter(rule.test)
    return { hit: String(hits[int(rng, 0, Math.min(hits.length, 4) - 1)]), miss: String(rule.traps[int(rng, 0, rule.traps.length - 1)]) }
  }
  const hits = rule.pool.filter(rule.test), near = rule.pool.filter(rule.near)
  return { hit: show(hits[int(rng, 0, hits.length - 1)]), miss: show(near[int(rng, 0, near.length - 1)]) }
}

/**
 * How much reading a bubble takes: 1 for a number, 2 for an easy sum
 * (both parts up to 20 for + and −, up to 10 for ×, or a fraction), 3 for a
 * harder one (13 × 7, 40 − 16, 96 ÷ 4).
 */
export function readCost(e?: Expr): number {
  if (!e) return 1
  if (e.op === '/') return 2
  if (e.op === '÷') return 3
  const easy = e.op === '×' ? e.a <= 10 && e.b <= 10 : e.a <= 20 && e.b <= 20
  return easy ? 2 : 3
}

/** The reading budget on screen at once: 4 at level 1, one more per level, up to 8. */
export const budget = (level: number) => Math.min(8, 3 + level)
/** A bubble counts against the budget for its first 40% of the way up: by then it has been read. */
export const holdMs = (drift: number) => Math.round(drift * 0.4)
/** Bubbles never float up closer together than this. */
export const RELEASE_GAP = 350

/**
 * Whether the next bubble may float up now. `live` holds the bubbles still
 * being read (how much reading each takes, and how long ago it came up); a
 * popped bubble no longer counts. There is always room for one bubble.
 */
export function canRelease(live: readonly { cost: number; age: number }[], next: number, room: number, hold: number): boolean {
  const used = live.filter(b => b.age < hold).reduce((a, b) => a + b.cost, 0)
  return used === 0 || used + next <= room
}

/** About 40% hits (at least 2), about 30% near-miss traps, the rest plain misses, with no repeats. */
function mix<T>(all: T[], test: (x: T) => boolean, traps: (hits: T[]) => T[], key: (x: T) => string, size: number, rng: Rng): T[] {
  const allHits = all.filter(test)
  const hits = shuffle(rng, allHits).slice(0, Math.min(allHits.length, Math.max(2, Math.round(size * 0.4))))
  const near = shuffle(rng, traps(hits)).slice(0, Math.round(size * 0.3))
  const used = new Set([...hits, ...near].map(key))
  const rest = shuffle(rng, all.filter(x => !test(x) && !used.has(key(x)))).slice(0, size - hits.length - near.length)
  return [...hits, ...near, ...rest]
}

/**
 * One batch for a rule, in random order. Number traps are the rule's own
 * list plus the neighbours of its hits (48 next to 49); sum traps are the
 * rule's near misses (5 × 5 in an "Equals 24" wave). From level 2, about one
 * batch in three has a golden bubble, as likely to be a trap as a hit, so it
 * is a temptation to check rather than a free answer.
 */
export function makeWave(rule: Rule, level: number, rng: Rng = Math.random): Bubble[] {
  const size = batchSize(level)
  let items: Bubble[]
  if (rule.kind === 'num') {
    const min = lo(rule)
    const pool = nums(min, rule.max)
    const near = (hits: number[]) => [...new Set([...rule.traps, ...hits.flatMap(h => [h - 1, h + 1])])].filter(n => n >= min && n <= rule.max && !rule.test(n))
    items = mix(pool, rule.test, near, String, size, rng).map(n => ({ text: String(n), n, hit: rule.test(n), golden: false, cost: 1, note: rule.test(n) ? rule.fit(n) : rule.why(n) }))
  } else {
    items = mix([...rule.pool], rule.test, () => rule.pool.filter(rule.near), show, size, rng)
      .map(e => ({ text: show(e), hit: rule.test(e), golden: false, cost: readCost(e), note: rule.test(e) ? rule.fit(e) : rule.why(e) }))
  }
  const bubbles = shuffle(rng, items)
  if (level >= 2 && rng() < 1 / 3) {
    const wantHit = rng() < 0.5
    const side = bubbles.filter(b => b.hit === wantHit)
    side[int(rng, 0, side.length - 1)].golden = true
  }
  return bubbles
}

/** Points for a right pop: 10 × the combo multiplier, doubled for a golden bubble. */
export const popPoints = (run: number, golden: boolean) => 10 * comboMult(run) * (golden ? 2 : 1)

/**
 * The bonus for a clean wave (every right bubble popped, no wrong pop): 20,
 * plus up to 30 more the quicker the right ones went on average (from the
 * moment each floated up), so speed only pays once you're accurate.
 */
export function waveBonus(clean: boolean, elapsedMs: number, drift: number): number {
  if (!clean) return 0
  return 20 + Math.floor((30 * Math.max(0, drift - Math.max(0, elapsedMs))) / drift)
}

/**
 * Typing a bubble's number pops it. Keys build up a number; it pops as soon as
 * it matches a live bubble and no longer live number starts the same way
 * (with 3 and 36 both up, "3" waits for a second digit, and Enter pops the 3).
 * A key that can't lead anywhere starts a fresh number.
 */
export function typeKey(buf: string, key: string, live: readonly number[]): { buf: string; pop?: number } {
  const ns = live.map(String)
  if (key === 'Enter') return ns.includes(buf) ? { buf: '', pop: Number(buf) } : { buf: '' }
  if (!/^\d$/.test(key)) return { buf }
  let b = buf + key
  if (!ns.some(s => s.startsWith(b))) b = key
  if (!ns.some(s => s.startsWith(b))) return { buf: '' }
  const longer = ns.some(s => s.length > b.length && s.startsWith(b))
  return ns.includes(b) && !longer ? { buf: '', pop: Number(b) } : { buf: b }
}
