import { BEATS_PER_ROW, beatTimes, COUNT_IN, judge, makeTrack, rowBeat, ROWS, rowY, slidPast, trackById, tuneNote, type Mark, type Row, type Tap, type TrackId } from '../../lib/beatTables'
import type { Rng } from '../../lib/rng'

/**
 * One run of Beat Tables for the lab, by the real rules and with the real
 * clock's times. It knows nothing of the picture. It can begin part of the way
 * through, so a look can jump to a big moment.
 */
/** A player joins the band every this many right answers in a row. */
export const JOIN_EVERY = 5
/** A player who lost the beat has it back after this many right in a row. */
export const BACK_AFTER = 2
export const PLAYERS = 4
export interface Band { /** How many have come on. Nobody ever leaves. */ here: number; /** Which one has lost the beat, or -1. */ lost: number }
/** Who is on stage after these marks: a clean run brings players, a miss makes the newest one lose its place for a moment. */
export function bandAt(marks: readonly Mark[]): Band {
  let run = 0, here = 0, lost = -1
  for (const m of marks) {
    if (m === 'open') break
    if (m === 'miss') { run = 0; if (here) lost = here - 1; continue }
    run++; if (lost >= 0 && run >= BACK_AFTER) lost = -1
    if (run % JOIN_EVERY === 0 && here < PLAYERS) here++
  }
  return { here, lost }
}

export type Heard =
  | { k: 'tap'; lane: number } | { k: 'hit'; row: number; lane: number; grade: 'perfect' | 'good'; note: number; run: number }
  | { k: 'miss'; row: number; lane: number | null } | { k: 'join'; who: number } | { k: 'back'; who: number } | { k: 'end' }

export class BeatRun {
  readonly rows: Row[]; readonly beats: number[]; readonly hits: number[]; marks: Mark[]; readonly lanes: (number | null)[]
  /** When each row was decided, in ms. */
  readonly when: number[]
  run = 0; right = 0; over = false; band: Band = { here: 0, lost: -1 }
  /** The time on this run's own clock. The page sets it going. */
  clock: () => number = () => -1500
  /** Where the clock begins. The band can already be there. */
  readonly from: number
  private readonly ears = new Set<(e: Heard) => void>()
  constructor(readonly track: TrackId, first = 0, rng: Rng = Math.random) {
    this.rows = makeTrack(track, rng); this.beats = beatTimes(this.level); this.hits = this.rows.map((_, i) => this.beats[rowBeat(i)])
    this.marks = this.rows.map((_, i) => (i < first ? 'perfect' : 'open')); this.lanes = this.rows.map((r, i) => (i < first ? r.lane : null)); this.when = this.hits.slice()
    this.run = this.right = first; this.band = bandAt(this.marks); this.from = this.beats[rowBeat(first) - COUNT_IN]
  }
  get level() { return trackById(this.track).level }
  get now() { return this.clock() }
  get next() { return this.marks.indexOf('open') }
  on(f: (e: Heard) => void) { this.ears.add(f); return () => { this.ears.delete(f) } }
  private say(e: Heard) { for (const f of this.ears) f(e) }
  /** Beats since the first tick, with the part of the one we're in. */
  beat(t = this.now) {
    const b = this.beats; if (t < 0) return t / (b[1] - b[0])
    let i = Math.min(b.length - 2, Math.floor(t / (b[1] - b[0]))); while (i > 0 && b[i] > t) i--; while (i < b.length - 2 && b[i + 1] <= t) i++
    return i + (t - b[i]) / (b[i + 1] - b[i])
  }
  /** How far along a row is: 0 when it comes into view, 1 on the line. */
  along(i: number, t = this.now) { return rowY(this.level, this.hits[i], i, t) }
  private settle(i: number, m: Mark, lane: number | null, t: number) {
    this.marks = this.marks.map((x, k) => (k === i ? m : x)); this.lanes[i] = lane; this.when[i] = t
    const was = this.band; this.band = bandAt(this.marks)
    if (m === 'miss') { this.run = 0; this.say({ k: 'miss', row: i, lane }) }
    else { this.run++; this.say({ k: 'hit', row: i, lane: lane!, grade: m as 'perfect' | 'good', note: tuneNote(this.right++), run: this.run }) }
    if (was.lost >= 0 && this.band.lost < 0) this.say({ k: 'back', who: was.lost })
    if (this.band.here > was.here) this.say({ k: 'join', who: was.here })
  }
  tap(lane: number, t = this.now): Tap {
    const r = this.over ? { k: 'none' as const } : judge(this.rows, this.hits, this.marks, lane, t)
    if (r.k === 'none') this.say({ k: 'tap', lane }); else this.settle(r.row, r.k === 'wrong' ? 'miss' : r.grade, lane, t)
    return r
  }
  /** Rows that slid past, and the end. Call it every frame. */
  pass(t = this.now) {
    if (this.over) return
    for (const i of slidPast(this.hits, this.marks, t)) this.settle(i, 'miss', null, t)
    if (t > this.hits[ROWS - 1] + 500 && this.next < 0) { this.over = true; this.say({ k: 'end' }) }
  }
}
export { BEATS_PER_ROW, COUNT_IN, ROWS }
