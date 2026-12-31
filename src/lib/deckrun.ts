import { hashSeed, seeded, shuffle, type Rng } from './rng'

/**
 * Deck Run (Training): a seeded card run. Each round deals 5 number cards and
 * 3 operator cards and a target. Lay a line left to right (number, operator,
 * number...) that lands exactly on the target; every card in the line scores
 * points. Between rounds, pick one of three perks that change how cards score.
 *
 * Card draws bring luck, so a run is never scored on its raw total. Each round
 * is scored against **par**: the most points any exact line from that hand
 * scores with the perks the player holds, found by an exact search. A run's
 * grade is its points as a share of the par points. Everyone gets the same
 * daily run (same hands, targets and perk offers), and the end screen shows
 * the best possible run over every path of perk picks.
 *
 * Rules:
 * - A line is number (op number)*, at least two numbers, worked out left to
 *   right like a running total (2 + 3 × 4 is 20). Every step stays a whole
 *   number of 0 or more, so − can't go below 0 and ÷ must divide exactly.
 * - Only a line that lands exactly on the target can be banked. Passing
 *   scores 0.
 * - Points: numbers score their face value, + 5, − 8, × 8, ÷ 15. Perks
 *   change those points; a wild 7 scores as a 7 whatever it is played as.
 * - Every dealt hand has at least 3 exact lines, and not all of them score
 *   the same, so finding the best line takes thought.
 */

export type Op = '+' | '-' | '*' | '/'
export interface Hand { nums: number[]; ops: Op[]; target: number }

export const OPS: readonly Op[] = ['+', '-', '*', '/']
export const GLYPH: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' }
export const OP_POINTS: Record<Op, number> = { '+': 5, '-': 8, '*': 8, '/': 15 }

export const NUMS_IN_HAND = 5
export const OPS_IN_HAND = 3
export const ROUNDS = 5
export const OFFERS = 3
export const TARGET_RANGE = [12, 99] as const
/** Fewest exact lines a dealt hand must have. */
export const MIN_LINES = 3

export type PerkId = 'primes' | 'wild7' | 'allin' | 'sharp' | 'evens' | 'finish' | 'times' | 'minus'
export interface Perk { id: PerkId; name: string; text: string }
export const PERKS: readonly Perk[] = [
  { id: 'primes', name: 'Prime time', text: 'Prime cards (2, 3, 5, 7) score ×2' },
  { id: 'wild7', name: 'Lucky seven', text: '7s are wild: play one as any number from 1 to 10' },
  { id: 'allin', name: 'All in', text: '+25 when your line uses all three operator cards' },
  { id: 'sharp', name: 'Clean cut', text: '÷ cards score ×3' },
  { id: 'evens', name: 'Even steven', text: 'Even cards score +4 each' },
  { id: 'finish', name: 'Big finish', text: 'The last number in your line scores ×3' },
  { id: 'times', name: 'Times two', text: '× cards score ×2' },
  { id: 'minus', name: 'Take away', text: '− cards score ×2' },
]
export const perkById = (id: PerkId): Perk => PERKS.find(p => p.id === id)!

const PRIMES = new Set([2, 3, 5, 7])
export const WILD_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

/** One step of a line; null when it would leave whole numbers of 0 or more. */
export function apply(a: number, op: Op, b: number): number | null {
  switch (op) {
    case '+': return a + b
    case '-': return a - b >= 0 ? a - b : null
    case '*': return a * b
    case '/': return b !== 0 && a % b === 0 ? a / b : null
  }
}

/** Work a line out left to right; null if it is malformed or any step breaks the rules. */
export function evaluate(vals: readonly number[], ops: readonly Op[]): number | null {
  if (vals.length === 0 || ops.length !== vals.length - 1) return null
  let acc: number | null = vals[0]
  for (let i = 0; i < ops.length && acc !== null; i++) acc = apply(acc, ops[i], vals[i + 1])
  return acc
}

