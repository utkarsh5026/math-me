import { hiss, tone } from '../lib/audio'
import { BELL_HZ, COUNT_IN, DOWNBEATS, judge, LISTEN_LOOPS, MAX_LOOPS, noteAt, SLIP_TEXT, stars, stepMs, STEPS, windowMs, type Groove, type Slip } from '../lib/chime'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import type { Beat } from './chime-beat'
import type { ChimeShow } from './chime-show'

/**
 * One groove, played: the timeline (count-in, Pi's two passes, your loops), the
 * sounds booked for each step, and what the picture is told. The rules are
 * src/lib/chime.ts's own `judge` and `stars`. The show is only ever told about
 * notes you may see: Pi's while Pi plays, and afterwards the ones you locked.
 */
export type Phase = 'ready' | 'count' | 'listen' | 'play' | 'win' | 'done'
export const PLAY_AT = COUNT_IN + LISTEN_LOOPS * STEPS, END_AT = PLAY_AT + MAX_LOOPS * STEPS
const big = (k: number) => (DOWNBEATS as readonly number[]).includes(k)
const loud = () => getData().sound

/** One bell, `at` seconds from now: Chime's own bell, booked ahead. */
export const bellAt = (i: number, at: number) => { if (!loud()) return; const f = BELL_HZ[i]; tone(f, at, 0.9, 'sine', 0.11); tone(f * 2.76, at, 0.32, 'sine', 0.035); tone(f * 5.4, at, 0.1, 'sine', 0.018); tone(f * 4, at, 0.012, 'triangle', 0.03) }
const tickAt = (at: number, down: boolean) => { if (loud()) tone(down ? 1560 : 1150, at, down ? 0.03 : 0.02, 'square', down ? 0.03 : 0.016) }
/** Full marks: a small high bell on top of the last lap (C7 on the first big beat, G6 on the second). */
const topBell = (at: number, k: number) => { if (loud()) { tone(k ? 1568 : 2093, at, 0.8, 'sine', 0.06); tone((k ? 1568 : 2093) * 2.76, at, 0.2, 'sine', 0.012) } }
/** A slip is a hand on the bell. Early tips up, late sinks, so the ear can tell them apart too. */
const clunk = (why: Slip) => {
  if (!loud()) return
  if (why === 'early') { tone(230, 0, 0.1, 'sine', 0.11, 330); tone(620, 0, 0.025, 'triangle', 0.03) }
  else if (why === 'late') { tone(270, 0, 0.17, 'sine', 0.11, 120); tone(430, 0, 0.025, 'triangle', 0.03) }
  else sfx.chimeSlip()
}
/** The birds leave the roof. */
const flapAway = () => { if (loud()) for (let i = 0; i < 7; i++) hiss(i * 0.06, 0.05, 0.035, 2600 - i * 180, 700) }

export interface Said { n: number; text: string; good: boolean }

export class Round {
  phase: Phase = 'ready'
  locked: number[] = []
  slips = 0
  /** The loop the last note locked in, from 0. */
  won: number | null = null
  said: Said | null = null
  private endAt = Infinity
  private seen = -1
  /** Pi's part was skipped, so Pi rings nothing. */
  private joined = false
  /** Taps the lab makes by itself: [seconds since beat 0, bell]. */
  private robot: [number, number][] = []
  readonly step: number
  readonly g: Groove
  private readonly beat: Beat
  private readonly show: ChimeShow
  private readonly change: () => void
  constructor(g: Groove, beat: Beat, show: ChimeShow, change: () => void) { this.g = g; this.beat = beat; this.show = show; this.change = change; this.step = stepMs(g.bpm) / 1000 }

  get pos() { return this.phase === 'ready' || this.phase === 'done' ? null : this.beat.now() / this.step }
  get stars() { return stars(this.won, this.slips) }
  get loop() { const p = this.pos; return p === null ? 0 : Math.min(MAX_LOOPS, Math.max(1, Math.floor((p - PLAY_AT) / STEPS) + 1)) }

