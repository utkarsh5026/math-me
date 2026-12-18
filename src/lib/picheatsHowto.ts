import type { Frame, HowToStep } from './howto'
import { answer, CAUGHT_LINE, full, jars, lineFor, score, solver, type Jar } from './picheats'

/**
 * Pi cheats' How to play: four self-playing steps on one small table (Pi hides
 * a word, Pi counts letters in place, a guess sorts the words into jars and Pi
 * keeps the worst, and the catch). Plain data, so picheatsHowto.test.ts can
 * replay every demo against the real rules: every number Pi says is the real
 * count, and the jar Pi keeps is the one the game's Pi would keep. The board
 * that draws it is src/components/PiCheatsHowTo.tsx.
 */

/** The hand points at a word on the table (w0, w1, ...). */
export type PiCheatsTarget = `w${number}`

export type PiCheatsDemo = {
  /** The words still in play, as a bitmask over the table. */
  mask: number
  /** A word lifted off the table ("maybe this one"). */
  lift: number | null
  /** A guess shown against Pi's word, letters in place lit: [guess, Pi's word]. */
  pair: readonly [number, number] | null
  /** Pi's answer, once said. */
  f: number | null
  /** The words in play sorted into jars by Pi's answer to the guess. */
  jars: readonly Jar[] | null
  /** The answer on the jar Pi keeps. */
  kept: number | null
  pi: 'smug' | 'think' | 'giggle' | 'shrug' | 'deflated'
  say: string
}

export type PiCheatsStep = HowToStep<PiCheatsDemo, PiCheatsTarget>

/** The demo table. */
export const TABLE = ['cake', 'cane', 'lake', 'lane', 'make', 'tape'] as const
const W: string[] = [...TABLE]
const LEN = W[0].length
const S = solver(W)
const at = (w: string) => W.indexOf(w)
const word = (i: number): PiCheatsTarget => `w${i}`
const GLIDE = 650

const idle = (mask = full(W.length), say = 'I picked one of these. Catch me!'): PiCheatsDemo =>
  ({ mask, lift: null, pair: null, f: null, jars: null, kept: null, pi: 'smug', say })

// Step 1: any word could be Pi's.
const s1: Frame<PiCheatsDemo, PiCheatsTarget>[] = [
  { hand: word(at('lake')), ms: GLIDE },
  { tap: true, set: { lift: at('lake'), pi: 'giggle', say: 'Maybe that one. Maybe not!' }, ms: 1300 },
  { hand: word(at('tape')), ms: GLIDE },
  { tap: true, set: { lift: at('tape'), pi: 'smug', say: 'Could be that one too.' }, ms: 1300 },
  { hand: null, set: { lift: null }, ms: 900 },
]

// Step 2: CAKE against LANE: A and E in place, so Pi says 2.
const G2 = at('cake'), P2 = at('lane'), F2 = score(W[G2], W[P2])
const s2: Frame<PiCheatsDemo, PiCheatsTarget>[] = [
  { hand: word(G2), ms: GLIDE },
  { tap: true, set: { pair: [G2, P2], pi: 'think', say: 'Let me count…' }, ms: 1100 },
  { set: { f: F2, pi: 'shrug', say: lineFor(F2, 0) }, ms: 1700 },
  { hand: null, ms: 800 },
]

// Step 3: guessing LANE sorts the table into jars; Pi keeps the one that helps you least.
const G3 = at('lane'), J3 = jars(W, full(W.length), G3), K3 = answer(W, S, full(W.length), G3, () => 0)
const s3: Frame<PiCheatsDemo, PiCheatsTarget>[] = [
  { hand: word(G3), ms: GLIDE },
  { tap: true, set: { jars: J3, pi: 'think', say: 'Let me sort these by my answer…' }, ms: 1300 },
  { set: { kept: K3.f, pi: 'giggle', say: `${lineFor(K3.f, 1)} (I may have swapped.)` }, ms: 1500 },
  { hand: null, set: { jars: null, kept: null, mask: K3.mask }, ms: 1500 },
]

// Step 4: one word left. Guess it and Pi is caught.
const LAST = at('make')
const s4: Frame<PiCheatsDemo, PiCheatsTarget>[] = [
  { hand: word(LAST), ms: GLIDE },
  { tap: true, set: { pair: [LAST, LAST], f: LEN, pi: 'deflated', say: CAUGHT_LINE }, ms: 2000 },
  { hand: null, ms: 600 },
]

export const PICHEATS_HOWTO: PiCheatsStep[] = [
  {
    caption: 'Pi hides one of these words',
    sub: 'Any word on the table could be it.',
    start: idle(), frames: s1,
    still: { lift: at('lake'), pi: 'giggle', say: 'Maybe that one. Maybe not!', hand: word(at('lake')) },
  },
  {
    caption: 'Pi counts your letters in the right spot',
    sub: 'CAKE against LANE: **A** and **E** match, so Pi says **2**.',
    start: idle(), frames: s2,
    still: { pair: [G2, P2], f: F2, pi: 'shrug', say: lineFor(F2, 0), hand: word(G2) },
  },
  {
    caption: 'Pi can swap words, but never lies',
    sub: 'Your guess sorts the words into jars. Pi keeps the **worst jar** for you.',
    start: idle(), frames: s3,
    still: { jars: J3, kept: K3.f, pi: 'giggle', say: `${lineFor(K3.f, 1)} (I may have swapped.)`, hand: word(G3) },
  },
  {
    caption: 'Corner Pi with one word left',
    sub: 'Then guess it. **Fewer guesses, more stars.**',
    start: idle(1 << LAST, 'Only one word fits now…'), frames: s4,
    still: { pair: [LAST, LAST], f: LEN, pi: 'deflated', say: CAUGHT_LINE, hand: word(LAST) },
  },
]
