import { ADD, MAX_LEVEL, MIN_LEVEL, MUL, SQ, type Op, type Problem } from './problems'
import { comboMult } from './game'
import { int, pick, type Rng } from './rng'

/**
 * Surprise Sprint: one timed run that meets every player where they are and
 * keeps them guessing.
 *
 *  - Ramp: everyone starts at level 1. Until the first miss a quick right answer
 *    jumps a whole level (placement), so a strong player is at their level within
 *    a few cards. After that it is a staircase like Adaptive: small steps up, a
 *    bigger step down, so it settles where you get roughly 3 in 4 right.
 *  - Surprise cards: the same sums asked in different ways (a missing number, true
 *    or false, which is bigger, remember it, a two-step boss), and cards with a fast
 *    route for anyone who sees the structure (odd or even, the last digit, closest
 *    to, fill in the sign). Each kind joins once the level is high enough for it to
 *    be fair, and never three of a kind in a row.
 *  - Twists: every 7 to 10 cards, a short rule change (time rush, double points,
 *    blitz, a chain that builds on your last answer, sums turned upside down).
 *  - Points: each right card scores its level times the combo, so a hard sum is worth
 *    more than an easy one and players of every level can chase the same number.
 */

export type SprintOp = Exclude<Op, 'pct'>
export const SPRINT_OPS: SprintOp[] = ['add', 'sub', 'mul', 'div', 'sq']
const SYM: Record<SprintOp, string> = { add: '+', sub: '−', mul: '×', div: '÷', sq: '²' }

const clamp = (l: number) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, l))

/** One sum as parts: a op b = c, every number whole and not negative. For squares, a² = c. */
export interface Sum { op: SprintOp; a: number; b: number; c: number }

export function sum(op: SprintOp, level: number, rng: Rng): Sum {
  const L = clamp(Math.round(level)) - 1
  switch (op) {
    case 'add': {
      const [a1, a2, b1, b2] = ADD[L]
      const a = int(rng, a1, a2), b = int(rng, b1, b2)
      return rng() < 0.5 ? { op, a, b, c: a + b } : { op, a: b, b: a, c: a + b }
    }
    case 'sub': {
      const [a1, a2, b1, b2] = ADD[L]
      const b = int(rng, a1, a2), c = int(rng, b1, b2)
      return { op, a: b + c, b, c }
    }
    case 'mul': {
      const [a1, a2, b1, b2] = MUL[L]
      const a = int(rng, a1, a2), b = int(rng, b1, b2)
      return rng() < 0.5 ? { op, a, b, c: a * b } : { op, a: b, b: a, c: a * b }
    }
    case 'div': {
      const [a1, a2, b1, b2] = MUL[L]
      const q = int(rng, a1, a2), b = int(rng, Math.max(2, b1), b2)
      return { op, a: q * b, b, c: q }
    }
    case 'sq': {
      const [lo, hi] = SQ[L]
      const n = int(rng, lo, hi)
      return { op, a: n, b: 2, c: n * n }
    }
  }
}

export const show = (s: Sum) => (s.op === 'sq' ? `${s.a}²` : `${s.a} ${SYM[s.op]} ${s.b}`)

/** The same kind of sum with a slightly bigger answer, for when chance keeps dealing equal ones. */
export function bump(s: Sum): Sum {
  switch (s.op) {
    case 'add': case 'sub': return { ...s, a: s.a + 1, c: s.c + 1 }
    case 'mul': return { ...s, a: s.a + 1, c: s.c + s.b }
    case 'div': return { ...s, a: s.a + s.b, c: s.c + 1 }
    case 'sq': return { ...s, a: s.a + 1, c: (s.a + 1) * (s.a + 1) }
  }
}

/** A wrong answer close enough that you have to work it out: off by one, two or ten, two digits swapped, or one times-table step away. */
export function nearMiss(s: Sum, rng: Rng): number {
  const c = s.c
  const opts = [c + 1, c - 1, c + 2, c - 2, c + 10, c - 10]
  if (c >= 10) { const t = String(c); opts.push(Number(t.slice(0, -2) + t.slice(-1) + t.slice(-2, -1))) }
  if (s.op === 'mul') opts.push(c + s.a, c - s.a, c + s.b, c - s.b)
  if (s.op === 'sq') opts.push(c + s.a, c - s.a, (s.a + 1) * (s.a + 1) - 1)
  return pick(rng, opts.filter(x => x >= 0 && x !== c))
}

