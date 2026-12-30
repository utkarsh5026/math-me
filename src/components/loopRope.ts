import { dotEdges, edgeCount, edgeEnds, LINE } from '../lib/loop'

/**
 * Loop's rope, with some pull in it (docs/feel/games-2-lift.md, Loop).
 *
 * Every piece of rope is a short string of beads, and beads next to each other
 * pull on each other. So one tug runs along the rope by itself, round corners
 * and through gumdrops, and dies away. At rest every bead is exactly on the
 * line between its two gumdrops, and it never strays more than `STRAY` from
 * it, so the sides of a sweet stay as easy to count as with straight lines.
 *
 * The rope is only ever told which gaps have rope in them. It never gets the
 * numbers, the ✕s or the answer, so a loose end can't know where it should go. There is no chance in it
 * either: the same pieces laid in the same order always move the same way.
 */

/** Square size, and the tray round the outer gumdrops, in the board's own units. */
export const S = 60, P = 26
/** Stretches of rope in one piece. */
export const K = 6
/** The furthest a bead may swing from its place, of the 16 units of tray between a rope and a sweet. */
export const STRAY = 5.5
/** A new piece is all the way across in this long, as today. */
export const SHOOT = 0.09

const T = 11600, HOME = 190, DOT = 760, DRAG = 9, STEP = 1 / 240
/** A loose end wriggles this far to each side, for `WRIGGLE[1]` seconds in every `WRIGGLE[0]`. */
const SWAY = 2.4, WRIGGLE = [2.7, 1] as const

/** A stretch of rope from one loose end, fork or loop to the next: its dots and pieces in order. */
export interface Trail { dots: number[]; pieces: number[]; ring: boolean }

export class Rope {
  readonly w: number
  readonly h: number
  readonly E: number
  readonly D: number
  /** Where every bead belongs, and where it is drawn this frame. */
  readonly hx: Float32Array
  readonly hy: Float32Array
  readonly x: Float32Array
  readonly y: Float32Array
  /** How sour each bead is, 0 to 1. */
  readonly sour: Float32Array
  /** Which way is in, for a closed loop, and how far everybody is pulled that way. */
  private readonly nx: Float32Array
  private readonly ny: Float32Array
  hug = 0
  /** Which beads of a closed loop feel that pull yet, 0 or 1. */
  readonly tight: Float32Array
  readonly on: Uint8Array
  /** How much of a new piece is across, 0 to 1. */
  readonly grown: Float32Array
  /** The dot a piece was laid from. */
  readonly start: Int16Array
  /** When a piece was laid: 1, 2, 3 and so on. */
  readonly born: Int32Array
  readonly deg: Uint8Array
  trails: Trail[] = []
  t = 0
  calm = false
  /** How far the twist has slid along each piece, from its first dot to its second. */
  readonly slip: Float32Array
  private readonly slack: { at: number; e: number; by: number; left: number }[] = []
  private readonly ox: Float32Array
  private readonly oy: Float32Array
  private readonly vx: Float32Array
  private readonly vy: Float32Array
  private readonly ax: Float32Array
  private readonly ay: Float32Array
  private readonly ends: [number, number][]
  private count = 0
  private left = 0
  private awake = false

  constructor(w: number, h: number) {
    this.w = w; this.h = h
    const E = this.E = edgeCount(w, h), D = this.D = (w + 1) * (h + 1), n = D + E * (K - 1), f = () => new Float32Array(n)
    this.hx = f(); this.hy = f(); this.x = f(); this.y = f(); this.sour = f(); this.nx = f(); this.ny = f(); this.tight = f().fill(1)
    this.ox = f(); this.oy = f(); this.vx = f(); this.vy = f(); this.ax = f(); this.ay = f()
    this.on = new Uint8Array(E); this.grown = new Float32Array(E); this.start = new Int16Array(E); this.born = new Int32Array(E); this.slip = new Float32Array(E); this.deg = new Uint8Array(D)
    this.ends = Array.from({ length: E }, (_, e) => { const [a, z] = edgeEnds(w, h, e); return [a[0] * (w + 1) + a[1], z[0] * (w + 1) + z[1]] })
    for (let d = 0; d < D; d++) { this.hx[d] = P + (d % (w + 1)) * S; this.hy[d] = P + Math.floor(d / (w + 1)) * S }
    for (let e = 0; e < E; e++) for (let k = 1; k < K; k++) { const [a, z] = this.ends[e], i = this.bead(e, k); this.hx[i] = this.hx[a] + ((this.hx[z] - this.hx[a]) * k) / K; this.hy[i] = this.hy[a] + ((this.hy[z] - this.hy[a]) * k) / K }
    this.place()
  }

