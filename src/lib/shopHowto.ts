import type { Frame, HowToStep } from './howto'
import { COINS, fits, judge, type Verdict } from './shopkeeper'

/**
 * Shopkeeper's How to play: four self-playing steps at the real counter (tap
 * coins, a coin that's too much bouncing back, par, a Moon market trap, and
 * the Market where you work the change out). Plain data, so
 * shopHowto.test.ts can replay every coin against the game's own rules. The
 * sheet that draws it is src/components/ShopHowTo.tsx.
 */

/** The hand points at a coin in the drawer ("c:5") or at the Hand over button. */
export type ShopTarget = `c:${number}` | 'hand'

export type ShopDemo = {
  coins: readonly number[]
  bill: number
  paid: number
  /** Whether the change is shown (every shop but the Market). */
  show: boolean
  /** Coins in the tray, in the order given. */
  given: number[]
  /** The last coin that bounced back, and how many have, so each bounce plays again. */
  bounced: number | null
  bounces: number
  verdict: Verdict | null
  /** The customer's patience, 1 to 0. */
  patience: number
}

export type ShopStep = HowToStep<ShopDemo, ShopTarget>

const GLIDE = 420, TAP = 520

export const demo = (coins: readonly number[], bill: number, paid: number, show = true): ShopDemo =>
  ({ coins, bill, paid, show, given: [], bounced: null, bounces: 0, verdict: null, patience: 1 })

/**
 * Writes a demo the way a player plays: point at a coin, tap it. Every coin
 * goes through the game's own rules: one that would give too much bounces
 * back where the change is shown, the exact change hands itself over there,
 * and in the Market only a right Hand over is shown.
 */
export function script(start: ShopDemo) {
  const frames: Frame<ShopDemo, ShopTarget>[] = []
  let d = start
  const set = (s: Partial<ShopDemo>) => { d = { ...d, ...s }; return s }
  const change = () => d.paid - d.bill
  const b = {
    tap(v: number) {
      if (!d.coins.includes(v)) throw new Error(`demo taps a coin this shop doesn't have: ${v}`)
      if (d.verdict) throw new Error('demo taps a coin after the change was handed over')
      frames.push({ hand: `c:${v}`, ms: GLIDE })
      if (d.show && !fits(change(), d.given, v)) {
        frames.push({ tap: true, set: set({ bounced: v, bounces: d.bounces + 1 }), ms: TAP })
        return b
      }
      const given = [...d.given, v]
      frames.push({ tap: true, set: set({ given, bounced: null, verdict: d.show ? judge(d.coins, change(), given) : null }), ms: TAP })
      return b
    },
    handOver() {
      if (d.show) throw new Error('demo presses Hand over where the change hands itself over')
      const verdict = judge(d.coins, change(), d.given)
      if (!verdict) throw new Error('demo hands over the wrong change')
      frames.push({ hand: 'hand', ms: GLIDE }, { tap: true, set: set({ verdict }), ms: TAP })
      return b
    },
    /** The customer's patience runs down while the hand thinks. */
    wait(patience: number, ms: number) { frames.push({ set: set({ patience }), ms }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const MOON = [1, 3, 4] as const
const S1 = demo(COINS, 12, 20), S2 = demo(COINS, 4, 20), S3 = demo(MOON, 4, 10), S4 = demo(COINS, 37, 50, false)

export const SHOP_HOWTO: ShopStep[] = [
  {
    caption: 'Tap coins to give the change',
    sub: 'A coin that’s **too much** bounces back. The exact change hands itself over.',
    start: S1,
    frames: script(S1).tap(5).tap(5).tap(1).tap(1).tap(1).rest(1700).frames,
    still: { given: [5], bounced: 5, bounces: 1, hand: 'c:5' },
  },
  {
    caption: 'Use the fewest coins: that’s par',
    sub: '**Par** is the fewest coins possible. The ring is their _patience_.',
    start: S2,
    frames: script(S2).wait(0.85, 300).tap(10).wait(0.7, 200).tap(5).wait(0.6, 200).tap(1).rest(1800).frames,
    still: { given: [10, 5, 1], verdict: 'par', patience: 0.6, hand: 'c:1' },
  },
  {
    caption: 'Odd coins? Biggest first can lose',
    sub: 'In the **Moon market**, 3 + 3 beats 4 + 1 + 1.',
    start: S3,
    frames: script(S3).tap(3).tap(3).rest(2400).frames,
    still: { given: [3, 3], verdict: 'par', hand: 'c:3' },
  },
  {
    caption: 'In the Market, work out the change',
    sub: 'Nothing is shown: take the bill from what they paid, then tap **Hand over**.',
    start: S4,
    frames: script(S4).tap(10).tap(2).tap(1).handOver().rest(1800).frames,
    still: { given: [10, 2, 1], verdict: 'par', hand: 'hand' },
  },
]
