/**
 * How to play: the rules of a puzzle shown, not told.
 *
 * Each step is a tiny board made from the puzzle's real pieces that plays
 * itself on a loop, with a ghost hand doing the taps, plus one short caption.
 * This file is the part with no UI: a demo script is a list of frames, and
 * playing it is a pure fold over them, so a puzzle's script can be replayed in
 * a test and checked against the puzzle's own rules (see pourHowto.test.ts).
 * The sheet that shows it is src/components/HowTo.tsx.
 */

/** One beat of a demo: move the hand (null hides it), tap, change the board, then wait `ms`. */
export type Frame<D, T extends string = string> = { hand?: T | null; tap?: true; set?: Partial<D>; ms: number }

/** What the demo shows at one moment: the board, where the hand points, and how many taps so far. */
export type Shot<D, T extends string = string> = { demo: D; hand: T | null; taps: number }

export type HowToStep<D, T extends string = string> = {
  /** The one line players read: what to do, in a few words. */
  caption: string
  /** One short supporting line. `**bold**` and `_italic_` are allowed (see rich). */
  sub: string
  /** The board before the first frame. */
  start: D
  frames: Frame<D, T>[]
  /** The single frame shown with reduced motion: the moment that explains the step best. */
  still: Partial<D> & { hand?: T }
}

/** Longest a caption may be, in words, so it reads at a glance. */
export const MAX_CAPTION_WORDS = 8
/** Fewest and most steps in a puzzle's How to play. */
export const STEP_RANGE = [2, 4] as const
/** Pause before a demo starts, and before it loops. */
export const LEAD_MS = 500
export const LOOP_MS = 900

export const begin = <D, T extends string>(start: D): Shot<D, T> => ({ demo: start, hand: null, taps: 0 })

/** The demo after one frame. Fields a frame doesn't mention carry over. */
export function advance<D, T extends string>(s: Shot<D, T>, f: Frame<D, T>): Shot<D, T> {
  return {
    demo: f.set ? { ...s.demo, ...f.set } : s.demo,
    hand: f.hand !== undefined ? f.hand : s.hand,
    taps: f.tap ? s.taps + 1 : s.taps,
  }
}

/** Every moment of a step in order: the start, then the state after each frame. */
export function replay<D, T extends string>(step: HowToStep<D, T>): Shot<D, T>[] {
  const out = [begin<D, T>(step.start)]
  for (const f of step.frames) out.push(advance(out[out.length - 1], f))
  return out
}

/** The reduced-motion picture of a step. */
export function stillShot<D, T extends string>(step: HowToStep<D, T>): Shot<D, T> {
  const { hand = null, ...rest } = step.still
  return { demo: { ...step.start, ...rest }, hand: hand as T | null, taps: 0 }
}

/** How long one loop of a step lasts, lead-in and pause included. */
export const loopMs = (step: HowToStep<unknown>) => LEAD_MS + step.frames.reduce((t, f) => t + f.ms, 0) + LOOP_MS

/** Whether a step follows the house rules: a short caption, a sub line, and a demo that taps something. */
export function stepProblems(step: HowToStep<unknown>): string[] {
  const p: string[] = []
  const words = step.caption.trim().split(/\s+/).filter(Boolean).length
  if (words === 0) p.push('no caption')
  if (words > MAX_CAPTION_WORDS) p.push(`caption has ${words} words (max ${MAX_CAPTION_WORDS})`)
  if (!step.sub.trim()) p.push('no sub line')
  if (!step.frames.some(f => f.tap)) p.push('the demo never taps')
  if (step.frames.some(f => !(f.ms > 0))) p.push('a frame has no duration')
  return p
}

/** The sheet opens by itself once: on a first visit to a puzzle the player hasn't played yet. */
export const autoOpen = (seen: boolean, played: boolean) => !seen && !played

export type Run = { text: string; bold?: true; italic?: true }

/** Splits `**bold**` and `_italic_` out of a sub line. Unclosed markers are kept as plain text. */
export function rich(s: string): Run[] {
  const out: Run[] = []
  const re = /\*\*(.+?)\*\*|_(.+?)_/g
  let at = 0
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) })
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], italic: true })
    at = m.index + m[0].length
  }
  if (at < s.length) out.push({ text: s.slice(at) })
  return out
}
