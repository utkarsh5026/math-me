/**
 * Trace's caterpillar, as plain numbers: where its segments sit, which way its
 * head faces, how long it takes to unroll back the way it came or to curl up
 * and run out under the board, and how far a hop goes. The drawing is in
 * src/components/TracePieces.tsx; none of this changes a rule or how fast the
 * drag answers the finger.
 *
 * Board units: one tile per unit, tile k's centre at ((k mod n) + ½, ⌊k / n⌋ + ½).
 */

/** A point on the board in tile units: (0, 0) is the top left corner, (n, n) the bottom right. */
export type Pt = { x: number; y: number }

/** The centre of tile `i` on an n × n board. */
export const centre = (i: number, n: number): Pt => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 })

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * The body's width in tile units. A tile is 0.86 wide, so the body shows as a
 * band round each tile it's under and fills the gaps between them, and never
 * goes over a letter: it is drawn underneath the tiles.
 */
export const BODY = 1.08

/** Seconds a good word takes to curl up on its last tile. */
export const CURL_S = 0.14
/** Seconds the hidden word waits, a chrysalis, before the butterfly starts out. */
export const COCOON_S = 0.3
/** Seconds per tile the curled-up caterpillar takes to run down under the board. */
export const RUN_S = 0.05
/** Seconds of the hop from the board's edge into the garden. */
export const HOP_S = 0.42
/** Seconds of the butterfly's flight: into the garden by 70 %, then off. */
export const FLY_S = 1
/** The part of the flight at which the word lands in the garden. */
export const FLY_LAND = 0.7

/**
 * Which way the head faces, as a unit vector: from the second-last point to
 * the last, skipping a last step too short to tell (the finger still near the
 * middle of the tile it's on). Up when there's nothing to go by.
 */
export function heading(pts: readonly Pt[]): Pt {
  const last = pts.at(-1)
  if (!last) return { x: 0, y: -1 }
  for (let k = pts.length - 2; k >= 0; k--) {
    const d = dist(pts[k], last)
    if (d >= 0.2) return { x: (last.x - pts[k].x) / d, y: (last.y - pts[k].y) / d }
  }
  return { x: 0, y: -1 }
}

/**
 * Unrolling back the way it came, for a word that doesn't count: how long it
 * takes (quick, and a little longer for a longer word, never over a third of a
 * second) and the moment, from 0 to 1, the head reaches each tile going
 * backwards, by distance, so the head keeps pace with the body as it shortens.
 * `times[j]` is for the j-th tile from the end.
 */
export function unroll(pts: readonly Pt[]): { dur: number; times: number[] } {
  const back = [...pts].reverse()
  const run = [0]
  for (let j = 1; j < back.length; j++) run.push(run[j - 1] + dist(back[j - 1], back[j]))
  const total = run.at(-1) ?? 0
  const dur = Math.min(0.32, 0.1 + 0.04 * total)
  return { dur, times: total > 0 ? run.map(d => d / total) : run.map(() => 0) }
}

/**
 * How long after an unroll starts tile `k` of the path comes back up: the
 * moment the head, going backwards, leaves it.
 */
export function upDelay(pts: readonly Pt[], k: number): number {
  const { dur, times } = unroll(pts)
  return dur * (times[pts.length - 1 - k] ?? 0)
}

/**
 * A good word leaves the board: it curls up on its last tile (or, for the
 * hidden word, waits as a chrysalis) and runs straight down under the tiles to
 * the board's bottom edge, where the hop into the garden starts. `col` is the
 * column it comes out of; `out` the seconds until it gets there.
 */
export function leave(last: number, n: number, fly: boolean): { col: number; start: number; out: number } {
  const start = fly ? COCOON_S : CURL_S
  return { col: last % n, start, out: start + (n - centre(last, n).y) * RUN_S }
}

/**
 * The hop, in screen pixels, as keyframes: from just below the board's edge it
 * rises a hair (no further than the board's padding, so it never covers a
 * letter) and drops into the garden.
 */
export function hop(from: Pt, to: Pt): { x: number[]; y: number[]; times: number[] } {
  return { x: [from.x, from.x + (to.x - from.x) * 0.3, to.x], y: [from.y, from.y - 6, to.y], times: [0, 0.3, 1] }
}

/**
 * The butterfly's flight in screen pixels: a loop out from the board's edge,
 * down onto the garden by FLY_LAND, then off to the side, never back up over
 * the board.
 */
export function flight(from: Pt, to: Pt): { x: number[]; y: number[]; times: number[] } {
  const low = Math.max(from.y, to.y)
  return {
    x: [from.x, from.x + (to.x - from.x) * 0.4 + 24, to.x, to.x + 60],
    y: [from.y, from.y + (low - from.y) * 0.5 + 4, to.y, to.y + 8],
    times: [0, 0.35, FLY_LAND, 1],
  }
}

/**
 * How long a word's leaving lasts on the board, in seconds: the unroll and a
 * short fade, or the curl (or chrysalis) and the run down to the edge. The
 * game clears it then, so a tile it left comes straight back up next time.
 */
export function lasts(cells: readonly number[], n: number, kind: 'hop' | 'back' | 'fly'): number {
  if (kind === 'back') return unroll(cells.map(i => centre(i, n))).dur + 0.08
  return leave(cells.at(-1) ?? 0, n, kind === 'fly').out + 0.06
}
