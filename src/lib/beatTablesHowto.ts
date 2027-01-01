import type { Frame, HowToStep } from './howto'
import { BeatRun } from './beatRun'
import { beatTimes, rowBeat, type Mark, type Row } from './beatTables'

/**
 * Beat Tables' How to play: three self-playing steps on the real stage,
 * the pier or the flat lanes (tap the right key as its row reaches the line, keep the run going,
 * and a wrong key breaks the run). Plain data, so beatTablesHowto.test.ts can
 * judge every tap with the game's own judge at the moment the demo taps. The
 * board that draws it is src/components/BeatHowTo.tsx.
 */

export type BeatTarget = `key${number}`

export type BeatDemo = {
  /** Time on the track, in ms from the first count-in tick (the rows' positions follow from it). */
  t: number
  marks: Mark[]
  /** The key tapped for each row, if any. */
  hitLanes: (number | null)[]
  /** Strikes per key (so a press replays) and how the last one was judged. */
  keys: { n: number; kind: Mark }[]
  said: { n: number; lane: number; text: string; good: boolean } | null
  combo: number
  pi: 'focus' | 'correct' | 'oops' | 'cheer'
}

export type BeatStep = HowToStep<BeatDemo, BeatTarget>

/** The demo track: three rows of the × 5 table, a Learn track, at Learn's tempo. */
export const DEMO_ROWS: Row[] = [
  { q: '3 × 5', a: 3, b: 5, answer: 15, opts: [20, 15, 10], lane: 1 },
  { q: '6 × 5', a: 6, b: 5, answer: 30, opts: [30, 35, 31], lane: 0 },
  { q: '2 × 5', a: 2, b: 5, answer: 10, opts: [11, 5, 10], lane: 2 },
]
export const DEMO_LEVEL = 'Learn' as const
export const DEMO_HITS = DEMO_ROWS.map((_, i) => beatTimes(DEMO_LEVEL)[rowBeat(i)])
/** Longest gap between frames while the rows glide, in ms. */
const GLIDE = 160

const keys0 = () => [0, 1, 2].map(() => ({ n: 0, kind: 'open' as Mark }))
const start = (t: number, extra: Partial<BeatDemo> = {}): BeatDemo =>
  ({ t, marks: DEMO_ROWS.map(() => 'open'), hitLanes: DEMO_ROWS.map(() => null), keys: keys0(), said: null, combo: 0, pi: 'focus', ...extra })

/** A small builder that reads like play: glide the clock along, move the hand, tap a key. */
function script(from: BeatDemo) {
  const frames: Frame<BeatDemo, BeatTarget>[] = []
  let s = { ...from, marks: [...from.marks], hitLanes: [...from.hitLanes], keys: from.keys.map(k => ({ ...k })) }
  let said = from.said?.n ?? 0
  const api = {
    /** Let the clock run to time `t`, in frames of at most GLIDE ms; a hand move rides on the first frame. */
    to(t: number, hand?: BeatTarget | null) {
      let first = true
      while (s.t < t) {
        const next = Math.min(t, s.t + GLIDE)
        const f: Frame<BeatDemo, BeatTarget> = { set: { t: next }, ms: next - s.t }
        if (first && hand !== undefined) f.hand = hand
        frames.push(f)
        s = { ...s, t: next }
        first = false
      }
      return api
    },
    /** Tap a key now: a right answer for the row at the line is Perfect or Good; a wrong key misses it. */
    tap(lane: number, row: number, result: 'perfect' | 'good' | 'miss', pi?: BeatDemo['pi']) {
      const marks = s.marks.map((m, i) => (i === row ? result : m))
      const hitLanes = s.hitLanes.map((l, i) => (i === row ? lane : l))
      const keys = s.keys.map((k, i) => (i === lane ? { n: k.n + 1, kind: result } : k))
      const combo = result === 'miss' ? 0 : s.combo + 1
      const text = result === 'perfect' ? 'Perfect' : result === 'good' ? 'Good' : 'Wrong key'
      const set: Partial<BeatDemo> = { marks, hitLanes, keys, combo, said: { n: ++said, lane, text, good: result !== 'miss' }, pi: pi ?? (result === 'miss' ? 'oops' : 'correct') }
      frames.push({ hand: `key${lane}`, tap: true, set, ms: 60 })
      s = { ...s, ...set }
      return api
    },
    /** Hide the hand and hold, clock stopped. */
    rest(ms: number) { frames.push({ hand: null, set: { said: null, pi: 'focus' }, ms }); return api },
    frames: () => frames,
  }
  return api
}

