import type { Frame, HowToStep } from './howto'
import { passes, type Trio } from './rule'

/**
 * Rule's How to play: three self-playing steps (try any trio, try to prove
 * yourself wrong, then take over the door). Plain data, so ruleHowto.test.ts
 * can replay every demo against the real rules. The board that draws it is
 * src/components/RuleHowTo.tsx. The hidden rule in every demo is "Going up".
 */

export const DEMO_RULE = 'up'

export type RuleTarget = `d${number}` | 'try' | 'in' | 'out'

/** A trio being answered: at the doorman (ask), then walking in or away (go). */
export type RuleFly = { id: number; t: Trio; ok: boolean; stage: 'ask' | 'go' }

export type RuleDemo = {
  trio: Trio
  /** The digit the next key changes. */
  sel: number
  fly: RuleFly | null
  /** You're on the door: the buttons are Turn away and Let in. */
  proving: boolean
  /** Trios answered so far, with what the rule said. */
  log: { t: Trio; ok: boolean }[]
}

export type RuleStep = HowToStep<RuleDemo, RuleTarget>

const GLIDE = 420, TAP = 330

const base = (trio: Trio, extra: Partial<RuleDemo> = {}): RuleDemo => ({ trio, sel: 0, fly: null, proving: false, log: [], ...extra })

/** Writes a demo the way a player plays: type digits, try the trio, or judge it at the door. */
function script(from: RuleDemo) {
  const frames: Frame<RuleDemo, RuleTarget>[] = []
  let { trio, sel, log } = from, id = 0
  const answer = (hand: RuleTarget, ask: boolean) => {
    const ok = passes(DEMO_RULE, trio), fly = { id: ++id, t: trio, ok }
    log = [...log, { t: trio, ok }]
    frames.push({ hand, ms: GLIDE }, { tap: true, set: { fly: { ...fly, stage: ask ? 'ask' : 'go' } }, ms: ask ? 600 : 1000 })
    if (ask) frames.push({ hand: null, set: { fly: { ...fly, stage: 'go' } }, ms: 1000 })
  }
  const b = {
    type(t: Trio) {
      for (const v of t) {
        trio = trio.map((x, i) => (i === sel ? v : x)) as unknown as Trio
        sel = (sel + 1) % 3
        frames.push({ hand: `d${v}`, ms: GLIDE }, { tap: true, set: { trio, sel }, ms: TAP })
      }
      return b
    },
    tryIt() { answer('try', true); frames.push({ set: { fly: null, log }, ms: 500 }); return b },
    /** Judge the trio at the door, always rightly; `next` is who comes up after it. */
    judge(next: Trio) {
      answer(passes(DEMO_RULE, trio) ? 'in' : 'out', false)
      trio = next
      frames.push({ hand: null, set: { fly: null, log, trio }, ms: 700 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const TRY = base([2, 4, 6])
const WRONG = base([3, 5, 7], { log: [{ t: [2, 4, 6], ok: true }] })
const DOOR = base([2, 5, 8], { proving: true })

export const RULE_HOWTO: RuleStep[] = [
  {
    caption: 'Try any three numbers',
    sub: 'A hidden rule decides who gets in. Bruno just says _yes_ or _no_.',
    start: TRY,
    frames: script(TRY).rest(400).tryIt().type([6, 4, 2]).tryIt().rest(1200).frames,
    still: { trio: [6, 4, 2], log: [{ t: [2, 4, 6], ok: true }, { t: [6, 4, 2], ok: false }] },
  },
  {
    caption: 'Try to prove yourself wrong',
    sub: 'Think it’s _up by 2_? Then try one that isn’t. It got in, so it’s **not** that.',
    start: WRONG,
    frames: script(WRONG).rest(400).tryIt().type([1, 2, 9]).tryIt().rest(1500).frames,
    still: { trio: [1, 2, 9], log: [{ t: [2, 4, 6], ok: true }, { t: [3, 5, 7], ok: true }, { t: [1, 2, 9], ok: true }] },
  },
  {
    caption: 'Know it? Take over the door',
    sub: 'Judge **6** tricky trios to prove it. A wrong call costs a star.',
    start: DOOR,
    frames: script(DOOR).rest(500).judge([7, 3, 1]).judge([4, 4, 9]).rest(1200).frames,
    still: { trio: [7, 3, 1], log: [{ t: [2, 5, 8], ok: true }], hand: 'out' },
  },
]
