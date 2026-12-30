import { replay, type Frame, type HowToStep } from './howto'
import { OUT_TEXT, type Hyp, type Out, type Place, type Side } from './balance'

/**
 * Balance's How to play: three self-playing steps on boards far smaller than
 * Easy's (put coins on Pi's trays and weigh, name the fake, and Pi not choosing
 * the fake until it must). Plain data, so balanceHowto.test.ts can replay every
 * demo against Balance's real rules: every weighing leaves exactly the cases
 * splitOf leaves, the result is one Pi may pick, and naming the fake wins only
 * when accuse says so. The board that draws it is src/components/BalanceHowTo.tsx.
 */

/** The hand points at a coin (c0, c1, ...), a tray, or a button. */
export type BalanceTarget = `c${number}` | Side | 'weigh' | 'know' | 'name'

export type BalanceDemo = {
  /** Where each coin is: one of Pi's trays, or in line (null). */
  place: Place
  /** The cases still possible (every demo fake is heavier). */
  hyps: readonly Hyp[]
  /** The coin picked up, waiting to be put on a tray. */
  sel: number | null
  /** The last result the trays showed, and the path it took. */
  tilt: Out
  chosen: Out | null
  /** Pi is deciding which tray drops. */
  deciding: boolean
  /** Weighings left. */
  left: number
  phase: 'weigh' | 'accuse' | 'won' | 'lost'
  /** The coin tapped as the fake, and the coin Pi shows when that was too early. */
  picked: number | null
  reveal: number | null
  pi: 'happy' | 'think' | 'sad' | 'wow' | 'cheer'
  say: string
}

export type BalanceStep = HowToStep<BalanceDemo, BalanceTarget> & {
  /** How many suspect coins, and how many weighings the board starts with. */
  coins: number
  weighs: number
}

const GLIDE = 650, TAP = 600
/** As long as Pi takes to decide in the game. */
export const DECIDE_MS = 800

/** Every coin could be the heavy fake. */
export const heavies = (n: number): Hyp[] => Array.from({ length: n }, (_, c) => ({ c, d: 1 as const }))

export const HELLO = (w: number) => `I hid one fake coin, and it's heavier. You have ${w} weighing${w === 1 ? '' : 's'}.`
export const THINK = 'Hmm… which way should it go?'
export const ASK = 'Which coin is the fake? Tap it.'
/** What Pi says after a weighing: the result and how many suspects are left. */
export const after = (out: Out, n: number) => `${OUT_TEXT[out]} ${n} ${n === 1 ? 'suspect' : 'suspects'} left.`
export const caught = (c: number) => `Caught! Coin ${c + 1} is the heavy fake.`
export const gotcha = (c: number) => `Ha! It could be coin ${c + 1}, so that's my fake.`

const fresh = (coins: number, weighs: number, place: Place = Array(coins).fill(null)): BalanceDemo => ({
  place, hyps: heavies(coins), sel: null, tilt: 0, chosen: null, deciding: false, left: weighs,
  phase: 'weigh', picked: null, reveal: null, pi: 'happy', say: HELLO(weighs),
})

/**
 * Writes a demo the way a player plays: tap a coin, then the tray it goes on;
 * weigh; tap a coin and name it. Each move states the board it leads to; the
 * test checks it against Balance's own rules.
 */
