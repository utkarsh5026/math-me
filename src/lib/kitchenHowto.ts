import type { Frame, HowToStep } from './howto'
import { load, send, served, solve, START, type Kitchen, type State } from './kitchen'

/**
 * Kitchen's How to play: four self-playing steps in tiny kitchens. A dish and
 * its steps, one dish at a time on a station, dinner in par, and a station
 * with too much work. Plain data, so kitchenHowto.test.ts can replay every
 * demo against the real rules in src/lib/kitchen.ts. KitchenHowTo.tsx plays it
 * in the real kitchen.
 */

/** The hand points at a dish's ticket (d0, d1...), or at the button. */
export type KitchenTarget = `d${number}` | 'cant'
export interface KitchenDemo {
  state: State
  /** The dish that was just sent away from a busy station. */
  no: number | null
  served: boolean
  /** "Can't be done" was tapped: the station with too much work lights up. */
  proved: boolean
  pi: 'focus' | 'think' | 'party' | 'aha'
}
export type KitchenStep = HowToStep<KitchenDemo, KitchenTarget> & { kitchen: Kitchen; button?: 'cant'; score?: true }

const GLIDE = 650, BEAT = 750
/** How long the show needs for some minutes of cooking (see PACE in kitchenShow.ts). */
export const cookMs = (minutes: number) => BEAT + Math.ceil(minutes * 200)

/** Writes a demo the way a player plays it. Only moves the rules allow are written. */
export function kitchenScript(kitchen: Kitchen) {
  const start: KitchenDemo = { state: START, no: null, served: false, proved: false, pi: 'focus' }, frames: Frame<KitchenDemo, KitchenTarget>[] = []
  let d = start
  const push = (f: Frame<KitchenDemo, KitchenTarget>) => { frames.push(f); d = { ...d, ...f.set } }
  const go = (next: State | null, hand: KitchenTarget) => {
    if (!next) throw new Error(`${hand} can't be tapped now`)
    const done = served(kitchen, next)
    push({ hand, ms: GLIDE }); push({ tap: true, set: { state: next, no: null, served: done, pi: done ? 'party' : 'focus' }, ms: cookMs(next.t - d.state.t) })
  }
  const s = {
    send(i: number) { go(send(kitchen, d.state, i), `d${i}`); return s },
    /** Taps a dish whose station is busy. */
    busy(i: number) {
      if (send(kitchen, d.state, i)) throw new Error(`d${i} could go`)
      push({ hand: `d${i}`, ms: GLIDE }); push({ tap: true, set: { no: i, pi: 'think' }, ms: 1100 }); return s
    },
    cant() { push({ hand: 'cant', ms: GLIDE }); push({ tap: true, set: { proved: true, pi: 'aha' }, ms: BEAT }); return s },
    rest(ms: number) { push({ hand: null, ms }); return s },
    end: () => d, start, frames,
  }
  return s
}

const ONE: Kitchen = { dishes: ['pie'], mins: [[3, 2, 4]], time: 11 }
const TWO: Kitchen = { dishes: ['pizza', 'carrot', 'bread'], mins: [[4, 3], [2, 2], [3, 1]], time: 11 }
const THREE: Kitchen = { dishes: ['pizza', 'carrot', 'bread'], mins: [[4, 4], [3, 2], [2, 1]], time: 11 }
const FULL: Kitchen = { dishes: ['pizza', 'carrot', 'bread'], mins: [[5, 2], [4, 3], [3, 3]], time: 10 }

const one = kitchenScript(ONE).send(0).send(0).send(0).rest(1300)
const two = kitchenScript(TWO).send(0).busy(1).send(2).send(1).send(0).send(1).send(2).rest(1200)
/** Par, played by the solver itself. */
const three = kitchenScript(THREE)
for (const j of solve(THREE).log) three.send(j.d)
three.rest(2600)
const full = kitchenScript(FULL).rest(900).cant().rest(3000)

export const KITCHEN_HOWTO: readonly KitchenStep[] = [
  { kitchen: ONE, start: one.start, frames: one.frames, caption: 'Tap a dish to cook its next step', sub: 'Its steps go **left to right**. The number is how many minutes each one takes.', still: { state: one.frames[1].set!.state! } },
  { kitchen: TWO, start: two.start, frames: two.frames, caption: 'Each station holds one dish', sub: 'While there is a dish you can send, the clock **stands still**.', still: { state: two.frames[1].set!.state!, no: 1, pi: 'think', hand: 'd1' } },
  { kitchen: THREE, score: true, start: three.start, frames: three.frames, caption: 'Have everything ready early', sub: 'The earliest it can be is **par**. Match it for 3 stars. By 7:00 is worth 2.', still: { ...three.end() } },
  { kitchen: FULL, button: 'cant', start: full.start, frames: full.frames, caption: "Too much for one station? Can't be done", sub: `The knife alone needs **5 + 4 + 3 = ${load(FULL, 0)}** minutes, and dinner is in ${FULL.time}.`, still: { proved: true, pi: 'aha', hand: 'cant' } },
]
