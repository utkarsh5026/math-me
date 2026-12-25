import type { Frame, HowToStep } from './howto'
import { begin, bestFrom, canStep, step, type Row, type Spot, type Stretch } from './stampede'

/**
 * Stampede's How to play: three little roads that play themselves (tap a gate;
 * what monsters like; the boss and the bus). Plain data, so
 * stampedeHowto.test.ts can replay every tap against the game's own rules. The
 * board that draws it, src/components/StampedeHowTo.tsx, runs the real game at
 * a walk: the crowd waits at each row for the hand to tap.
 */

/** The hand points at gate j of the row the crowd is waiting at. */
export type StampedeTarget = `gate${0 | 1 | 2}`
export interface StampedeDemo {
  /** Every gate tapped so far, from the start of the road. */
  picks: readonly number[]
  /** Seconds to run on after the last tap. Only the still pictures use it; a playing demo runs in real time. */
  after: number
}
export type StampedeStep = HowToStep<StampedeDemo, StampedeTarget> & { road: readonly Stretch[] }

/** Where a crowd stands after some taps on a road: which stretch, and the spot on it. Null if a tap isn't allowed. */
export function standing(road: readonly Stretch[], picks: readonly number[]): { at: number; spot: Spot } | null {
  let at = 0, spot = begin()
  for (const j of picks) {
    if (spot.r === road[at].rows.length) { at++; spot = begin() }
    if (!road[at] || !canStep(spot.lane, j)) return null
    spot = step(road[at], spot, j).spot
  }
  return { at, spot }
}
/** The lane the crowd waits in for its next tap: back in the middle at the start of each stretch. */
export function laneNow(road: readonly Stretch[], picks: readonly number[]): number {
  const s = standing(road, picks)!
  return s.spot.r === road[s.at].rows.length ? 1 : s.spot.lane
}

const stretchOf = (rows: Row[], boss: number): Stretch => { const st = { no: 1, rows, boss, best: 0 }; return { ...st, best: bestFrom(st, begin()).best } }

/** Writes a demo the way a player plays: wait for the crowd to reach a row, then tap a gate. It can't tap one the game would refuse. */
export function script(road: readonly Stretch[]) {
  const frames: Frame<StampedeDemo, StampedeTarget>[] = []
  let picks: readonly number[] = []
  const b = {
    /** Wait `ms` for the crowd to arrive, then move the hand over gate j and tap. */
    tap(ms: number, j: 0 | 1 | 2) {
      if (!standing(road, [...picks, j])) throw new Error(`demo taps a gate the game refuses: gate ${j} after ${picks.join(' ') || 'the start'}`)
      picks = [...picks, j]
      frames.push({ ms }, { hand: `gate${j}`, ms: 650 }, { tap: true, set: { picks }, ms: 350 }, { hand: null, ms: 100 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const START: StampedeDemo = { picks: [], after: 0 }
/** Two rows of plain gates, then a boss. */
export const ROAD_GATES = [stretchOf([{ gates: [['+', 3], ['x', 2], ['+', 15]] }, { gates: [['+', 5], ['+', 8], ['x', 2]] }], 30)]
/** The same monster twice: 15 upsets it, 20 makes a friend. */
export const ROAD_MONSTER = [
  stretchOf([{ gates: [['x', 2], ['+', 5], ['+', 3]], monster: { taste: 'even' } }], 6),
  stretchOf([{ gates: [['x', 2], ['+', 5], ['+', 3]], monster: { taste: 'even' } }], 14),
]
/** Ten to spare, then seven short. */
export const ROAD_BOSS = [
  stretchOf([{ gates: [['+', 5], ['x', 3], ['+', 8]] }], 20),
  stretchOf([{ gates: [['+', 12], ['+', 5], ['+', 2]] }], 22),
]

export const STAMPEDE_HOWTO: StampedeStep[] = [
  {
    caption: 'Tap a gate. Your crowd changes',
    sub: '**+15** adds 15, **×2** doubles. You can move _one lane_ between rows.',
    road: ROAD_GATES, start: START,
    frames: script(ROAD_GATES).tap(1500, 2).tap(1900, 2).rest(5200).frames,
    still: { picks: [2], after: 1.5, hand: 'gate2' },
  },
  {
    caption: 'Give each monster a crowd it likes',
    sub: 'Read its sign. Happy, it joins you and is worth **10** at the boss. Cross, it _eats half_.',
    road: ROAD_MONSTER, start: START,
    frames: script(ROAD_MONSTER).tap(1500, 1).tap(9000, 0).rest(4600).frames,
    still: { picks: [1, 0], after: 1.9 },
  },
  {
    caption: 'Beat the boss. Spare Pis ride on',
    sub: 'It takes as many Pis as its number. The **bus** helps when you’re short. If that’s not enough, the run ends.',
    road: ROAD_BOSS, start: START,
    frames: script(ROAD_BOSS).tap(1500, 1).tap(8000, 1).rest(5900).frames,
    still: { picks: [1], after: 3.4 },
  },
]
