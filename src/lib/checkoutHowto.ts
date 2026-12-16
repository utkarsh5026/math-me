import type { Frame, HowToStep } from './howto'
import { canFinish, CLAIM_PENALTY, dartByLabel, judge, type Dart, type Verdict } from './checkout'

/**
 * Checkout's How to play: four self-playing steps on the real board (throw
 * darts, finish on a double, bust, and a score that can't be done). Plain
 * data, so checkoutHowto.test.ts can replay every throw against the game's
 * own rules. The sheet that draws it is src/components/CheckoutHowTo.tsx.
 */

/** The hand points at a segment, by its dart's label ("d:T20"), or at the Can't be done button. */
export type CheckoutTarget = `d:${string}` | 'cant'

export type CheckoutDemo = {
  card: number
  /** Labels of the darts thrown so far. */
  darts: string[]
  /** How the card ended, once it has. */
  verdict: Verdict | 'proof' | null
  pi: 'focus' | 'correct' | 'cheer' | 'oops' | 'aha'
}

export type CheckoutStep = HowToStep<CheckoutDemo, CheckoutTarget>

const GLIDE = 480, TAP = 560

export const dartsOf = (d: CheckoutDemo): Dart[] => d.darts.map(l => dartByLabel(l)!)

/**
 * Writes a demo the way a player plays: point at a segment, throw. Every
 * throw goes through the game's own `judge`, so a demo can't throw after the
 * card has ended or show a verdict the game wouldn't give; `claim` only
 * proves a score that really has no checkout.
 */
export function script(start: CheckoutDemo) {
  const frames: Frame<CheckoutDemo, CheckoutTarget>[] = []
  let d = start
  const set = (s: Partial<CheckoutDemo>) => { d = { ...d, ...s }; return s }
  const b = {
    throw(label: string) {
      const dart = dartByLabel(label)
      if (!dart) throw new Error(`demo throws a dart that doesn't exist: ${label}`)
      if (d.verdict) throw new Error(`demo throws after the card ended (${d.verdict})`)
      const darts = [...d.darts, label]
      const verdict = judge(d.card, darts.map(l => dartByLabel(l)!))
      const pi = verdict === 'par' ? 'cheer' : verdict === 'bust' || verdict === 'noout' ? 'oops' : 'correct'
      frames.push({ hand: `d:${label}`, ms: GLIDE }, { tap: true, set: set({ darts, verdict, pi }), ms: TAP })
      return b
    },
    claim() {
      if (d.darts.length || canFinish(d.card)) throw new Error(`demo claims ${d.card} can't be done, but it can`)
      frames.push({ hand: 'cant', ms: GLIDE }, { tap: true, set: set({ verdict: 'proof', pi: 'aha' }), ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const demo = (card: number): CheckoutDemo => ({ card, darts: [], verdict: null, pi: 'focus' })

const S1 = demo(100), S2 = demo(60), S3 = demo(32), S4 = demo(169)

export const CHECKOUT_HOWTO: CheckoutStep[] = [
  {
    caption: 'Tap a segment to throw a dart',
    sub: 'Each dart comes off the score. The outer ring is a **double**, the middle ring a **treble**.',
    start: S1,
    frames: script(S1).throw('T20').throw('20').rest(1500).frames,
    still: { darts: ['T20', '20'], pi: 'correct', hand: 'd:20' },
  },
  {
    caption: 'Finish on exactly 0 with a double',
    sub: 'The last dart must be a double (the **Bull** counts). **Par** is the fewest darts possible.',
    start: S2,
    frames: script(S2).throw('20').throw('D20').rest(1700).frames,
    still: { darts: ['20', 'D20'], verdict: 'par', pi: 'cheer', hand: 'd:D20' },
  },
  {
    caption: 'Go below 0, or leave 1: bust',
    sub: 'A bust scores nothing, and the card is gone. _Leave yourself a double_.',
    start: S3,
    frames: script(S3).throw('T20').rest(1700).frames,
    still: { darts: ['T20'], verdict: 'bust', pi: 'oops', hand: 'd:T20' },
  },
  {
    caption: 'Some scores can’t be done in three',
    sub: `On Hard, tap **Can’t be done** to prove it. A wrong guess costs ${CLAIM_PENALTY} seconds.`,
    start: S4,
    frames: script(S4).claim().rest(2400).frames,
    still: { verdict: 'proof', pi: 'aha', hand: 'cant' },
  },
]
