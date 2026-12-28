import type { Frame, HowToStep } from './howto'
import { canFinish, CLAIM_PENALTY, dartByLabel, judge, type Dart, type Verdict } from './checkout'

/**
 * Checkout's How to play: four self-playing steps with Pi's lift (darts bring
 * it down, a double opens the gate, no double doesn't, and a score that can't
 * be done). Plain data, so checkoutHowto.test.ts can replay every throw
 * against the game's own rules. The sheet that draws it is
 * src/components/CheckoutHowTo.tsx.
 */

/** The hand points at a segment, by its dart's label ("d:T20"), or at the Can't be done button. */
export type CheckoutTarget = `d:${string}` | 'cant'

export type CheckoutDemo = {
  card: number
  /** Labels of the darts thrown so far. */
  darts: string[]
  /** How the card ended, once it has. */
  verdict: Verdict | 'proof' | null
  /** The proof is up, once the lift has stuck. */
  why: boolean
}

export type CheckoutStep = HowToStep<CheckoutDemo, CheckoutTarget>

const GLIDE = 480, TAP = 800, STUCK = 1000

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
      frames.push({ hand: `d:${label}`, ms: GLIDE }, { tap: true, set: set({ darts, verdict }), ms: TAP })
      return b
    },
    claim() {
      if (d.darts.length || canFinish(d.card)) throw new Error(`demo claims ${d.card} can't be done, but it can`)
      frames.push({ hand: 'cant', ms: GLIDE }, { tap: true, set: set({ verdict: 'proof' }), ms: STUCK }, { hand: null, set: set({ why: true }), ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const demo = (card: number): CheckoutDemo => ({ card, darts: [], verdict: null, why: false })

const S1 = demo(58), S2 = demo(52), S3 = demo(27), S4 = demo(169)

export const CHECKOUT_HOWTO: CheckoutStep[] = [
  {
    caption: 'Every dart brings Pi down',
    sub: 'The score is how high the lift is. The outer ring counts **double**, the middle ring **three times**.',
    start: S1,
    frames: script(S1).throw('18').throw('T12').rest(1500).frames,
    still: { darts: ['18', 'T12'], hand: 'd:T12' },
  },
  {
    caption: 'A double is the key',
    sub: 'Land on **exactly 0** and make the last dart a **double**. **Par** is the fewest darts possible.',
    start: S2,
    frames: script(S2).throw('20').throw('D16').rest(1900).frames,
    still: { darts: ['20', 'D16'], verdict: 'par', hand: 'd:D16' },
  },
  {
    caption: 'No double, no key',
    sub: 'That’s a **bust**, and the card is gone. So is going _below 0_, or stopping at _1_.',
    start: S3,
    frames: script(S3).throw('20').throw('7').rest(2100).frames,
    still: { darts: ['20', '7'], verdict: 'bust', hand: 'd:7' },
  },
  {
    caption: 'Some scores can’t be done in three',
    sub: `On Hard, tap **Can’t be done** to prove it. A wrong guess costs ${CLAIM_PENALTY} seconds.`,
    start: S4,
    frames: script(S4).claim().rest(2400).frames,
    still: { verdict: 'proof', why: true, hand: 'cant' },
  },
]
