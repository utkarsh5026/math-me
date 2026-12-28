import { int, pick, type Rng } from './rng'

/**
 * "Which is bigger?" — a number-sense drill. Exact calculation is too slow on
 * purpose; you have to estimate, round, or reason about structure (e.g. a product
 * of two numbers with a fixed sum is largest when they are equal).
 *
 * A pair is never decided by a glance. When both sides have the same shape, one
 * side is never bigger in every part (23 × 47 against 25 × 47, 5/9 against 5/11,
 * 2^7 against 3^7): see `obvious`. Some pairs mix two shapes on purpose: a
 * power against a product, a fraction against a percentage, a root against a
 * plain number.
 */
export interface Side { text: string; value: number }
export interface Pair { left: Side; right: Side }

/** A side while it is being made: `key` lists its parts so that the value grows with every one of them. */
interface Made extends Side { key?: number[] }

/** True when `a` is at least as big as `b` in every part of its key. */
export function dominates(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((x, i) => x >= b[i])
}

/** True when one side wins in every part, so the answer needs no thought. Sides without a key are never obvious this way. */
export function obvious(a: { key?: number[] }, b: { key?: number[] }): boolean {
  return !!a.key && !!b.key && (dominates(a.key, b.key) || dominates(b.key, a.key))
}

const PERCENTS = [12, 15, 18, 22, 35, 40, 45, 65, 75]
/** Highest exponent for each base, so every power stays within reach of an estimate. */
export const MAX_EXP: Readonly<Record<number, number>> = { 2: 12, 3: 8, 4: 6, 5: 5, 6: 4, 7: 4, 8: 4, 9: 4 }
const POWERS: Made[] = Object.entries(MAX_EXP).flatMap(([b, top]) =>
  Array.from({ length: top - 1 }, (_, i) => { const base = +b, e = i + 2; return { text: `${base}^${e}`, value: base ** e, key: [base, e] } }))
const isSquare = (n: number) => Number.isInteger(Math.sqrt(n))
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
/** Fractions everyone knows as a percentage (halves, thirds, quarters, fifths, tenths) would give a fraction-against-percentage pair away. */
const LANDMARK = new Set([2, 3, 4, 5, 10])
/** A random nudge of at most `c` either way, never zero, for making a near miss. */
const wobble = (rng: Rng, c: number) => (rng() < 0.5 ? -1 : 1) * c * (0.04 + 0.96 * rng())
const ratioOf = (a: Side, b: Side) => Math.max(a.value, b.value) / Math.min(a.value, b.value)

const product = (a: number, b: number): Made => ({ text: `${a} × ${b}`, value: a * b, key: [Math.min(a, b), Math.max(a, b)] })
/** A fraction in lowest terms only: 2/4 against 52% is 1/2 in disguise. */
const fraction = (n: number, d: number): Made | null => gcd(n, d) !== 1 ? null : ({ text: `${n}/${d}`, value: n / d, key: [n, -d] })
const percentOf = (p: number, n: number): Made => ({ text: `${p}% of ${n}`, value: (p * n) / 100, key: [p, n] })
const rootTimes = (a: number, b: number): Made => ({ text: a === 1 ? `√${b}` : `${a}√${b}`, value: a * Math.sqrt(b), key: [a, b] })
const plain = (s: Made): Made => ({ text: s.text, value: s.value })

/** A product of two numbers from 11 to 79 near `target`, or null if none turned up this time. */
function productNear(rng: Rng, target: number, c: number): Made | null {
  const a = int(rng, 11, 79), b = Math.round((target * (1 + wobble(rng, c))) / a)
  return b >= 11 && b <= 79 ? product(a, b) : null
}

