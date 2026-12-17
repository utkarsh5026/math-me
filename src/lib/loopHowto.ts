import type { Frame, HowToStep } from './howto'
import { check, CROSS, hEdge, LINE, UNKNOWN, vEdge } from './loop'

/**
 * Loop's How to play: four self-playing steps (drawing rope, what a number
 * counts, ✕, closing the loop). Plain data, so loopHowto.test.ts can replay
 * every demo against the real rules: every drag step lays or lifts the rope
 * between two neighbouring dots, every tap cycles a gap the way the game does
 * (rope, ✕, empty), and the jar fills only on a real answer. The board that
 * draws it is src/components/LoopHowTo.tsx.
 */

/** The hand points at dots (d0, d1, ...) and at gaps between them (e0, e1, ...), numbered as in loop.ts. */
export type LoopTarget = `d${number}` | `e${number}`

export type LoopDemo = {
  /** One per edge: UNKNOWN, LINE or CROSS. */
  marks: readonly number[]
  /** The dot the finger is pressed on while dragging. */
  held: number | null
  /** The loop is closed and every number is right: the gumball rolls and the jar fills. */
  won: boolean
  pi: 'idle' | 'think' | 'oops' | 'cheer' | 'party'
}

export interface LoopBoard { w: number; h: number; clues: (number | null)[] }
export type LoopStep = HowToStep<LoopDemo, LoopTarget> & { board: LoopBoard }

const GLIDE = 650, PRESS = 350, STEP = 420, TAP = 600

export const dotT = (d: number): LoopTarget => `d${d}`
export const edgeT = (e: number): LoopTarget => `e${e}`
const edges = (b: LoopBoard) => (b.h + 1) * b.w + b.h * (b.w + 1)

/** The edge between two neighbouring dots (numbered r*(w+1)+c), or -1 if they aren't neighbours. */
export function between(b: LoopBoard, a: number, z: number): number {
  const W = b.w + 1, ra = Math.floor(a / W), ca = a % W, rz = Math.floor(z / W), cz = z % W
  if (ra === rz && Math.abs(ca - cz) === 1) return hEdge(b.w, ra, Math.min(ca, cz))
  if (ca === cz && Math.abs(ra - rz) === 1) return vEdge(b.w, b.h, Math.min(ra, rz), ca)
  return -1
}

/** What a tap on a gap turns it into: empty → rope → ✕ → empty, as in the game. */
export const cycle = (v: number) => (v === UNKNOWN ? LINE : v === LINE ? CROSS : UNKNOWN)

const blank = (b: LoopBoard): LoopDemo => ({ marks: Array(edges(b)).fill(UNKNOWN), held: null, won: false, pi: 'idle' })

/** Writes a demo the way a player plays: press a dot and drag through its neighbours, or tap a gap. */
function script(b: LoopBoard) {
  const frames: Frame<LoopDemo, LoopTarget>[] = []
  const marks: number[] = Array(edges(b)).fill(UNKNOWN)
  const after = (): Partial<LoopDemo> => {
    const won = check(b, marks).solved
    return { marks: marks.slice(), won, ...(won ? { pi: 'party' as const } : {}) }
  }
  const s = {
    /** Press `path[0]` and drag through the rest: each step lays rope, or lifts it if it's already there. */
    drag(path: number[], pi: Partial<Record<number, LoopDemo['pi']>> = {}) {
      frames.push({ hand: dotT(path[0]), ms: GLIDE }, { tap: true, set: { held: path[0] }, ms: PRESS })
      for (let k = 1; k < path.length; k++) {
        const e = between(b, path[k - 1], path[k])
        marks[e] = marks[e] === LINE ? UNKNOWN : LINE
        frames.push({ hand: dotT(path[k]), set: { held: path[k], ...after(), ...(pi[k] ? { pi: pi[k] } : {}) }, ms: STEP })
      }
      frames.push({ set: { held: null }, ms: 300 })
      return s
    },
    tap(e: number, pi?: LoopDemo['pi']) {
      marks[e] = cycle(marks[e])
      frames.push({ hand: edgeT(e), ms: GLIDE }, { tap: true, set: { ...after(), ...(pi ? { pi } : {}) }, ms: TAP })
      return s
    },
    look(set: Partial<LoopDemo>, ms: number) { frames.push({ hand: null, set, ms }); return s },
    rest(ms: number) { frames.push({ hand: null, ms }); return s },
    frames,
  }
  return s
}

const at = (b: LoopBoard, ...on: number[]) => { const m: number[] = Array(edges(b)).fill(UNKNOWN); on.forEach(e => { m[e] = LINE }); return m }

// All boards are 2×2: dots 0-8 row by row, gaps e0-e5 across and e6-e11 down.
/** The answer is the loop round the top row. */
const TOP: LoopBoard = { w: 2, h: 2, clues: [3, 3, 1, 1] }
/** The answer is the loop round the top-left square; the 0 keeps the loop away from its corner. */
const ZERO: LoopBoard = { w: 2, h: 2, clues: [null, null, 1, 0] }

export const LOOP_HOWTO: LoopStep[] = [
  {
    board: TOP,
    caption: 'Drag from dot to dot',
    sub: 'Rope follows your finger. Drag back over it to take it up.',
    start: blank(TOP),
    frames: script(TOP).drag([3, 0, 1, 2, 1]).rest(1600).frames,
    still: { marks: at(TOP, 6, 0), hand: dotT(1) },
  },
  {
    board: TOP,
    caption: 'Each number counts its sides',
    sub: 'A sweet smiles when the loop uses exactly that many of its sides.',
    start: blank(TOP),
    frames: script(TOP).drag([4, 3, 0, 1, 4, 1], { 3: 'cheer', 4: 'oops', 5: 'cheer' }).rest(1800).frames,
    still: { marks: at(TOP, 2, 6, 0), pi: 'cheer' },
  },
  {
    board: ZERO,
    caption: 'Tap a gap twice for ✕',
    sub: 'A **✕** means no rope here, like round a **0**. Tap again to clear it.',
    start: blank(ZERO),
    frames: script(ZERO).tap(3, 'oops').tap(3, 'idle').tap(10).tap(10).rest(1600).frames,
    still: { marks: (() => { const m = at(ZERO); m[3] = CROSS; m[10] = CROSS; return m })() },
  },
  {
    board: TOP,
    caption: 'Close one loop to win',
    sub: 'Get every number right. A wrong loop turns sour and costs a **star**.',
    start: blank(TOP),
    frames: script(TOP).drag([0, 1, 2, 5, 4, 3, 0]).rest(3000).frames,
    still: { marks: at(TOP, 0, 1, 8, 3, 2, 6), won: true, pi: 'party' },
  },
]
