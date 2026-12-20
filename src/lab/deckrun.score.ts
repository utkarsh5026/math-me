import { hashSeed, seeded, shuffle, type Rng } from '../lib/rng'

/**
 * Deck Run scoring spike (prototype stage, see ROADMAP "Deck Run").
 *
 * The roadmap says Deck Run is only worth building if a run can be scored
 * against the best play for the hand dealt, not the raw total. This file is
 * the proof: a seeded daily deal, the rules for a legal line, the points for
 * a line, an exact best-play solver, and a best-run solver over every perk
 * path. It lives in the lab until the mode is built, then moves to
 * src/lib/deckrun.ts with full coverage.
 *
 * Rules tried here:
 * - A hand is 5 number cards and 3 operator cards.
 * - A line is number (op number)*, at least two numbers, worked out left to
 *   right like a running total. Every step stays a whole number of 0 or more,
 *   so ÷ must divide exactly.
 * - A line only scores if it lands exactly on the round's target.
 * - Points: each card used scores its points (numbers their face value,
 *   + 5, − 8, × 8, ÷ 15). Perks picked between rounds change those points.
 * - A dealt hand has at least 3 exact lines that don't all score the same.
 * - Par for a round is the most points any exact line from that hand scores
 *   with the perks the player holds. Every dealt hand has at least one exact
 *   line, because the target is built from one.
 */

export type Op = '+' | '-' | '*' | '/'
export type Card = { kind: 'num'; v: number } | { kind: 'op'; op: Op }
export interface Hand { nums: number[]; ops: Op[]; target: number }

export const OP_POINTS: Record<Op, number> = { '+': 5, '-': 8, '*': 8, '/': 15 }

export type PerkId = 'primes' | 'wild7' | 'allin' | 'sharp' | 'evens' | 'finish' | 'times' | 'minus'
export interface Perk { id: PerkId; name: string; text: string }
export const PERKS: Perk[] = [
  { id: 'primes', name: 'Prime time', text: 'Prime cards score ×2' },
  { id: 'wild7', name: 'Lucky seven', text: '7s are wild: play one as any 1 to 10' },
  { id: 'allin', name: 'All in', text: '+25 when your line uses all three operator cards' },
  { id: 'sharp', name: 'Clean cut', text: '÷ cards score ×3' },
  { id: 'evens', name: 'Even steven', text: 'Even cards score +4 each' },
  { id: 'finish', name: 'Big finish', text: 'The last number in your line scores ×3' },
  { id: 'times', name: 'Times two', text: '× cards score ×2' },
  { id: 'minus', name: 'Take away', text: '− cards score ×2' },
]

const isPrime = (n: number) => n === 2 || n === 3 || n === 5 || n === 7 || n === 11 || n === 13


/** Apply one operator; null when the step would leave whole numbers ≥ 0. */
export function apply(a: number, op: Op, b: number): number | null {
  switch (op) {
    case '+': return a + b
    case '-': return a - b >= 0 ? a - b : null
    case '*': return a * b
    case '/': return b !== 0 && a % b === 0 ? a / b : null
  }
}

/** Points for a finished line. `nums` are the values played, `faces` the printed cards (a wild 7 scores as a 7). */
export function linePoints(faces: number[], ops: Op[], perks: Set<PerkId>, opCount: number): number {
  let pts = 0
  faces.forEach((f, i) => {
    let p = f
    if (perks.has('primes') && isPrime(f)) p *= 2
    if (perks.has('evens') && f % 2 === 0) p += 4
    if (perks.has('finish') && i === faces.length - 1) p *= 3
    pts += p
  })
  for (const op of ops) {
    let p = OP_POINTS[op]
    if (perks.has('sharp') && op === '/') p *= 3
    if (perks.has('times') && op === '*') p *= 2
    if (perks.has('minus') && op === '-') p *= 2
    pts += p
  }
  if (perks.has('allin') && ops.length === opCount) pts += 25
  return pts
}

/** The best exact line, how many exact lines there are, and the fewest points any of them scores. */
export interface Best { points: number; nums: number[]; faces: number[]; ops: Op[]; lines: number; worst: number }

/**
 * Exact best play for a hand: tries every ordered choice of number cards and
 * operator cards (and every value for a wild 7), keeps the lines that land on
 * the target, and returns the highest-scoring one. `lines` counts how many
 * exact lines there are. Returns null if no exact line exists.
 */