function script() {
  const frames: Frame<BalanceDemo, BalanceTarget>[] = []
  const coin = (c: number) => `c${c}` as BalanceTarget
  const b = {
    pick(c: number) { frames.push({ hand: coin(c), ms: GLIDE }, { tap: true, set: { sel: c }, ms: TAP }); return b },
    put(side: Side, place: Place) { frames.push({ hand: side, ms: GLIDE }, { tap: true, set: { place, sel: null }, ms: TAP }); return b },
    /** Press Weigh: Pi thinks, then the trays show `out` and only `hyps` are left. */
    weigh(out: Out, hyps: Hyp[], extra: Pick<BalanceDemo, 'left' | 'phase' | 'pi' | 'say'>) {
      frames.push(
        { hand: 'weigh', ms: GLIDE },
        { tap: true, set: { deciding: true, chosen: null, pi: 'think', say: THINK }, ms: DECIDE_MS },
        { set: { deciding: false, tilt: out, chosen: out, hyps, ...extra }, ms: 1900 },
      )
      return b
    },
    know() { frames.push({ hand: 'know', ms: GLIDE }, { tap: true, set: { phase: 'accuse', say: ASK }, ms: TAP + 300 }); return b },
    point(c: number) { frames.push({ hand: coin(c), ms: GLIDE }, { tap: true, set: { picked: c }, ms: TAP + 200 }); return b },
    name(extra: Partial<BalanceDemo>) { frames.push({ hand: 'name', ms: GLIDE }, { tap: true, set: extra, ms: TAP }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

// Step 1: three coins and one weighing. Every result keeps one suspect, so Pi may show any; here the left tray goes down.
const weighOne: BalanceStep = {
  coins: 3, weighs: 1,
  caption: 'Tap a coin, then tap a tray',
  sub: 'Match the two trays, then press **Weigh**. The heavier tray drops.',
  start: fresh(3, 1),
  frames: script().pick(0).put('L', ['L', null, null]).pick(1).put('R', ['L', 'R', null])
    .weigh(1, [{ c: 0, d: 1 }], { left: 0, phase: 'accuse', pi: 'sad', say: after(1, 1) }).rest(1100).frames,
  still: { place: ['L', 'R', null], hyps: [{ c: 0, d: 1 }], tilt: 1, chosen: 1, left: 0, phase: 'accuse', pi: 'sad', say: after(1, 1) },
}

// Step 2: carries on from step 1. Only coin 1 is left, so naming it catches Pi.
const nameIt: BalanceStep = {
  coins: 3, weighs: 1,
  caption: 'Then tap the fake and name it',
  sub: 'Only coin 1 can still be the fake, so Pi is **caught**.',
  start: replay(weighOne).at(-1)!.demo,
  frames: script().point(0).name({ phase: 'won', pi: 'wow', say: caught(0) }).rest(2400).frames,
  still: { picked: 0, phase: 'won', pi: 'wow', say: caught(0) },
}

// Step 3: four coins and two weighings, 1 v 1 already on the trays. Even keeps the most suspects, so that's Pi's pick;
// naming a coin with two suspects left lets Pi make the other one the fake.
const piWaits: BalanceStep = {
  coins: 4, weighs: 2,
  caption: "Pi won't choose the fake until it must",
  sub: "Each weighing goes the way of **Pi's pick**. Name too early, and Pi picks another coin.",
  start: fresh(4, 2, ['L', 'R', null, null]),
  frames: script()
    .weigh(0, [{ c: 2, d: 1 }, { c: 3, d: 1 }], { left: 1, phase: 'weigh', pi: 'happy', say: after(0, 2) })
    .know().point(2).name({ phase: 'lost', reveal: 3, pi: 'cheer', say: gotcha(3) }).rest(2600).frames,
  still: { hyps: [{ c: 2, d: 1 }, { c: 3, d: 1 }], chosen: 0, left: 1, phase: 'lost', picked: 2, reveal: 3, pi: 'cheer', say: gotcha(3) },
}

export const BALANCE_HOWTO: BalanceStep[] = [weighOne, nameIt, piWaits]

/** What Pi is about to show while it decides, and which coins that leaves: the show needs them as the weighing starts. */
export function resultOf(step: BalanceStep): Pick<BalanceDemo, 'tilt' | 'hyps'> | null {
  const shots = replay(step), k = shots.findIndex(x => x.demo.deciding)
  const after = k < 0 ? undefined : shots.slice(k).find(x => !x.demo.deciding)
  return after ? { tilt: after.demo.tilt, hyps: after.demo.hyps } : null
}
