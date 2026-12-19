import { int, shuffle, type Rng } from './rng'
import { boardXp } from './puzzle'

/**
 * Chime: rhythm memory. Pi plays a short groove on 3 to 5 bells, twice; then
 * you play it back on the beat, with up to three loops to do it. The clock
 * keeps going. A note hit on its beat with the right bell locks in and plays
 * along from the next pass, so the groove fills in as you go; a tap where no
 * note is, with the wrong bell, or off the beat is a slip.
 *
 * Where Pattern asks which pads lit (any order, no clock), Chime asks when:
 * the same few bells come back, and order and timing are the puzzle. The idea
 * to discover is to lock the downbeats first and let them carry you, or to
 * hear the groove as a couple of chunks rather than seven loose notes.
 *
 * A groove is one bar of eight eighth-note steps, with at most one note per
 * step. Every bell is used at least once, every groove has a note on the
 * first beat (so you always know where the loop starts), and past Learn some
 * notes fall between the beats. Any groove can be played back, so there are no
 * impossible boards; the score is how soon it locks and how cleanly.
 */

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Steps in one loop (one bar of eighth notes). */
export const STEPS = 8
/** The two strong beats of the bar: the bold marks on the wheel. */
export const DOWNBEATS = [0, 4] as const
/** Loops you get to play the groove back. */
export const MAX_LOOPS = 3
/** Times Pi plays the groove before your turn. */
export const LISTEN_LOOPS = 2
/** Steps of count-in before Pi plays (four ticks on the quarter notes). */
export const COUNT_IN = 8
/** Slips you can make with no cost to the stars. */
export const FREE_SLIPS = 2

export interface Spec {
  bells: number
  bpm: number
  /** Fewest and most notes in a groove. */
  notes: readonly [number, number]
  /** Fewest notes between the beats. */
  offbeats: number
}

export const SPEC: Record<Level, Spec> = {
  Learn: { bells: 3, bpm: 88, notes: [3, 4], offbeats: 0 },
  Easy: { bells: 4, bpm: 96, notes: [5, 6], offbeats: 1 },
  Hard: { bells: 5, bpm: 104, notes: [6, 7], offbeats: 2 },
}

/** Bells tuned C5 E5 G5 A5 C6, in Hz. */
export const BELL_HZ = [523.25, 659.25, 783.99, 880, 1046.5] as const

export interface Note { step: number; bell: number }
export interface Groove { level: Level; bells: number; bpm: number; notes: Note[] }

/** One step's length in ms (an eighth note). */
export const stepMs = (bpm: number) => 60000 / bpm / 2
/** How far from its beat a tap still counts, in ms: generous, about ±150 ms, and never more than 45% of a step. */
export const windowMs = (bpm: number) => Math.min(150, 0.45 * stepMs(bpm))
/** A tap this close to its beat is "Spot on". */
export const SPOT_MS = 55

const isOff = (step: number) => step % 2 === 1

/** A fresh groove for the level. See the file comment for what every groove guarantees. */
export function generate(level: Level, rng: Rng = Math.random): Groove {
  const sp = SPEC[level]
  const k = int(rng, sp.notes[0], sp.notes[1])
  const offs = shuffle(rng, [1, 3, 5, 7])
  const ons = shuffle(rng, [2, 4, 6])
  // Beside the first beat there are 3 more on-beat steps and 4 between the beats; at least the level's minimum go between.
  const nOff = sp.offbeats === 0 ? 0 : int(rng, Math.max(sp.offbeats, k - 1 - 3), Math.min(4, k - 1))
  const nOn = k - 1 - nOff
  const steps = [0, ...ons.slice(0, nOn), ...offs.slice(0, nOff)].sort((a, b) => a - b)
  // Every bell at least once, the rest at random.
  const bells = shuffle(rng, [...Array.from({ length: sp.bells }, (_, b) => b), ...Array.from({ length: k - sp.bells }, () => int(rng, 0, sp.bells - 1))])
  return { level, bells: sp.bells, bpm: sp.bpm, notes: steps.map((step, i) => ({ step, bell: bells[i] })) }
}

/** The index of the note on a step, or -1. */
export const noteAt = (g: Groove, step: number) => g.notes.findIndex(n => n.step === step)

export type Slip = 'early' | 'late' | 'empty' | 'bell'
export type Judged =
  | { k: 'lock'; note: number; spot: boolean }
  /** That note is already locked and playing along: no cost. */
  | { k: 'again'; note: number }
  | { k: 'slip'; why: Slip }
  /** Before loop 1 or after the last loop: the tap only rings. */
  | { k: 'out' }

/**
 * Judges a tap on `bell`, `at` ms after the first step of your first loop.
 * The tap belongs to the nearest step; it counts if it is within windowMs of
 * it, on a step that has a note, with that note's bell.
 */
export function judge(g: Groove, locked: readonly number[], bell: number, at: number): Judged {
  const ms = stepMs(g.bpm), near = Math.round(at / ms)
  if (near < 0 || near >= MAX_LOOPS * STEPS) return { k: 'out' }
  const off = at - near * ms
  if (Math.abs(off) > windowMs(g.bpm)) return { k: 'slip', why: off < 0 ? 'early' : 'late' }
  const i = noteAt(g, near % STEPS)
  if (i < 0) return { k: 'slip', why: 'empty' }
  if (locked.includes(i)) return { k: 'again', note: i }
  if (g.notes[i].bell !== bell) return { k: 'slip', why: 'bell' }
  return { k: 'lock', note: i, spot: Math.abs(off) <= SPOT_MS }
}

/** Which of your loops (0-based) the time `at` falls in. */
export const loopAt = (g: Groove, at: number) => Math.min(MAX_LOOPS - 1, Math.max(0, Math.floor(Math.round(at / stepMs(g.bpm)) / STEPS)))

/** Stars: 3 if every note locks in loop 1, 2 in loop 2, 1 in loop 3; more than FREE_SLIPS slips costs one (never below 1). 0 if the groove never locked. */
export function stars(wonLoop: number | null, slips: number): 0 | 1 | 2 | 3 {
  if (wonLoop === null) return 0
  return Math.max(1, 3 - wonLoop - (slips > FREE_SLIPS ? 1 : 0)) as 1 | 2 | 3
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Hard: 40 }
/** XP for a groove: the shared puzzle rule (30, the level's bonus, 20 for 3 stars); nothing if it never locked. */
export const xpFor = (level: Level, s: number) => (s ? boardXp(LEVEL_XP[level], s) : 0)

export const levelKey = (level: Level) => `chime:${level}`

/** A slip in words, for the line under the wheel. */
export const SLIP_TEXT: Record<Slip, string> = { early: 'Early', late: 'Late', empty: 'No note there', bell: 'Other bell' }

/** What the groove was, for the end screen: how many notes, how many on the two downbeats, how many between the beats. */
export function grooveLine(g: Groove): string {
  const down = g.notes.filter(n => (DOWNBEATS as readonly number[]).includes(n.step)).length
  const off = g.notes.filter(n => isOff(n.step)).length
  const parts = [`${g.notes.length} notes on ${g.bells} bells`, `${down} on the big beats`]
  if (off) parts.push(`${off} between the beats`)
  return `${parts.join(', ')}.`
}
