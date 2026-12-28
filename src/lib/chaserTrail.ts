import { KINDS, levelKey, type Kind, type Level } from './chaser'
import { pick, type Rng } from './rng'
import type { Session } from './storage'

/**
 * Chaser's trail: the game decides who chases you next, so there is nothing
 * to choose. You meet the monsters one at a time, three boards each, a gentle
 * one first. Then all five come back for one Hard board each, and after that
 * the trail never ends: Hard boards, never the same monster twice in a row.
 *
 * Every escape moves you one stop along, whatever the stars, and nothing ever
 * moves you back. The page keeps where you are in its own small key.
 */

export const TRAIL_KEY = 'mathme:chaser:trail'

/** The boards on a monster's first visit. */
export const VISIT: readonly Level[] = ['Learn', 'Easy', 'Easy']
export interface Stop { kind: Kind; level: Level }

export const TRAIL: readonly Stop[] = [
  ...KINDS.flatMap(kind => VISIT.map(level => ({ kind, level }))),
  ...KINDS.map(kind => ({ kind, level: 'Hard' as const })),
]
/** Every place along the trail that can be saved; the last one is the endless part. */
export const PLACES = Array.from({ length: TRAIL.length + 1 }, (_, i) => i)

/** The board at a place. Past the end it's anyone but `last`, on Hard. */
export const stopAt = (at: number, last: Kind | null, rng: Rng = Math.random): Stop =>
  TRAIL[at] ?? { kind: pick(rng, KINDS.filter(k => k !== last)), level: 'Hard' }

export const onward = (at: number) => Math.min(at + 1, TRAIL.length)

/** Whether a place is where you first see its monster. */
export const isMeeting = (at: number) => at < KINDS.length * VISIT.length && at % VISIT.length === 0

/** How many of a monster's four stops are behind you: three on its visit, then its Hard one. */
export const passed = (at: number, kind: Kind) => TRAIL.filter((s, i) => i < at && s.kind === kind).length
/** Whether you have got as far as this monster. */
export const met = (at: number, kind: Kind) => at >= KINDS.indexOf(kind) * VISIT.length

/** Where someone starts who has no place saved: at Pi, or past Pi if they already escaped its Easy or Hard boards before there was a trail. */
export const firstPlace = (sessions: readonly Session[]) =>
  sessions.some(s => s.mode === 'chaser' && s.correct > 0 && (s.tag === levelKey('Easy') || s.tag === levelKey('Hard'))) ? VISIT.length : 0