// ---------- Card kinds ----------

export type Kind = 'calc' | 'missing' | 'tf' | 'bigger' | 'flash' | 'boss' | 'sign' | 'parity' | 'last' | 'estimate' | 'chain' | 'which'
/** How a card is answered: typed digits, true/false, left/right, odd/even, one of four signs, or one of three choices. */
export type Input = 'num' | 'yn' | 'lr' | 'oe' | 'sign' | 'pick'
export type Side = 'L' | 'R'
export type Parity = 'odd' | 'even'
export type Sign = '+' | '−' | '×' | '÷'
export const SIGNS: Sign[] = ['+', '−', '×', '÷']

/**
 * `from` is the level at which a kind joins the mix. A kind with a `twist` is never
 * dealt by chance: only that twist deals it.
 */
export const KINDS: Record<Kind, { label: string; name: string; input: Input; from: number; weight: number; twist?: Twist }> = {
  calc: { label: 'WHAT IS', name: 'Sums', input: 'num', from: 1, weight: 4 },
  missing: { label: 'FIND THE MISSING NUMBER', name: 'Missing number', input: 'num', from: 1, weight: 3 },
  tf: { label: 'TRUE OR FALSE?', name: 'True or false', input: 'yn', from: 1.5, weight: 3 },
  sign: { label: 'FILL IN THE SIGN', name: 'Fill in the sign', input: 'sign', from: 1.5, weight: 2 },
  parity: { label: 'ODD OR EVEN?', name: 'Odd or even', input: 'oe', from: 2, weight: 2 },
  bigger: { label: 'WHICH IS BIGGER?', name: 'Which is bigger', input: 'lr', from: 2.5, weight: 2 },
  last: { label: 'WHAT IS THE LAST DIGIT?', name: 'Last digit', input: 'num', from: 2.5, weight: 2 },
  flash: { label: 'REMEMBER IT', name: 'Remember it', input: 'num', from: 3, weight: 1.5 },
  boss: { label: 'BOSS SUM', name: 'Boss sums', input: 'num', from: 3.5, weight: 1 },
  estimate: { label: 'WHICH IS IT CLOSEST TO?', name: 'Closest to', input: 'pick', from: 4, weight: 2 },
  chain: { label: 'CHAIN · ans IS YOUR LAST ANSWER', name: 'Chain', input: 'num', from: 1, weight: 0, twist: 'chain' },
  which: { label: 'WHICH SUM MAKES IT?', name: 'Upside down', input: 'pick', from: 1, weight: 0, twist: 'flip' },
}
export const KIND_ORDER = Object.keys(KINDS) as Kind[]
/** The kinds the dealer picks from by chance; the rest only come with their twist. */
export const DEALT = KIND_ORDER.filter(k => !KINDS[k].twist)

interface Base { op: SprintOp; text: string; level: number }
export type Card =
  | (Base & { kind: 'calc' | 'missing' | 'flash' | 'boss'; answer: number })
  | (Base & { kind: 'tf'; answer: boolean; shown: number; truth: number })
  | (Base & { kind: 'bigger'; answer: Side; left: string; right: string; values: [number, number] })
  /** text is "6 ? 4 = 24": the ? is the sign to find. Exactly one sign makes it true. */
  | (Base & { kind: 'sign'; answer: Sign; a: number; b: number; c: number })
  /** value is the whole expression; why is the same shape with odd and even in place of the numbers. */
  | (Base & { kind: 'parity'; answer: Parity; value: number; why: string })
  /** answer is value's last digit; why works it out from the last digits alone. */
  | (Base & { kind: 'last'; answer: number; value: number; why: string })
  /** answer is the option nearest the value, and clearly nearer than the others. */
  | (Base & { kind: 'estimate'; answer: number; options: number[]; value: number })
  /** text is "ans + 7": prev is the last answer that ans stands for. */
  | (Base & { kind: 'chain'; answer: number; prev: number })
  /** text is the target number; answer is the index of the option that makes it. */
  | (Base & { kind: 'which'; answer: number; options: string[]; target: number })

export type Given = number | boolean | Side | Parity | Sign

