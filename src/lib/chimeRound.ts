import type { Beat } from './beat'
import { COUNT_IN, DOWNBEATS, judge, LISTEN_LOOPS, MAX_LOOPS, noteAt, SLIP_TEXT, stars, stepMs, STEPS, type Groove, type Slip } from './chime'

/**
 * One groove of Chime, played: the timeline (count-in, Pi's two passes, your
 * loops, the last lap), the sounds booked for each step, and what the tower is
 * told. The rules are chime.ts's own `judge` and `stars`.
 *
 * The tower is only ever told about notes you may see: Pi's while Pi plays, and
 * afterwards the ones you have locked. So it can't give away what it doesn't
 * know.
 */
export type Phase = 'ready' | 'count' | 'listen' | 'play' | 'win' | 'done'
/** The timeline in steps from the first tick of the count-in. */
export const PLAY_AT = COUNT_IN + LISTEN_LOOPS * STEPS, END_AT = PLAY_AT + MAX_LOOPS * STEPS
/** From pressing Play to the first tick, in seconds. */
export const LEAD = 0.3

/** What the picture is told. `chimeShow.ts` is the real one. */
export interface Tower {
  /** Where the hand is, in steps, or null at rest; what the hub says; how far the sun has sunk (0 to 1). */
  hand: number | null; hub: string; sun: number
  begin(): void
  /** It is your turn: Pi's notes come off the wheel. */
  turn(): void
  /** A note that may be seen is coming, `at` seconds after beat 0. Said again every frame. */
  plan(key: number, bell: number, at: number, amp?: number): void
  strike(bell: number, kind: 'ring' | 'lock' | Slip): void
  peg(step: number, bell: number, mine: boolean): void
  /** Everything comes off the wheel. */
  clear(): void
  miss(at: number, bell: number, why: Slip): void
  beat(big: boolean): void
  full(): void
  party(perfect: boolean, secs: number): void
  rest(perfect: boolean): void
  out(): void
}
/** What the round sounds and feels like. Times are seconds from now. */
export interface Voice {
  tick(at: number, big: boolean): void; bell(bell: number, at: number): void; top(at: number, second: boolean): void
  strike(bell: number): void; lock(): void; slip(why: Slip): void; lap(): void; full(bells: number): void; out(): void; birds(): void
  /** The last chord, after the last lap. */
  rest(bells: number): void
  buzz(ms: number): void
}
export interface Said { n: number; text: string; good: boolean; /** What went wrong, for a slip. */ why?: Slip }

const big = (k: number) => (DOWNBEATS as readonly number[]).includes(k)

export class Round {
  phase: Phase = 'ready'
  locked: readonly number[] = []
  slips = 0
  /** The loop the last note locked in, from 0. */
  won: number | null = null
  /** The word for your last tap. */
  said: Said | null = null
  /** One step, in seconds. */
  readonly step: number
  readonly g: Groove
  private readonly beat: Beat
  private readonly tower: Tower
  private readonly voice: Voice
  private readonly change: () => void
  /** The step the last lap ends on. */
  private endAt = Infinity
  private seen = -1
  /** `change` is called whenever something the page shows has changed. */
  constructor(g: Groove, beat: Beat, tower: Tower, voice: Voice, change: () => void) { this.g = g; this.beat = beat; this.tower = tower; this.voice = voice; this.change = change; this.step = stepMs(g.bpm) / 1000 }

  get stars() { return stars(this.won, this.slips) }
  /** Which of your loops it is, from 1. */
  get loop() { return this.phase === 'play' || this.phase === 'win' ? Math.min(MAX_LOOPS, Math.max(1, Math.floor((this.beat.now() / this.step - PLAY_AT) / STEPS) + 1)) : 0 }

  start() {
    if (this.phase !== 'ready') return
    this.phase = 'count'; this.tower.begin()
    this.beat.start(LEAD, this.step, (s, at) => this.cue(s, at))
    this.change()
  }
  /** The page is going away. */
  stop() { this.beat.stop() }

  /** The note that sounds by itself on step `s`, or -1. */
  private plays(s: number) {
    const i = s < COUNT_IN ? -1 : noteAt(this.g, s % STEPS)
    return i < 0 || s < PLAY_AT ? i : this.locked.includes(i) && (this.won === null ? s < END_AT : s < this.endAt) ? i : -1
  }
  private lastLap(s: number) { return this.won !== null && s >= this.endAt - STEPS }

