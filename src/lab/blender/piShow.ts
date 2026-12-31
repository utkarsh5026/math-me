import type { Show } from '../../components/show/stage'
import { clamp, ease, lerp } from '../../components/show/clock'
import { box, copyTo, I, Lens, put, type Mood, type Painter, type Solid, type V3 } from '../../components/show/solid3d'
import { GROUPS } from '../../lib/home'
import { castPainter } from './paint'
import { DARK, LIGHT, near, PiBody, SWEETS, WHITE, type Feel, type Pen } from './piBody'

/** Lab only: Pi by itself, up close, to turn round. */
export class PiShow implements Show {
  readonly pi = new PiBody(); dark = false; at: readonly [number, number] | null = null
  protected readonly lens = new Lens()
  get resting() { return this.pi.calm && this.pi.since > 1 }
  update(dt: number) { this.pi.look = this.at ?? [0, 0]; this.pi.update(dt) }
  protected aim(aspect: number) { this.lens.look([0, 0.06, 0], 0, 0.08, 5.5, 0.52, aspect) }
  protected solids(P: Pen) { this.pi.draw(P, I) }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter()
    if (!P) return
    this.aim(w / h); this.solids(P); P.flush(this.lens, c.canvas.width, c.canvas.height, this.mood); copyTo(c, P as unknown as Painter, c.canvas.width, c.canvas.height, w, h)
    if (this.pi.feel === 'sleep') { const s = this.lens.see(this.head()), u = h * s.s; for (const i of [0, 1, 2]) { const k = this.pi.calm ? 0.3 + i * 0.25 : (this.pi.t * 0.35 + i / 3) % 1; c.globalAlpha = Math.sin(k * Math.PI); c.font = `700 ${u * (0.14 + k * 0.16)}px Fredoka, sans-serif`; c.fillStyle = this.dark ? '#f0e4ff' : '#8f74dc'; c.fillText('z', w * s.x + u * (0.6 + k * 0.4), h * s.y - u * (0.35 + k * 0.6)) } c.globalAlpha = 1 }
  }
  protected get mood(): Mood { return this.dark ? DARK : LIGHT }
  protected head(): V3 { return [0, 0, 0] }
}

/** Where each region floats. */
const SPOT: readonly V3[] = GROUPS.map((_, i) => [i * 4.1, Math.sin(i * 1.7) * 0.35, i % 2 ? -1 : 0]), TREE = '#ffffff'
/** Pi waits a little in front of the island and to its left. */
const waitAt = (i: number): V3 => [SPOT[i][0] - 1.12, SPOT[i][1] + 1.45, SPOT[i][2] + 1.5]
/** What Pi does on each island: getting hold of something, enjoying it, and being caught. */
const TRICKS: readonly (readonly [Feel, Feel, Feel])[] = [['plot', 'cheeky', 'giggle'], ['think', 'point', 'giggle'], ['plot', 'proud', 'tease'], ['plot', 'party', 'dizzy'], ['star', 'happy', 'oops'], ['plot', 'giggle', 'tease']]
const block = box(0.3, 0.3, 0.3, 0.1), book = box(0.5, 0.12, 0.36, 0.06), page = box(0.46, 0.08, 0.34, 0.03)

