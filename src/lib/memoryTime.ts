import { CHUNK, type Dir } from './memory'

/**
 * When each digit of Digit span can be read, in ms from the start of a round.
 * This is the test itself, so a new look may not change how long a digit is up:
 * memoryTime.test.ts holds these to the times the game had before the train.
 */

/** The first digit comes up this long after the round starts. */
export const LEAD = 700
/** Forwards and backwards: a digit is up for SHOWN, then the train has ROLL to bring the next one. */
export const SHOWN = 800
export const ROLL = 200
/** One digit a second. */
export const BEAT = SHOWN + ROLL

/** A digit is up from `on` until `off`. */
export interface Span { on: number; off: number }
/** The train stands still with wagons `first` to `last` in the middle, from `on` until `off`. */
export interface Stop extends Span { first: number; last: number }

/** How long digit `i` of `n` is up. In Chunks it stays until its three are full, and the last of them for one beat. */
export const upFor = (i: number, n: number, dir: Dir) =>
  dir === 'chunks' ? (Math.min(n, (Math.floor(i / CHUNK) + 1) * CHUNK) - i) * BEAT : SHOWN

/** Where the train stops for `n` digits: once for each digit, or once for each three in Chunks. It rolls between stops, when nothing is up. */
export function stops(n: number, dir: Dir): Stop[] {
  const by = dir === 'chunks' ? CHUNK : 1, out: Stop[] = []
  let t = LEAD
  for (let first = 0; first < n; first += by) {
    const last = Math.min(n, first + by) - 1, off = t + upFor(first, n, dir)
    out.push({ first, last, on: t, off })
    t = off + ROLL
  }
  return out
}

/** When every digit is up. Two are up at once only inside the same three. */
export const spans = (n: number, dir: Dir): Span[] =>
  stops(n, dir).flatMap(s => Array.from({ length: s.last - s.first + 1 }, (_, k) => ({ on: s.on + k * BEAT, off: s.off })))

/** When the player can start typing. */
export function showEnds(n: number, dir: Dir): number {
  const s = stops(n, dir), off = s.length ? s[s.length - 1].off : LEAD
  return dir === 'chunks' ? off : off + ROLL
}
