import { bestKey, capsOf, generate, par, pool, xpForBoard, type Board, type Level } from './pour'
import { hashSeed, type Rng } from './rng'

/**
 * Pour's Flood run (docs/hooks/pour.md, pour-5): Pi is in the cellar under the
 * jugs. Every move drips into the bucket, which holds as many moves as the
 * board needs. Once it is full, every further move lets the water in the
 * cellar rise a step. A board done without a spill lets Pi bail a step out,
 * until the storm comes: from then on what is in stays in. The run ends when
 * the water is at Pi's nose, and its score is the boards cleared.
 *
 * Boards that can't be done have a bucket too, or its size would say which
 * they are: see `bucketFor`. So "how much longer do I try?" is a real question.
 */

/** Steps of water from the cellar floor to Pi's nose. */
export const NOSE = 8
/** What a wrong "Can't be done" lets in. */
export const WRONG = 2
/** Boards cleared before the storm: after that nothing can be bailed out. */
export const STORM = 12
/** The best run, in boards cleared. Also the tag of a finished run. */
export const FLOOD_KEY = 'flood:run'

/** Harder boards as the run goes on. */
export const levelAt = (n: number): Level => (n < 2 ? 'Learn' : n < 5 ? 'Easy' : n < 9 ? 'Medium' : n % 2 ? 'Trio' : 'Hard')

/**
 * How many moves the bucket holds. On a board that can be done it is par. On
 * one that can't, it is the par of some board of the same level that looks
 * like it: the same jugs if the level deals any, or else the same biggest jug.
 * Always the same for the same board, so asking twice says nothing either.
 */
export function bucketFor(b: Board, level: Level): number {
  const p = par(b)
  if (p !== null) return p
  const caps = capsOf(b), big = Math.max(...caps), all = pool(level).solvable
  const same = all.filter(x => capsOf(x).join() === caps.join())
  const like = same.length ? same : all.filter(x => Math.max(...capsOf(x)) === big)
  const from = like.length ? like : all
  return par(from[hashSeed(bestKey(b)) % from.length])!
}

export interface Dealt { board: Board; level: Level; bucket: number }
export interface Flood {
  /** Steps of water in the cellar. */
  water: number
  /** Boards cleared. */
  cleared: number
  now: Dealt
  /** Moves on this board. */
  used: number
  /** A wrong "Can't be done" on this board: it can't be said again. */
  claimed: boolean
  /** XP the boards cleared so far are worth, each paid like the same board outside a run. */
  xp: number
}
const deal = (n: number, rng: Rng, last?: Board): Dealt => { const level = levelAt(n), board = generate(level, rng, last); return { board, level, bucket: bucketFor(board, level) } }
export const newRun = (rng: Rng): Flood => ({ water: 0, cleared: 0, now: deal(0, rng), used: 0, claimed: false, xp: 0 })
export const drowned = (f: Flood) => f.water >= NOSE
/** One more move: into the bucket, or over its edge. The move that finishes a board can't be the one that ends the run: Pi holds the last step back. */
export const drip = (f: Flood, done: boolean): Flood => { const used = f.used + 1; return { ...f, used, water: Math.min(done ? NOSE - 1 : NOSE, f.water + (used > f.now.bucket ? 1 : 0)) } }
/** Nothing spilled on this board so far, and no wrong claim. */
export const dry = (f: Flood) => f.used <= f.now.bucket && !f.claimed
export const stormy = (f: Flood) => f.cleared >= STORM
/** Whether finishing now would let Pi bail a step out. */
export const bails = (f: Flood) => dry(f) && f.water > 0 && !stormy(f)
/** Stars this board would be worth outside a run, counting the bucket as par. */
export const floodStars = (f: Flood) => (dry(f) ? 3 : f.used <= f.now.bucket + 2 ? 2 : 1)
/** This board is done, by reaching the amount or by a right "Can't be done". */
export const clear = (f: Flood, rng: Rng): Flood => ({ water: f.water - (bails(f) ? 1 : 0), cleared: f.cleared + 1, now: deal(f.cleared + 1, rng, f.now.board), used: 0, claimed: false, xp: f.xp + xpForBoard(f.now.level, floodStars(f)) })
/** It could be done after all. */
export const wrong = (f: Flood): Flood => ({ ...f, claimed: true, water: Math.min(NOSE, f.water + WRONG) })
