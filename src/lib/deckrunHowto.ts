import type { Frame, HowToStep } from './howto'
import { layCard, lineState, type Hand, type Placed } from './deckrun'

/**
 * Deck Run's How to play: three self-playing steps on the real table (lay
 * cards left to right, land exactly on the target and bank, and the best line
 * is par). Plain data, so deckrunHowto.test.ts can replay every card through
 * the game's own `layCard`. The sheet that draws it is
 * src/components/DeckRunHowTo.tsx.
 */

/** The hand points at a number card (`n0`), an operator card (`o0`) or the Bank button. */
export type DeckRunTarget = `n${number}` | `o${number}` | 'bank'

export type DeckRunDemo = {
  /** The cards dealt and the target. */
  deal: Hand
  line: Placed[]
  banked: boolean
  pi: 'focus' | 'correct' | 'cheer' | 'party'
}

export type DeckRunStep = HowToStep<DeckRunDemo, DeckRunTarget>

const GLIDE = 420, TAP = 520
const NONE = new Set<never>()

/**
 * Writes a demo the way a player plays: point at a card, tap it. Every card
 * goes through the game's own `layCard`, so a demo can't lay a card the game
 * would refuse, and `bank` only banks a line that lands on the target.
 */
export function script(start: DeckRunDemo) {
  const frames: Frame<DeckRunDemo, DeckRunTarget>[] = []
  let d = start
  const set = (s: Partial<DeckRunDemo>) => { d = { ...d, ...s }; return s }
  const lay = (kind: 'num' | 'op', i: number) => {
    const line = layCard(d.deal, d.line, NONE, { kind, i })
    if (!Array.isArray(line)) throw new Error(`demo lays a card the game refuses (${line})`)
    frames.push({ hand: `${kind === 'num' ? 'n' : 'o'}${i}`, ms: GLIDE }, { tap: true, set: set({ line }), ms: TAP })
  }
  const b = {
    num(i: number) { lay('num', i); return b },
    op(i: number) { lay('op', i); return b },
    bank(pi: DeckRunDemo['pi'] = 'correct') {
      if (!lineState(d.deal, d.line, NONE).exact) throw new Error('demo banks a line that misses the target')
      frames.push({ hand: 'bank', ms: GLIDE }, { tap: true, set: set({ banked: true, pi }), ms: TAP })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const demo = (deal: Hand): DeckRunDemo => ({ deal, line: [], banked: false, pi: 'focus' })

/** A small hand for the first two steps: 4 × 5 + 7 lands on 27. */
export const HAND_A: Hand = { nums: [4, 5, 7, 2, 9], ops: ['*', '+', '-'], target: 27 }
/** A hand whose best line uses four numbers and all three operators: 3 × 8 ÷ 4 + 6 = 12. */
export const HAND_B: Hand = { nums: [8, 4, 3, 6, 2], ops: ['+', '/', '*'], target: 12 }

const S1 = demo(HAND_A), S2 = demo(HAND_A), S3 = demo(HAND_B)

export const DECKRUN_HOWTO: DeckRunStep[] = [
  {
    caption: 'Lay cards left to right',
    sub: 'Number, operator, number. Each step works out the total so far: **4 × 5** makes 20.',
    start: S1,
    frames: script(S1).num(0).op(0).num(1).rest(1600).frames,
    still: { line: [{ kind: 'num', i: 0, v: 4 }, { kind: 'op', i: 0 }, { kind: 'num', i: 1, v: 5 }], hand: 'n1' },
  },
  {
    caption: 'Land exactly on the target, then bank',
    sub: 'Only an exact line can be **banked**. Every card in it scores, and lifts Pi towards the bell.',
    start: S2,
    frames: script(S2).num(0).op(0).num(1).op(1).num(2).bank().rest(3400).frames,
    still: { line: [{ kind: 'num', i: 0, v: 4 }, { kind: 'op', i: 0 }, { kind: 'num', i: 1, v: 5 }, { kind: 'op', i: 1 }, { kind: 'num', i: 2, v: 7 }], banked: true, pi: 'correct', hand: 'bank' },
  },
  {
    caption: 'Ring the bell: it hangs at par',
    sub: '**Par** is the best line in your hand. More and trickier cards score more.',
    start: S3,
    frames: script(S3).num(2).op(2).num(0).op(1).num(1).op(0).num(3).bank('party').rest(3400).frames,
    still: {
      line: [{ kind: 'num', i: 2, v: 3 }, { kind: 'op', i: 2 }, { kind: 'num', i: 0, v: 8 }, { kind: 'op', i: 1 }, { kind: 'num', i: 1, v: 4 }, { kind: 'op', i: 0 }, { kind: 'num', i: 3, v: 6 }],
      banked: true, pi: 'party', hand: 'bank',
    },
  },
]
