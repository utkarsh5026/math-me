import { ac } from '../lib/audio'
import { getData } from '../lib/storage'

/**
 * The one clock of a groove. Sounds are booked ahead on the audio clock, and
 * the picture asks this same clock what is being heard right now, so a bell on
 * screen can't drift away from the bell in your ear. With the sound off it
 * keeps time on the page's own clock.
 */

/** How far ahead sounds are booked, and how late one may still be played, in seconds. */
const AHEAD = 0.15, LATE = 0.04

/** What the clock listens to: the audio time coming out of the speaker, or null when no audio runs; and the page's own time. Both in seconds. */
export interface Source { audio(): number | null; page(): number }

/** How long a sound takes from the audio clock to the speaker. Some browsers don't say; no speaker needs more than 0.3 s. */
const latency = (c: AudioContext) => Math.min(0.3, Math.max(0, c.outputLatency || c.baseLatency || 0))
export const speaker: Source = {
  audio: () => { try { if (!getData().sound) return null; const c = ac(); return c.state === 'running' ? c.currentTime - latency(c) : null } catch { return null } },
  page: () => performance.now() / 1000,
}

export class Beat {
  private readonly src: Source
  /** Where beat 0 is on the page's clock, and on the audio clock while that runs. */
  private page0: number
  private audio0: number | null = null
  private timer = 0
  private next = 0
  private step = 0.3
  private cue: ((s: number, inSec: number) => boolean) | null = null
  constructor(src: Source = speaker) { this.src = src; this.page0 = src.page() }

  /**
   * Seconds since beat 0, as heard now. The audio clock moves in small jumps,
   * so the page's clock carries the time between them and is pulled over a
   * little at every look. If the audio stops (a phone call) time goes on, and
   * picks the audio up again from wherever it has got to.
   */
  now(): number {
    const p = this.src.page(), a = this.src.audio()
    if (a === null) { this.audio0 = null; return p - this.page0 }
    if (this.audio0 === null) { this.audio0 = a - (p - this.page0); return p - this.page0 }
    const off = a - this.audio0 - (p - this.page0)
    this.page0 -= Math.abs(off) > 0.06 ? off : off * 0.1
    return p - this.page0
  }

  /**
   * Beat 0 comes `lead` seconds from now. `cue(s, inSec)` books the sounds of
   * step `s`, that many seconds ahead, and says false when it can't tell yet
   * (it is asked again until the step is too late).
   */
  start(lead: number, step: number, cue: (s: number, inSec: number) => boolean, from = 0) {
    this.stop()
    this.page0 = this.src.page() + lead - from * step; this.audio0 = null
    this.step = step; this.next = Math.ceil(from); this.cue = cue
    this.pump()
    this.timer = window.setInterval(() => this.pump(), 25)
  }
  /** Books every step that is due soon. */
  pump() {
    const c = this.cue
    if (!c) return
    for (;;) {
      const wait = this.next * this.step - this.now()
      if (wait > AHEAD) return
      if (!c(this.next, Math.max(0, wait)) && wait > -LATE) return
      this.next++
    }
  }
  /** Time goes on, but nothing more is booked. */
  stop() { clearInterval(this.timer); this.timer = 0; this.cue = null }
}