/** Lab only: a sky of islands, one for each kind of game on Home, and Pi flying ahead to show you round. */
export class GuideShow extends PiShow {
  place = 0
  private from: V3 = waitAt(0); private pos: V3 = waitAt(0); private go = 1; private cam: V3 = SPOT[0]; private then: Feel = 'hello'
  private readonly dust: { at: V3; age: number }[] = []; private drip = 0
  /** Fly to a region. Pi sets off at once, even halfway through another flight. */
  fly(i: number) { if (i === this.place) return; this.place = i; this.trick = 9; this.from = this.pos; this.go = 0; this.then = 'point'; this.pi.bright = 0; this.pi.set('wait') }
  get landed() { return this.go >= 1 }
  say(f: Feel) { this.then = f; this.trick = 9; if (this.landed) this.pi.set(f) }
  /** Seconds into Pi's bit of mischief with whatever stands on the island; over at 4.6. */
  private trick = 9; private seen = -1
  /** Called as Pi starts one, so the page can give it its line. */
  onTrick?: (place: number) => void
  get busy() { return this.trick < 4.6 }
  cheek() { if (!this.landed) return; this.trick = 0; this.seen = -1; this.onTrick?.(this.place) }
  /** How far Pi has got hold of the island's things, 0 to 1. */
  private get hold() { return this.trick >= 4.6 ? 0 : ease(clamp(this.trick / 0.5, 0, 1)) * (1 - ease(clamp((this.trick - 3.9) / 0.6, 0, 1))) }
  /** A thing on its way between its place on the island and a place next to Pi. */
  private carry(home: V3, by: V3): V3 { const k = this.hold, s = SPOT[this.place]; return home.map((x, i) => lerp(x, this.pos[i] - s[i] + by[i], k) + (i ? Math.sin(k * Math.PI) * 0.4 : 0)) as unknown as V3 }
  override get resting() { return super.resting && this.landed && !this.busy }
  override update(dt: number) {
    const to = waitAt(this.place), far = Math.abs(to[0] - this.from[0]), was = this.pos[0]
    if (this.go < 1) {
      this.go = this.pi.calm ? 1 : Math.min(1, this.go + dt / (0.55 + far * 0.055)); const k = ease(this.go), up = Math.sin(this.go * Math.PI)
      this.pos = [lerp(this.from[0], to[0], k), lerp(this.from[1], to[1], k) + up * 0.5, lerp(this.from[2], to[2], k) + up * 0.5]
      // Look where you're going, then turn round to whoever is following.
      const way = Math.sign(to[0] - this.from[0]); this.pi.yaw = this.go < 0.72 ? way * 0.75 : 0; this.pi.lean = way * up * 0.4
      if ((this.drip += dt) > 0.05) { this.drip = 0; this.dust.push({ at: [this.pos[0], this.pos[1] - 0.35 + Math.sin(this.drip * 99 + this.pos[0] * 9) * 0.2, this.pos[2] - 0.2], age: 0 }); if (this.dust.length > 16) this.dust.shift() }
      if (this.go >= 1) { this.pi.lean = 0; this.pi.set(this.then); this.pi.bright = 1 }
    }
    if (this.busy) {
      this.trick += dt
      const [a, b, c] = TRICKS[this.place], n = this.trick < 1 ? 0 : this.trick < 3.6 ? 1 : 2
      if (n !== this.seen) { this.seen = n; const f = [a, b, c][n]; if (f !== this.pi.feel) this.pi.set(f) }
      if (!this.busy) this.pi.set('wait')
    }
    this.pi.lens = this.place === 1 ? this.hold : 0; this.pi.hat = this.place === 2 ? this.hold : 0
    for (const d of this.dust) d.age += dt
    while (this.dust.length && this.dust[0].age > 0.9) this.dust.shift()
    const f = this.pos, s: V3 = this.landed ? SPOT[this.place] : [f[0] + 1.12, f[1] - 1.45, 0], k = this.pi.calm ? 60 : this.landed ? 4.2 : 7; this.cam = this.cam.map((x, i) => near(x, s[i], k, dt)) as unknown as V3
    if (this.pi.calm) this.trick = 9
    this.pi.look = this.at ?? [clamp((this.pos[0] - was) * 8, -1, 1), 0]; this.pi.update(dt)
  }
  protected override aim(aspect: number) { this.lens.look([0, 1.05, 0], 0, 0.2, 9.6, aspect > 1.15 ? 0.52 : 0.58, aspect) }
  protected override head(): V3 { return [this.pos[0] - this.cam[0], this.pos[1] - this.cam[1], this.pos[2] - this.cam[2]] }
  /** True when a finger from 0 to 1 across and down is on Pi. */
  hits(x: number, y: number, aspect: number) { const s = this.lens.see(this.head()); return Math.hypot((x - s.x) * aspect, y - s.y) < s.s * 0.62 }
  protected override solids(P: Pen) {
    // The world slides past; whatever Pi is showing stays in the middle, under the light.
    const W = put(I, -this.cam[0], -this.cam[1], -this.cam[2]), T = this.pi.calm ? 0 : this.pi.t
    SPOT.forEach(([x, y, z], i) => {
      if (Math.abs(x - this.cam[0]) > 7) return
      const here = i === this.place && this.landed, G = put(W, x, y + Math.sin(T * 0.8 + i) * 0.04, z), on = (s: Solid, a: number, b: number, c: number, k = 1, ry = 0, col = WHITE, rz = 0) => P.draw(s, put(G, a, b, c, 0, ry, rz, k), col)
      P.draw('island', put(G, 0, -0.02, 0, 0, i, 0, 0.25, 0.2, 0.25)); on('tree', 1.0, 0.18, -0.55, 0.62, i, TREE); on('flower', -0.75, 0.24, 0.55, 0.9); on('flower', 0.95, 0.2, 0.6, 0.8, 0, '#ffd9ec')
      const hop = here ? Math.abs(Math.sin(T * 3)) * 0.07 : 0, turn = Math.sin(T * 0.9 + i) * 0.25, k = GROUPS[i].k
      if (k === 'plan') { on(block, -0.05, 0.62, 0, 0.95, 0.2, SWEETS[4]); on(block, 0.55, 0.6, 0.15, 0.9, -0.2, SWEETS[3]); const [a, b, c] = i === this.place ? this.carry([0.25, 1.16 + hop, 0.05], [0.72, -0.05 + Math.sin(T * 5) * 0.05, 0.35]) : [0.25, 1.16, 0.05]; on(block, a, b, c, 0.85, 0.5 + turn + (i === this.place ? this.hold * T * 2 : 0), SWEETS[1]) }
      else if (k === 'detective') { const [a, b, c] = i === this.place ? this.carry([0.25, 1.3 + hop, 0.1], [0.24, -0.05, 0.86]) : [0.25, 1.3, 0.1], q = i === this.place ? this.hold : 0; on('ring', a, b, c, 0.95 - q * 0.28, turn * (1 - q), WHITE, -0.4 + q * 0.75); if (q < 0.5) on('pane', a, b, c, 0.95, turn, WHITE, -0.4) }
      else if (k === 'pi') { P.draw('can', put(G, 0.25, 0.42, 0, 0, 0, 0, 0.6, 0.2, 0.6), SWEETS[4]); { const mine = i === this.place, [a, b, c] = mine ? this.carry([0.25, 0.63 + hop, 0], [0, 0.56 + Math.sin(T * 1.9) * 0.055 + (this.pi.feel === 'proud' ? 0.05 : 0), 0.02]) : [0.25, 0.63, 0]; P.draw('crown', put(G, a, b, c, 0, turn, 0, 1.1 - (mine ? this.hold * 0.25 : 0)), WHITE, { shine: 2 }) } }
      else if (k === 'memory') on('bellToy', 0.25, 0.5 + hop, 0, 1.15, 0, WHITE, here ? Math.sin(T * (this.busy ? 13 : 6)) * (0.16 + this.hold * 0.42) : 0)
      else if (k === 'shapes') { ([[block, 0, 0.62, 0, 0.95, SWEETS[2]], ['egg', 0.62, 0.62, 0.2, 0.3, SWEETS[0]], ['star', 0.25, 1.28 + hop, 0.05, 0.36, WHITE]] as const).forEach(([m, a, b, c, z, col], j) => {
        // Juggled in a ring over Pi's head.
        const w = T * 4.4 + (j / 3) * 6.283, v = i === this.place ? this.carry([a, b, c], [Math.cos(w) * 0.85, 0.75 + Math.sin(w) * 0.42, 0.45]) : [a, b, c]; on(m, v[0], v[1], v[2], z * (i === this.place ? 1 - this.hold * 0.35 : 1), 0.4 + turn + (i === this.place ? this.hold * T * 3 : 0), col)
      }) }
      else [0, 1, 2].forEach(j => {
        // The top book goes up in front of Pi's face, and Pi peeps over it.
        const q = j === 2 && i === this.place ? this.hold : 0, peep = this.trick > 1.7 ? 0.54 : 0, [a, b, c] = q ? this.carry([0.25, 0.98 + hop, 0], [0, -0.02 - peep + Math.sin(T * 1.9) * 0.05, 0.85]) : [0.25, 0.48 + j * 0.25 + (j === 2 ? hop : 0), 0], ry = (j * 0.3 + (j === 2 ? turn : 0)) * (1 - q)
        P.draw(book, put(G, a, b, c, q * 1.45, ry, 0, 1 - q * 0.05), SWEETS[(j * 2) % 5]); P.draw(page, put(G, a + 0.03 * (1 - q), b, c + 0.03 * (1 - q) - q * 0.03, q * 1.45, ry, 0, 1 - q * 0.05), '#fffaf0')
      })
    })
    for (let i = 0; i < 5; i++) P.draw('cloud', put(W, i * 5.6 - 1.5, 2.6 + (i % 2) * 0.8 + Math.sin(T * 0.4 + i) * 0.1, -5.5, 0, 0, 0, 0.7), this.dark ? '#c9b2d8' : WHITE, { shadow: false })
    this.dust.forEach((d, i) => P.draw('star', put(W, d.at[0], d.at[1] - d.age * 0.25, d.at[2], 0, d.age * 5 + i, 0, 0.1 * (1 - d.age / 0.9)), SWEETS[i % 5], { shadow: false, glow: 0.4 }))
    this.pi.draw(P, put(W, ...this.pos, 0, 0, 0, 0.92))
  }
}
