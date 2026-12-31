import type { Frame, HowToStep } from './howto'
import { darkBoard, press } from './glow'

/**
 * Glow's How to play: two self-playing steps on a 3×3 board (how a tap flips
 * a light and its neighbours, then the goal and par). Plain data, so
 * glowHowto.test.ts can replay every demo against Glow's real rules. The
 * board that draws it is src/components/GlowHowTo.tsx.
 *
 * It teaches the rules only. That a second tap undoes the first, and how to
 * chase the lights down, is the strategy card's to show (principle 4).
 */

/** The hand points at a light by its index, read row by row. */
export type GlowTarget = `l${number}`

export type GlowDemo = {
  /** The lights: 1 awake, 0 asleep. */
  b: number[]
  /** The light just tapped, which plays the tap's sparks and faces. */
  last: number | null
  /** Taps so far. */
  taps: number
  /** Every light is asleep: the faces say "good job". */
  solved: boolean
}

export type GlowStep = HowToStep<GlowDemo, GlowTarget> & { n: number; showPar?: boolean }

const N = 3
const GLIDE = 650, TAP = 900
const at = (pos: number): GlowTarget => `l${pos}`
const dark = darkBoard(N)
const empty = (b: number[]): GlowDemo => ({ b, last: null, taps: 0, solved: false })

/**
 * Writes a demo the way a player plays: point at a light, tap it. Each tap
 * gives the board it leads to; the test checks it against `press`.
 */
function script() {
  const frames: Frame<GlowDemo, GlowTarget>[] = []
  let taps = 0
  const b = {
    tap(pos: number, board: number[], extra: Partial<GlowDemo> = {}) {
      frames.push({ hand: at(pos), ms: GLIDE }, { tap: true, set: { b: board, last: pos, taps: ++taps, ...extra }, ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

// Step 1: one light awake in the far corner (the game never deals an all-dark board). Tap the middle
// (a + shape wakes), then a corner (it wakes, its two awake neighbours nod off); the far corner never changes.
const first = dark.map((_, i) => (i === 8 ? 1 : 0))
const plus = press(first, N, 4)!
const plusCorner = press(plus, N, 0)!

// Step 2: two opposite corners' worth of lights. A 3×3 board has exactly one set of taps that clears it, here the two corners, so par is 2.
const goal = press(press(dark, N, 0)!, N, 8)!

export const GLOW_HOWTO: GlowStep[] = [
  {
    n: N,
    caption: 'Tap a window: it and its neighbours flip',
    sub: 'Awake ones nod off, sleeping ones wake. The pipes show who is joined.',
    start: empty(first),
    frames: script().tap(4, plus).tap(0, plusCorner).rest(1200).frames,
    still: { b: plus, hand: at(4) },
  },
  {
    n: N, showPar: true,
    caption: 'Put everybody to sleep',
    sub: 'Fewest taps is **par**. Match it for bonus XP.',
    start: empty(goal),
    frames: script().tap(0, press(goal, N, 0)!).tap(8, dark, { solved: true }).rest(2800).frames,
    still: { b: dark, taps: 2, solved: true },
  },
]
