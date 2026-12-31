import { Band, SLOT } from './untangleMusic'
import { PARTS, type Note } from './untangleGroove'

/**
 * Keeps time for Pattern's Band: a loop that plays whatever `sheet` says, on
 * the instruments from Untangle's free play. With the sound off, or before the
 * phone allows any, the clock still runs, so the game plays the same.
 */
export class Loop {
  private c: AudioContext | null = null
  private band: Band | null = null
  private timer = 0
  /** When slot 0 was, on whichever clock is in use. */
  private from = 0
  private live = false
  /** Someone wants it playing, though the phone may not have allowed it yet. */
  private wanted = false
  private on: () => boolean
  private sheet: (slot: number) => readonly Note[]
  constructor(on: () => boolean, sheet: (slot: number) => readonly Note[]) { this.on = on; this.sheet = sheet }

  /** Starts from the top. Call it from a tap: a phone allows sound only then. */
  start() {
    this.stop()
    this.from = performance.now() / 1000 + 0.12
    this.wanted = true
    if (!this.on()) return
    try {
      const c = (this.c ??= new AudioContext({ latencyHint: 'interactive' }))
      this.band ??= new Band(c, c.destination, Math.random, s => this.sheet(s))
      const go = () => {
        if (this.live || !this.wanted || this.c !== c || !this.band) return
        const band = this.band
        this.live = true
        band.line(PARTS.map((_, part) => ({ part, x: part < 2 ? 0 : ((part * 5) % 7) / 3 - 1, loud: 0.9 })))
        this.from = c.currentTime + 0.12
        band.begin(this.from)
        const pump = () => band.fill(c.currentTime + 0.2)
        pump()
        this.timer = window.setInterval(pump, 45)
      }
      if (c.state === 'running') go()
      else void c.resume().then(go).catch(() => {})
    } catch { /* No audio here: the silent clock carries on. */ }
  }
  /** Where the loop is now, in slots since the start. */
  slot() {
    const now = this.live && this.c ? this.c.currentTime - (this.c.outputLatency || 0) : performance.now() / 1000
    return (now - this.from) / SLOT
  }
  /** Whether anything can be heard, so the game can ask for listening. */
  get heard() { return this.live && this.c?.state === 'running' }
  /** One note right now: a pad just tapped. */
  play(n: Note) { if (this.live && this.c?.state === 'running') this.band?.now(n) }
  /** The page came back, or was touched after a pause. */
  wake() { if (this.live && this.c && this.c.state !== 'running') void this.c.resume().catch(() => {}) }
  sleep() { if (this.live) void this.c?.suspend().catch(() => {}) }
  stop(secs = 0.3) {
    clearInterval(this.timer)
    if (this.live && this.c) this.band?.fade(this.c.currentTime, secs)
    this.live = this.wanted = false
  }
  close() { this.stop(0.05); void this.c?.close().catch(() => {}); this.c = null; this.band = null }
}
