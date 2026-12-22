import type { Frame, HowToStep } from './howto'

/**
 * Slide's How to play: three self-playing steps. A 3×3 board with the gap in
 * the middle row shows a single slide and a whole line sliding at once; then
 * two 2×2 boards, smaller than any real one, are put back in order: one with
 * plain numbers, one with Maths sums. Plain data, so slideHowto.test.ts can
 * replay every demo against Slide's real rules. The board that draws it is
 * src/components/SlideHowTo.tsx.
 */

/** The hand points at a tile, by its value (t1, t2, ...). */
export type SlideTarget = `t${number}`

export type SlideDemo = {
  /** The board, row by row: tile values, 0 for the gap. */
  board: readonly number[]
  moves: number
  /** The tiles the last tap moved, nearest the gap first, so they slide like a train. */
  moved: readonly number[]
  /** Back in order: the tiles wave, the star tile drops in and Pi parties. */
  won: boolean
  pi: 'focus' | 'party'
}

export type SlideStep = HowToStep<SlideDemo, SlideTarget> & {
  n: number
  /** Maths tiles: each tile shows a sum (index = value) instead of its value. */
  sums?: readonly string[]
}

const GLIDE = 650, TAP = 750

/**
 * Writes a demo the way a player plays it: tap a tile in line with the gap.
 * Each tap gives the board it leads to; the tiles that moved, and the moves
 * (one per tile), are read off the change. The test checks it against the
 * real slide.
 */
function script(start: readonly number[]) {
  const frames: Frame<SlideDemo, SlideTarget>[] = []
  let board = start, moves = 0
  const b = {
    tap(v: number, next: readonly number[], extra: Partial<SlideDemo> = {}) {
      const gap = board.indexOf(0)
      const moved = board.filter((x, i) => x !== 0 && next[i] !== x).sort((p, q) => Math.abs(board.indexOf(p) - gap) - Math.abs(board.indexOf(q) - gap))
      moves += moved.length
      board = next
      frames.push({ hand: `t${v}`, ms: GLIDE }, { tap: true, set: { board: next, moves, moved, ...extra }, ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (board: readonly number[]): SlideDemo => ({ board, moves: 0, moved: [], won: false, pi: 'focus' })

const LINE = [4, 1, 2, 0, 5, 3, 7, 8, 6]
const PAIR = [3, 1, 0, 2]
const SUMS = [0, 2, 1, 3]

export const SLIDE_HOWTO: SlideStep[] = [
  {
    n: 3,
    caption: 'Tap a tile beside the gap to slide',
    sub: 'Tap one further along to slide the whole line: **one move per tile**.',
    start: at(LINE),
    frames: script(LINE).tap(4, [0, 1, 2, 4, 5, 3, 7, 8, 6]).tap(2, [1, 2, 0, 4, 5, 3, 7, 8, 6]).rest(1400).frames,
    still: { board: [1, 2, 0, 4, 5, 3, 7, 8, 6], moves: 3, moved: [1, 2], hand: 't2' },
  },
  {
    n: 2,
    caption: 'Put the tiles in order, gap last',
    sub: 'Each colour is a row. Your **Best** is your fewest moves.',
    start: at(PAIR),
    frames: script(PAIR).tap(3, [0, 1, 3, 2]).tap(1, [1, 0, 3, 2]).tap(2, [1, 2, 3, 0], { won: true, pi: 'party' }).rest(2400).frames,
    still: { board: [1, 2, 3, 0], moves: 3, moved: [2], won: true, pi: 'party' },
  },
  {
    n: 2, sums: ['', '9÷9', '√4', '√9'],
    caption: "On Maths, work out each tile's value",
    sub: 'Same rules: **√9** is tile 3. Stuck? **Show values**.',
    start: at(SUMS),
    frames: script(SUMS).tap(1, [1, 2, 0, 3]).tap(3, [1, 2, 3, 0], { won: true, pi: 'party' }).rest(2400).frames,
    still: { board: [1, 2, 3, 0], moves: 2, moved: [3], won: true, pi: 'party' },
  },
]
