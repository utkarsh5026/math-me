import type { Frame, HowToStep } from './howto'
import { apply, type Move } from './curtain'

/**
 * Curtain's How to play: four self-playing steps (study, hide and Pi's trick,
 * a swap, the whole-row moves, and a blind sort with its reveal). Plain data, so
 * curtainHowto.test.ts can replay every demo against Curtain's real moves and
 * solver. The board that draws it is src/components/CurtainHowTo.tsx.
 */

export type CurtainTarget = 'hide' | 'reveal' | 'left' | 'rev' | 'right' | `swap${0 | 1 | 2}`

export type CurtainDemo = {
  row: number[]
  /** The cards are face down. */
  down: boolean
  /** The moves made so far, as the tape under the row shows them. */
  moves: Move[]
  /** Pi's trick so far: moves Pi made on the face-down cards (no tap, not on the tape). */
  trick: Move[]
  /** The stage is dark for Pi's trick, with a spotlight and a banner on `spot`, the move Pi just made. */
  stage: boolean
  spot: Move | null
  /** The reveal has landed on a sorted row: the cards go mint and hop. */
  ok: boolean
  wave: 'down' | 'reveal' | 'quick'
  pi: 'memorize' | 'focus' | 'smug' | 'party'
}

export type CurtainStep = HowToStep<CurtainDemo, CurtainTarget> & {
  /** What the step's board shows besides the cards. */
  hide?: true
  handles?: true
  rowMoves?: true
  reveal?: true
}

const GLIDE = 650, TAP = 700

const base = (row: number[], extra: Partial<CurtainDemo> = {}): CurtainDemo => ({ row, down: false, moves: [], trick: [], stage: false, spot: null, ok: false, wave: 'quick', pi: 'focus', ...extra })

/** Writes a demo the way a player plays it: point at a button, tap, and the row changes by that one move. */
function script(start: number[]) {
  const frames: Frame<CurtainDemo, CurtainTarget>[] = []
  let row = start, moves: Move[] = [], trick: Move[] = []
  const at = (m: Move): CurtainTarget => (m.k === 'swap' ? `swap${m.i}` as CurtainTarget : m.k)
  const b = {
    hide() { frames.push({ hand: 'hide', ms: GLIDE }, { tap: true, set: { down: true, wave: 'down', pi: 'focus' }, ms: 900 }); return b },
    move(m: Move) {
      row = apply(row, m); moves = [...moves, m]
      frames.push({ hand: at(m), ms: GLIDE }, { tap: true, set: { row, moves }, ms: TAP })
      return b
    },
    reveal() {
      frames.push({ hand: 'reveal', ms: GLIDE }, { tap: true, set: { down: false, wave: 'reveal' }, ms: 700 }, { hand: null, set: { ok: true, pi: 'party' }, ms: 600 })
      return b
    },
    /** Pi's trick: the lights go down, then each move lands on the face-down cards with no tap, then the lights come up. */
    trick(...ms: Move[]) {
      frames.push({ hand: null, set: { stage: true, pi: 'smug' }, ms: 700 })
      for (const m of ms) { row = apply(row, m); trick = [...trick, m]; frames.push({ hand: null, set: { row, trick, spot: m }, ms: 1300 }) }
      frames.push({ hand: null, set: { stage: false, spot: null, pi: 'focus' }, ms: 600 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const CURTAIN_HOWTO: CurtainStep[] = [
  {
    hide: true,
    caption: "Remember the row, then follow Pi's trick",
    sub: 'The cards turn face down and Pi does a quick trick on them. You sort **what the trick leaves**, from memory.',
    start: base([3, 4, 1, 2], { pi: 'memorize' }),
    frames: script([3, 4, 1, 2]).rest(1400).hide().trick({ k: 'rev' }).rest(1400).frames,
    still: { row: [2, 1, 4, 3], down: true, wave: 'down', trick: [{ k: 'rev' }], stage: true, spot: { k: 'rev' }, pi: 'smug' },
  },
  {
    handles: true,
    caption: 'Tap ⇄ to swap two neighbours',
    sub: 'Each ⇄ sits between two places and trades the cards in them.',
    start: base([2, 1, 4, 3]),
    frames: script([2, 1, 4, 3]).move({ k: 'swap', i: 0 }).move({ k: 'swap', i: 2 }).rest(1800).frames,
    still: { row: [1, 2, 4, 3], moves: [{ k: 'swap', i: 0 }], hand: 'swap2' },
  },
  {
    rowMoves: true,
    caption: 'Shift or Reverse moves the whole row',
    sub: 'A run going backwards is _one_ Reverse. A row that starts in the middle is a shift.',
    start: base([3, 2, 1, 4]),
    frames: script([3, 2, 1, 4]).move({ k: 'rev' }).move({ k: 'left' }).rest(1800).frames,
    still: { row: [4, 1, 2, 3], moves: [{ k: 'rev' }], hand: 'left' },
  },
  {
    handles: true, rowMoves: true, reveal: true,
    caption: 'Sort it face down, then reveal',
    sub: 'Fewest moves is **par**. Match it for 3 stars. One peek caps you at 2.',
    start: base([4, 3, 1, 2], { down: true, wave: 'down' }),
    frames: script([4, 3, 1, 2]).rest(500).move({ k: 'rev' }).move({ k: 'swap', i: 0 }).reveal().rest(2000).frames,
    still: { row: [1, 2, 3, 4], moves: [{ k: 'rev' }, { k: 'swap', i: 0 }], down: false, ok: true, pi: 'party' },
  },
]