/**
 * A second step on a value: ×2 to ×4 while it is small, + or − a number that grows
 * with the level, or ÷ a small number that divides it. Every result is whole and not negative.
 */
export function step(v: number, level: number, rng: Rng): [Sign, number, number] {
  const steps: [Sign, number, number][] = []
  if (v <= 60) { const k = int(rng, 2, 4); steps.push(['×', k, v * k]) }
  { const k = int(rng, 2, level < 5 ? 9 : 49); steps.push(['+', k, v + k]) }
  if (v > 3) { const k = int(rng, 1, Math.min(v - 1, level < 5 ? 9 : 49)); steps.push(['−', k, v - k]) }
  const d = [2, 3, 4, 5].find(k => v % k === 0 && v > k)
  if (d) steps.push(['÷', d, v / d])
  return pick(rng, steps)
}

const OP_OF: Record<Sign, SprintOp> = { '+': 'add', '−': 'sub', '×': 'mul', '÷': 'div' }
const apply = (a: number, sg: Sign, b: number) =>
  sg === '+' ? a + b : sg === '−' ? a - b : sg === '×' ? a * b : b !== 0 && a % b === 0 ? a / b : NaN
const parityOf = (n: number): Parity => (n % 2 ? 'odd' : 'even')

/** Numbers for the structure cards: big enough that working the whole thing out is the slow way. */
const bigRange = (level: number): [number, number] => (level < 4 ? [11, 99] : level < 7 ? [101, 999] : [1001, 9999])

/**
 * Deals one card. `prev` is the last answer, for a chain card to build on (without
 * one a chain starts from a fresh sum's answer).
 */
