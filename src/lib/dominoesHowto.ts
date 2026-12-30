import type { Frame, HowToStep } from './howto'
import type { Board, Domino } from './dominoes'

/**
 * Dominoes' How to play: three self-playing steps (lay a domino and lift it,
 * cover a board to win, and a board that can't be done, proved by marking it).
 * Plain data, so dominoesHowto.test.ts can replay every demo against the real
 * rules in src/lib/dominoes.ts. The board that draws it is
 * src/components/DominoesHowTo.tsx.
 */

export type DominoesTarget = `s${number}` | 'cant' | 'whole' | 'check'

export type DominoesDemo = {
  placed: Domino[]
  /** The square the hand is pressing, before it drags to the next one. */
  pending: number | null
  /** "Can't be done" was pressed: the area buttons show and squares can be marked. */
  marking: boolean
  marked: number[]
  /** The chessboard colours are painted in. */
  colours: boolean
  /** How far the proof's count has got (0 before it starts). */
  tally: number
  won: boolean
  proved: boolean
  pi: 'think' | 'party' | 'aha' | 'proud'
}

export type DominoesStep = HowToStep<DominoesDemo, DominoesTarget> & {
  /** The board, one string per row: `.` a square, `#` a hole. */
  rows: string[]
  /** The step shows "Can't be done" and the area buttons. */
  cant?: true
}

/** A board from rows of `.` and `#`. */
export const fromRows = (rows: readonly string[]): Board => ({ w: rows[0].length, h: rows.length, hole: rows.join('').split('').map(ch => ch === '#') })

const GLIDE = 600
/** One square of a proof counted, at the pace of the tray itself (see `prove` in src/components/dominoShow.ts). */
const COUNT = 160

export const blank = (extra: Partial<DominoesDemo> = {}): DominoesDemo => ({
  placed: [], pending: null, marking: false, marked: [], colours: false, tally: 0, won: false, proved: false, pi: 'think', ...extra,
})

/** Writes a demo the way a player plays it: press a square, drag to its neighbour, tap a domino to lift it. */
function script() {
  const frames: Frame<DominoesDemo, DominoesTarget>[] = []
  let placed: Domino[] = []
  const b = {
    lay(a: number, c: number) {
      placed = [...placed, [a, c]]
      frames.push(
        { hand: `s${a}`, ms: GLIDE },
        { tap: true, set: { pending: a }, ms: 260 },
        { hand: `s${c}`, set: { pending: null, placed }, ms: 520 },
      )
      return b
    },
    lift(a: number) {
      placed = placed.filter(d => d[0] !== a && d[1] !== a)
      frames.push({ hand: `s${a}`, ms: GLIDE }, { tap: true, set: { placed }, ms: 520 })
      return b
    },
    win() { frames.push({ hand: null, set: { won: true, pi: 'party' }, ms: 5600 }); return b },
    /** "Can't be done", the whole board marked, Check, then the count up to `count`. */
    claim(all: number[], count: number) {
      frames.push(
        { hand: 'cant', ms: GLIDE }, { tap: true, set: { marking: true, pi: 'aha' }, ms: 500 },
        { hand: 'whole', ms: GLIDE }, { tap: true, set: { marked: all }, ms: 600 },
        { hand: 'check', ms: GLIDE }, { tap: true, set: { marking: false, colours: true }, ms: 700 },
        { hand: null, ms: 200 },
      )
      for (let k = 1; k <= count; k++) frames.push({ set: { tally: k }, ms: COUNT })
      frames.push({ set: { proved: true, pi: 'proud' }, ms: 3400 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

// Step 1: a 2 × 3 board. Lay one domino, then lift it.
const TWO_BY_THREE = ['...', '...']
// Step 2: a 3 × 3 board with a corner gone. Four dominoes cover it.
const CORNER = ['#..', '...', '...']
const CORNER_LAYS: Domino[] = [[1, 2], [3, 6], [4, 5], [7, 8]]
// Step 3: two corners of a 2 × 3 gone, leaving a T. Three light squares, one dark: it can't be done.
const TEE = ['#.#', '...']
const TEE_SQUARES = [1, 3, 4, 5]

export const DOMINOES_HOWTO: DominoesStep[] = [
  {
    rows: TWO_BY_THREE,
    caption: 'Drag across two squares to lay a domino',
    sub: 'Tap a domino to pick it back up.',
    start: blank(),
    frames: script().rest(300).lay(0, 1).rest(700).lift(0).rest(500).frames,
    still: { placed: [[0, 1]], hand: 's1' },
  },
  {
    rows: CORNER,
    caption: 'Cover every square to win',
    sub: 'Holes stay empty. Your **best time** is kept for each level.',
    start: blank(),
    frames: CORNER_LAYS.reduce((s, [a, c]) => s.lay(a, c), script().rest(300)).win().frames,
    still: { placed: CORNER_LAYS, won: true, pi: 'party' },
  },
  {
    rows: TEE, cant: true,
    caption: "Can't be done? Mark it and check",
    sub: "Tap **Can't be done**, mark the squares that can't all be covered, then **Check**. Each wrong area costs a star.",
    start: blank(),
    frames: script().rest(300).lay(1, 4).rest(600).lift(1).claim(TEE_SQUARES, 3).frames,
    still: { marked: TEE_SQUARES, colours: true, tally: 3, proved: true, pi: 'proud' },
  },
]
