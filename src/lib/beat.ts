/**
 * One clock for a rhythm game whose picture has to keep time with its sound.
 * Sounds are booked ahead on the audio clock, and the picture asks this same
 * clock what is being heard right now, so a bell on screen can't drift away
 * from the bell in your ear. With the sound off it keeps time on the page's
 * own clock. (`beatClock` in sound.ts books sounds the same way, but its
 * picture runs on the page's clock from there on.)
 */

/** How far ahead sounds are booked, and how late one may still be played, in seconds. */
export const AHEAD = 0.15, LATE = 0.04
/** More than this out, and the clock jumps to the sound at once instead of easing over, in seconds. */
const JUMP = 0.06

/** What the clock listens to, in seconds: the audio time coming out of the speaker (null while no audio runs), and the page's own time. */
export interface Source { audio(): number | null; page(): number }

export class Beat {
  private readonly src: Source
  /** Where beat 0 is on the page's clock, and on the audio clock while that runs. */
  private page0: number
  private audio0: number | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private next = 0
  private step = 1
  private cue: ((s: number, inSec: number) => boolean) | null = null
  constructor(src: Source) { this.src = src; this.page0 = src.page() }

  /**
   * Seconds since beat 0, as heard now. The audio clock moves in small jumps,
   * so the page's clock carries the time between them and is pulled over a
   * little at every look. If the audio stops (a phone call) time goes on, and
   * picks the audio up again from wherever it has got to.
   */
  now(): number {
    const p = this.src.page(), a = this.src.audio()
    if (a === null) this.audio0 = null
    else if (this.audio0 === null) this.audio0 = a - (p - this.page0)
    else {
      const off = a - this.audio0 - (p - this.page0)
      this.page0 -= Math.abs(off) > JUMP ? off : off * 0.1
    }
    return p - this.page0
  }

  /**
   * Step `from` comes `lead` seconds from now, and steps are `step` seconds
   * long. `cue(s, inSec)` books the sounds of step `s`, that many seconds
   * ahead, and says false when it can't tell yet: it is asked again until the
   * step is too late.
   */
  start(lead: number, step: number, cue: (s: number, inSec: number) => boolean, from = 0) {
    this.stop()
    this.page0 = this.src.page() + lead - from * step; this.audio0 = null
    this.step = step; this.next = from; this.cue = cue
    this.pump()
    this.timer = setInterval(() => this.pump(), 25)
  }
  /** Books every step that is due soon. */
  pump() {
    while (this.cue) {
      const wait = this.next * this.step - this.now()
      if (wait > AHEAD || (!this.cue(this.next, Math.max(0, wait)) && wait > -LATE)) return
      this.next++
    }
  }
  /** Time goes on, but nothing more is booked. */
  stop() { clearInterval(this.timer); this.cue = null }
}
