import type { Frame, HowToStep } from './howto'
import { COINS, fits, judge, meets, type Kind, type Verdict, type Wish } from './shopkeeper'

/**
 * Shopkeeper's How to play: four self-playing steps at the real counter (tap
 * coins, one that's too much bouncing back, ending at par; Pip's wish for an
 * exact number of coins; a Moon market trap; and the Market where you work the
 * change out). Plain data, so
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
  /** Who's at the counter, and their wish if they have one. */
  kind: Kind
  wish: Wish | null
  /** Coins given so far, in order. */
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

export const demo = (coins: readonly number[], bill: number, paid: number, show = true, kind: Kind = 'plain', wish: Wish | null = null): ShopDemo =>
  ({ coins, bill, paid, show, kind, wish, given: [], bounced: null, bounces: 0, verdict: null, patience: 1 })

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
      if (d.wish?.k === 'count' ? d.given.length >= d.wish.n : d.wish?.k === 'no' && v === d.wish.coin) throw new Error(`demo gives a coin the customer won't take: ${v}`)
      const given = [...d.given, v]
      frames.push({ tap: true, set: set({ given, bounced: null, verdict: d.show ? judge(d.coins, change(), given, d.wish) : null }), ms: TAP })
      return b
    },
    handOver() {
      if (d.show) throw new Error('demo presses Hand over where the change hands itself over')
      const verdict = judge(d.coins, change(), d.given, d.wish)
      if (!verdict) throw new Error(meets(d.wish, d.given) ? 'demo hands over the wrong change' : 'demo hands over without meeting the wish')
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
const S1 = demo(COINS, 12, 20), S2 = demo(COINS, 4, 10, true, 'kid', { k: 'count', n: 4 }), S3 = demo(MOON, 4, 10), S4 = demo(COINS, 37, 50, false)

export const SHOP_HOWTO: ShopStep[] = [
  {
    caption: 'Give the change in the fewest coins',
    sub: 'That’s **par**. A coin that’s too much bounces back, and the bar is their _patience_.',
    start: S1,
    frames: script(S1).wait(0.9, 300).tap(5).tap(5).wait(0.75, 200).tap(2).wait(0.65, 200).tap(1).rest(1800).frames,
    still: { given: [5], bounced: 5, bounces: 1, patience: 0.9, hand: 'c:5' },
  },
  {
    caption: 'Some customers have a wish',
    sub: 'Pip wants **exactly 4 coins**, so 5 + 1 won’t do. Fill every slot.',
    start: S2,
    frames: script(S2).tap(2).tap(2).tap(1).tap(1).rest(2600).frames,
    still: { given: [2, 2, 1, 1], verdict: 'par', hand: 'c:1' },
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