const [h0, h1, h2] = DEMO_HITS

// Step 1: one row comes down; tap 15 right on the line.
const s1 = script(start(h0 - 1800)).to(h0 - 900).to(h0, 'key1').tap(1, 0, 'perfect').to(h0 + 500).rest(900)
// Step 2: from a run of 1, a Good (80 ms late) and then a Perfect.
const s2from = start(h0 + 300, { marks: ['perfect', 'open', 'open'], hitLanes: [1, null, null], combo: 1 })
const s2 = script(s2from).to(h1 - 500, 'key0').to(h1 + 80).tap(0, 1, 'good').to(h2 - 500, 'key2').to(h2).tap(2, 2, 'perfect', 'cheer').to(h2 + 500).rest(900)
// Step 3: a run of 2, then the wrong key.
const s3from = start(h1 + 300, { marks: ['perfect', 'good', 'open'], hitLanes: [1, 0, null], combo: 2 })
const s3 = script(s3from).to(h2 - 500, 'key0').to(h2).tap(0, 2, 'miss').to(h2 + 600).rest(1100)

export const BEAT_HOWTO: BeatStep[] = [
  {
    caption: 'Tap the right answer as it lands',
    sub: 'Read the sum in the purple card. When its row lands, tap its key. Right on the beat is **Perfect**.',
    start: start(h0 - 1800),
    frames: s1.frames(),
    still: { t: h0, hand: 'key1' },
  },
  {
    caption: 'Keep the run going, on the beat',
    sub: 'A little off the beat is **Good**. Five right in a row, and somebody joins the band.',
    start: s2from,
    frames: s2.frames(),
    still: { t: h1 + 80, marks: ['perfect', 'good', 'open'], hitLanes: [1, 0, null], combo: 2, hand: 'key0' },
  },
  {
    caption: 'A wrong key breaks the run',
    sub: 'So does letting a row slide past. Stars count right answers: _95%_ of the track for three.',
    start: s3from,
    frames: s3.frames(),
    still: { t: h2, marks: ['perfect', 'good', 'miss'], hitLanes: [1, 0, 0], combo: 0, pi: 'oops', hand: 'key0' },
  },
]

/**
 * A demo as a run, so the game's own stage can show it. The script moves its
 * clock in steps; here it glides from one to the next, and every key it taps
 * is passed on as a real one would be.
 */
export class BeatDemoRun extends BeatRun {
  private a = 0; private b = 0; private at = 0
  constructor(private readonly wall: () => number = () => performance.now()) {
    super('x5', 0, undefined, DEMO_ROWS)
    this.clock = () => Math.min(this.b, this.a + this.wall() - this.at)
  }
  /** Always the same early evening: three rows are no whole song. */
  override get gone() { return 0.12 }
  show(d: BeatDemo) {
    const was = this.marks, back = !this.at || d.t < this.b || was.some((m, i) => m !== 'open' && d.marks[i] !== m)
    this.a = back ? d.t : this.now; this.b = d.t; this.at = this.wall()
    this.marks = [...d.marks]; this.run = d.combo; this.right = d.marks.filter(m => m === 'perfect' || m === 'good').length
    d.hitLanes.forEach((l, i) => { this.lanes[i] = l })
    d.marks.forEach((m, i) => {
      if (m === 'open' || was[i] === m) return
      this.when[i] = back ? this.hits[i] : d.t
      const lane = d.hitLanes[i]
      if (!back && lane !== null) this.say(m === 'miss' ? { k: 'miss', row: i, lane } : { k: 'hit', row: i, lane, grade: m, note: 0, run: d.combo })
    })
  }
}
