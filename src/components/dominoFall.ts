/**
 * Dominoes: a row of standing dominoes that really knock each other over. Nothing
 * here knows a time: a domino moves only when something touches it, so with
 * one taken out the chain stops there. Angles are radians from upright.
 */

/** How long, wide and thick a domino is, in squares. */
export const L = 1.86, W = 0.86, T = 0.3
/** Leaning less than this, a domino falls back onto its foot. */
export const TIP = Math.atan(T / L)
const G = 34, STEP = 1 / 480, FLAT = Math.PI / 2

/** How far a domino can lean before it touches the next one, `gap` further on and leaning by `next` itself. */
export function touch(gap: number, next: number) {
  const s = (gap * Math.cos(next) - T) / L
  return s >= 1 ? FLAT : Math.min(FLAT, next + Math.asin(Math.max(-1, s)))
}

export class Fall {
  readonly lean: number[]
  private readonly spin: number[]
  private readonly gaps: readonly number[]
  /** Where the last one is stopped by the bell. */
  private readonly end: number
  private readonly gone: ReadonlySet<number>
  private readonly met = new Set<number>()
  private rest = 0
  private readonly knock: (i: number, by: number, hard: number) => void
  /** `gaps[i]` is from domino i to i + 1. `knock` is told once for each domino, by which one; the bell is the one after the last. */
  constructor(gaps: readonly number[], end: number, knock: (i: number, by: number, hard: number) => void, gone: ReadonlySet<number> = new Set()) {
    this.gaps = gaps; this.end = end; this.knock = knock; this.gone = gone
    this.lean = new Array(gaps.length + 1).fill(0); this.spin = [...this.lean]
  }
  get n() { return this.lean.length }
  push(i = 0, speed = 1.5) { this.spin[i] = Math.max(this.spin[i], speed) }
  /** Nothing has moved for a moment. */
  get still() { return this.rest > 0.12 }
  /** The furthest domino that has been knocked. */
  get front() { return Math.min(this.n - 1, Math.max(0, ...this.met)) }
  step(dt: number) {
    for (let left = dt; left > 1e-9; left -= STEP) this.tick(Math.min(left, STEP))
  }
  private tick(d: number) {
    const { lean: a, spin: v, n } = this
    let moved = false
    for (let i = 0; i < n; i++) {
      if (this.gone.has(i) || (!a[i] && !v[i])) continue
      const was = a[i]
      v[i] += G * Math.sin(a[i] - TIP) * d; a[i] += v[i] * d
      if (a[i] <= 0) a[i] = v[i] = 0
      const last = i === n - 1, free = !last && this.gone.has(i + 1), stop = last ? this.end : free ? FLAT : touch(this.gaps[i], a[i + 1])
      if (a[i] >= stop) {
        a[i] = stop
        if (last || free) { if (last && !this.met.has(n)) { this.met.add(n); this.knock(n, i, v[i]) } v[i] = 0 }
        else {
          if (!this.met.has(i + 1)) { this.met.add(i + 1); this.knock(i + 1, i, v[i]) }
          // Two of the same weight that move on together share the speed.
          if (v[i] > v[i + 1]) v[i] = v[i + 1] = (v[i] + v[i + 1]) / 2
        }
      }
      if (Math.abs(a[i] - was) > 0.0004 * d * 480) moved = true
    }
    this.rest = moved ? 0 : this.rest + d
  }
}
