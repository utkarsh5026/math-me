import type { Frame, HowToStep } from './howto'
import { begin, judge, learn, lineFor, PROVE_LINE, type Board, type Know } from './liars'

/**
 * Liars' How to play: three self-playing steps on a row of three people (an
 * honest clue, a liar's clue flipped, and a mark the clues don't prove yet).
 * Plain data, so liarsHowto.test.ts can replay every demo against the real
 * checker: every mark that lands is proven, and the refused one isn't. The
 * board that draws it is src/components/LiarsHowTo.tsx.
 */

/** The hand points at a person (p0, p1, ...) or at a button of the choice that opens over them. */
export type LiarsTarget = `p${number}` | 'honest' | 'liar'

export type LiarsDemo = {
  /** Each person's mark: -1 unmarked, 0 honest, 1 liar. */
  marks: readonly number[]
  /** Who is marked, in the order they were proven (the start first), for the clue feed. */
  order: readonly number[]
  /** The Honest / Liar choice is open over this person. */
  pick: number | null
  /** Someone talking in a speech bubble: their line after a mark, or "Prove it!" to an unproven one. */
  say: { cell: number; kind: 'honest' | 'liar' | 'unproven'; text: string } | null
  pi: 'idle' | 'think' | 'aha' | 'cheer' | 'party'
}

export type LiarsStep = HowToStep<LiarsDemo, LiarsTarget> & { board: Board }

const GLIDE = 650, TAP = 500, SAY = 1300

const person = (i: number): LiarsTarget => `p${i}`
const row = (liars: boolean[], clues: Board['clues']): Board => ({ level: 'Learn', rows: 1, cols: 3, liars, clues, start: 0 })

/** Ada (honest) says Ben is a liar; Ben's clue is then false, so Cleo is a liar too. */
const FLIP = row([false, true, true], [{ k: 'is', t: 1, liar: true }, { k: 'is', t: 2, liar: false }, { k: 'is', t: 0, liar: true }])
/** Nobody has said anything about Ben until Cleo is proven honest. */
const WAIT = row([false, true, false], [{ k: 'is', t: 2, liar: false }, { k: 'same', a: 0, b: 2, same: false }, { k: 'is', t: 1, liar: true }])

/**
 * Writes a demo the way a player plays it: tap a person, then Honest or Liar.
 * The real checker decides each mark, so a demo can't show a mark the game
 * would refuse as if it landed. `marked` are people marked before the demo
 * starts, in order.
 */
function script(b: Board, marked: number[] = []) {
  let know: Know = begin(b), n = 0, order = [b.start, ...marked]
  for (const i of marked) know = learn(b, know, i, b.liars[i])
  const frames: Frame<LiarsDemo, LiarsTarget>[] = []
  const start: LiarsDemo = { marks: [...know.marks], order, pick: null, say: null, pi: 'idle' }
  const s = {
    mark(i: number, liar: boolean, pi: LiarsDemo['pi'] = 'cheer') {
      frames.push({ hand: person(i), ms: GLIDE }, { tap: true, set: { pick: i, say: null, pi: 'think' }, ms: TAP }, { hand: liar ? 'liar' : 'honest', ms: GLIDE })
      if (judge(know, i, liar) === 'right') {
        know = learn(b, know, i, liar)
        order = [...order, i]
        frames.push({ tap: true, set: { marks: [...know.marks], order, pick: null, say: { cell: i, kind: liar ? 'liar' : 'honest', text: lineFor(liar, n++) }, pi }, ms: SAY })
      } else frames.push({ tap: true, set: { pick: null, say: { cell: i, kind: 'unproven', text: PROVE_LINE }, pi: 'aha' }, ms: SAY })
      return s
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const step1 = script(FLIP).mark(1, true).rest(1600)
const step2 = script(FLIP, [1]).mark(2, true, 'party').rest(1800)
const step3 = script(WAIT).mark(1, true).mark(2, false).mark(1, true, 'party').rest(1800)

export const LIARS_HOWTO: LiarsStep[] = [
  {
    board: FLIP,
    caption: 'Honest people always tell the truth',
    sub: 'Ada is honest, so **Ben is a liar**. Tap Ben, then Liar.',
    start: step1.start, frames: step1.frames,
    still: { marks: [0, 1, -1], order: [0, 1], say: { cell: 1, kind: 'liar', text: lineFor(true, 0) }, pi: 'cheer', hand: 'liar' },
  },
  {
    board: FLIP,
    caption: 'Liars always lie, so flip their clue',
    sub: 'Ben says Cleo is honest. Flip it: **Cleo is a liar**.',
    start: step2.start, frames: step2.frames,
    still: { marks: [0, 1, 1], order: [0, 1, 2], say: { cell: 2, kind: 'liar', text: lineFor(true, 0) }, pi: 'party', hand: 'liar' },
  },
  {
    board: WAIT,
    caption: 'Mark someone only when clues prove it',
    sub: 'Nothing proves Ben yet. A wrong mark is a mistake: **none** earns 3 stars.',
    start: step3.start, frames: step3.frames,
    still: { marks: [0, -1, -1], order: [0], say: { cell: 1, kind: 'unproven', text: PROVE_LINE }, pi: 'aha', hand: 'liar' },
  },
]