export function card(kind: Kind, ops: SprintOp[], level: number, rng: Rng, prev?: number): Card {
  const op = pick(rng, ops)
  const s = sum(op, level, rng)
  switch (kind) {
    case 'calc': case 'flash':
      return { kind, op, text: show(s), answer: s.c, level }
    case 'missing': {
      if (s.op === 'sq') return { kind, op, text: `?² = ${s.c}`, answer: s.a, level }
      // a − ? and a ÷ ? are different sums from ? − b and ? ÷ b, so hide either side; + and × read the same both ways.
      const hideFirst = (s.op === 'sub' || s.op === 'div') && rng() < 0.5
      return hideFirst
        ? { kind, op, text: `? ${SYM[s.op]} ${s.b} = ${s.c}`, answer: s.a, level }
        : { kind, op, text: `${s.a} ${SYM[s.op]} ? = ${s.c}`, answer: s.b, level }
    }
    case 'tf': {
      const truth = rng() < 0.5
      const shown = truth ? s.c : nearMiss(s, rng)
      return { kind, op, text: `${show(s)} = ${shown}`, answer: truth, shown, truth: s.c, level }
    }
    case 'bigger': {
      // Two sums of the same kind whose answers are close (within 12% if chance allows) but never equal.
      let best: { t: Sum; gap: number } | null = null
      for (let i = 0; i < 40; i++) {
        const t = sum(op, level, rng)
        if (t.c === s.c) continue
        const gap = Math.abs(t.c - s.c) / Math.max(s.c, t.c)
        if (!best || gap < best.gap) best = { t, gap }
        if (gap < 0.12) break
      }
      const t = best ? best.t : bump(s)
      return { kind, op, text: `${show(s)} or ${show(t)}`, left: show(s), right: show(t), answer: s.c > t.c ? 'L' : 'R', values: [s.c, t.c], level }
    }
    case 'boss': {
      // A sum one level easier, then a second step on its answer.
      const x = sum(op === 'sq' ? 'mul' : op, Math.max(1, level - 1), rng)
      const [sym, k, answer] = step(x.c, level, rng)
      return { kind, op, text: `(${show(x)}) ${sym} ${k}`, answer, level }
    }
    case 'sign': {
      // A plain + − × ÷ sum with its sign hidden, dealt again until no other sign also fits.
      let t = sum(op === 'sq' ? 'mul' : op, level, rng)
      for (let i = 0; i < 30 && SIGNS.filter(g => apply(t.a, g, t.b) === t.c).length > 1; i++) t = sum(op === 'sq' ? 'mul' : op, level, rng)
      while (SIGNS.filter(g => apply(t.a, g, t.b) === t.c).length > 1) t = bump(t)
      const answer = SIGNS.find(g => OP_OF[g] === t.op)!
      return { kind, op: t.op, text: `${t.a} ? ${t.b} = ${t.c}`, answer, a: t.a, b: t.b, c: t.c, level }
    }
    case 'parity': {
      // Odd or even comes out of the odd and even of each number; the value itself is the slow way.
      const [lo, hi] = bigRange(level)
      const want: Parity = rng() < 0.5 ? 'odd' : 'even'
      let best: { text: string; why: string; value: number } | null = null
      for (let i = 0; i < 30; i++) {
        const a = int(rng, lo, hi), b = int(rng, lo, hi), c = int(rng, 2, hi)
        const w = (n: number) => parityOf(n)
        const form = int(rng, 0, 3)
        const f = form === 0 ? { text: `${a} × ${b} + ${c}`, why: `${w(a)} × ${w(b)} + ${w(c)}`, value: a * b + c }
          : form === 1 ? { text: `${a} + ${b} + ${c}`, why: `${w(a)} + ${w(b)} + ${w(c)}`, value: a + b + c }
          : form === 2 ? { text: `${a} × ${b} − ${c}`, why: `${w(a)} × ${w(b)} − ${w(c)}`, value: a * b - c }
          : { text: `${a}² + ${b}`, why: `${w(a)}² + ${w(b)}`, value: a * a + b }
        best = f
        if (parityOf(f.value) === want) break
      }
      const f = best!
      return { kind, op: f.text.includes('×') || f.text.includes('²') ? 'mul' : 'add', text: f.text, answer: parityOf(f.value), value: f.value, why: f.why, level }
    }
    case 'last': {
      // The last digit of a product, square or sum depends only on the last digits.
      const [lo, hi] = bigRange(level)
      const nz = () => { let n = int(rng, lo, hi); while (n % 10 === 0) n = int(rng, lo, hi); return n }
      const a = nz(), b = nz(), form = op === 'add' || op === 'sub' ? 'add' : op === 'sq' ? 'sq' : 'mul'
      const la = a % 10, lb = b % 10
      if (form === 'add') return { kind, op: 'add', text: `${a} + ${b}`, answer: (a + b) % 10, value: a + b, why: `${la} + ${lb} = ${la + lb}`, level }
      if (form === 'sq') return { kind, op: 'sq', text: `${a}²`, answer: (a * a) % 10, value: a * a, why: `${la} × ${la} = ${la * la}`, level }
      return { kind, op: 'mul', text: `${a} × ${b}`, answer: (a * b) % 10, value: a * b, why: `${la} × ${lb} = ${la * lb}`, level }
    }
    case 'estimate': {
      // A product to estimate, and three round numbers a step apart. The value sits within
      // 30% of a step of the right one, so the nearest is never a close call. A step is
      // at most a quarter of the value, so even the lowest option stays above 0.
      const [lo, hi] = bigRange(level)
      for (;;) {
        const a = int(rng, lo, hi), b = int(rng, 11, level < 7 ? 99 : 999), v = a * b
        const st = niceStep(v * 0.12)
        const r = Math.round(v / st) * st
        if (Math.abs(v - r) > 0.3 * st) continue
        const shift = int(rng, -1, 1)
        const options = [r - st + shift * st, r + shift * st, r + st + shift * st]
        return { kind, op: 'mul', text: `${a} × ${b}`, answer: r, options, value: v, level }
      }
    }
    case 'chain': {
      const v = prev ?? s.c
      const [sym, k, answer] = step(v, level, rng)
      return { kind, op: OP_OF[sym], text: `ans ${sym} ${k}`, answer, prev: v, level }
    }
    case 'which': {
      // The answer, and three sums of the same kind: one makes it, two come close and don't.
      const decoys: Sum[] = []
      for (let i = 0; i < 40 && decoys.length < 2; i++) {
        const t = sum(op, level, rng)
        if (t.c !== s.c && Math.abs(t.c - s.c) <= Math.max(3, 0.2 * s.c) && show(t) !== show(s) && !decoys.some(d => show(d) === show(t))) decoys.push(t)
      }
      // Rarely nothing close turns up: step up from the answer, so every decoy is bigger than it.
      let t = s
      while (decoys.length < 2) { t = bump(t); if (!decoys.some(d => show(d) === show(t))) decoys.push(t) }
      const at = int(rng, 0, 2)
      const options = decoys.map(show)
      options.splice(at, 0, show(s))
      return { kind, op, text: String(s.c), answer: at, options, target: s.c, level }
    }
  }
}

