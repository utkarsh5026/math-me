import type { Frame, HowToStep } from './howto'
import { addMove, clearRoad, GOAL, par, room, won, YOU, type Car, type Move } from './traffic'

/**
 * Traffic's How to play: three self-playing steps on two tiny lots. Drag a
 * car along its lane, clear the road so yours drives itself out, and do it in
 * as few moves as par. Plain data, so trafficHowto.test.ts can replay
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
  /** Park it's sheet: the bay's place on your car's lane, and whether your car has parked in it. */
  bay?: { at: number; parked: boolean }
}

export type TrafficStep = HowToStep<TrafficDemo, TrafficTarget>

/** A car that slides up and down in column 3 is on your road; drag it up and yours drives out. Par 2. */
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
/** How long your car takes to notice the road is clear, and to drive into its bay. */
const SEE = 800, DRIVE = 750

/**
 * Writes a demo the way a player plays it: drag cars to new places on their
 * lanes, and once the road is clear your car drives itself to the exit or its
 * bay, one move like any other. Each slide is checked against the real rules
 * as it's written, so a demo can't push a car through another one or count a
 * move that isn't one.
 */
export function trafficScript(start: TrafficDemo) {
  let d = start, scored = false
  let hist: Move[] = Array.from({ length: start.moves }, () => ({ car: -1, from: 0, to: 0 }))
  const frames: Frame<TrafficDemo, TrafficTarget>[] = []
  const push = (f: Frame<TrafficDemo, TrafficTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Drag car i to place `to` on its lane: one move, or still the same one if it was the last car moved. */
    slide(i: number, to: number) {
      const [lo, hi] = room(d.cars, d.pos, i), by = to - d.pos[i]
      if (d.exited || d.bay?.parked || !by || by < lo || by > hi || clearRoad(d.cars, d.pos, d.bay?.at)) throw new Error(`car ${i} can't slide to ${to}`)
      const pos = d.pos.slice(); pos[i] = to
      hist = addMove(hist, i, d.pos[i], to)
      push({ hand: `c${i}`, ms: GLIDE })
      push({ tap: true, set: { pos, moves: hist.length }, ms: DRAG })
      return s
    },
    /**
     * The road is clear, so your car goes by itself: out of the exit, or into
     * its bay, where the show lift plays. Over par in Rush hour it waits, and
     * `tapped` is the player sending it.
     */
    drive(tapped = false) {
      const goal = d.bay?.at ?? GOAL
      if (d.exited || d.bay?.parked || !clearRoad(d.cars, d.pos, goal)) throw new Error("your car can't see the way")
      hist = addMove(hist, 0, d.pos[0], goal)
      const waits = !!d.rush && hist.length > d.par
      if (waits !== tapped) throw new Error(waits ? 'over par in a run your car waits for a tap' : 'your car goes by itself')
      push(tapped ? { hand: 'c0', ms: SEE + GLIDE } : { hand: null, ms: SEE })
      const pos = [goal, ...d.pos.slice(1)]
      if (d.bay) {
        push({ hand: null, set: { pos, moves: hist.length }, ms: DRIVE })
        push({ hand: null, set: { bay: { ...d.bay, parked: true }, pi: 'party' }, ms: OUT + 800 })
      } else {
        const set = { pos, moves: hist.length, exited: true, pi: 'party' as const }
        push(tapped ? { tap: true, set, ms: OUT } : { hand: null, set, ms: OUT })
      }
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

const at = (cars: readonly Car[], pos: readonly number[]): TrafficDemo => ({ cars, pos, exited: false, moves: 0, par: par(cars, pos), pi: 'think' })
const ONE_CLEAR = [0, 0, 1]
const step1 = trafficScript(at(TWO, TWO_START)).slide(2, 1).rest(400).slide(0, 2).rest(900)
const step2 = trafficScript(at(ONE, ONE_START)).slide(1, 0).drive()
const step3 = trafficScript(at(TWO, TWO_START)).slide(2, 1).slide(1, 0).drive()

export const TRAFFIC_HOWTO: TrafficStep[] = [
  {
    caption: 'Drag cars along their own lane',
    sub: 'Cars go forwards and back, **never sideways**.',
    start: step1.start, frames: step1.frames,
    still: { pos: [0, 1, 1, 3], moves: 1, hand: 'c2' },
  },
  {
    caption: 'Clear its road and your car goes',
    sub: 'It drives itself out as soon as it **can see the exit**.',
    start: step2.start, frames: step2.frames,
    still: { pos: ONE_CLEAR, moves: 1 },
  },
  {
    caption: 'Clear the way in the fewest moves',
    sub: 'One slide is **one move**, and so is the drive out. Match par.',
    start: step3.start, frames: step3.frames,
    still: { pos: [0, 0, 1, 3], moves: 2 },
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
const rush1 = trafficScript(rushAt(ONE, ONE_START, 0)).slide(1, 0).drive().rushEnd()
// A wasted move: your car creeps forward first, so it would be out in 4 on a par-3 lot. It waits, and a tap sends it.
const rush2 = trafficScript(rushAt(TWO, TWO_START, 1)).slide(0, 2).slide(2, 1).slide(1, 0).drive(true).rushEnd()

export const TRAFFIC_RUSH_HOWTO: TrafficStep[] = [
  {
    caption: 'At par, the next lot is one harder',
    sub: 'Par goes up by one. Lots at par **in a row** are your score.',
    start: rush1.start, frames: rush1.frames,
    still: { pos: [GOAL, 0, 1], moves: 2, exited: true, pi: 'party', rush: { cleared: 1, over: false } },
  },
  {
    caption: 'One lot over par ends the run',
    sub: 'So your car **waits** for you: undo, or tap it to drive out.',
    start: rush2.start, frames: rush2.frames,
    still: { pos: [GOAL, 0, 1, 3], moves: 4, exited: true, pi: 'oops', rush: { cleared: 1, over: true } },
  },
]

/*
 * Park it's sheet: two steps. A car stands across the way to the bay, so it
 * moves and yours parks itself (par 2). Then the bay is behind your car, and
 * it backs in.
 */
/** Your car slides up and down column 1, its bay halfway along, with a car across it. */
export const BAY: readonly Car[] = [{ dir: 'v', len: 2, lane: 1 }, { dir: 'h', len: 2, lane: 3 }, { dir: 'v', len: 3, lane: 4 }]
export const BAY_START: readonly number[] = [0, 1, 0]
/** Your car faces right with its bay behind it and a car standing across the bay. */
export const BACK: readonly Car[] = [{ dir: 'h', len: 2, lane: 2 }, { dir: 'v', len: 2, lane: 2 }, { dir: 'h', len: 3, lane: 5 }]
export const BACK_START: readonly number[] = [4, 1, 2]
const parkAt = (cars: readonly Car[], pos: readonly number[], bay: number): TrafficDemo =>
  ({ cars, pos, exited: false, moves: 0, par: par(cars, pos, undefined, bay), pi: 'think', bay: { at: bay, parked: false } })
const park1 = trafficScript(parkAt(BAY, BAY_START, 3)).slide(1, 2).drive()
const park2 = trafficScript(parkAt(BACK, BACK_START, 1)).slide(1, 0).drive()

export const TRAFFIC_PARK_HOWTO: TrafficStep[] = [
  {
    caption: 'Park your car in the bay marked P',
    sub: 'Clear the way and it drives in. Match **par** for 3 stars.',
    start: park1.start, frames: park1.frames,
    still: { pos: [3, 2, 0], moves: 2, pi: 'party', bay: { at: 3, parked: true } },
  },
  {
    caption: 'The bay can be behind you',
    sub: 'Clear it and your car **backs in** by itself.',
    start: park2.start, frames: park2.frames,
    still: { pos: [4, 0, 2], moves: 1 },
  },
]
