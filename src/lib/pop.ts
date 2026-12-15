import { comboMult } from './game'
import { int, shuffle, type Rng } from './rng'

/**
 * Pop (Training): bubbles carrying numbers float up, and each wave has a rule
 * ("Multiples of 7", "Primes", "Factors of 36"). Pop every bubble that fits;
 * a wrong pop costs a heart, a right one that gets away breaks the combo.
 *
 * Rules come from a few families with a parameter (multiples of k, factors of
 * N, primes, squares, digit sums, factor counts) plus combined rules that hide
 * a simpler one ("even and a multiple of 3" is just "multiple of 6"). From
 * level 3 some rules put small sums on the bubbles instead ("Equals 24",
 * "Odd answer", "Bigger than 100", "Equal to ½"). Every wave mixes real hits with
 * near-miss traps (49 next to 48, 91 in a primes wave), so tapping everything
 * loses hearts and careful checking wins.
 */

interface RuleBase {
  id: string
  label: string
  /** The first level the rule can appear at. */
  level: number
  /** The simpler rule (or the reason) hiding inside, revealed after its wave. */
  aha?: string
}

/** A rule about whole numbers: each bubble carries one number. */
export interface NumRule extends RuleBase {
  kind: 'num'
  /** Bubbles carry whole numbers from 2 up to this. */
  max: number
  test: (n: number) => boolean
  /** Why a number does NOT fit, shown on a wrong pop: "91 = 7 × 13". */
  why: (n: number) => string
  /** Why a number fits, shown when a right one gets away: "49 = 7 × 7". */
  fit: (n: number) => string
  /** Numbers that look like they fit but don't. Each one fails `test` and lies in 2..max. */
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

/** Adds up the digits of a whole number. */
export const digitSum = (n: number) => { let s = 0; for (let m = n; m > 0; m = Math.floor(m / 10)) s += m % 10; return s }
/** Counts the factors of n (1 and n included) by trying every number up to n. */
export const factorCount = (n: number) => { let c = 0; for (let d = 1; d <= n; d++) if (n % d === 0) c++; return c }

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
const nums = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
const grid = (op: Op, as: number[], bs: number[]) => as.flatMap(a => bs.map(b => ({ a, op, b })))
const worked = (e: Expr) => `${show(e)} = ${calc(e)}`

const leastFactor = (n: number) => { let d = 2; while (n % d) d++; return d }
const divRem = (n: number, k: number) => `${n} = ${k} × ${Math.floor(n / k)} + ${n % k}`
const between = (n: number) => { const a = isqrt(n); return `${a}² = ${a * a}, ${a + 1}² = ${(a + 1) ** 2}` }

function multiples(k: number, level: number, max: number, traps: number[], label = `Multiples of ${k}`): NumRule {
  return { kind: 'num', id: `x${k}`, label, level, max, traps, test: n => n % k === 0, why: n => divRem(n, k), fit: n => `${n} = ${k} × ${n / k}` }
}

function factors(N: number, level: number, traps: number[]): NumRule {
  return { kind: 'num', id: `f${N}`, label: `Factors of ${N}`, level, max: N, traps, test: n => N % n === 0, why: n => divRem(N, n), fit: n => `${N} = ${n} × ${N / n}` }
}

function primes(id: string, level: number, max: number, traps: number[]): NumRule {
  return { kind: 'num', id, label: 'Primes', level, max, traps, test: isPrime, why: n => `${n} = ${leastFactor(n)} × ${n / leastFactor(n)}`, fit: n => `${n} = 1 × ${n} only` }
}

/** Every rule, easiest first. */
export const RULES: readonly Rule[] = [
  multiples(2, 1, 40, [9, 11, 15, 21, 25, 27, 33, 39], 'Even numbers'),
  multiples(5, 1, 60, [14, 24, 26, 36, 49, 51, 54, 56]),
  multiples(10, 1, 100, [19, 21, 35, 45, 55, 65, 89, 95]),
  multiples(3, 2, 45, [13, 20, 22, 25, 28, 31, 32, 35]),
  multiples(4, 2, 48, [6, 10, 14, 18, 22, 26, 30, 34, 42]),
  multiples(6, 3, 72, [9, 15, 16, 21, 26, 27, 33, 34]),
  multiples(7, 3, 84, [17, 22, 27, 37, 47, 48, 50, 57, 64, 67]),
  multiples(8, 3, 96, [12, 18, 20, 28, 36, 44, 52, 60]),
  multiples(9, 3, 99, [19, 21, 29, 33, 39, 49, 57, 87]),
  { kind: 'num', id: 'sq', label: 'Squares', level: 3, max: 100, traps: [15, 24, 26, 35, 48, 50, 63, 65, 80, 99], test: isSquare, why: between, fit: n => `${n} = ${isqrt(n)} × ${isqrt(n)}` },
  { kind: 'expr', id: 'e24', label: 'Equals 24', level: 3,
    pool: [...grid('×', nums(2, 12), nums(2, 12)), ...grid('+', nums(6, 18), nums(6, 18)), ...grid('−', nums(25, 40), nums(2, 16)),
      ...nums(2, 4).flatMap(b => nums(6, 30).map(q => ({ a: b * q, op: '÷' as const, b })))],
    test: e => calc(e) === 24, near: e => calc(e) !== 24 && Math.abs(calc(e) - 24) <= 3, why: worked, fit: worked },
  multiples(11, 4, 99, [12, 21, 32, 43, 54, 65, 76, 87, 98]),
  multiples(12, 4, 96, [16, 18, 28, 30, 40, 42, 54, 64]),
  factors(24, 4, [5, 7, 9, 10, 16, 18, 20]),
  factors(36, 4, [5, 7, 8, 10, 16, 24, 27]),
  factors(48, 4, [5, 7, 9, 10, 14, 18, 36]),
  primes('pr', 4, 60, [9, 15, 21, 25, 27, 33, 35, 39, 49, 51, 57]),
  { kind: 'num', id: 'ds9', label: 'Digits add to 9', level: 4, max: 99, traps: [19, 29, 39, 49, 79, 91, 92, 97, 99],
    test: n => digitSum(n) === 9, why: n => `digits of ${n} add to ${digitSum(n)}`, fit: n => `digits of ${n} add to ${digitSum(n)}`,
    aha: 'Digits that add to 9 always make a multiple of 9. But 99 is a multiple of 9 whose digits add to 18!' },
  { kind: 'expr', id: 'odd', label: 'Odd answer', level: 4,
    pool: [...grid('×', nums(3, 15), nums(3, 15)), ...grid('+', nums(3, 29), nums(3, 29))],
    test: e => calc(e) % 2 === 1, near: e => (e.op === '+' ? e.a % 2 === 1 && e.b % 2 === 1 : e.a % 2 !== e.b % 2), why: worked, fit: worked,
    aha: 'Odd × odd is odd, but one even number makes a product even, and odd + odd is even. No need to work it out!' },
  factors(60, 5, [7, 8, 9, 14, 16, 18, 24, 40, 45]),
  { kind: 'num', id: 'even3', label: 'Even and a multiple of 3', level: 5, max: 72, traps: [8, 9, 14, 15, 16, 20, 21, 26, 27, 33],
    test: n => n % 2 === 0 && n % 3 === 0, why: n => (n % 2 ? `${n} is odd` : divRem(n, 3)), fit: n => `${n} = 6 × ${n / 6}`,
    aha: 'Even and a multiple of 3 is just a multiple of 6.' },
  { kind: 'num', id: 'x4x6', label: 'Multiples of 4 and of 6', level: 5, max: 96, traps: [8, 16, 18, 20, 28, 30, 32, 42, 54],
    test: n => n % 4 === 0 && n % 6 === 0, why: n => (n % 4 ? divRem(n, 4) : divRem(n, 6)), fit: n => `${n} = 12 × ${n / 12}`,
    aha: 'A multiple of 4 and of 6 is a multiple of 12, not only of 24.' },
  { kind: 'num', id: 'x3n9', label: 'Multiples of 3, but not of 9', level: 5, max: 60, traps: [9, 10, 18, 20, 27, 36, 45, 54],
    test: n => n % 3 === 0 && n % 9 !== 0, why: n => (n % 3 ? divRem(n, 3) : `${n} = 9 × ${n / 9}`), fit: n => `${n} = 3 × ${n / 3}` },
  { kind: 'expr', id: 'gt100', label: 'Bigger than 100', level: 5,
    pool: grid('×', nums(6, 15), nums(6, 15)).filter(e => calc(e) >= 80 && calc(e) <= 130),
    test: e => calc(e) > 100, near: e => calc(e) >= 90 && calc(e) <= 100, why: worked, fit: worked },
  { kind: 'expr', id: 'half', label: 'Equal to ½', level: 5,
    pool: nums(1, 12).flatMap(a => nums(a + 1, 24).map(b => ({ a, op: '/' as const, b }))),
    test: e => 2 * e.a === e.b, near: e => 2 * e.a !== e.b && Math.abs(2 * e.a - e.b) <= 2,
    why: e => (e.b % 2 ? `½ of ${e.b} isn't whole` : `½ = ${e.b / 2}/${e.b}`), fit: e => `${e.a} + ${e.a} = ${e.b}` },
  { kind: 'num', id: 'oddsq', label: 'Odd squares', level: 6, max: 100, traps: [4, 15, 16, 27, 35, 36, 45, 64, 100],
    test: n => n % 2 === 1 && isSquare(n), why: n => (isSquare(n) ? `${n} = ${isqrt(n)} × ${isqrt(n)}, even` : between(n)), fit: n => `${n} = ${isqrt(n)} × ${isqrt(n)}`,
    aha: 'Odd squares come from odd numbers: 3², 5², 7², 9².' },
  primes('pr100', 6, 100, [39, 51, 57, 63, 69, 77, 81, 87, 91, 93]),
  { kind: 'num', id: 'f3', label: 'Exactly 3 factors', level: 6, max: 100, traps: [6, 8, 10, 15, 16, 27, 36, 64, 81],
    test: n => factorCount(n) === 3, why: n => `${n} has ${factorCount(n)} factors`, fit: n => `${n}: only 1, ${isqrt(n)} and ${n}`,
    aha: 'Exactly 3 factors means 1, p and p²: only the squares of primes.' },
  { kind: 'num', id: 'fodd', label: 'An odd number of factors', level: 6, max: 100, traps: [8, 12, 18, 24, 27, 32, 48, 50, 99],
    test: n => factorCount(n) % 2 === 1, why: n => `${n} has ${factorCount(n)} factors`, fit: n => `${n} has ${factorCount(n)} factors`,
    aha: 'Factors come in pairs (2 × 18, 3 × 12). Only a square has one that pairs with itself, so these are the squares.' },
]

/** Three waves to a level, starting at level 1 (waves count from 0). */
export const levelFor = (wave: number) => 1 + Math.floor(wave / 3)
/** Bubbles in a batch: 6 at level 1, one more per level, up to 10. */
export const batchSize = (level: number) => Math.min(10, 5 + level)
/**
 * How long a bubble takes to float off the top: 8 seconds at level 1, 0.6s
 * quicker per level, never under 4.5s. Sums get a quarter longer, since reading
 * "40 − 16" takes longer than reading "24": the challenge stays in the thinking.
 */
export const driftMs = (level: number, sums = false) => Math.max(4500, 8000 - 600 * (level - 1)) * (sums ? 1.25 : 1)

/** The rules a level draws from: its own and the level below, and from level 5 on everything from level 3 up. */
export function rulesFor(level: number): Rule[] {
  const lo = level <= 2 ? 1 : level >= 5 ? 3 : level - 1
  return RULES.filter(r => r.level >= lo && r.level <= level)
}

/** A rule for the next wave, never the same as the last one. */
export function pickRule(level: number, rng: Rng = Math.random, prev?: string): Rule {
  const pool = rulesFor(level)
  const fresh = pool.filter(r => r.id !== prev)
  return fresh[int(rng, 0, fresh.length - 1)]
}

/**
 * A bubble: what it shows, whether it fits, and the line explaining why it
 * does or doesn't ("91 = 7 × 13", "7 × 8 = 56"). Number bubbles also keep their
 * number, so it can be typed.
 */
export interface Bubble { text: string; hit: boolean; golden: boolean; note: string; n?: number }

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
    const pool = nums(MIN, rule.max)
    const near = (hits: number[]) => [...new Set([...rule.traps, ...hits.flatMap(h => [h - 1, h + 1])])].filter(n => n >= MIN && n <= rule.max && !rule.test(n))
    items = mix(pool, rule.test, near, String, size, rng).map(n => ({ text: String(n), n, hit: rule.test(n), golden: false, note: rule.test(n) ? rule.fit(n) : rule.why(n) }))
  } else {
    items = mix([...rule.pool], rule.test, () => rule.pool.filter(rule.near), show, size, rng)
      .map(e => ({ text: show(e), hit: rule.test(e), golden: false, note: rule.test(e) ? rule.fit(e) : rule.why(e) }))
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
 * plus up to 30 more the faster the last right one went, so speed only pays
 * once you're accurate.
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
