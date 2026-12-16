import type { Frame, HowToStep } from './howto'
import { begin, tap, type Board, type State } from './gateRunner'

/**
 * Gate Runner's How to play: three self-playing steps on tiny tracks (tap a
 * gate and the crowd changes; step one lane sideways at most; break the wall).
 * Plain data, so gateRunnerHowto.test.ts can replay every tap against the
 * game's own rules. The board that draws it is src/components/GateRunnerHowTo.tsx.
 */

/** The hand points at gate j on row r. */
export type GateTarget = `g${number}-${number}`

export type GateDemo = {
  board: Board
  s: State
  wall: 'up' | 'broken'
  /** Counts gates run through; each one replays the crowd's pop. */
  pulse: number
  pi: 'focus' | 'correct' | 'party'
}

export type GateStep = HowToStep<GateDemo, GateTarget>

const GLIDE = 420, TAP = 520

/**
 * Writes a demo the way a player plays: point at a gate, tap it. Every tap goes
 * through the game's own `tap`, so a demo can't show a move the game wouldn't
 * take; `smash` breaks the wall only if the crowd is big enough.
 */
export function script(start: GateDemo) {
  const frames: Frame<GateDemo, GateTarget>[] = []
  let d = start
  const set = (s: Partial<GateDemo>) => { d = { ...d, ...s }; return s }
  const b = {
    point(r: number, j: number, ms = GLIDE) { frames.push({ hand: `g${r}-${j}`, ms }); return b },
    tap(j: number) {
      const next = tap(d.board, d.s, j)
      if (!next) throw new Error(`demo taps a gate the game refuses: row ${d.s.r}, gate ${j}`)
      frames.push({ hand: `g${d.s.r}-${j}`, ms: GLIDE }, { tap: true, set: set({ s: next, pulse: d.pulse + 1, pi: 'correct' }), ms: TAP })
      return b
    },
    smash() {
      if (d.s.x < d.board.wall) throw new Error('demo smashes a wall the crowd is too small for')
      frames.push({ hand: null, set: set({ wall: 'broken', pi: 'party' }), ms: 1600 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const demo = (board: Board): GateDemo => ({ board, s: begin(board), wall: 'up', pulse: 0, pi: 'focus' })

/** Two lanes, three rows: + and × gates. */
export const BOARD_TAP: Board = { level: 'Easy', lanes: 2, start: 10, wall: 150, rows: [{ gates: [['+', 20], ['x', 2]] }, { gates: [['x', 3], ['+', 10]] }, { gates: [['+', 50], ['x', 2]] }] }
/** Three lanes: from the right lane, the ×3 on the left is two lanes away. */
export const BOARD_LANES: Board = { level: 'Medium', lanes: 3, start: 10, wall: 100, rows: [{ gates: [['+', 10], ['x', 2], ['+', 30]] }, { gates: [['x', 3], ['+', 20], ['+', 5]] }, { gates: [['+', 40], ['x', 2], ['+', 10]] }] }
/** Two rows to a wall of 100; +30 then ×3 makes 120, par. */
export const BOARD_WALL: Board = { level: 'Easy', lanes: 2, start: 10, wall: 100, rows: [{ gates: [['x', 2], ['+', 30]] }, { gates: [['x', 3], ['+', 10]] }] }

const S1 = demo(BOARD_TAP), S2 = demo(BOARD_LANES), S3 = demo(BOARD_WALL)
const after = (d: GateDemo, ts: number[]) => ts.reduce((s, j) => tap(d.board, s, j)!, d.s)

export const GATE_HOWTO: GateStep[] = [
  {
    caption: 'Tap a gate. Your crowd changes',
    sub: 'Your crowd runs through the gate you tap: **+20** adds 20, **×3** triples it.',
    start: S1,
    frames: script(S1).tap(0).tap(0).rest(1400).frames,
    still: { s: after(S1, [0, 0]), pulse: 2, hand: 'g1-0' },
  },
  {
    caption: 'Step one lane sideways, at most',
    sub: 'Gates two lanes away are _locked_. Every row is in view from the start.',
    start: S2,
    frames: script(S2).tap(2).point(1, 0, 900).tap(1).rest(1400).frames,
    still: { s: after(S2, [2]), pulse: 1, hand: 'g1-0' },
  },
  {
    caption: 'Break the wall at the top',
    sub: 'Reach the wall’s number to smash it. **Par**, the biggest crowd possible, earns 3 stars.',
    start: S3,
    frames: script(S3).tap(1).tap(0).smash().rest(600).frames,
    still: { s: after(S3, [1, 0]), pulse: 2, wall: 'broken', pi: 'party' },
  },
]