/** The smallest of 1, 2, 5, 10, 20, 50, … that is at least x. */
export function niceStep(x: number): number {
  let p = 1
  for (;;) { for (const m of [1, 2, 5]) if (m * p >= x) return m * p; p *= 10 }
}

/** Was this the right answer? */
export const isRight = (c: Card, given: Given) => given === c.answer

/**
 * Where a typed answer stands. It is right the moment it matches, and wrong once it
 * has as many digits as the answer and still doesn't match, so tapping digits until
 * one sticks counts as a miss instead of a free retry. Shorter input is still pending.
 */
export function check(input: string, answer: number): 'right' | 'wrong' | 'pending' {
  if (input === '') return 'pending'
  if (Number(input) === answer) return 'right'
  return input.length >= String(answer).length ? 'wrong' : 'pending'
}

/** The line the miss sheet shows: the card with its right answer filled in. */
export function solution(c: Card): string {
  switch (c.kind) {
    case 'tf': return c.answer ? `${c.text} is true` : `${c.text} is false. It's ${c.truth}`
    case 'bigger': {
      const [l, r] = c.values
      return c.answer === 'L' ? `${c.left} is bigger: ${l} vs ${r}` : `${c.right} is bigger: ${r} vs ${l}`
    }
    case 'missing': return c.text.replace('?', String(c.answer))
    case 'sign': return c.text.replace('?', c.answer)
    case 'parity': return `${c.answer.toUpperCase()}: ${c.why} is ${c.answer}`
    case 'last': return `${c.text} ends in ${c.answer}, because ${c.why}`
    case 'estimate': return `${c.text} = ${c.value}, closest to ${c.answer}`
    case 'chain': return `${c.prev} ${c.text.slice(4)} = ${c.answer}`
    case 'which': return `${c.options[c.answer]} = ${c.target}`
    default: return `${c.text} = ${c.answer}`
  }
}

/**
 * The card as a Problem for the shared drill bookkeeping (stats per operation).
 * Only cards with a number to type can go to the review deck, so `review` says which.
 */
export function toProblem(c: Card): { problem: Problem; review: boolean } {
  switch (c.kind) {
    case 'sign': return { problem: { text: c.text, answer: c.c, op: c.op }, review: false }
    case 'parity': case 'last': case 'estimate': return { problem: { text: c.text, answer: c.value, op: c.op }, review: false }
    case 'chain': return { problem: { text: solution(c).split(' = ')[0], answer: c.answer, op: c.op }, review: true }
    case 'which': return { problem: { text: c.options[c.answer], answer: c.target, op: c.op }, review: false }
  }
  if (c.kind === 'tf' || c.kind === 'bigger') return { problem: { text: c.text, answer: c.kind === 'tf' ? c.truth : Math.max(...c.values), op: c.op }, review: false }
  return { problem: { text: c.text, answer: c.answer, op: c.op }, review: c.kind !== 'missing' }
}

/**
 * The dealer. The first three cards are always plain sums, so a run starts gently.
 * Then each kind joins once the level reaches its `from`, picked by weight, never
 * three of a kind in a row and never two boss sums in a row.
 */
export function nextKind(history: Kind[], level: number, mix: boolean, rng: Rng): Kind {
  if (!mix || history.length < 3) return 'calc'
  const [a, b] = history.slice(-2)
  const pool = DEALT.filter(k => level >= KINDS[k].from && !(a === k && b === k) && !(k === 'boss' && b === 'boss'))
  const total = pool.reduce((t, k) => t + KINDS[k].weight, 0)
  let x = rng() * total
  for (const k of pool) { x -= KINDS[k].weight; if (x < 0) return k }
  return pool[pool.length - 1]
}

/** The last answer as a number a chain can build on, or null for a card whose answer isn't one (true, left, odd, a sign, a choice). */
export function chainable(c: Card | null): number | null {
  if (!c) return null
  switch (c.kind) {
    case 'calc': case 'missing': case 'flash': case 'boss': case 'chain': return c.answer
    default: return null
  }
}