export function bestPlay(hand: Hand, perks: Set<PerkId> = new Set()): Best | null {
  // Sorted copies, so equal cards sit side by side for the duplicate skip.
  const nums = hand.nums.slice().sort((a, b) => a - b)
  const ops = hand.ops.slice().sort()
  const target = hand.target
  const wild = perks.has('wild7')
  let best: Best | null = null
  let lines = 0, worst = Infinity
  const vals: number[] = [], faces: number[] = [], used: Op[] = []
  let numMask = 0, opMask = 0

  const finish = () => {
    lines++
    const pts = linePoints(faces, used, perks, ops.length)
    worst = Math.min(worst, pts)
    if (!best || pts > best.points) best = { points: pts, nums: vals.slice(), faces: faces.slice(), ops: used.slice(), lines: 0, worst: 0 }
  }

  const pushNum = (acc: number | null) => {
    // acc is the running total before this number (null for the first card).
    for (let i = 0; i < nums.length; i++) {
      if (numMask & (1 << i)) continue
      if (i > 0 && nums[i] === nums[i - 1] && !(numMask & (1 << (i - 1)))) continue // same card twice
      const choices = wild && nums[i] === 7 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [nums[i]]
      for (const v of choices) {
        const next = acc === null ? v : apply(acc, used[used.length - 1], v)
        if (next === null) continue
        numMask |= 1 << i; vals.push(v); faces.push(nums[i])
        if (vals.length >= 2 && next === target) finish()
        pushOp(next)
        numMask &= ~(1 << i); vals.pop(); faces.pop()
      }
    }
  }

  const pushOp = (acc: number) => {
    if (vals.length === nums.length) return
    for (let j = 0; j < ops.length; j++) {
      if (opMask & (1 << j)) continue
      if (j > 0 && ops[j] === ops[j - 1] && !(opMask & (1 << (j - 1)))) continue
      opMask |= 1 << j; used.push(ops[j])
      pushNum(acc)
      opMask &= ~(1 << j); used.pop()
    }
  }

  pushNum(null)
  const b = best as Best | null
  return b ? { ...b, lines, worst } : null
}

/** Work a line out left to right; null if any step is not a whole number ≥ 0. */
export function evaluate(vals: number[], ops: Op[]): number | null {
  if (vals.length === 0 || ops.length !== vals.length - 1) return null
  let acc: number | null = vals[0]
  for (let i = 0; i < ops.length && acc !== null; i++) acc = apply(acc, ops[i], vals[i + 1])
  return acc
}

// ---------------------------------------------------------------- daily deal

const NUM_DECK = Array.from({ length: 40 }, (_, i) => (i % 10) + 1) // 1 to 10, four of each
const OP_DECK: Op[] = [...Array(6).fill('+'), ...Array(5).fill('-'), ...Array(6).fill('*'), ...Array(3).fill('/')]

export const ROUNDS = 5
export const OFFERS = 3

export interface Run { seed: string; hands: Hand[]; offers: PerkId[][] }

/** Build a target from a random legal line of 3 or 4 numbers, so every hand can be played exactly. */
function makeTarget(rng: Rng, nums: number[], ops: Op[]): number | null {
  for (let tries = 0; tries < 60; tries++) {
    const k = rng() < 0.5 ? 3 : 4
    const ns = shuffle(rng, nums).slice(0, k)
    const os = shuffle(rng, ops).slice(0, k - 1)
    const v = evaluate(ns, os)
    if (v !== null && v >= 12 && v <= 99) return v
  }
  return null
}

/** The run for a day: every player gets the same hands, targets and perk offers. */
export function dailyRun(day: string): Run {
  const rng = seeded(hashSeed(`deckrun:${day}`))
  const numDeck = shuffle(rng, NUM_DECK)
  const opDeck = shuffle(rng, OP_DECK)
  const hands: Hand[] = []
  let n = 0, o = 0
  while (hands.length < ROUNDS) {
    if (n + 5 > numDeck.length) { numDeck.splice(0, numDeck.length, ...shuffle(rng, NUM_DECK)); n = 0 }
    if (o + 3 > opDeck.length) { opDeck.splice(0, opDeck.length, ...shuffle(rng, OP_DECK)); o = 0 }
    const nums = numDeck.slice(n, n + 5), ops = opDeck.slice(o, o + 3)
    n += 5; o += 3
    const target = makeTarget(rng, nums, ops)
    if (target === null) continue
    // Keep only hands with a real choice: at least 3 exact lines, and some
    // score less than par, so finding the best line takes thought.
    const b = bestPlay({ nums, ops, target })
    if (b && b.lines >= 3 && b.worst < b.points) hands.push({ nums, ops, target })
  }
  const offers: PerkId[][] = []
  for (let r = 0; r < ROUNDS - 1; r++) offers.push(shuffle(rng, PERKS.map(p => p.id)).slice(0, OFFERS))
  return { seed: day, hands, offers }
}

export interface BestRun { total: number; picks: PerkId[]; rounds: number[] }

/**
 * The best possible run for the day: tries every path of perk picks
 * (3 offers after each of the first 4 rounds, so 81 paths) and returns the
 * path with the most par points. A perk can't be picked twice.
 */
export function bestRun(run: Run): BestRun {
  const cache = new Map<string, number>()
  const par = (r: number, perks: PerkId[]) => {
    const key = `${r}|${perks.slice().sort().join(',')}`
    let v = cache.get(key)
    if (v === undefined) { v = bestPlay(run.hands[r], new Set(perks))?.points ?? 0; cache.set(key, v) }
    return v
  }
  const rec = (r: number, perks: PerkId[]): BestRun => {
    const here = par(r, perks)
    if (r === run.hands.length - 1) return { total: here, picks: [], rounds: [here] }
    let best: BestRun | null = null
    for (const p of run.offers[r]) {
      const next = rec(r + 1, perks.includes(p) ? perks : [...perks, p])
      if (!best || next.total > best.total) best = { total: next.total, picks: [p, ...next.picks], rounds: next.rounds }
    }
    const b = best as BestRun
    return { total: here + b.total, picks: b.picks, rounds: [here, ...b.rounds] }
  }
  return rec(0, [])
}
