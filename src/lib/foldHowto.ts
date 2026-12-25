import type { Frame, HowToStep } from './howto'
import { lastNet, look, painted, TURNS, why, type Piece, type Sq, type View } from './fold'

/**
 * Fold's How to play: four self-playing steps on a few hand-picked nets. Tap
 * the net that makes the cube and it folds up and turns to match; tap a wrong
 * one and the fold shows why (two colours land opposite, or it comes out the
 * mirror way round, or on Hard a symbol points the wrong way). Once one net is
 * left it folds by itself, as in the game. Plain data, so
 * foldHowto.test.ts can replay every demo against the real rules. The board
 * that draws it is src/components/FoldHowTo.tsx.
 */

/** The hand points at a net: n0, n1, ... */
export type FoldTarget = `n${number}`

export type FoldDemo = {
  /** The cube to make. */
  view: View
  /** The nets on offer, by index into DEMO_NETS. */
  nets: readonly number[]
  /** The net being folded (an index into `nets`), or null. */
  pick: number | null
  /** 0 flat, 1 folded, 2 turned to match and judged. */
  phase: 0 | 1 | 2
  /** Nets already shown to be wrong, by index into `nets`. */
  crossed: readonly number[]
  /** Only one net is left, so it's ticked and folds by itself. */
  shown: boolean
  pi: 'focus' | 'party' | 'oops' | 'aha'
}

export type FoldStep = HowToStep<FoldDemo, FoldTarget>

const CROSS: Sq[] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]
const paint = (cs: number[], marks?: number[]) => cs.map((c, i) => ({ c, mark: marks ? marks[i] : null }))

/**
 * The demo's nets. RIGHT is a cross with pink in the middle, yellow above and
 * green to the right. MIRROR swaps green and blue, so it folds the mirror way
 * round. OPP puts pink and yellow two apart in a row: opposite faces. The last
 * two are RIGHT with symbols, and the same with the top symbol turned.
 */
export const DEMO_NETS: readonly Piece[] = [
  { sqs: CROSS, paint: paint([2, 4, 3, 1, 0, 5]) },
  { sqs: CROSS, paint: paint([2, 1, 3, 4, 0, 5]) },
  { sqs: [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]], paint: paint([0, 3, 1, 2, 4, 5]) },
  { sqs: CROSS, paint: paint([2, 4, 3, 1, 0, 5], [0, 1, 2, 3, 0, 1]) },
  { sqs: CROSS, paint: paint([2, 4, 3, 1, 0, 5], [1, 1, 2, 3, 0, 1]) },
]
export const [RIGHT, MIRROR, OPP, MARKED, MARK_OFF] = [0, 1, 2, 3, 4]

/** The cubes: the right net (plain or with symbols) seen straight on. */
export const PLAIN_VIEW = look(painted(DEMO_NETS[RIGHT]), TURNS[0].m)
export const MARKED_VIEW = look(painted(DEMO_NETS[MARKED]), TURNS[0].m)

/** How long a net takes to fold, then to turn and show its verdict, as on the page. */
export const FOLD_MS = 850, VERDICT_MS = 2200
const GLIDE = 650, TAP = 250, SETTLE = 900

/**
 * Writes a demo the way a player plays it: tap a net, watch it fold and turn.
 * Pi's mood and whether the net gets crossed out come from the real rules, so
 * a demo can't show a wrong net folding into the cube.
 */
export function foldScript(start: FoldDemo) {
  let d = start
  const frames: Frame<FoldDemo, FoldTarget>[] = []
  const push = (f: Frame<FoldDemo, FoldTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap net i: it folds, turns and is judged. A wrong one is then crossed out, and if that leaves one net, it folds by itself. */
    pick(i: number) {
      if (i < 0 || i >= d.nets.length || d.crossed.includes(i) || d.pick !== null || d.shown) throw new Error(`net ${i} can't be picked`)
      const ok = why(DEMO_NETS[d.nets[i]], d.view) === 'ok'
      push({ hand: `n${i}`, ms: GLIDE })
      push({ tap: true, set: { pick: i, phase: 0 }, ms: TAP })
      push({ set: { phase: 1 }, ms: FOLD_MS })
      push({ hand: null, set: { phase: 2, pi: ok ? 'party' : 'oops' }, ms: VERDICT_MS })
      if (ok) return s
      const crossed = [...d.crossed, i], last = lastNet(d.nets.length, crossed)
      if (last === null) { push({ set: { pick: null, phase: 0, crossed, pi: 'focus' }, ms: SETTLE }); return s }
      push({ set: { pick: last, phase: 0, crossed, shown: true, pi: 'aha' }, ms: SETTLE })
      push({ set: { phase: 1 }, ms: FOLD_MS })
      push({ set: { phase: 2 }, ms: VERDICT_MS })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const at = (view: View, nets: number[], crossed: number[] = []): FoldDemo => ({ view, nets, pick: null, phase: 0, crossed, shown: false, pi: 'focus' })
const step1 = foldScript(at(PLAIN_VIEW, [OPP, RIGHT])).pick(1).rest(600)
const step2 = foldScript(at(PLAIN_VIEW, [OPP, RIGHT, MIRROR])).pick(0).rest(900)
// The same three nets a moment later: ruling out the mirror leaves one, so it folds by itself.
const step3 = foldScript(at(PLAIN_VIEW, [OPP, RIGHT, MIRROR], [0])).pick(2).rest(900)
const step4 = foldScript(at(MARKED_VIEW, [MARK_OFF, MARKED])).pick(0).rest(900)

export const FOLD_HOWTO: FoldStep[] = [
  {
    caption: 'Tap the net that makes this cube',
    sub: 'It folds up and **turns** to show the same three sides.',
    start: step1.start, frames: step1.frames,
    still: { pick: 1, phase: 2, pi: 'party' },
  },
  {
    caption: 'A wrong net folds to show why',
    sub: '**Pink** and **yellow** land on opposite sides, so you could never see both.',
    start: step2.start, frames: step2.frames,
    still: { pick: 0, phase: 2, pi: 'oops' },
  },
  {
    caption: 'Check which way round it folds',
    sub: 'Mirror way round: **blue** lands on the right, not **green**. When one net is left, it folds _by itself_.',
    start: step3.start, frames: step3.frames,
    still: { pick: 2, phase: 2, pi: 'oops' },
  },
  {
    caption: 'On Hard, the symbols must match too',
    sub: 'Each symbol sits by one edge. Here the top one points the _wrong way_.',
    start: step4.start, frames: step4.frames,
    still: { pick: 0, phase: 2, pi: 'oops' },
  },
]
