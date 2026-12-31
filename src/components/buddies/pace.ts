/**
 * How much drawing a phone can take, with no UI. Frames are watched while
 * something moves; when they come too slowly the picture gets a step simpler
 * (fewer dots, coarser shadows), and at the last step half as many frames. It
 * never steps back up: flicking between two looks is worse than either.
 */
export interface Step { /** Dots per point of the screen, at most. */ dots: number; /** Points across the shadow picture. */ shadow: number; /** Frames a second, at most. */ fps: number }
export const STEPS: readonly Step[] = [{ dots: 2, shadow: 1536, fps: 60 }, { dots: 1.5, shadow: 1024, fps: 60 }, { dots: 1, shadow: 768, fps: 60 }, { dots: 1, shadow: 512, fps: 30 }]
/** Frames looked at before deciding, and how long the middle one may take, in ms: under 45 a second is too slow. */
export const LOOK = 40
export const SLOW = 22

export class Pace {
  step = 0
  private seen: number[] = []
  get now(): Step { return STEPS[this.step] }
  /** The screen's last frame took `ms`. True when the look just got simpler. */
  frame(ms: number): boolean {
    // A long gap is a page loading or a tab coming back, not a slow drawing.
    if (ms > 250 || this.step === STEPS.length - 1) return false
    this.seen.push(ms)
    if (this.seen.length < LOOK) return false
    const mid = [...this.seen].sort((a, b) => a - b)[LOOK / 2]
    this.seen = []
    if (mid <= SLOW) return false
    // Far too slow: don't crawl down one step at a time.
    this.step = Math.min(STEPS.length - 1, this.step + (mid > SLOW * 2 ? 2 : 1))
    return true
  }
  /** Something else was going on: start counting again. */
  forget() { this.seen = [] }
}
