/**
 * The clock every show runs on (K2 in docs/feel/kit.md): a scene is a list of
 * acts, and a move that is waiting makes them all run faster. It holds the
 * freeze, the slow motion and the shake too, and turns all three off when the
 * player asks for reduced motion.
 *
 * The rule that keeps a show honest: ask the game's rules first, update the
 * state at once, and only then lay out the acts. So the state is always right
 * already, and an undo or a second move never meets a half-finished one.
 */
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const ease = (k: number) => k * k * (3 - 2 * k)
export const out = (k: number) => 1 - (1 - k) ** 3

interface Act { at: number; dur: number; run?: (k: number) => void; start?: () => void; on: boolean }

/** A scene is a list of acts. A move that is waiting makes the whole clock run faster, so nobody waits for a show. */
export class Clock {
  t = 0
  calm = false
  /** A move is waiting. */
  hurry = false
  shake = 0
  private now = 0
  private acts: Act[] = []
  private stop = 0
  private slow = 1
  private slowFor = 0

  get busy() { return this.acts.length > 0 }
  act(at: number, dur: number, run?: (k: number) => void, start?: () => void) { this.acts.push({ at: this.now + at, dur, run, start, on: false }) }
  at(at: number, go: () => void) { this.act(at, 0.001, undefined, go) }
  freeze(s: number) { if (!this.calm) this.stop = Math.max(this.stop, s) }
  slowdown(k: number, s: number) { if (!this.calm && !this.hurry) { this.slow = k; this.slowFor = s } }
  jolt(k: number) { if (!this.calm) this.shake = Math.min(1.2, Math.max(this.shake, k)) }
  clear() { this.acts = []; this.stop = 0; this.slow = 1; this.slowFor = 0 }

  /** Moves time on, runs what is due, and says how much the world moved. */
  tick(dt: number): number {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2.6)
    if (this.stop > 0) { this.stop -= dt * (this.hurry ? 4 : 1); return 0 }
    if (this.slowFor > 0) { this.slowFor -= dt; if (this.slowFor <= 0 || this.hurry) { this.slow = 1; this.slowFor = 0 } }
    const d = dt * (this.hurry ? 2.6 : 1) * this.slow
    this.now += d
    for (const a of this.acts.filter(x => x.at <= this.now).sort((x, y) => x.at - y.at)) {
      if (!this.acts.includes(a)) continue
      if (!a.on) { a.on = true; a.start?.() }
      const k = clamp((this.now - a.at) / a.dur + 1e-6, 0, 1)
      a.run?.(k)
      if (k >= 1) this.acts = this.acts.filter(x => x !== a)
      if (this.stop > 0) break
    }
    return d
  }
}
