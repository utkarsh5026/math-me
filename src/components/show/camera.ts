/**
 * The camera over a table (K3 in docs/feel/kit.md). x goes right, y towards
 * you and z up, one unit to a square, measured from the board's top left
 * corner. Everything is real perspective: a point is drawn f times as big as
 * it is, and f grows as it comes nearer.
 */
export type Vec = readonly [number, number, number]
/** A point on the canvas; f is how many pixels one unit is there. */
export type Pt = { x: number; y: number; f: number }
export const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** A camera in front of an n × n table, leaning back by `tilt` radians (0 looks straight down), `far` boards away. */
export class Cam {
  private S = 1
  private cx = 0
  private cy = 0
  private readonly D: number
  readonly sin: number
  readonly cos: number
  /** The way that is up on the screen, and the way to the camera. */
  readonly up: Vec
  readonly eye: Vec
  readonly n: number
  /** Turns the table round its middle, in radians: a cake stand, or a lean to look past something. */
  yaw = 0
  /** Draws everything this many times as big, round the middle of the canvas. */
  zoom = 1
  constructor(n: number, tilt: number, far = 2.3) {
    this.n = n; this.D = n * far; this.sin = Math.sin(tilt); this.cos = Math.cos(tilt)
    this.up = [0, -this.cos, this.sin]; this.eye = [0, this.D * this.sin, this.D * this.cos]
  }
  /** Fits these points of the scene into the canvas. */
  fit(w: number, h: number, pts: readonly Vec[]) {
    this.S = 1; this.cx = this.cy = 0
    const q = pts.map(v => this.p(...v)), x = Math.max(...q.map(p => Math.abs(p.x))), y0 = Math.min(...q.map(p => p.y)), y1 = Math.max(...q.map(p => p.y))
    this.S = Math.min((w * 0.5) / x, h / (y1 - y0)); this.cx = w / 2; this.cy = h / 2 - ((y0 + y1) / 2) * this.S
  }
  /** A spot on the table, measured from the middle of the board. */
  world(x: number, y: number, z: number): Vec { return [x - this.n / 2, y - this.n / 2, z] }
  private turned(v: Vec, a = this.yaw): Vec { if (!a) return v; const s = Math.sin(a), c = Math.cos(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]] }
  /** How near the camera a spot on the table is, for drawing from the back to the front. */
  near(x: number, y: number) { return this.turned(this.world(x, y, 0))[1] }
  /** From space to the canvas; f is how many pixels one unit is there. */
  px(at: Vec): Pt {
    const v = this.turned(at), f = this.zoom * (this.D / Math.max(0.5, this.D - (v[1] * this.sin + v[2] * this.cos))) * this.S
    return { x: this.cx + v[0] * f, y: this.cy + (v[1] * this.cos - v[2] * this.sin) * f, f }
  }
  p(x: number, y: number, z = 0) { return this.px(this.world(x, y, z)) }
  /** Whether a face at `at` pointing along `n` (both in space) can be seen. */
  sees(where: Vec, way: Vec) { const at = this.turned(where), n = this.turned(way); return dot(n, [this.eye[0] - at[0], this.eye[1] - at[1], this.eye[2] - at[2]]) > 0 }
  /** The spot on the table (z = 0) under a point of the canvas. */
  floorAt(px: number, py: number) {
    const u = (px - this.cx) / this.S / this.zoom, v = (py - this.cy) / this.S / this.zoom
    const Y = v / (this.cos + (v * this.sin) / this.D), X = u * (1 - (Y * this.sin) / this.D), [x, y] = this.turned([X, Y, 0], -this.yaw)
    return { x: x + this.n / 2, y: y + this.n / 2 }
  }
  /** The square under a point of the canvas, or -1. A tap means the floor, not what stands on it. */
  cellAt(px: number, py: number) {
    const at = this.floorAt(px, py), x = Math.floor(at.x), y = Math.floor(at.y)
    return x < 0 || y < 0 || x >= this.n || y >= this.n ? -1 : y * this.n + x
  }
}
