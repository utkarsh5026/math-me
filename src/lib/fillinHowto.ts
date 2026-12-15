import type { Frame, HowToStep } from './howto'

/**
 * Fill-in's How to play: three self-playing steps on one small real board
 * (pick a card and drop it in the gap that glows, a word that clashes with a
 * crossing letter bouncing back, and filling the last gaps). Plain data, so
 * fillinHowto.test.ts can replay every demo against the real rules in
 * fillin.ts. The board that draws it is src/components/FillinHowTo.tsx.
 */

/** The demo board's answer, as the real board maker would deal it. */
export const DEMO_ROWS = ['.b.l.', 'dates', '.t.a.', '.hint'] as const
/** Gap ids on that board (across top to bottom, then down left to right). */
export const GAP = { dates: 0, hint: 1, bath: 2, lean: 3 } as const

/** The hand points at a card in the hand, or at a gap on the grid. */
export type FillTarget = `card${string}` | `gap${number}`

export type FillDemo = {
  /** The word in each filled gap, by gap id. */
  placed: Record<number, string>
  /** The card picked up, or null. */
  card: string | null
  /** Squares that just clashed (they flash red and shake). */
  clash: number[]
  /** Counts bounces; each one shakes the clash squares again. */
  shake: number
  /** The gap a word last dropped into (its letters fall in), or null. */
  last: number | null
  pi: 'focus' | 'oops' | 'correct' | 'party'
}

export type FillStep = HowToStep<FillDemo, FillTarget>

const GLIDE = 420

/** Writes a demo the way a player plays: tap a card, then tap a gap. The test checks every move against the real rules. */
function script(placed: Record<number, string> = {}) {
  const frames: Frame<FillDemo, FillTarget>[] = []
  let now = { ...placed }, shake = 0
  const b = {
    pick(w: string) {
      frames.push({ hand: `card${w}`, ms: GLIDE }, { tap: true, set: { card: w, clash: [], pi: 'focus' }, ms: 700 })
      return b
    },
    drop(w: string, id: number, done = false) {
      now = { ...now, [id]: w }
      frames.push({ hand: `gap${id}`, ms: GLIDE }, { tap: true, set: { placed: now, card: null, clash: [], last: id, pi: done ? 'party' : 'correct' }, ms: 800 })
      return b
    },
    bounce(id: number, cells: number[]) {
      frames.push({ hand: `gap${id}`, ms: GLIDE }, { tap: true, set: { clash: cells, shake: ++shake, pi: 'oops' }, ms: 1000 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (placed: Record<number, string> = {}): FillDemo => ({ placed, card: null, clash: [], shake: 0, last: null, pi: 'focus' })

export const FILLIN_HOWTO: FillStep[] = [
  {
    caption: 'Pick a card, then tap a glowing gap',
    sub: 'Gaps it fits **light up**. A length only one word has is a sure start.',
    start: at(),
    frames: script().pick('dates').drop('dates', GAP.dates).rest(1400).frames,
    still: { placed: { [GAP.dates]: 'dates' }, last: GAP.dates, pi: 'correct' },
  },
  {
    caption: 'Crossing letters must match',
    sub: 'A word that disagrees **bounces back**. Nothing is lost.',
    start: at({ [GAP.dates]: 'dates' }),
    // hint down the left would put its i where dates has its a (row 2, column 2).
    frames: script({ [GAP.dates]: 'dates' }).pick('hint').bounce(GAP.bath, [6]).drop('hint', GAP.hint).rest(1200).frames,
    still: { card: 'hint', clash: [6], shake: 1, pi: 'oops' },
  },
  {
    caption: 'Fill every gap to finish',
    sub: 'Tap a placed word to **take it back**. Hold Hint for a sure move.',
    start: at({ [GAP.dates]: 'dates', [GAP.hint]: 'hint' }),
    frames: script({ [GAP.dates]: 'dates', [GAP.hint]: 'hint' }).pick('lean').drop('lean', GAP.lean).pick('bath').drop('bath', GAP.bath, true).rest(2000).frames,
    still: { placed: { [GAP.dates]: 'dates', [GAP.hint]: 'hint', [GAP.lean]: 'lean', [GAP.bath]: 'bath' }, last: GAP.bath, pi: 'party' },
  },
]