  /** Bead `k` of piece `e`: 0 and K are its dots. */
  bead(e: number, k: number) { return k === 0 ? this.ends[e][0] : k === K ? this.ends[e][1] : this.D + e * (K - 1) + k - 1 }
  dotsOf(e: number) { return this.ends[e] }
  /** Nothing moves but the loose ends. */
  get still() { return !this.awake && !this.slack.length }
  private around(d: number) { return dotEdges(this.w, this.h, Math.floor(d / (this.w + 1)), d % (this.w + 1)).filter(e => this.on[e]) }

  /** Makes the rope match the board: `from[e]` is the dot piece `e` was drawn from. Says which pieces came and went. */
  set(marks: ArrayLike<number>, from?: ArrayLike<number>): { laid: number[]; gone: number[] } {
    const laid: number[] = [], gone: number[] = []
    for (let e = 0; e < this.E; e++) { const want = marks[e] === LINE; if (want && !this.on[e]) laid.push(e); else if (!want && this.on[e]) gone.push(e) }
    for (const e of gone) { this.on[e] = 0; this.grown[e] = 0 }
    for (const e of laid) { this.on[e] = 1; this.born[e] = ++this.count; this.start[e] = from && from[e] === this.ends[e][1] ? this.ends[e][1] : this.ends[e][0]; this.grown[e] = this.calm ? 1 : 0 }
    if (!laid.length && !gone.length) return { laid, gone }
    this.deg.fill(0)
    for (let e = 0; e < this.E; e++) if (this.on[e]) for (const d of this.ends[e]) this.deg[d]++
    this.trails = this.walk()
    if (!this.calm) { for (const e of gone) this.letGo(e); for (const e of laid) this.snap(e) }
    return { laid, gone }
  }

  /** A new piece goes down slack, snaps tight, and takes up slack from the rope it joins. */
  private snap(e: number) {
    const [a, z] = this.ends[e], s = this.start[e], to = s === a ? z : a, dx = Math.sign(this.hx[to] - this.hx[s]), dy = Math.sign(this.hy[to] - this.hy[s]), side = this.born[e] % 2 ? 5 : -5
    for (let k = 1; k < K; k++) { const i = this.bead(e, k), q = Math.sin((Math.PI * k) / K) * side; this.ox[i] = -dy * q; this.oy[i] = dx * q; this.vx[i] = this.vy[i] = 0; this.sour[i] = 0 }
    this.kick(s, dx * 150, dy * 150); this.kick(to, dx * 110, dy * 110)
    this.pull(e, 9)
  }
  /** A piece comes up: what held it springs back, and the slack runs away from the gap. */
  private letGo(e: number) {
    const [a, z] = this.ends[e], dx = Math.sign(this.hx[z] - this.hx[a]), dy = Math.sign(this.hy[z] - this.hy[a])
    this.kick(a, -dx * 90, -dy * 90); this.kick(z, dx * 90, dy * 90)
    this.pull(e, -5)
  }
  kick(i: number, vx: number, vy: number) { if (this.calm) return; this.vx[i] += vx; this.vy[i] += vy; this.awake = true }
  /** Slack runs along the rope towards piece `e` (or away from it), later and less the further it is. */
  private pull(e: number, by: number) {
    const seen = new Set([e]), q = this.ends[e].map(d => ({ d, far: 1 }))
    for (let i = 0; i < q.length; i++) for (const f of this.around(q[i].d)) {
      if (seen.has(f) || q[i].far > 14) continue
      seen.add(f)
      const [a, z] = this.ends[f], near = q[i].d, amt = by * 0.86 ** (q[i].far - 1)
      this.slack.push({ at: this.t + q[i].far / 26, e: f, by: near === a ? -amt : amt, left: 1 })
      q.push({ d: near === a ? z : a, far: q[i].far + 1 })
    }
  }

  private walk(): Trail[] {
    const used = new Uint8Array(this.E), out: Trail[] = []
    const go = (d: number, e: number): Trail => {
      const dots = [d], pieces: number[] = []
      for (let cur = d, x: number | undefined = e; x !== undefined;) {
        used[x] = 1; pieces.push(x)
        cur = this.ends[x][0] === cur ? this.ends[x][1] : this.ends[x][0]
        dots.push(cur)
        x = this.deg[cur] === 2 ? this.around(cur).find(f => !used[f]) : undefined
      }
      return { dots, pieces, ring: dots[0] === dots[dots.length - 1] }
    }
    for (let d = 0; d < this.D; d++) if (this.deg[d] && this.deg[d] !== 2) for (const e of this.around(d)) if (!used[e]) out.push(go(d, e))
    for (let e = 0; e < this.E; e++) if (this.on[e] && !used[e]) out.push(go(this.ends[e][0], e))
    return out
  }