/** Makers of one pair each. A maker may return null, and `makePair` then tries again. */
const makers: ((rng: Rng, c: number) => [Made, Made] | null)[] = [
  // Two products.
  (rng, c) => { const l = product(int(rng, 11, 79), int(rng, 11, 79)); const r = productNear(rng, l.value, c); return r && [l, r] },
  // Two fractions.
  (rng, c) => {
    const d = int(rng, 3, 19), l = fraction(int(rng, 1, d - 1), d)
    if (!l) return null
    const e = int(rng, 3, 19), m = Math.round(l.value * (1 + wobble(rng, c)) * e), r = m >= 1 && m < e ? fraction(m, e) : null
    return r && [l, r]
  },
  // Two percentages of numbers.
  (rng, c) => {
    const l = percentOf(pick(rng, PERCENTS), int(rng, 20, 240)), q = pick(rng, PERCENTS)
    const m = Math.round((l.value * (1 + wobble(rng, c)) * 100) / q)
    return m >= 20 && m <= 240 ? [l, percentOf(q, m)] : null
  },
  // Two powers with a different base and a different exponent.
  (rng, c) => {
    const l = pick(rng, POWERS)
    const near = POWERS.filter(p => p.key![0] !== l.key![0] && p.key![1] !== l.key![1] && p.value !== l.value && ratioOf(p, l) - 1 <= c)
    return near.length ? [l, pick(rng, near)] : null
  },
  // A power against a product.
  (rng, c) => {
    const l = pick(rng, POWERS.filter(p => p.value >= 130 && p.value <= 6000))
    const r = productNear(rng, l.value, c)
    return r && [plain(l), plain(r)]
  },
  // A fraction against a percentage, like 5/8 against 62%.
  rng => {
    const d = int(rng, 6, 19), f = LANDMARK.has(d) ? null : fraction(int(rng, 1, d - 1), d)
    if (!f) return null
    // n/d is between 1/19 and 18/19, so p stays between 3% and 97%.
    const p = Math.round(100 * f.value) + pick(rng, [-2, -1, 1, 2])
    return [plain(f), { text: `${p}%`, value: p / 100 }]
  },
  // Roots: a root against a plain number, or two roots with a number in front.
  rng => {
    if (rng() < 0.5) {
      const n = int(rng, 10, 400)
      if (isSquare(n)) return null
      const k = Math.round(Math.sqrt(n) * 2) / 2 + pick(rng, [-0.5, 0, 0.5])
      return [plain(rootTimes(1, n)), { text: String(k), value: k }]
    }
    const a = int(rng, 2, 6), b = int(rng, 2, 15), c = int(rng, 2, 6)
    const d = Math.round(((a * a * b) / (c * c)) * (1 + wobble(rng, 0.2)))
    return d < 2 || d > 15 || isSquare(b) || isSquare(d) ? null : [rootTimes(a, b), rootTimes(c, d)]
  },
]

/** One of the closest pairs of powers, for the very unlikely case that nothing else turned up. */
const FALLBACK: Pair = { left: { text: '2^7', value: 128 }, right: { text: '5^3', value: 125 } }

/**
 * Generates two different expressions whose values are within `closeness` of
 * each other and can't be told apart at a glance (see the top of this file).
 */
export function makePair(rng: Rng, closeness = 0.12): Pair {
  for (let tries = 0; tries < 2000; tries++) {
    const got = pick(rng, makers)(rng, closeness)
    if (!got) continue
    const [a, b] = got
    if (a.text === b.text || a.value === b.value || obvious(a, b) || ratioOf(a, b) - 1 > closeness) continue
    const [left, right] = rng() < 0.5 ? [a, b] : [b, a]
    return { left: { text: left.text, value: left.value }, right: { text: right.text, value: right.value } }
  }
  return FALLBACK
}

/** The default closeness: the two values are at most 12% apart. */
export const CLOSENESS = 0.12
/** Pairs under 1.5% apart make the scales hang for a moment. About 1 in 10. */
export const CLOSE_GAP = 0.015

/**
 * How far the scales tip for a pair: 0 for a hair apart, 1 for as far apart as
 * pairs get (`CLOSENESS`), in a straight line so twice the gap is twice the tip.
 */
export function tipOf(p: Pair): number {
  return Math.min(1, Math.max(0, (ratioOf(p.left, p.right) - 1) / CLOSENESS))
}

/** True when the pair is close enough for the scales to hang. */
export const isClose = (p: Pair) => ratioOf(p.left, p.right) - 1 < CLOSE_GAP

/** How the scales move for one answer: how far they tip (degrees), how long the heavy pan takes to land (s), and how long they stay down before swinging back (s). */
export interface TipMotion { angle: number; land: number; hold: number }

/**
 * A clear gap slams down fast and far, a hair's gap creeps down a little; a
 * close pair (`isClose`) also hangs for an extra moment. None of it holds up
 * the next pair, which can be tapped at once.
 */
export function tipMotion(tip: number, close: boolean): TipMotion {
  const t = Math.min(1, Math.max(0, tip))
  return { angle: 1.2 + 12.8 * t, land: 0.55 - 0.43 * t, hold: 0.12 + (close ? 0.45 : 0) }
}
