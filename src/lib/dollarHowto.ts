import type { Frame, HowToStep } from './howto'

/**
 * The Dollar Game's How to play: three self-playing steps on four-villager
 * villages, smaller than any real board (those have five to seven): a tap
 * gives $1 down each line, get everyone out of debt in par, and from Medium
 * on some villages can't be done. Plain data, so dollarHowto.test.ts can
 * replay every demo against the real rules in src/lib/dollar.ts. The board
 * that draws it is src/components/DollarHowTo.tsx.
 */

/** The hand points at a villager (v0, v1, ...) or the "Can't be done" button. */
export type DollarTarget = `v${number}` | 'cant'

export type DollarDemo = {
  /** Everyone's money once the coins land; a negative amount is a debt. */
  money: readonly number[]
  /** The villager whose coins are in the air: their neighbours' amounts tick up when the coins land. */
  give: number | null
  taps: number
  /** Nobody is in debt and everyone cheers, or a right "Can't be done" and the money is added up. */
  end: 'won' | 'cant' | null
  pi: 'focus' | 'think' | 'party' | 'aha'
}

export type DollarStep = HowToStep<DollarDemo, DollarTarget> & {
  edges: readonly (readonly [number, number])[]
  /** The step shows taps and par, and cheers when nobody is in debt. */
  goal: boolean
  /** The step shows the "Can't be done" button. */
  cant?: boolean
}

const GLIDE = 650, FLY = 550, LAND = 500

/**
 * Writes a demo the way a player plays it: tap a villager, their coins fly
 * down each line, then land. Each tap gives the money it leads to; the test
 * checks it against the real rule.
 */
function script() {
  const frames: Frame<DollarDemo, DollarTarget>[] = []
  let taps = 0
  const b = {
    /** Villager v gives; `extra` lands with the coins (the win). */
    tap(v: number, money: number[], extra: Partial<DollarDemo> = {}) {
      frames.push({ hand: `v${v}`, ms: GLIDE }, { tap: true, set: { money, give: v, taps: ++taps }, ms: FLY }, { set: { give: null, ...extra }, ms: LAND })
      return b
    },
    claim(extra: Partial<DollarDemo>) { frames.push({ hand: 'cant', ms: 800 }, { tap: true, set: { end: 'cant', ...extra }, ms: 600 }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (money: number[]): DollarDemo => ({ money, give: null, taps: 0, end: null, pi: 'focus' })

export const DOLLAR_HOWTO: DollarStep[] = [
  {
    // Ada in the middle has three lines, Dee has one.
    edges: [[0, 1], [0, 2], [0, 3]], goal: false,
    caption: 'Tap a villager: $1 goes down each line',
    sub: 'Giving can take them below **$0**. That’s a debt.',
    start: at([1, 0, 0, 0]),
    frames: script().tap(0, [-2, 1, 1, 1]).tap(3, [-1, 1, 1, 0]).rest(1400).frames,
    still: { money: [-2, 1, 1, 1], taps: 1, hand: 'v0' },
  },
  {
    edges: [[0, 1], [0, 2], [0, 3], [1, 2]], goal: true,
    caption: 'Get everyone out of debt',
    sub: 'Fewest taps is **par**. Match it for 3 stars.',
    start: at([2, 1, -2, -1]),
    frames: script().tap(0, [-1, 2, -1, 0]).tap(1, [0, 0, 0, 0], { end: 'won', pi: 'party' }).rest(2400).frames,
    still: { money: [0, 0, 0, 0], taps: 2, end: 'won', pi: 'party' },
  },
  {
    edges: [[0, 1], [0, 2], [0, 3], [2, 3]], goal: true, cant: true,
    caption: 'From Medium, some villages can’t be done',
    sub: 'Spot _why_, then press **Can’t be done**. A wrong guess caps your stars at 2.',
    start: at([1, -2, 2, -2]),
    frames: script().tap(2, [2, -2, 0, -1]).tap(0, [-1, -1, 1, 0], { pi: 'think' }).rest(900).claim({ pi: 'aha' }).rest(2800).frames,
    still: { money: [-1, -1, 1, 0], taps: 2, end: 'cant', pi: 'aha' },
  },
]