  /** Every bead of a closed loop in order, starting at dot `d` and going the way that leaves piece `last` for the end. */
  ring(d: number, last: number): Int32Array {
    const out: number[] = [], first = this.around(d).find(e => e !== last)!
    for (let cur = d, e = first; ;) {
      const fwd = this.ends[e][0] === cur
      for (let k = 0; k < K; k++) out.push(this.bead(e, fwd ? k : K - k))
      cur = fwd ? this.ends[e][1] : this.ends[e][0]
      if (cur === d) return Int32Array.from(out)
      const was = e
      e = this.around(cur).find(f => f !== was)!
    }
  }
  /** Tells every bead of a loop which way is in. `inside(r, c)` says whether a square is boxed in. */
  face(inside: (r: number, c: number) => boolean) {
    this.nx.fill(0); this.ny.fill(0)
    for (let e = 0; e < this.E; e++) {
      if (!this.on[e]) continue
      const [[r, c]] = edgeEnds(this.w, this.h, e), up = this.hx[this.ends[e][0]] === this.hx[this.ends[e][1]], s = inside(r, c) ? 1 : -1
      for (let k = 0; k <= K; k++) { const i = this.bead(e, k); if (up) this.nx[i] = s; else this.ny[i] = s }
    }
  }
  /** A tug inwards on one bead (or outwards, below 0). */
  tug(i: number, v: number) { this.kick(i, this.nx[i] * v, this.ny[i] * v) }

  update(dt: number) {
    this.t += dt
    for (let e = 0; e < this.E; e++) if (this.on[e] && this.grown[e] < 1) this.grown[e] = Math.min(1, this.grown[e] + dt / SHOOT)
    if (this.calm) { this.ox.fill(0); this.oy.fill(0); this.vx.fill(0); this.vy.fill(0); this.slack.length = 0; this.awake = false; this.place(); return }
    for (const s of this.slack) if (s.at <= this.t) { const go = Math.min(s.left, dt * 9); s.left -= go; this.slip[s.e] += s.by * go }
    if (this.slack.length) { const keep = this.slack.filter(s => s.left > 0); this.slack.length = 0; this.slack.push(...keep) }
    this.left += dt
    for (; this.left >= STEP; this.left -= STEP) if (this.awake) this.step()
    this.place()
  }
  private step() {
    const { ox, oy, vx, vy, ax, ay } = this
    ax.fill(0); ay.fill(0)
    for (let e = 0; e < this.E; e++) if (this.on[e]) for (let k = 0, i = this.bead(e, 0); k < K; k++) { const j = this.bead(e, k + 1), fx = (ox[j] - ox[i]) * T, fy = (oy[j] - oy[i]) * T; ax[i] += fx; ay[i] += fy; ax[j] -= fx; ay[j] -= fy; i = j }
    let most = 0
    const move = (i: number, home: number) => {
      vx[i] += (ax[i] - ox[i] * home - vx[i] * DRAG) * STEP; vy[i] += (ay[i] - oy[i] * home - vy[i] * DRAG) * STEP
      ox[i] += vx[i] * STEP; oy[i] += vy[i] * STEP
      most = Math.max(most, Math.abs(ox[i]) + Math.abs(oy[i]) + (Math.abs(vx[i]) + Math.abs(vy[i])) * 0.02)
    }
    for (let d = 0; d < this.D; d++) move(d, DOT)
    for (let e = 0; e < this.E; e++) if (this.on[e]) for (let k = 1; k < K; k++) move(this.bead(e, k), HOME)
    if (most < 0.04) { ox.fill(0); oy.fill(0); vx.fill(0); vy.fill(0); this.awake = false }
  }

  /** How strongly a loose end is wriggling now, -1 to 1. It depends on the clock and on when the piece was laid, and on nothing else. */
  wriggle(e: number) {
    if (this.calm || this.grown[e] < 1) return 0
    const t = (this.t + this.born[e] * 0.61) % WRIGGLE[0]
    return t < WRIGGLE[1] ? Math.sin((Math.PI * t) / WRIGGLE[1]) * Math.sin((t / WRIGGLE[1]) * Math.PI * 8) : 0
  }
  /** Works out where every bead is drawn. */
  private place() {
    const put = (i: number, wx = 0, wy = 0) => {
      const hug = this.hug < 0 ? this.hug : this.hug * this.tight[i], x = this.ox[i] + wx + this.nx[i] * hug, y = this.oy[i] + wy + this.ny[i] * hug, m = Math.hypot(x, y), q = m > 1e-6 ? (STRAY * Math.tanh(m / STRAY)) / m : 1
      this.x[i] = this.hx[i] + x * q; this.y[i] = this.hy[i] + y * q
    }
    for (let d = 0; d < this.D; d++) put(d)
    for (let e = 0; e < this.E; e++) {
      if (!this.on[e]) continue
      // An S along the last piece, the same to both sides, with the end itself held by its gumdrop. So it wriggles, but never points.
      const [a, z] = this.ends[e], up = this.hx[a] === this.hx[z], w = this.deg[a] === 1 || this.deg[z] === 1 ? this.wriggle(e) * SWAY : 0
      for (let k = 1; k < K; k++) { const s = w * Math.sin((2 * Math.PI * k) / K); put(this.bead(e, k), up ? s : 0, up ? 0 : s) }
    }
  }
}
