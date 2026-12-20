import type { Frame, HowToStep } from './howto'
import { evaluate, usesExactly } from './target'

/**
 * Make 24's How to play: three self-playing steps (tap numbers and signs and
 * watch the value, finish with all four numbers to make 24 and press Check,
 * and a fraction on the way). Plain data, so targetHowto.test.ts can replay
 * every demo against Make 24's real evaluator and exact solver. The board
 * that draws it is src/components/TargetHowTo.tsx.
 *
 * It teaches the rules only. Working backwards from 24, and which division
 * makes a useful fraction, are the strategy card's to show (principle 4).
 */

export type Sign = '+' | '−' | '×' | '÷' | '(' | ')'
export const SIGNS: readonly Sign[] = ['+', '−', '×', '÷', '(', ')']

/** The hand points at a number tile (n0 to n3), a sign key, or Check. */
export type TargetTarget = `n${number}` | `op${Sign}` | 'check'

export type TargetDemo = {
  /** Exactly what the expression box holds, as the page types it. */
  expr: string
  /** Check was pressed on a hit: the box glows and Pi cheers. */
  solved: boolean
  /** Puzzles solved in a row, as the flame shows. */
  streak: number
  pi: 'focus' | 'think' | 'aha' | 'party'
}

export type TargetStep = HowToStep<TargetDemo, TargetTarget> & { nums: readonly number[] }

/** What a tap adds to the expression, as the page's keypad does: a space only between two numbers. */
export const typed = (expr: string, s: string) => expr + (expr && /\d$/.test(expr) && /^\d/.test(s) ? ' ' : '') + s

/** The expression makes 24 and uses each number exactly once: Check lights up. */
export function hits(nums: readonly number[], expr: string) {
  const r = evaluate(expr)
  return r.ok && r.value[0] === 24 && r.value[1] === 1 && usesExactly(r.used, [...nums])
}

/**
 * Which tiles show as used, as the page works it out: the numbers in the
 * expression, each greying the last free tile that shows it (so a repeated
 * number greys its tiles from the right).
 */
export function usedTiles(nums: readonly number[], expr: string): boolean[] {
  const r = evaluate(expr)
  const left = [...nums]
  for (const u of r.ok ? r.used : (expr.match(/\d+/g) ?? []).map(Number)) { const k = left.indexOf(u); if (k >= 0) left.splice(k, 1) }
  return nums.map((n, i) => nums.slice(0, i + 1).filter(x => x === n).length > left.filter(x => x === n).length)
}

const GLIDE = 480, TAP = 380, SOLVE = 2400

/**
 * Writes a demo the way a player plays it: tap number tiles and sign keys,
 * then Check. A used tile can't be tapped again, the tile tapped is the one
 * that greys, and Check only solves when
 * the expression really makes 24 with every number once, so a demo can't
 * show a move the game wouldn't take.
 */
export function targetScript(nums: readonly number[], start: TargetDemo) {
  let d = start
  const frames: Frame<TargetDemo, TargetTarget>[] = []
  const push = (f: Frame<TargetDemo, TargetTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap number tile i. */
    num(i: number) {
      const expr = typed(d.expr, String(nums[i]))
      // The tile must be free, and the one the page greys for this tap (with a repeated number, the rightmost free one).
      if (d.solved || usedTiles(nums, d.expr)[i] || !usedTiles(nums, expr)[i]) throw new Error(`tile ${i} can't be tapped`)
      push({ hand: `n${i}`, ms: GLIDE }); push({ tap: true, set: { expr }, ms: TAP })
      return s
    },
    /** Tap a sign key. */
    sign(op: Sign) {
      if (d.solved) throw new Error('already solved')
      push({ hand: `op${op}`, ms: GLIDE }); push({ tap: true, set: { expr: typed(d.expr, op) }, ms: TAP })
      return s
    },
    /** A pause on a value worth reading, with Pi's look. */
    hold(ms: number, pi: TargetDemo['pi']) { push({ set: { pi }, ms }); return s },
    /** Tap Check, which only works on a hit. */
    check() {
      if (d.solved || !hits(nums, d.expr)) throw new Error(`${d.expr} doesn't make 24 with ${nums}`)
      push({ hand: 'check', ms: GLIDE + 200 }); push({ tap: true, set: { solved: true, streak: d.streak + 1, pi: 'party' }, ms: SOLVE })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

/** (5 − 1) × (4 + 2): step 1 types the first bracket, step 2 the rest. */
export const HAND = [4, 1, 5, 2] as const
/** (5 − 1 ÷ 5) × 5 is 24/5 × 5: the bracket on its own is a fraction. */
export const FRACTION_HAND = [5, 1, 5, 5] as const

const empty: TargetDemo = { expr: '', solved: false, streak: 0, pi: 'focus' }
const step1 = targetScript(HAND, empty).sign('(').num(2).sign('−').num(1).sign(')').hold(1400, 'think').rest(400)
const step2 = targetScript(HAND, { ...empty, expr: '(5−1)' }).sign('×').sign('(').num(0).sign('+').num(3).sign(')').hold(700, 'aha').check().rest(600)
// The 5s grey from the right, as on the page, so the hand taps the rightmost free one each time.
const step3 = targetScript(FRACTION_HAND, { ...empty, streak: 1 }).sign('(').num(3).sign('−').num(1).sign('÷').num(2).sign(')').hold(1400, 'think')
  .sign('×').num(0).hold(600, 'aha').check().rest(600)

export const TARGET_HOWTO: TargetStep[] = [
  {
    nums: HAND,
    caption: 'Tap numbers and signs in order',
    sub: 'The value so far shows below, and used numbers go grey.',
    start: step1.start, frames: step1.frames,
    still: { expr: '(5−1)', pi: 'think', hand: 'op)' },
  },
  {
    nums: HAND,
    caption: 'Use all four numbers to make 24',
    sub: 'Each one exactly once, then press **Check**.',
    start: step2.start, frames: step2.frames,
    still: { expr: '(5−1)×(4+2)', solved: true, streak: 1, pi: 'party' },
  },
  {
    nums: FRACTION_HAND,
    caption: 'Fractions along the way are fine',
    sub: 'The bracket makes **24/5**, and 24/5 × 5 is exactly 24.',
    start: step3.start, frames: step3.frames,
    still: { expr: '(5−1÷5)', pi: 'think', hand: 'op)' },
  },
]