  private cue(s: number, at: number): boolean {
    const k = s % STEPS
    if (s < COUNT_IN) { if (k % 2 === 0) this.voice.tick(at, big(k)); return true }
    // Whether anything comes after the last loop hangs on a tap that may still be made.
    if (s >= END_AT && this.won === null) return false
    if (s >= this.endAt) return true
    if (big(k)) this.voice.tick(at, k === 0)
    const i = this.plays(s)
    if (i >= 0) this.voice.bell(this.g.notes[i].bell, at)
    if (this.lastLap(s) && this.stars === 3 && big(k)) this.voice.top(at, k > 0)
    return true
  }

  /** Every frame: tells the tower what is coming that may be seen, and moves the round on. */
  frame() {
    if (this.phase === 'ready' || this.phase === 'done') return
    const g = this.beat.now() / this.step, s = Math.floor(g)
    this.tower.hand = Math.max(0, g)
    if (this.phase === 'play') this.tower.sun = Math.min(1, Math.max(0, (g - PLAY_AT) / (END_AT - PLAY_AT)))
    // Two steps ahead is enough for a bell to swing back before its note.
    for (let n = Math.max(0, s); n <= s + 2; n++) { const i = this.plays(n); if (i >= 0) this.tower.plan(n, this.g.notes[i].bell, n * this.step, this.lastLap(n) ? 1.25 : 1) }
    while (this.seen < s) this.reach(++this.seen)
  }

  /** The hand reaches step `s`. */
  private reach(s: number) {
    const k = s % STEPS, { tower, voice } = this
    if (this.phase === 'done') return
    if (this.phase === 'play' && s >= END_AT) {
      // Out of loops: now the whole groove may be seen.
      this.g.notes.forEach((n, i) => { if (!this.locked.includes(i)) tower.peg(n.step, n.bell, false) })
      voice.out(); tower.out(); this.finish(); return
    }
    if (this.phase === 'win' && s >= this.endAt) { tower.rest(this.stars === 3); voice.rest(this.g.bells); this.finish(); return }
    if (k % 2 === 0) tower.beat(big(k))
    if (s < COUNT_IN) { if (k % 2 === 0) tower.hub = String(4 - k / 2); if (big(k)) voice.buzz(15); return }
    if (s < PLAY_AT) {
      if (k === 0) { tower.clear(); tower.hub = '♪' }
      const i = this.plays(s)
      if (i >= 0) tower.peg(this.g.notes[i].step, this.g.notes[i].bell, false)
      if (this.phase === 'count') { this.phase = 'listen'; this.change() }
      return
    }
    // The beat buzzes too, so you can play with the sound off.
    if (big(k)) voice.buzz(k === 0 ? 20 : 12)
    if (this.phase === 'count' || this.phase === 'listen') { this.phase = 'play'; tower.turn() }
    if (this.phase === 'win' && s === this.endAt - STEPS) { tower.party(this.stars === 3, STEPS * this.step); voice.birds() }
    if (k === 0) { if (s > PLAY_AT && this.phase === 'play') voice.lap(); tower.hub = String(this.loop); this.change() }
  }
  private finish() { this.beat.stop(); this.phase = 'done'; this.tower.hand = null; this.change() }

  /** You ring a bell. `lag` is how long ago the finger came down, in seconds. */
  tap(bell: number, lag = 0) {
    if (bell >= this.g.bells) return
    const { tower, voice } = this
    voice.strike(bell)
    // Your first beat may come a hair early, while Pi's last note still rings: it locks if it's right, and costs nothing if it isn't.
    const at = this.beat.now() - lag, eager = this.phase === 'listen' && at > (PLAY_AT - 0.5) * this.step
    const r = this.phase === 'play' || eager ? judge(this.g, this.locked, bell, (at - PLAY_AT * this.step) * 1000) : null
    if (r?.k === 'lock') {
      this.locked = [...this.locked, r.note]
      voice.lock(); voice.buzz(10)
      tower.strike(bell, 'lock'); tower.peg(this.g.notes[r.note].step, bell, true)
      this.say(r.spot ? 'Spot on!' : 'Locked', true)
      if (this.locked.length === this.g.notes.length) {
        const near = Math.round(at / this.step)
        this.won = Math.min(MAX_LOOPS - 1, Math.max(0, Math.floor((near - PLAY_AT) / STEPS)))
        // The finished groove plays one whole lap before the results.
        this.phase = 'win'; this.endAt = (Math.floor(near / STEPS) + 2) * STEPS
        voice.full(this.g.bells); tower.full()
      }
    } else if (r?.k === 'slip' && !eager) {
      this.slips++
      voice.slip(r.why); voice.buzz(30)
      tower.strike(bell, r.why); tower.miss(at / this.step, bell, r.why)
      this.say(SLIP_TEXT[r.why], false, r.why)
    } else { tower.strike(bell, 'ring'); return }
    this.change()
  }
  private say(text: string, good: boolean, why?: Slip) { this.said = { n: (this.said?.n ?? 0) + 1, text, good, why } }
}
