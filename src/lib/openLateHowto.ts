import type { Frame, HowToStep } from './howto'
import type { Kind } from './shopkeeper'
import { countOf, FIRST_DAY, HEARTS, minus, toTill, ways, type Helper, type Order, type Till } from './openLate'

/**
 * Open late's How to play: three self-playing steps on the first day's queue
 * (serve somebody and leave enough for the rest; spend the only 1 and lose a
 * heart; pick a helper at night). Plain data, so openLateHowto.test.ts can
 * replay every tap against the real rules. The sheet that draws it is
 * src/components/OpenLateHowTo.tsx.
 */

/** The hand points at a coin ("c:5"), a button, or a helper on offer ("h:tea"). */
export type LateTarget = `c:${number}` | 'hand' | 'away' | `h:${Helper}`

export type LateDemo = {
  /** The queue, and how many of them are done with. */
  queue: readonly (Order & { kind: Kind; bill: number; paid: number })[]
  at: number
  till: Till
  /** Coins on the counter so far, in order. */
  given: number[]
  hearts: number
  /** How the last customer left, until the next one steps up. */
  mood: 'serve' | 'paid' | 'gone'
  /** The helpers on offer at night, and the one picked. Null while the shop is open. */
  offer: readonly Helper[] | null
  picked: Helper | null
}
export type LateStep = HowToStep<LateDemo, LateTarget>

const GLIDE = 420, TAP = 480

export const day = (offer: readonly Helper[] | null = null): LateDemo => ({
  queue: FIRST_DAY.queue.map(c => ({ change: c.paid - c.bill, wish: c.wish, kind: c.kind, bill: c.bill, paid: c.paid })),
  at: 0, till: FIRST_DAY.till, given: [], hearts: HEARTS, mood: 'serve', offer, picked: null,
})

/** Writes a demo the way a player plays. Every tap goes through the real rules, and a wrong one is refused. */
export function script(start: LateDemo) {
  const frames: Frame<LateDemo, LateTarget>[] = []
  let d = start
  const set = (s: Partial<LateDemo>) => { d = { ...d, ...s }; return s }
  const total = () => d.given.reduce((a, b) => a + b, 0)
  const b = {
    tap(v: number) {
      if (d.mood !== 'serve') throw new Error('demo taps a coin with nobody at the counter')
      if (countOf(minus(d.till, toTill(d.given)), v) === 0) throw new Error(`demo taps a coin the till doesn't have: ${v}`)
      if (total() + v > d.queue[d.at].change) throw new Error('demo gives too much')
      frames.push({ hand: `c:${v}`, ms: GLIDE }, { tap: true, set: set({ given: [...d.given, v] }), ms: TAP })
      return b
    },
    handOver() {
      if (total() !== d.queue[d.at].change) throw new Error('demo hands over the wrong change')
      frames.push({ hand: 'hand', ms: GLIDE }, { tap: true, set: set({ mood: 'paid', till: minus(d.till, toTill(d.given)) }), ms: 1100 })
      return b
    },
    /** Only somebody who really can't be served is sent away. */
    sendAway() {
      if (ways(d.queue[d.at], d.till).length) throw new Error('demo sends away a customer it could serve')
      frames.push({ hand: 'away', ms: GLIDE + 300 }, { tap: true, set: set({ mood: 'gone', hearts: d.hearts - 1 }), ms: 1500 })
      return b
    },
    next() { frames.push({ hand: null, set: set({ at: d.at + 1, given: [], mood: 'serve' }), ms: 800 }); return b },
    pick(h: Helper) {
      if (!d.offer?.includes(h)) throw new Error(`demo picks a helper that isn't offered: ${h}`)
      frames.push({ hand: `h:${h}`, ms: GLIDE + 300 }, { tap: true, set: set({ picked: h }), ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const S = day(), NIGHT = day(['tea', 'ones', 'three'])

export const LATE_HOWTO: LateStep[] = [
  {
    caption: 'Make the coins last all day',
    sub: 'Any coins will do if the change is right. 2 + 2 + 2 keeps the **1** for the next customer.',
    start: S,
    frames: script(S).rest(500).tap(2).tap(2).tap(2).handOver().next().tap(2).tap(1).handOver().rest(900).frames,
    still: { given: [2, 2, 2], hand: 'c:2' },
  },
  {
    caption: 'No coins left for someone? Lose a heart',
    sub: 'You gave 5 + 1, so nobody can make the **3**. Three hearts gone and the shop _closes_.',
    start: S,
    frames: script(S).tap(5).tap(1).handOver().next().sendAway().rest(1200).frames,
    still: { at: 1, till: minus(S.till, toTill([5, 1])), hand: 'away' },
  },
  {
    caption: 'Pick a helper every night',
    sub: 'More coins, or a tool to use **once a day**. Your shelf holds three. The days get harder.',
    start: NIGHT,
    frames: script(NIGHT).rest(500).pick('tea').rest(1800).frames,
    still: { picked: 'tea', hand: 'h:tea' },
  },
]
