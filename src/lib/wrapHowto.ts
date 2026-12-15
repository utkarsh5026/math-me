import type { Frame, HowToStep } from './howto'
import { apply, isSolved, solvedBoard, type Move } from './wrap'

/**
 * Wrap's How to play: three self-playing steps (a slide wraps round, the goal
 * and par, "Can't be done"). Plain data, so wrapHowto.test.ts can replay every
 * demo against Wrap's real rules. The board that draws it is src/components/WrapHowTo.tsx.
 */

/** The arrows at the ends of each line (`row0+` slides row 1 right, `col2-` slides column 3 up), and the claim button. */
export type WrapTarget = `${'row' | 'col'}${0 | 1 | 2}${'+' | '-'}` | 'cant'

export type WrapDemo = {
  tiles: readonly number[]
  /** The slide that led to these tiles, so the board can glide the line in. */
  slid: Move | null
  moves: number
  /** A gumdrop's speech bubble. */
  say: { tile: number; text: string } | null
  /** Lines that just clicked into place, for the shine. */
  shine: string[]
  /** Everyone is home: the stars pop in. */
  glow: boolean
  /** How the gumdrops look: by themselves (smiling once home), all cheering, or all worried. */
  gums: 'auto' | 'cheer' | 'worried'
  pi: 'idle' | 'think' | 'cheer' | 'aha'
  cant: 'idle' | 'right'
}

export type WrapStep = HowToStep<WrapDemo, WrapTarget> & { n: 3; cant?: boolean }

export const N = 3
const GLIDE = 650, TAP = 700

/** The arrow the real game takes for a move. */
export const arrowFor = (m: Move): WrapTarget => `${m.axis}${m.index as 0 | 1 | 2}${m.k > 0 ? '+' : '-'}`

const row = (index: number, k: 1 | -1): Move => ({ axis: 'row', index, k })
const col = (index: number, k: 1 | -1): Move => ({ axis: 'col', index, k })
const from = (...ms: Move[]) => ms.reduce<readonly number[]>((b, m) => apply(b, N, m), solvedBoard(N))

const demo = (tiles: readonly number[]): WrapDemo => ({ tiles, slid: null, moves: 0, say: null, shine: [], glow: false, gums: 'auto', pi: 'idle', cant: 'idle' })

/** The gumdrop that goes round the edge when this line slides. */
function rider(tiles: readonly number[], m: Move) {
  const end = m.k > 0 ? N - 1 : 0
  return m.axis === 'row' ? tiles[m.index * N + end] : tiles[end * N + m.index]
}

/**
 * Writes a demo the way a player plays: tap the arrow at the end of a line and
 * the whole line slides one place. Each slide gives the tiles it leads to, so
 * the test can check it against the real rules.
 */
function script(start: readonly number[]) {
  const frames: Frame<WrapDemo, WrapTarget>[] = []
  let tiles = start, moves = 0
  const b = {
    /** `say` is what the gumdrop riding round the edge calls out. */
    slide(m: Move, to: readonly number[], say: string, extra: Partial<WrapDemo> = {}) {
      const who = rider(tiles, m)
      tiles = to
      frames.push({ hand: arrowFor(m), ms: GLIDE }, { tap: true, set: { tiles: to, slid: m, moves: ++moves, say: { tile: who, text: say }, ...extra }, ms: TAP })
      return b
    },
    claim(extra: Partial<WrapDemo>) { frames.push({ hand: 'cant', ms: 800 }, { tap: true, set: { cant: 'right', ...extra }, ms: TAP }); return b },
    /** Hand away; the last bubble stays up unless `extra` clears it. */
    rest(ms: number, extra: Partial<WrapDemo> = {}) { frames.push({ hand: null, ms, set: extra }); return b },
    frames,
  }
  return b
}

const MOVE_START = from(col(0, 1), row(2, 1), row(1, -1))
const GOAL_START = from(row(2, -1), row(1, -1))
const CANT_START = (() => { const t = [...solvedBoard(N)]; [t[0], t[1]] = [t[1], t[0]]; return t })()

const m1 = apply(MOVE_START, N, row(0, 1)), m2 = apply(m1, N, col(2, -1))
const g1 = apply(GOAL_START, N, row(1, 1)), g2 = apply(g1, N, row(2, 1))

export const WRAP_HOWTO: WrapStep[] = [
  {
    n: N,
    caption: 'Tap an arrow to slide a line',
    sub: 'Whoever falls off one edge comes back on the other. You can drag lines too.',
    start: demo(MOVE_START),
    frames: script(MOVE_START).slide(row(0, 1), m1, 'Wheee!').rest(700).slide(col(2, -1), m2, 'Round I go!').rest(1000).rest(600, { say: null }).frames,
    still: { tiles: m1, slid: row(0, 1), moves: 1, say: { tile: rider(MOVE_START, row(0, 1)), text: 'Wheee!' }, hand: 'row0+' },
  },
  {
    n: N,
    caption: 'Get every gumdrop home',
    sub: 'Colour is the row, the number is the spot. Fewest moves is **par**: match it for 3 stars.',
    start: demo(GOAL_START),
    frames: script(GOAL_START)
      .slide(row(1, 1), g1, 'Home!', { shine: ['row1'] })
      .rest(500, { say: null })
      .slide(row(2, 1), g2, 'Hooray!', { shine: ['row2'], glow: isSolved(g2), gums: 'cheer', pi: 'cheer' })
      .rest(1400).rest(1000, { say: null }).frames,
    still: { tiles: g2, moves: 2, glow: true, gums: 'cheer', pi: 'cheer' },
  },
  {
    n: N, cant: true,
    caption: "Some boards can't be done",
    sub: "Spot _why_, then press **Can't be done**. A wrong guess caps your stars at 2.",
    start: { ...demo(CANT_START), pi: 'think' },
    frames: script(CANT_START).rest(900).claim({ gums: 'worried', pi: 'aha' }).rest(3200).frames,
    still: { cant: 'right', gums: 'worried', pi: 'aha' },
  },
]
