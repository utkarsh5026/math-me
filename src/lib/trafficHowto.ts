import type { Frame, HowToStep } from './howto'
import { GOAL, par, room, won, YOU, type Car } from './traffic'

/**
 * Traffic's How to play: three self-playing steps on two tiny lots. Drag a
 * car along its lane, drive yours out once the road is clear, and clear the
 * way in as few moves as par. Plain data, so trafficHowto.test.ts can replay
 * every demo against the real rules. The board that draws it is
 * src/components/TrafficHowTo.tsx.
 */

/** The hand points at a car: c0 (yours), c1, ... */
export type TrafficTarget = `c${number}`

export type TrafficDemo = {
  cars: readonly Car[]
  pos: readonly number[]
  /** Your car has driven out of the exit. */
  exited: boolean
  moves: number
  /** The lot's par, shown next to the moves. */
  par: number
  pi: 'think' | 'party' | 'oops'
  /** Rush hour's sheet: lots at par so far, and whether this lot ended the run. */
  rush?: { cleared: number; over: boolean }
}

export type TrafficStep = HowToStep<TrafficDemo, TrafficTarget>

/** A car that slides up and down in column 3 is on your road; drag it up and yours can drive out. Par 2. */
export const ONE: readonly Car[] = [YOU, { dir: 'v', len: 2, lane: 3 }, { dir: 'h', len: 2, lane: 4 }]
export const ONE_START: readonly number[] = [0, 2, 1]
/**
 * A car blocks the car that blocks you: the one on your road can't go up
 * until the car above it slides left, and a truck below means it can't go
 * down. Par 3: slide the top car left, the blocker up, then drive out.
 */
export const TWO: readonly Car[] = [YOU, { dir: 'v', len: 2, lane: 4 }, { dir: 'h', len: 2, lane: 0 }, { dir: 'v', len: 3, lane: 4 }]
export const TWO_START: readonly number[] = [0, 1, 3, 3]

const GLIDE = 650, DRAG = 750, OUT = 1400

/**
 * Writes a demo the way a player plays it: drag a car to a new place on its
 * lane, then drive out. Each slide is checked against the real rules as it's
 * written, so a demo can't push a car through another one or count a move
 * that isn't one.
 */
export function trafficScript(start: TrafficDemo) {
  let d = start, scored = false
  const frames: Frame<TrafficDemo, TrafficTarget>[] = []
  const push = (f: Frame<TrafficDemo, TrafficTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Drag car i to place `to` on its lane: one move. */
    slide(i: number, to: number) {
      const [lo, hi] = room(d.cars, d.pos, i), by = to - d.pos[i]
      if (d.exited || !by || by < lo || by > hi) throw new Error(`car ${i} can't slide to ${to}`)
      const pos = d.pos.slice(); pos[i] = to
      push({ hand: `c${i}`, ms: GLIDE })
      push({ tap: true, set: { pos, moves: d.moves + 1 }, ms: DRAG })
      return s
    },
    /** Your car is at the exit: it drives out and Pi cheers. */
    out() {
      if (!won(d.pos)) throw new Error("your car isn't at the exit")
      push({ hand: null, set: { exited: true, pi: 'party' }, ms: OUT })
      return s
    },
    /** Rush hour: a lot out at par adds one to the run, one out over par ends it (and Pi isn't cheering). */
    rushEnd() {
      if (!d.exited || !d.rush || scored) throw new Error('no lot to score')
      scored = true
      const atPar = d.moves <= d.par
      push({ hand: null, set: { rush: { cleared: d.rush.cleared + (atPar ? 1 : 0), over: !atPar }, pi: atPar ? 'party' : 'oops' }, ms: OUT })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const at = (cars: readonly Car[], pos: readonly number[], moves = 0): TrafficDemo => ({ cars, pos, exited: false, moves, par: par(cars, pos), pi: 'think' })
const ONE_CLEAR = [0, 0, 1]
const step1 = trafficScript(at(ONE, ONE_START)).slide(1, 0).rest(900)
const step2 = trafficScript({ ...at(ONE, ONE_CLEAR, 1), par: par(ONE, ONE_START) }).slide(0, GOAL).out()
const step3 = trafficScript(at(TWO, TWO_START)).slide(2, 1).slide(1, 0).slide(0, GOAL).out()

export const TRAFFIC_HOWTO: TrafficStep[] = [
  {
    caption: 'Drag cars along their own lane',
    sub: 'Cars go forwards and back, **never sideways**.',
    start: step1.start, frames: step1.frames,
    still: { pos: ONE_CLEAR, moves: 1, hand: 'c1' },
  },
  {
    caption: 'Drive your car out the exit',
    sub: 'When your road is clear, drag it to the gap.',
    start: step2.start, frames: step2.frames,
    still: { pos: [GOAL, 0, 1], moves: 2, exited: true, pi: 'party' },
  },
  {
    caption: 'Clear the way in the fewest moves',
    sub: 'One slide is **one move**, however far it goes. Match par.',
    start: step3.start, frames: step3.frames,
    still: { pos: [0, 0, 1, 3], moves: 2, hand: 'c0' },
  },
]

/*
 * Rush hour's sheet: two steps. The first lot (par 2) is cleared at par and
 * the run moves on; the next lot (par 3) takes one move too many, and that
 * ends the run. The road above the lot starts at par 2 here, below the real
 * run's first par, so the demos stay tiny.
 */
export const RUSH_DEMO_START = 2
const rushAt = (cars: readonly Car[], pos: readonly number[], cleared: number): TrafficDemo => ({ ...at(cars, pos), rush: { cleared, over: false } })
const rush1 = trafficScript(rushAt(ONE, ONE_START, 0)).slide(1, 0).slide(0, GOAL).out().rushEnd()
// A wasted move: your car creeps forward first, so it's out in 4 on a par-3 lot.
const rush2 = trafficScript(rushAt(TWO, TWO_START, 1)).slide(0, 2).slide(2, 1).slide(1, 0).slide(0, GOAL).out().rushEnd()

export const TRAFFIC_RUSH_HOWTO: TrafficStep[] = [
  {
    caption: 'At par, the next lot is one harder',
    sub: 'Par goes up by one. Lots at par **in a row** are your score.',
    start: rush1.start, frames: rush1.frames,
    still: { pos: [GOAL, 0, 1], moves: 2, exited: true, pi: 'party', rush: { cleared: 1, over: false } },
  },
  {
    caption: 'One lot over par ends the run',
    sub: 'Undo is free, so take back a wasted move **before** you drive out.',
    start: rush2.start, frames: rush2.frames,
    still: { pos: [GOAL, 0, 1, 3], moves: 4, exited: true, pi: 'oops', rush: { cleared: 1, over: true } },
  },
]
