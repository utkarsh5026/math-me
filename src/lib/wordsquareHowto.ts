import type { Frame, HowToStep } from './howto'

/**
 * Word square's How to play: three self-playing steps on one small real board
 * (tap a tile then a square, a row that isn't a word wobbling until another
 * tile is swapped in, and filling the last squares). Plain data, so
 * wordsquareHowto.test.ts can replay every demo against the real rules in
 * wordsquare.ts. The board that draws it is src/components/WordSquareHowTo.tsx.
 */

/** The demo board's answer and the squares given, as the real board maker would deal it. */
export const DEMO_ROWS = ['cat', 'ago', 'pen'] as const
export const DEMO_GIVEN = [0, 2, 4] as const
/** Every word the demo spells, across and down. The How to play judges lines with just these. */
export const DEMO_WORDS = ['cat', 'ago', 'pen', 'cap', 'age', 'ton'] as const
/** The tray tiles by index (the tray is A to Z: a a e n o p). */
export const TILE = { a1: 0, a2: 1, e: 2, n: 3, o: 4, p: 5 } as const

/** The hand points at a tray tile or a square. */
export type SqTarget = `tile${number}` | `cell${number}`

export type SqDemo = {
  /** Which tray tile sits on each square. */
  placed: Record<number, number>
  /** The tile picked up, or null. */
  sel: number | null
  /** Counts lines that turned out not to be words; each one wobbles. */
  shake: number
  /** The square a tile last landed on, or null. */
  last: number | null
  pi: 'focus' | 'oops' | 'correct' | 'party'
}

export type SqStep = HowToStep<SqDemo, SqTarget>

const GLIDE = 420

/** Writes a demo the way a player plays: tap a tile, then a square. The test checks every move against the real rules. */
function script(placed: Record<number, number> = {}) {
  const frames: Frame<SqDemo, SqTarget>[] = []
  let now = { ...placed }, shake = 0
  const b = {
    pick(t: number) {
      frames.push({ hand: `tile${t}`, ms: GLIDE }, { tap: true, set: { sel: t, pi: 'focus' }, ms: 650 })
      return b
    },
    put(t: number, cell: number, pi: SqDemo['pi'] = 'correct') {
      now = { ...now, [cell]: t }
      frames.push({ hand: `cell${cell}`, ms: GLIDE }, { tap: true, set: { placed: now, sel: null, last: cell, pi, ...(pi === 'oops' ? { shake: ++shake } : {}) }, ms: pi === 'oops' ? 1100 : 750 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (placed: Record<number, number> = {}): SqDemo => ({ placed, sel: null, shake: 0, last: null, pi: 'focus' })

const AFTER_1 = { 1: TILE.a1 }
const AFTER_2 = { ...AFTER_1, 3: TILE.a2, 5: TILE.o }

export const WORDSQUARE_HOWTO: SqStep[] = [
  {
    caption: 'Tap a tile, then a square',
    sub: 'A row or column that spells a word turns **green**.',
    start: at(),
    frames: script().pick(TILE.a1).put(TILE.a1, 1).rest(1400).frames,
    still: { placed: AFTER_1, last: 1, pi: 'correct' },
  },
  {
    caption: 'A line that isn’t a word wobbles',
    sub: 'Drop another tile on a square to **swap** them.',
    start: at(AFTER_1),
    // n makes the middle row agn; o swaps in for it and makes ago.
    frames: script(AFTER_1).pick(TILE.a2).put(TILE.a2, 3, 'focus').pick(TILE.n).put(TILE.n, 5, 'oops').pick(TILE.o).put(TILE.o, 5).rest(1200).frames,
    still: { placed: { ...AFTER_1, 3: TILE.a2, 5: TILE.n }, last: 5, shake: 1, pi: 'oops' },
  },
  {
    caption: 'Every row and column a word',
    sub: 'Tap a placed tile to take it back. **Hold** for a hint.',
    start: at(AFTER_2),
    frames: script(AFTER_2).pick(TILE.p).put(TILE.p, 6).pick(TILE.e).put(TILE.e, 7).pick(TILE.n).put(TILE.n, 8, 'party').rest(2000).frames,
    still: { placed: { ...AFTER_2, 6: TILE.p, 7: TILE.e, 8: TILE.n }, last: 8, pi: 'party' },
  },
]
