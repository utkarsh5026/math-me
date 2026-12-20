import type { Frame, HowToStep } from './howto'
import { answer, codeOf, digits, FAMILIES, solver, whoSaysNo, worldsOf, type Asked, type Board } from './code'

/**
 * Code's How to play: three self-playing steps on a tiny board of three owls
 * (▲ compared with 3, ■ compared with 3, ■ compared with ●): set the dials and
 * ask an owl, find the code in par and try it, and what a wrong try costs.
 * Plain data, so codeHowto.test.ts can replay every demo against Code's real
 * rules. The board that draws it is src/components/CodeHowTo.tsx.
 *
 * It teaches the rules only. How to pick a question that splits the codes,
 * and that "no owl is wasted" is a clue, are the strategy card's to show
 * (principle 4).
 */

/** The hand points at a dial's + button, an owl's Ask button, or the Try button. */
export type CodeTarget = `dial${number}` | `ask${number}` | 'try'

export type CodeDemo = {
  /** The three dials, each 1 to 5. */
  dial: readonly number[]
  /** Every question asked so far and its answer. */
  asked: readonly Asked[]
  /** The owl thinking over a question. */
  busy: number | null
  /** The answer just given: the owl nods or shakes its head, shows its badge and says a line. */
  said: { j: number; yes: boolean } | null
  /** After a wrong try: the owl whose rule says no puffs up and says so, the others gasp. */
  caught: number | null
  /** The code is cracked: the owls flap and hop, and the stars pop in. */
  won: boolean
  pi: 'focus' | 'correct' | 'shrug' | 'party' | 'oops'
}

export type CodeStep = HowToStep<CodeDemo, CodeTarget> & { showPar?: boolean }

const fam = (id: string) => FAMILIES.findIndex(f => f.id === id)
const FAMS = [fam('v30'), fam('v31'), fam('cmp12')]
const SECRET = codeOf([3, 4, 5])
const TRUTH = FAMS.map(f => FAMILIES[f].of(digits(SECRET)))
const WORLDS = worldsOf(FAMS)
const ALL = WORLDS.map((_, i) => i)

/**
 * The demo board. Three owls is smaller than any real level (Easy has four),
 * so it never comes up in play; `level` is only a label here. Its rules allow
 * three codes (321, 333 and 345), so par is 2.
 */
export const CODE_DEMO_BOARD: Board = {
  level: 'Easy', fams: FAMS, truth: TRUTH, secret: SECRET, worlds: WORLDS,
  codes: new Set(WORLDS.map(w => w.code)).size, par: solver({ fams: FAMS, worlds: WORLDS }).parOf(ALL),
}

const GLIDE = 650, TURN = 600, THINK = 520, SAID = 1300, SETTLE = 250, WIN = 2600, CAUGHT = 2400

const dialAt = (i: number): CodeTarget => `dial${i}`
const askAt = (j: number): CodeTarget => `ask${j}`

/** A fresh board with these digits on the dials. */
export const fresh = (dial: readonly number[]): CodeDemo => ({ dial, asked: [], busy: null, said: null, caught: null, won: false, pi: 'focus' })

/**
 * Writes a demo the way a player plays it: turn a dial up with its +, ask an
 * owl about the code on the dials, try the code. Each owl answers by its real
 * rule, and a try is judged against the secret, so a demo can't show an
 * answer the game wouldn't give. Asking an owl the same thing twice, or
 * playing on after the code is cracked, throws.
 */
export function codeScript(b: Board, start: CodeDemo) {
  let d = start
  const frames: Frame<CodeDemo, CodeTarget>[] = []
  const push = (f: Frame<CodeDemo, CodeTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const live = () => { if (d.won) throw new Error('the code is already cracked') }
  const s = {
    /** Tap dial i's +: it turns up by one, from 5 round to 1. */
    turn(i: number) {
      live()
      push({ hand: dialAt(i), ms: GLIDE })
      push({ tap: true, set: { dial: d.dial.map((x, k) => (k === i ? (x % 5) + 1 : x)), said: null, caught: null }, ms: TURN })
      return s
    },
    /** Tap owl j's Ask button: it thinks, then nods or shakes its head by its real rule. */
    ask(j: number) {
      live()
      const code = codeOf(d.dial)
      if (d.asked.some(a => a.owl === j && a.code === code)) throw new Error(`owl ${j} already answered ${code}`)
      const yes = answer(b.fams[j], b.truth[j], code)
      push({ hand: askAt(j), ms: GLIDE })
      push({ tap: true, set: { busy: j, said: null, caught: null, pi: 'focus' }, ms: THINK })
      push({ set: { busy: null, asked: [...d.asked, { owl: j, code, yes }], said: { j, yes }, pi: yes ? 'correct' : 'shrug' }, ms: SAID })
      push({ set: { said: null }, ms: SETTLE })
      return s
    },
    /** Tap Try: the secret cracks the code; anything else is caught by the first owl whose rule says no. */
    try() {
      live()
      const code = codeOf(d.dial)
      push({ hand: 'try', ms: GLIDE })
      push(code === b.secret
        ? { tap: true, set: { won: true, said: null, caught: null, pi: 'party' }, ms: WIN }
        : { tap: true, set: { caught: whoSaysNo(b, code), said: null, pi: 'oops' }, ms: CAUGHT })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const B = CODE_DEMO_BOARD
// Step 1: 334 fits Wren's rule (■ < ●) but breaks Hugo's (■ > 3).
const step1 = codeScript(B, fresh([3, 2, 4])).turn(1).ask(2).ask(1).rest(1400)
// Step 2: Hugo's no rules out 333, his yes on 345 rules out 321, and 345 is the code: 2 questions, par.
const step2 = codeScript(B, fresh([3, 3, 5])).ask(1).turn(1).ask(1).try().rest(600)
// Step 3: 334 breaks Hugo's rule, so Hugo catches it.
const step3 = codeScript(B, fresh([3, 3, 4])).try().rest(600)

export const CODE_HOWTO: CodeStep[] = [
  {
    caption: 'Set the dials, then ask an owl',
    sub: 'Each owl hides one rule and nods **yes** only if your code fits it.',
    start: step1.start, frames: step1.frames,
    still: { dial: [3, 3, 4], asked: [{ owl: 2, code: codeOf([3, 3, 4]), yes: true }, { owl: 1, code: codeOf([3, 3, 4]), yes: false }], said: { j: 1, yes: false }, pi: 'shrug', hand: askAt(1) },
  },
  {
    showPar: true,
    caption: 'Pin down the code, then try it',
    sub: 'Fewest questions that always find it is **par**. Match it for 3 stars.',
    start: step2.start, frames: step2.frames,
    still: { dial: [3, 4, 5], asked: [{ owl: 1, code: codeOf([3, 3, 5]), yes: false }, { owl: 1, code: codeOf([3, 4, 5]), yes: true }], won: true, pi: 'party' },
  },
  {
    caption: 'A wrong try caps your stars at 2',
    sub: 'The owl whose rule says **no** puffs up. **Hint 2** caps them too.',
    start: step3.start, frames: step3.frames,
    still: { caught: 1, pi: 'oops', hand: 'try' },
  },
]
