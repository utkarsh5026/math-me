import type { Frame, HowToStep } from './howto'
import { BLANK, CROSS, FILL, type Cell } from './picture'
import type { Drawing } from './pictureArt'

/**
 * Picture logic's How to play: four self-playing steps on one tiny picture (a
 * number is a run, two numbers leave a gap, a long run always covers its
 * middle, match every line and it colours in). Plain data, so
 * pictureHowto.test.ts can replay every demo against the real rules. The board
 * that draws it is src/components/PictureHowTo.tsx.
 */

/** 5 wide and 3 high: smaller than any real board. Rows 4, 5 and "2 1". */
export const PUP: Drawing = { id: 'pup', name: 'a puppy', art: '.oooo\nooooo\nyy.y.' }
export const PUP_W = 5

/** The hand points at a cell (c0, c1, ...), the Cross tool, or the workbench's two buttons. */
export type PictureTarget = `c${number}` | 'cross' | 'left' | 'right'
export type PictureDemo = {
  cells: readonly Cell[]
  tool: typeof FILL | typeof CROSS
  /** Which end the workbench's bar is pushed to; null with the workbench shut. */
  bar: 'left' | 'right' | null
  won: boolean
  pi: 'focus' | 'correct' | 'party'
}
export type PictureStep = HowToStep<PictureDemo, PictureTarget>
type F = Frame<PictureDemo, PictureTarget>

const B = BLANK, X = CROSS, O = FILL
const put = (cells: readonly Cell[], at: readonly number[], v: Cell): Cell[] => cells.map((c, i) => (at.includes(i) ? v : c))
const start = (cells: readonly Cell[], more: Partial<PictureDemo> = {}): PictureDemo => ({ cells, tool: FILL, bar: null, won: false, pi: 'focus', ...more })

/** Press on the first cell and drag to the last, a cell at a time. */
function drag(cells: readonly Cell[], at: readonly number[], v: Cell, end: Partial<PictureDemo> = {}): F[] {
  return [
    { hand: `c${at[0]}`, ms: 650 },
    ...at.map((c, k): F => ({ hand: `c${c}`, ...(k ? {} : { tap: true as const }), set: { cells: put(cells, at.slice(0, k + 1), v), ...(k === at.length - 1 ? end : {}) }, ms: k === at.length - 1 ? 750 : 220 })),
  ]
}

const EMPTY: Cell[] = Array(15).fill(B)
const MIDDLE = [5, 6, 7, 8, 9]
const ONE = put(EMPTY, MIDDLE, O)
const COL = put(ONE, [1, 11], O)
const TWO = put(put(ONE, [10, 11], O), [13], O), TWO_X = put(TWO, [12], X)
const SURE = put(TWO, [1, 2, 3], O), DONE = put(SURE, [4], O)

export const PICTURE_HOWTO: PictureStep[] = [
  {
    caption: 'The number is how many in a row',
    sub: 'Drag to fill. Numbers on top work the same way, **going down**.',
    start: start(EMPTY),
    frames: [...drag(EMPTY, MIDDLE, O, { pi: 'correct' }), { hand: 'c1', ms: 650 }, { tap: true, set: { cells: put(ONE, [1], O), pi: 'focus' }, ms: 350 }, { hand: 'c11', ms: 450 }, { tap: true, set: { cells: COL, pi: 'correct' }, ms: 700 }, { hand: null, ms: 1300 }],
    still: { cells: ONE },
  },
  {
    caption: 'Two numbers? Leave a gap',
    sub: '**2 1** is a run of 2, then a run of 1. Mark empty cells with a **Cross**.',
    start: start(ONE),
    frames: [...drag(ONE, [10, 11], O), { hand: 'c13', ms: 550 }, { tap: true, set: { cells: TWO, pi: 'correct' }, ms: 700 }, { hand: 'cross', ms: 600 }, { tap: true, set: { tool: CROSS, pi: 'focus' }, ms: 400 }, { hand: 'c12', ms: 600 }, { tap: true, set: { cells: TWO_X }, ms: 600 }, { hand: null, ms: 1300 }],
    still: { cells: TWO_X, tool: CROSS },
  },
  {
    caption: 'The middle is always covered',
    sub: 'Tap a line’s numbers to get its **bars**. Push them both ways and see what stays put.',
    start: start(TWO, { bar: 'left' }),
    frames: [{ hand: 'right', ms: 800 }, { tap: true, set: { bar: 'right' }, ms: 900 }, { hand: 'left', ms: 500 }, { tap: true, set: { bar: 'left' }, ms: 900 }, { hand: 'right', ms: 400 }, { tap: true, set: { bar: 'right' }, ms: 800 }, ...drag(TWO, [1, 2, 3], O), { hand: null, ms: 1200 }],
    still: { bar: 'right', cells: SURE },
  },
  {
    caption: 'Match every line to see the picture',
    sub: 'A line that can’t fit its numbers any more is a **slip**. No slips earns 3 stars.',
    start: start(SURE),
    frames: [{ hand: 'c4', ms: 1100 }, { tap: true, set: { cells: DONE, won: true, pi: 'party' }, ms: 400 }, { hand: null, ms: 2400 }],
    still: { cells: DONE, won: true, pi: 'party' },
  },
]
