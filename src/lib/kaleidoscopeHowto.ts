import type { Frame, HowToStep } from './howto'
import { makeBoard, type Board, type PieceId } from './kaleidoscope'

/**
 * Kaleidoscope's How to play: four self-playing steps on the square window.
 * A mirror copies the tile; a second piece copies the copies; matching the
 * target in par; and a pinwheel that mirrors can't make. Plain data, so
 * kaleidoscopeHowto.test.ts can replay every tap against the real rules. The
 * sheet that draws it is src/components/KaleidoscopeHowTo.tsx.
 */

/** The hand points at a tray piece (p<piece>) or the Can't be done button. */
export type KaleidoscopeTarget = `p${PieceId}` | 'cant'

export type KaleidoscopeDemo = {
  placed: PieceId[]
  /** The window matches the target: the stars pop in and Pi cheers. */
  won: boolean
  /** A right "Can't be done": the tray marks the pieces that fit. */
  cant: boolean
  pi: 'focus' | 'think' | 'cheer' | 'aha'
}

export type KaleidoscopeStep = HowToStep<KaleidoscopeDemo, KaleidoscopeTarget> & {
  board: Board
  /** Show the target card and par. */
  goal?: boolean
}

const ALL: PieceId[] = ['m0', 'm1', 'm2', 'm3', 't1', 't2']
const START: KaleidoscopeDemo = { placed: [], won: false, cant: false, pi: 'focus' }
const GLIDE = 650, TAP = 500, LAND = 1100

/** Writes a demo the way a player plays it: each tap lays one tray piece, or presses Can't be done. */
function script() {
  const frames: Frame<KaleidoscopeDemo, KaleidoscopeTarget>[] = []
  let placed: PieceId[] = []
  const b = {
    lay(p: PieceId, extra: Partial<KaleidoscopeDemo> = {}) {
      placed = [...placed, p]
      frames.push({ hand: `p${p}`, ms: GLIDE }, { tap: true, set: { placed, ...extra }, ms: LAND })
      return b
    },
    cant() { frames.push({ hand: 'cant', ms: GLIDE }, { tap: true, set: { cant: true, pi: 'aha' }, ms: TAP }); return b },
    rest(ms: number, extra?: Partial<KaleidoscopeDemo>) { frames.push({ hand: null, set: extra, ms }); return b },
    frames,
  }
  return b
}

export const KALEIDOSCOPE_HOWTO: KaleidoscopeStep[] = [
  {
    board: makeBoard('Learn', 4, ['m2'], ALL),
    caption: 'A mirror copies the tile',
    sub: 'Tap a piece to lay it on the window. The copy is **flipped**.',
    start: START,
    frames: script().lay('m2').rest(2400).frames,
    still: { placed: ['m2'] },
  },
  {
    board: makeBoard('Learn', 4, ['m2', 'm0'], ALL),
    caption: 'Every piece copies every copy',
    sub: 'Two mirrors make **4** panes, and a half turn for free.',
    start: START,
    frames: script().lay('m2').lay('m0', { pi: 'think' }).rest(2400).frames,
    still: { placed: ['m2', 'm0'], pi: 'think' },
  },
  {
    board: makeBoard('Learn', 4, ['m0', 'm1'], ALL), goal: true,
    caption: 'Match the target in par',
    sub: 'Fewest pieces is **par**: match it for 3 stars.',
    start: START,
    frames: script().lay('m0').lay('m1', { won: true, pi: 'cheer' }).rest(2600).frames,
    still: { placed: ['m0', 'm1'], won: true, pi: 'cheer' },
  },
  {
    board: makeBoard('Easy', 4, ['t1'], ['m0', 'm2', 't2']), goal: true,
    caption: 'Mirrors flip the tile',
    sub: 'No flipped panes in the target? No mirror fits, so it **can\'t be done**.',
    start: START,
    frames: script().rest(1200, { pi: 'think' }).cant().rest(2800).frames,
    still: { cant: true, pi: 'aha' },
  },
]