/**
 * The kind a twist deals in place of the dealer's pick: Upside down deals only its
 * own cards; a chain builds on the last answer, or starts from a plain sum when the
 * last card had no number to build on. Other twists leave the dealer alone.
 */
export function twistKind(twist: Twist | null, last: Card | null): Kind | null {
  if (twist === 'flip') return 'which'
  if (twist === 'chain') return chainable(last) === null ? 'calc' : 'chain'
  return null
}

// ---------- Twists ----------

export type Twist = 'rush' | 'double' | 'blitz' | 'chain' | 'flip'
export const TWISTS: Record<Twist, { title: string; say: string; cards: number }> = {
  rush: { title: 'TIME RUSH', say: 'Each right answer adds 2 seconds', cards: 5 },
  double: { title: 'DOUBLE POINTS', say: 'Every point counts twice', cards: 5 },
  blitz: { title: 'BLITZ', say: '3 seconds a card, or it slips away', cards: 3 },
  chain: { title: 'CHAIN', say: 'Each sum starts from your last answer', cards: 4 },
  flip: { title: 'UPSIDE DOWN', say: 'Tap the sum that makes it', cards: 4 },
}
export const BLITZ_MS = 3000

/** A twist every 7 to 10 cards after the warm-up, never the same one twice in a row. */
export function maybeTwist(dealt: number, lastAt: number, last: Twist | null, mix: boolean, rng: Rng): Twist | null {
  if (!mix || dealt < 6) return null
  if (dealt - lastAt < 7 + Math.floor(rng() * 4)) return null
  return pick(rng, (Object.keys(TWISTS) as Twist[]).filter(t => t !== last))
}

// ---------- Ramp and points ----------

/** How long a "quick" answer may take: true-or-false and bigger are taps, boss sums have two steps. */
export function targetMs(kind: Kind, level: number): number {
  const tap = kind === 'tf' || kind === 'bigger' || kind === 'sign' || kind === 'parity' || kind === 'last' || kind === 'estimate' || kind === 'which'
  const base = tap ? 1500 + 300 * (level - 1) : 2200 + 650 * (level - 1)
  return kind === 'boss' ? 2 * base : base
}

export const UP_FAST = 0.35
export const UP_SLOW = 0.1
export const DOWN = 0.9

export function ramp(level: number, kind: Kind, correct: boolean, ms: number, placing: boolean): number {
  if (!correct) return clamp(level - DOWN)
  const fast = ms <= targetMs(kind, Math.round(level))
  if (placing && fast) return clamp(Math.floor(level) + 1)
  return clamp(level + (fast ? UP_FAST : UP_SLOW))
}

/** Points for one right card: its level, times the combo, ×3 for a boss sum, ×2 during double points. */
export function points(level: number, run: number, kind: Kind, twist: Twist | null): number {
  return Math.round(level) * comboMult(run) * (kind === 'boss' ? 3 : 1) * (twist === 'double' ? 2 : 1)
}

/** How long a Remember-it card stays on screen: a little longer as the sums grow. */
export const flashMs = (level: number) => 1300 + 120 * Math.round(level)

// ---------- Clock ----------

export type Clock = 60 | 120 | 'bank'
export const BANK_START = 30000
export const BANK_GAIN = 2000
export const BANK_LOSS = 5000
export const startMs = (clock: Clock) => (clock === 'bank' ? BANK_START : clock * 1000)

// ---------- Ghost ----------

/** Your points over time in a run: one mark per card, for racing next time. */
export interface Mark { t: number; p: number }

/** The ghost's points at time t: the last mark at or before it. */
export function ghostAt(trail: Mark[], t: number): number {
  let p = 0
  for (const m of trail) { if (m.t <= t) p = m.p; else break }
  return p
}

/** Keep a trail small enough to save: at most `max` marks, always keeping the last. */
export function thin(trail: Mark[], max = 120): Mark[] {
  if (trail.length <= max) return trail
  const step = trail.length / (max - 1)
  const out: Mark[] = []
  for (let i = 0; i < max - 1; i++) out.push(trail[Math.floor(i * step)])
  out.push(trail[trail.length - 1])
  return out
}