  /** `from` is the step to join at: 0 for the count-in, PLAY_AT for your own loops. */
  start(from = 0) {
    this.phase = 'count'; this.seen = Math.ceil(from) - 1
    this.show.begin()
    this.beat.start(0.3, this.step, (s, at) => this.cue(s, at), from)
    this.frame(); this.change()
  }
  stop() { this.beat.stop() }

  /** The note that sounds by itself on step `s`, or -1. */
  private plays(s: number) {
    const i = noteAt(this.g, ((s % STEPS) + STEPS) % STEPS)
    if (i < 0 || s < COUNT_IN) return -1
    if (s < PLAY_AT) return this.joined ? -1 : i
    return this.locked.includes(i) && (s < END_AT || (this.won !== null && s < this.endAt)) ? i : -1
  }
  private cue(s: number, at: number): boolean {
    const k = s % STEPS
    if (s < COUNT_IN) { if (k % 2 === 0) tickAt(at, big(k)); return true }
    if (s >= END_AT && this.won === null) return false
    if (s >= this.endAt) return true
    if (big(k)) tickAt(at, k === 0)
    const i = this.plays(s)
    if (i >= 0) bellAt(this.g.notes[i].bell, at)
    if (this.won !== null && this.stars === 3 && s >= this.endAt - STEPS && big(k)) topBell(at, k)
    return true
  }

  /** Every frame: tells the show what is coming that may be seen, and moves the round on. */
  frame() {
    if (this.phase === 'ready' || this.phase === 'done') return
    const t = this.beat.now(), g = t / this.step, s = Math.floor(g), show = this.show
    while (this.robot.length && this.robot[0][0] <= t) { const [at, b] = this.robot.shift()!; this.tap(b, t - at) }
    show.hand = Math.max(0, g)
    // Two steps ahead is enough for a bell to swing back before its note.
    for (let n = Math.max(0, s); n <= s + 2; n++) { const i = this.plays(n); if (i >= 0) show.plan(n, this.g.notes[i].bell, n * this.step, n >= PLAY_AT && this.won !== null && n >= this.endAt - STEPS ? 1.25 : 1) }
    while (this.seen < s) this.reach(++this.seen)
  }
  private reach(s: number) {
    const k = ((s % STEPS) + STEPS) % STEPS, show = this.show
    if (s < 0) return
    if (s < COUNT_IN) { if (k % 2 === 0) { show.beat(big(k)); show.hub = String(4 - k / 2); if (big(k)) buzz(15) } return }
    if (s < PLAY_AT) {
      if (this.phase === 'count') { this.phase = 'listen'; show.mood = 'listen'; this.change() }
      show.hub = '♪'
      if (k === 0) show.pegs = []
      if (k % 2 === 0) show.beat(big(k))
      const i = this.plays(s)
      if (i >= 0) show.peg(this.g.notes[i].step, this.g.notes[i].bell, false)
      return
    }
    if (this.phase === 'count' || this.phase === 'listen') { this.phase = 'play'; show.mood = 'play'; show.pegs = show.pegs.filter(p => p.mine); this.change() }
    if (this.phase === 'play' && s >= END_AT) { sfx.chimeOut(); show.out(); this.finish(); return }
    if (this.phase === 'win' && s >= this.endAt) { show.rest(this.stars === 3); this.finish(); return }
    if (k === 0) { if (s > PLAY_AT && this.phase === 'play') sfx.chimeLap(); show.hub = String(this.loop); this.change() }
    if (k % 2 === 0) show.beat(big(k))
    if (big(k)) buzz(k === 0 ? 20 : 12)
    if (this.phase === 'win' && s === this.endAt - STEPS) { show.party(this.stars === 3, STEPS * this.step); flapAway() }
  }
  private finish() {
    // Out of loops: now the whole groove may be seen.
    if (this.won === null) this.g.notes.forEach((n, i) => { if (!this.locked.includes(i)) this.show.peg(n.step, n.bell, false) })
    this.beat.stop(); this.robot = []; this.phase = 'done'; this.show.hand = null; this.change()
  }

