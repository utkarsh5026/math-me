import type { Frame, HowToStep } from './howto'
import { TargetHand, doStep, type Op, type Step } from './targetHand'

/**
 * Make 24's How to play: three self-playing steps (tap two numbers and choose
 * how they go together, finish with all four at 24, and a fraction on the way).
 * Plain data, so targetHowto.test.ts can replay every demo against the real
 * hand (targetHand.ts) and the exact solver. The board that draws it is
 * src/components/TargetHowTo.tsx.
 *
 * It teaches the rules only. Working backwards from 24, and which division
 * makes a useful fraction, are the strategy card's to show (principle 4).
 */

/** The hand points at a lump, or at one of the ways two of them can go together. Lumps are 0 to 3, then 4, 5 and 6 as they are made. */
export type TargetTarget = `l${number}` | `w${Op}${number}`

export type TargetDemo = {
  /** The joins done so far. */
  joins: readonly Step[]
  /** The lump that was tapped, waiting for another. */
  picked: number | null
  /** Two lumps held together, waiting for a sign. */
  ask: readonly [number, number] | null
  /** All four weigh 24: the bell rings and Pi cheers. */
  solved: boolean
  /** Puzzles solved in a row, as the flame shows. */
  streak: number
  pi: 'wait' | 'think' | 'party'
}
export type TargetStep = HowToStep<TargetDemo, TargetTarget> & { nums: readonly number[] }

/** The real hand at one moment of a demo. */
export function handAt(nums: readonly number[], d: TargetDemo): TargetHand {
  const h = new TargetHand(nums)
  for (const j of d.joins) if (!doStep(h, j)) throw new Error(`can't join ${j.first} ${j.op} ${j.second}`)
  if (d.ask) h.touch(...d.ask); else h.pick(d.picked)
  return h
}

const GLIDE = 480, TAP = 420, JOIN = 900, SOLVE = 2400

/**
 * Writes a demo the way a player plays it: tap a lump, tap another, tap a way
 * they can go together. Every tap goes to the real hand, so a demo can't show
 * a move the game wouldn't take.
 */
export function targetScript(nums: readonly number[], start: TargetDemo) {
  let d = start
  const frames: Frame<TargetDemo, TargetTarget>[] = []
  const push = (f: Frame<TargetDemo, TargetTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap a lump. */
    lump(id: number) {
      const h = handAt(nums, d)
      if (d.ask || h.last || !h.find(id)) throw new Error(`lump ${id} can't be tapped`)
      h.tap(id)
      push({ hand: `l${id}`, ms: GLIDE }); push({ tap: true, set: h.ask ? { picked: null, ask: [h.ask.a.id, h.ask.b.id], pi: 'think' } : { picked: h.picked }, ms: TAP })
      return s
    },
    /** Tap a way the two can go together. The last one goes on the scale by itself. */
    way(op: Op, first: number) {
      if (!d.ask) throw new Error('nothing is held together')
      const second = d.ask[0] === first ? d.ask[1] : d.ask[0], h = handAt(nums, d)
      if (!h.join(op, first)) throw new Error(`no way ${op} from ${first}`)
      push({ hand: `w${op}${first}`, ms: GLIDE + 200 })
      push({ tap: true, set: { joins: [...d.joins, { op, first, second }], ask: null, solved: h.hit, streak: d.streak + +h.hit, pi: h.hit ? 'party' : 'wait' }, ms: h.hit ? SOLVE : JOIN })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

/** (5 − 1) × (4 + 2): step 1 makes the first bracket, step 2 the rest. */
export const HAND = [4, 1, 5, 2] as const
/** (5 − 1 ÷ 5) × 5 is 24/5 × 5: the bracket on its own is a fraction. */
export const FRACTION_HAND = [5, 1, 5, 5] as const

export const EMPTY: TargetDemo = { joins: [], picked: null, ask: null, solved: false, streak: 0, pi: 'wait' }
const five: Step = { op: '−', first: 2, second: 1 }, fifth: Step = { op: '÷', first: 1, second: 0 }, bracket: Step = { op: '−', first: 2, second: 4 }
const step1 = targetScript(HAND, EMPTY).lump(2).lump(1).way('−', 2).rest(1200)
const step2 = targetScript(HAND, { ...EMPTY, joins: [five] }).lump(0).lump(3).way('+', 0).lump(4).lump(5).way('×', 4).rest(600)
const step3 = targetScript(FRACTION_HAND, { ...EMPTY, joins: [fifth], streak: 1 }).lump(2).lump(4).way('−', 2).lump(5).lump(3).way('×', 5).rest(600)

export const TARGET_HOWTO: TargetStep[] = [
  {
    nums: HAND, caption: 'Squash two numbers into one',
    sub: 'Tap one and then another, or carry it over. Then pick **+ − ×** or **÷**.',
    start: step1.start, frames: step1.frames, still: { ask: [2, 1], pi: 'think', hand: 'w−2' },
  },
  {
    nums: HAND, caption: 'Use all four to make 24',
    sub: 'The last one hops on the scale. At **24** the bell rings.',
    start: step2.start, frames: step2.frames, still: { joins: [five, { op: '+', first: 0, second: 3 }, { op: '×', first: 4, second: 5 }], solved: true, streak: 1, pi: 'party' },
  },
  {
    nums: FRACTION_HAND, caption: 'Fractions along the way are fine',
    sub: '5 − 1/5 is **24/5**, and 24/5 × 5 is exactly 24.',
    start: step3.start, frames: step3.frames, still: { joins: [fifth, bracket], hand: 'l5' },
  },
]
