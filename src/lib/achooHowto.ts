import type { Frame, HowToStep } from './howto'
import { room, run, type Setup } from './achoo'

/**
 * Achoo's How to play: three self-playing steps on one 3 × 3 board. Nudge a
 * creature; watch the chain, where the first sneeze moves the second creature
 * and a cake gets wet; then fix it with one nudge. Plain data, so
 * achooHowto.test.ts can replay every tap against the real rules in
 * src/lib/achoo.ts. The board that draws it is src/components/AchooHowTo.tsx.
 */

/** The hand points at a square (to pick a creature up, or nudge it there) or at the Achoo! button. */
export type AchooTarget = `c${number}` | 'go'

export type AchooDemo = {
  pos: readonly number[]
  sel: number | null
  nudges: number
  /** null while setting up. In the chain, sneeze k is in the air at 2k and has landed at 2k + 1. */
  beat: number | null
}
export type AchooStep = HowToStep<AchooDemo, AchooTarget> & { board: Setup; par: number; go: boolean; score: boolean }

/**
 *  .  .  .      The pig (1) faces right, the elephant (2) faces down.
 *  1> 2v .      Left alone, 1 blows 2 over to the right-hand column,
 *  .  .  *      and 2 sneezes on the cake.
 */
export const BOARD: Setup = { n: 3, pos: [3, 4], dir: [1, 2], cakes: [8], blocks: [] }

const GLIDE = 600, ACT = 700

/** Writes a demo the way a player plays it. An illegal move throws. */
export function achooScript(b: Setup, start: AchooDemo) {
  let d = start
  const frames: Frame<AchooDemo, AchooTarget>[] = []
  const push = (f: Frame<AchooDemo, AchooTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap a creature to pick it up. */
    pick(i: number) {
      push({ hand: `c${d.pos[i]}`, ms: GLIDE })
      push({ tap: true, set: { sel: i }, ms: ACT })
      return s
    },
    /** Tap the square beside the picked creature. */
    nudge(dir: number) {
      const to = d.sel === null || d.beat !== null ? null : room(b, d.pos, d.pos[d.sel], dir)
      if (to === null) throw new Error(`nudge ${dir} isn't allowed here`)
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { pos: d.pos.map((p, i) => (i === d.sel ? to : p)), nudges: d.nudges + 1 }, ms: ACT })
      return s
    },
    /** Tap Achoo! and let the whole chain play. */
    go() {
      push({ hand: 'go', ms: GLIDE })
      push({ tap: true, set: { sel: null, beat: 0 }, ms: ACT })
      for (let k = 1; k < 2 * b.pos.length; k++) push({ ...(k === 1 ? { hand: null } : {}), set: { beat: k }, ms: k % 2 ? ACT + 200 : ACT })
      return s
    },
    /** The hand lets go, with nobody picked up. */
    rest(ms: number) { push({ hand: null, set: { sel: null }, ms }); return s },
    start, frames,
  }
  return s
}

/** Whether the demo has reached the end of a chain that left every cake dry. */
export const solved = (b: Setup, d: AchooDemo) => d.beat === 2 * b.pos.length - 1 && run(b, d.pos).wet.length === 0

const START: AchooDemo = { pos: BOARD.pos, sel: null, nudges: 0, beat: null }

const step1 = achooScript(BOARD, START).pick(1).nudge(0).nudge(3).rest(900)
const step2 = achooScript(BOARD, START).go().rest(1600)
const step3 = achooScript(BOARD, START).pick(0).nudge(0).go().rest(2000)

export const ACHOO_HOWTO: AchooStep[] = [
  {
    board: BOARD, par: 1, go: false, score: false,
    caption: 'Tap a creature, then nudge it',
    sub: 'It keeps **facing the same way**. You can swipe it too.',
    start: step1.start, frames: step1.frames,
    still: { sel: 1, hand: 'c1' },
  },
  {
    board: BOARD, par: 1, go: true, score: false,
    caption: 'They sneeze in order, 1 first',
    sub: 'A sneeze **blows whoever it hits back a square**, and that can change the next one.',
    start: step2.start, frames: step2.frames,
    still: { beat: 3 },
  },
  {
    board: BOARD, par: 1, go: true, score: true,
    caption: 'Keep every cake dry',
    sub: 'Fewest nudges is **par**: match it for 3 stars. A wet cake caps the board at 2.',
    start: step3.start, frames: step3.frames,
    still: { pos: [0, 4], nudges: 1, beat: 3 },
  },
]