  /** `lag` is how long ago the finger came down, in seconds. */
  tap(bell: number, lag = 0) {
    if (bell >= this.g.bells) return
    sfx.chimeBell(bell, true)
    // Your first beat may come a hair early, while Pi's last pass still fades: it locks if it's right, and costs nothing if it isn't.
    const at = this.beat.now() - lag, eager = this.phase === 'listen' && at > (PLAY_AT - 0.5) * this.step
    if (this.phase !== 'play' && !eager) { this.show.strike(bell, 'ring'); return }
    const r = judge(this.g, this.locked, bell, (at - PLAY_AT * this.step) * 1000)
    if (eager && r.k !== 'lock') { this.show.strike(bell, 'ring'); return }
    if (r.k === 'lock') {
      this.locked = [...this.locked, r.note]
      sfx.chimeLock(); buzz(10)
      this.show.strike(bell, 'lock'); this.show.peg(this.g.notes[r.note].step, bell, true)
      this.say(r.spot ? 'Spot on!' : 'Locked', true)
      if (this.locked.length === this.g.notes.length) {
        const near = Math.round(at / this.step)
        this.won = Math.min(MAX_LOOPS - 1, Math.max(0, Math.floor((near - PLAY_AT) / STEPS)))
        this.phase = 'win'; this.endAt = (Math.floor(near / STEPS) + 2) * STEPS
        sfx.chimeFull(this.g.bells); this.show.full()
      }
    } else if (r.k === 'slip') {
      this.slips++; clunk(r.why); buzz(30)
      this.show.strike(bell, r.why); this.show.miss(at / this.step, bell, r.why)
      this.say(SLIP_TEXT[r.why], false)
    } else this.show.strike(bell, 'ring')
    this.change()
  }
  private say(text: string, good: boolean) { this.said = { n: (this.said?.n ?? 0) + 1, text, good } }

  // ---------- what the lab's buttons do ----------

  /** Joins at your turn with the first `n` notes locked, so a big moment is a second away. */
  jump(n: number, from = PLAY_AT) {
    this.locked = this.g.notes.slice(0, n).map((_, i) => i)
    this.joined = true; this.start(from)
    this.show.mood = 'play'; this.show.pegs = []
    this.locked.forEach(i => this.show.peg(this.g.notes[i].step, this.g.notes[i].bell, true))
  }
  /** Books a tap for the next open note: right on it, too early, too late, on an empty step, or on the wrong bell. */
  book(kind: 'lock' | 'all' | Slip) {
    const t = this.beat.now(), open = this.g.notes.filter((_, i) => !this.locked.includes(i))
    const off = (windowMs(this.g.bpm) / 1000 + this.step / 2) / 2
    const when = (step: number) => { let s = PLAY_AT + step; while (s * this.step < t + 0.35) s += STEPS; return s * this.step }
    if (kind === 'all') { this.robot = open.map(n => [when(n.step) + (n.step % 3) * 0.012, n.bell] as [number, number]).sort((a, b) => a[0] - b[0]); return }
    const next = [...open].sort((a, b) => when(a.step) - when(b.step))[0]
    if (!next) return
    const empty = Array.from({ length: STEPS }, (_, k) => k).filter(k => noteAt(this.g, k) < 0).sort((a, b) => when(a) - when(b))[0]
    this.robot = [kind === 'early' ? [when(next.step) - off, next.bell] : kind === 'late' ? [when(next.step) + off, next.bell] : kind === 'empty' ? [when(empty), next.bell] : kind === 'bell' ? [when(next.step), (next.bell + 1) % this.g.bells] : [when(next.step), next.bell]]
  }
}