/** Points for a line. `faces` are the printed numbers (a wild 7 counts as a 7); `opCount` is the hand's operator cards. */
export function linePoints(faces: readonly number[], ops: readonly Op[], perks: ReadonlySet<PerkId>, opCount = OPS_IN_HAND): number {
  let pts = 0
  faces.forEach((f, i) => {
    let p = f
    if (perks.has('primes') && PRIMES.has(f)) p *= 2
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

/** A line in words, left to right: "4 × 5 + 7". */
export const lineText = (vals: readonly number[], ops: readonly Op[]) =>
  vals.map((n, i) => (i === 0 ? `${n}` : `${GLYPH[ops[i - 1]]} ${n}`)).join(' ')

/** The best exact line (values played, printed faces, operators), how many exact lines there are, and the fewest points any scores. */
export interface Best { points: number; nums: number[]; faces: number[]; ops: Op[]; lines: number; worst: number }

/**
 * Exact best play: every ordered choice of number and operator cards (and
 * every value for a wild 7), keeping the lines that land on the target.
 * Equal cards are tried once per position, so `lines` counts different lines.
 * Null if no line lands on the target.
 */
export function bestPlay(hand: Hand, perks: ReadonlySet<PerkId> = new Set()): Best | null {
  // Sorted copies, so equal cards sit side by side and are tried once.
  const nums = hand.nums.slice().sort((a, b) => a - b)
  const ops = hand.ops.slice().sort()
  const { target } = hand
  const wild = perks.has('wild7')
  let best: Omit<Best, 'lines' | 'worst'> | null = null
  let lines = 0, worst = Infinity
  const vals: number[] = [], faces: number[] = [], used: Op[] = []
  let numMask = 0, opMask = 0

  const pushNum = (acc: number | null) => {
    for (let i = 0; i < nums.length; i++) {
      if (numMask & (1 << i)) continue
      if (i > 0 && nums[i] === nums[i - 1] && !(numMask & (1 << (i - 1)))) continue
      for (const v of wild && nums[i] === 7 ? WILD_VALUES : [nums[i]]) {
        const next = acc === null ? v : apply(acc, used[used.length - 1], v)
        if (next === null) continue
        numMask |= 1 << i; vals.push(v); faces.push(nums[i])
        if (vals.length >= 2 && next === target) {
          lines++
          const pts = linePoints(faces, used, perks, ops.length)
          worst = Math.min(worst, pts)
          if (!best || pts > best.points) best = { points: pts, nums: vals.slice(), faces: faces.slice(), ops: used.slice() }
        }
        pushOp(next)
        numMask &= ~(1 << i); vals.pop(); faces.pop()
      }
    }
  }
  const pushOp = (acc: number) => {
    for (let j = 0; j < ops.length; j++) {
      if (opMask & (1 << j)) continue
      if (j > 0 && ops[j] === ops[j - 1] && !(opMask & (1 << (j - 1)))) continue
      opMask |= 1 << j; used.push(ops[j])
      pushNum(acc)
      opMask &= ~(1 << j); used.pop()
    }
  }
  pushNum(null)
  return best ? { ...(best as Omit<Best, 'lines' | 'worst'>), lines, worst } : null
}

// ------------------------------------------------------------ building a line

/** A card laid in the line: a number card by its place in the hand and the value played, or an operator card by its place. */
export type Placed = { kind: 'num'; i: number; v: number } | { kind: 'op'; i: number }

/** Why a card can't go on the line: wrong kind next, already used, a step below 0, a ÷ that doesn't divide, or a wild value that isn't allowed. */
export type Refusal = 'order' | 'used' | 'below' | 'split' | 'wild'

export interface LineState {
  /** The running total after each number. */
  totals: number[]
  value: number | null
  /** Whether the next card must be a number. */
  wantsNum: boolean
  vals: number[]
  faces: number[]
  ops: Op[]
  points: number
  /** The line lands on the target and can be banked. */
  exact: boolean
}

/** Everything the page shows about a line that follows the rules. */
export function lineState(hand: Hand, line: readonly Placed[], perks: ReadonlySet<PerkId>): LineState {
  const vals: number[] = [], faces: number[] = [], ops: Op[] = [], totals: number[] = []
  for (const c of line) {
    if (c.kind === 'op') { ops.push(hand.ops[c.i]); continue }
    vals.push(c.v); faces.push(hand.nums[c.i])
    totals.push(totals.length ? apply(totals[totals.length - 1], ops[ops.length - 1], c.v)! : c.v)
  }
  const wantsNum = line.length === 0 || line[line.length - 1].kind === 'op'
  const value = totals.length ? totals[totals.length - 1] : null
  return {
    totals, value, wantsNum, vals, faces, ops,
    points: faces.length ? linePoints(faces, ops, perks, hand.ops.length) : 0,
    exact: vals.length >= 2 && !wantsNum && value === hand.target,
  }
}

/**
 * Lay one more card: the new line, or why it can't go there. `v` is the value
 * a wild 7 is played as (only with Lucky seven); other cards play their face.
 */
export function layCard(hand: Hand, line: readonly Placed[], perks: ReadonlySet<PerkId>, card: { kind: 'num' | 'op'; i: number }, v?: number): Placed[] | Refusal {
  if (line.some(c => c.kind === card.kind && c.i === card.i)) return 'used'
  const st = lineState(hand, line, perks)
  if (card.kind === 'op') return st.wantsNum ? 'order' : [...line, { kind: 'op', i: card.i }]
  if (!st.wantsNum) return 'order'
  const face = hand.nums[card.i]
  const val = v ?? face
  if (val !== face && !(face === 7 && perks.has('wild7') && WILD_VALUES.includes(val as 1))) return 'wild'
  if (st.value !== null) {
    const op = st.ops[st.ops.length - 1]
    if (apply(st.value, op, val) === null) return op === '-' ? 'below' : 'split'
  }
  return [...line, { kind: 'num', i: card.i, v: val }]
}

export const REFUSAL_TEXT: Record<Exclude<Refusal, 'order' | 'used' | 'wild'>, string> = {
  below: 'That would go below 0',
  split: 'That doesn’t divide exactly',
}

// ------------------------------------------------------------ dealing a run

const NUM_DECK = Array.from({ length: 40 }, (_, i) => (i % 10) + 1) // 1 to 10, four of each
const OP_DECK: Op[] = [...Array(6).fill('+'), ...Array(5).fill('-'), ...Array(6).fill('*'), ...Array(3).fill('/')]

export interface Run { hands: Hand[]; offers: PerkId[][] }

/** A target from a random legal line of 3 or 4 numbers, so the hand can always land on it. */
function makeTarget(rng: Rng, nums: number[], ops: Op[]): number | null {
  for (let tries = 0; tries < 60; tries++) {
    const k = rng() < 0.5 ? 3 : 4
    const v = evaluate(shuffle(rng, nums).slice(0, k), shuffle(rng, ops).slice(0, k - 1))
    if (v !== null && v >= TARGET_RANGE[0] && v <= TARGET_RANGE[1]) return v
  }
  return null
}

/**
 * Deal a run: ROUNDS hands from shuffled number and operator decks, each with
 * a target in range and a real choice (at least MIN_LINES exact lines that
 * don't all score the same), and OFFERS perks to pick from after each round
 * but the last.
 */
export function dealRun(rng: Rng = Math.random): Run {
  let numDeck = shuffle(rng, NUM_DECK), opDeck = shuffle(rng, OP_DECK)
  const hands: Hand[] = []
  while (hands.length < ROUNDS) {
    if (numDeck.length < NUMS_IN_HAND) numDeck = shuffle(rng, NUM_DECK)
    if (opDeck.length < OPS_IN_HAND) opDeck = shuffle(rng, OP_DECK)
    const nums = numDeck.slice(0, NUMS_IN_HAND), ops = opDeck.slice(0, OPS_IN_HAND)
    numDeck = numDeck.slice(NUMS_IN_HAND); opDeck = opDeck.slice(OPS_IN_HAND)
    const target = makeTarget(rng, nums, ops)
    if (target === null) continue
    const b = bestPlay({ nums, ops, target })!
    if (b.lines >= MIN_LINES && b.worst < b.points) hands.push({ nums, ops, target })
  }
  const offers: PerkId[][] = []
  for (let r = 0; r < ROUNDS - 1; r++) offers.push(shuffle(rng, PERKS.map(p => p.id)).slice(0, OFFERS))
  return { hands, offers }
}

/** The day's run (a "YYYY-MM-DD" key): the same for everyone. */
export const dailyRun = (day: string): Run => dealRun(seeded(hashSeed(`deckrun:${day}`)))

export interface BestRun { total: number; picks: PerkId[]; rounds: number[] }

/**
 * The best possible run: every path of perk picks (OFFERS after each round
 * but the last, so 81 paths) scored at par, and the path with the most
 * points. Picking a perk you already hold changes nothing.
 */
export function bestRun(run: Run): BestRun {
  const cache = new Map<string, number>()
  const par = (r: number, perks: PerkId[]) => {
    const key = `${r}|${perks.slice().sort().join(',')}`
    let v = cache.get(key)
    if (v === undefined) { v = bestPlay(run.hands[r], new Set(perks))!.points; cache.set(key, v) }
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
    return { total: here + best!.total, picks: best!.picks, rounds: [here, ...best!.rounds] }
  }
  return rec(0, [])
}

// ------------------------------------------------------------ grading

export interface RoundResult { points: number; par: number }

/** A run's points as a whole percentage of its par points (0 when par is 0). */
export function percent(results: readonly RoundResult[]): number {
  const par = results.reduce((a, r) => a + r.par, 0)
  return par ? Math.floor((100 * results.reduce((a, r) => a + r.points, 0)) / par) : 0
}

/** Stars for a run: 3 at 90% of par or more, 2 at 70%, 1 for anything banked, 0 for nothing. */
export const STAR_CUTS = [90, 70] as const
export const runStars = (pct: number): 0 | 1 | 2 | 3 => (pct >= STAR_CUTS[0] ? 3 : pct >= STAR_CUTS[1] ? 2 : pct > 0 ? 1 : 0)

/** XP: 20 for finishing, 10 per round at par, plus 20 more for 3 stars. */
export function runXp(results: readonly RoundResult[]): number {
  const atPar = results.filter(r => r.par > 0 && r.points === r.par).length
  return 20 + 10 * atPar + (runStars(percent(results)) === 3 ? 20 : 0)
}

/** Where a day's run is saved, and the best daily percentage. */
export const runKey = (day: string) => `deckrun:${day}`
export const BEST_KEY = 'deckrun:best'
