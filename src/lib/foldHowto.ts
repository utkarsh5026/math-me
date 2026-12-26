import type { Frame, HowToStep } from './howto'
import { allOn, deal, palNet, partFor, reopen, stick, wrongSquares, type Desk, type Part, type Round, type Side, type Sq } from './fold'

/**
 * Fold's How to play: four self-playing steps with one real pal. Stick a part
 * on, fold it up and it wakes; fold it wrong and it comes out silly, and what
 * was right stays on; on Hard, copy the picture. Plain data, made by playing
 * the real rules, so foldHowto.test.ts can replay every demo against them. The
 * board that draws it is src/components/FoldHowTo.tsx.
 */

/** The hand points at a sticker (t0, t1, …), a square of the net (s0, s1, …) or the Fold button. */
export type FoldTarget = `t${number}` | `s${number}` | 'fold'

export type FoldDemo = Desk & {
  round: Round
  /** The sticker picked up, by its place in the tray. */
  picked: number | null
  /** Folded up, so it's a box rather than flat paper. */
  folded: boolean
  /** The square a sticker last landed on, and how many have, so the paper dips each time. */
  bumped: readonly [number, number] | null
}
export type FoldStep = HowToStep<FoldDemo, FoldTarget>

/** The demo's net: a cross with the face in the middle, so the head is right above it and the bottom right below. */
const CROSS: Sq[] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]
export const [HEAD, LEFT, FACE, RIGHT, FEET, BACK] = [0, 1, 2, 3, 4, 5]
const NET = palNet(CROSS, FACE, 0)

/** A round on the demo's net with these stickers still to go on. */
export function demoRound(tray: Part[], hold: Side | null = null): Round {
  const parts = NET.place.map(at => partFor(at, hold))
  return { net: NET, parts, printed: parts.map(p => p === null || !tray.includes(p)), tray, hold }
}

/** How long a box takes to fold, land and wake up (or not), and how long it then stands there. */
export const FOLD_MS = 2500, SHOW_MS = 1900
const GLIDE = 600, TAP = 260, SETTLE = 700

/** Writes a demo the way a player plays it, with the game's own rules for every sticker and fold. */
export function foldScript(round: Round) {
  const start: FoldDemo = { ...deal(round), round, picked: null, folded: false, bumped: null }
  let d = start
  const frames: Frame<FoldDemo, FoldTarget>[] = []
  const push = (f: Frame<FoldDemo, FoldTarget>) => { frames.push(f); d = { ...d, ...f.set } }
  const s = {
    /** Tap a sticker, then the square it goes on. */
    stick(tray: number, to: number) {
      const next = d.folded ? null : stick(round, d, { tray }, to)
      if (!next) throw new Error(`sticker ${tray} can't go on square ${to}`)
      push({ hand: `t${tray}`, ms: GLIDE })
      push({ tap: true, set: { picked: tray }, ms: TAP })
      push({ hand: `s${to}`, ms: GLIDE })
      push({ tap: true, set: { ...next, picked: null, bumped: [to, (d.bumped?.[1] ?? 0) + 1] }, ms: SETTLE })
      return s
    },
    /** Tap Fold. A silly box flops open again, and what was right stays on. */
    fold() {
      if (d.folded || !allOn(d)) throw new Error("it can't fold yet")
      push({ hand: 'fold', ms: GLIDE })
      push({ tap: true, set: { folded: true }, ms: TAP })
      push({ hand: null, ms: FOLD_MS + SHOW_MS })
      if (wrongSquares(round, d).length) push({ set: { ...reopen(round, d), folded: false }, ms: SETTLE * 2 })
      return s
    },
    start, frames,
    /** The board as it stood at its last fold, for the picture shown with reduced motion. */
    still: (): Partial<FoldDemo> => { let at = start, up = start; for (const f of frames) { at = { ...at, ...f.set }; if (at.folded) up = at } return { on: up.on, tray: up.tray, folded: true } },
  }
  return s
}

const step1 = foldScript(demoRound(['top'])).stick(0, HEAD).fold()
const step2 = foldScript(demoRound(['back'])).stick(0, BACK).fold()
const step3 = foldScript(demoRound(['top', 'back', 'feet'])).stick(2, FEET).stick(1, HEAD).stick(0, BACK).fold()
const step4 = foldScript(demoRound(['side', 'hold'], 'right')).stick(1, RIGHT).stick(0, LEFT).fold()

export const FOLD_HOWTO: FoldStep[] = [
  {
    caption: 'Stick it on, then fold it up',
    sub: 'The square **above the face** folds back to become its head.',
    start: step1.start, frames: step1.frames, still: step1.still(),
  },
  {
    caption: 'Two squares from the face is its back',
    sub: 'Go **two in a straight line** and you are always on the other side.',
    start: step2.start, frames: step2.frames, still: step2.still(),
  },
  {
    caption: 'A wrong fold comes out silly',
    sub: 'No harm done: what was right **stays on**, and the rest comes back to you.',
    start: step3.start, frames: step3.frames, still: step3.still(),
  },
  {
    caption: 'On Hard, copy the picture',
    sub: 'One paw holds something. Fold it in your head to see **which side** is which.',
    start: step4.start, frames: step4.frames, still: step4.still(),
  },
]
