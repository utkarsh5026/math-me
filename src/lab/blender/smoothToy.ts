import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, Lens, put, rgb, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, PiBody, WHITE, type Feel } from '../../components/buddies/body'
import { castPainter, type CastPainter } from '../../components/buddies/painter'
import { addModels, SmoothPainter } from './smooth'

/**
 * Pi and Ip on their stage, painted twice: today's look left of a line and the
 * smooth one right of it. Drag the line, drag the stage to walk round it, tap
 * either of them, or pour sweets that fall the way Blender worked it out.
 */
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }, SWEET = ['#ff8fb0', '#ffc64d', '#7fdba0', '#7cc8ff', '#b79bff', '#ff9c6b'], KIND = ['sweetBall', 'sweetBean', 'sweetDrop']
/** Today's painter has no sweets, so it paints them as the balls it has. */
const PLAIN: Record<string, readonly [number, number, number]> = { sweetBall: [0.15, 0.15, 0.15], sweetBean: [0.2, 0.1, 0.1], sweetDrop: [0.15, 0.14, 0.15] }
const HEAD = 1.17, FADE = 0.7

export interface Fall { frames: number; n: number; rate: number; at: Int16Array }
export const readFall = (b: ArrayBuffer): Fall => { const [frames, n, rate] = new Uint16Array(b, 0, 3); return { frames, n, rate, at: new Int16Array(b, 8) } }
/** The models only the smooth side has: hand it pi's own first, then these. */
export { addModels as addSmooth }

export class SmoothToy {
  readonly pi = new PiBody(); readonly ip = new PiBody()
  dark = false; calm = false
  /** Where the line is, 0 to 1 across. */
  line = 0.5
  onPop?: (i: number) => void
  private yaw = 0; private pitch = 0.1; private vy = 0; private held: 'line' | 'stage' | null = null; private from = [0, 0, 0]; private moved = 0
  private t = 0; private night = 0; private poured = -99; private popped = 0; private until = 0
  private readonly lens = new Lens(); private readonly smooth = new SmoothPainter(); private readonly today: CastPainter | null = castPainter()
  constructor(private readonly fall: Fall) {
    for (const b of [this.pi, this.ip]) { b.floor = true; b.room = 0.22 }
    this.ip.sly = true; this.pi.home = [0.95, 0, 0]; this.ip.home = [-0.95, 0, -0.05]; this.pi.set('hello'); this.ip.set('cheeky'); this.until = 3.5
  }
  feel(pi: Feel, ip: Feel, secs = 6) { this.pi.set(pi); this.ip.set(ip); this.until = this.t + secs }
  crown(on: boolean) { this.pi.crown = on }
  pour() { this.poured = this.t; this.popped = 0; this.feel(this.calm ? 'happy' : 'shock', 'oops', 1.7) }
  /** Seconds since the sweets were let go, or a big number. */
  private get since() { return this.calm ? (this.t - this.poured < 9 ? this.fall.frames / this.fall.rate : 99) : this.t - this.poured }
  down(x: number, y: number) { this.held = Math.abs(x - this.line) < 0.07 ? 'line' : 'stage'; this.from = [x, y, this.yaw]; this.moved = 0; this.vy = 0; return this.held }
  drag(x: number, y: number) {
    if (!this.held) return
    this.moved = Math.max(this.moved, Math.hypot(x - this.from[0], y - this.from[1]))
    if (this.held === 'line') this.line = clamp(x, 0.03, 0.97)
    else { const to = clamp(this.from[2] - (x - this.from[0]) * 3.2, -2.6, 2.6); this.vy = to - this.yaw; this.yaw = to; this.pitch = clamp(this.pitch + (y - this.from[1]) * 0.12, 0.02, 0.42) }
  }
  /** Lets go. Says who was tapped, if it was a tap. */
  up(aspect: number): 'pi' | 'ip' | null {
    const tap = this.held === 'stage' && this.moved < 0.015; this.held = null
    if (!tap) return null
    const near = ([['pi', this.pi], ['ip', this.ip]] as const).map(([k, b]) => { const p = this.lens.see([b.at[0], b.at[1] + HEAD, b.at[2]]); return [k, Math.hypot((this.from[0] - p.x) * aspect, this.from[1] - p.y - 0.04) / p.s] as const }).sort((a, b) => a[1] - b[1])[0]
    if (near[1] > 1) return null
    if (near[0] === 'pi') { this.pi.set('giggle'); this.ip.set('cross') } else { this.ip.set('fume'); this.pi.set('oops') }
    this.until = this.t + 4.6
    return near[0]
  }
  update(dt: number) {
    const { pi, ip } = this; this.t += dt; pi.calm = ip.calm = this.calm
    this.night = this.calm ? +this.dark : lerp(this.night, +this.dark, 1 - Math.exp(-3 * dt))
    if (this.held !== 'stage' && !this.calm) { this.yaw += this.vy; this.vy *= Math.exp(-5 * dt); this.yaw = lerp(this.yaw, clamp(this.yaw, -0.9, 0.9), 1 - Math.exp(-2.5 * dt)); this.pitch = lerp(this.pitch, 0.1, 1 - Math.exp(-1.4 * dt)) }
    const s = this.since, busy = s < 4
    // Under the shower they stay on their marks, because that's where the sweets bounce.
    pi.led = ip.led = busy
    if (this.until && this.t > this.until) { this.until = 0; if (busy) this.feel('star', 'sulk', 5); else { pi.set('wait'); ip.set('wait') } }
    // A sound for each sweet the first time it lands on something.
    if (!this.calm && s < 6) while (this.popped < this.fall.n && s > 0.62 + this.popped * 0.045) { const i = this.popped++; this.onPop?.(i) }
    pi.look = busy ? [0, 0.9] : [clamp(-this.yaw - 0.35, -1, 1), 0.05]; ip.look = busy ? [0, 0.9] : [clamp(0.5 - this.yaw, -1, 1), 0.05]
    pi.update(dt); ip.update(dt)
  }
  private solids(P: CastPainter | SmoothPainter, plain: boolean) {
    const T = this.calm ? 0 : this.t, G = put(I, 0, HEAD, 0), night = this.night
    P.draw('stage', I, night > 0.5 ? '#d9c8ea' : WHITE)
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.1 + T * 0.06 + 1) % 9) - 4.5, 3.3 + (i % 2) * 0.7, -5.5, 0, 0, 0, 0.55), night > 0.5 ? '#c9b2d8' : WHITE, { shadow: false })
    for (const i of [0, 1, 2]) P.draw('star', put(I, (i - 1) * 1.45, 3.2 + (i === 1 ? 0.22 : 0) + Math.sin(T * 1.7 + i) * 0.04, 0, 0, Math.sin(T * 1.2 + i) * 0.22, (i - 1) * -0.14, 0.5), WHITE, { shine: 0.8, glow: plain ? 0.35 : 0.12 })
    this.pi.draw(P, G); this.ip.draw(P, G)
    this.sweets(P, plain)
  }
  private sweets(P: CastPainter | SmoothPainter, plain: boolean) {
    const { frames, n, rate, at } = this.fall, s = this.since, gone = clamp((s - 9) / FADE, 0, 1)
    if (s > 9 + FADE) return
    const f = clamp(s * rate, 0, frames - 1.001), a = Math.floor(f), u = f - a
    for (let i = 0; i < n; i++) {
      const p = (a * n + i) * 7, q = p + n * 7, v = [0, 1, 2, 3, 4, 5, 6].map(k => lerp(at[p + k], at[q + k], u) / (k < 3 ? 2000 : 32000))
      if (v[1] < -5 || v[1] > 9) continue
      const l = Math.hypot(v[3], v[4], v[5], v[6]) || 1, [x, y, z, w] = [v[3] / l, v[4] / l, v[5] / l, v[6] / l], k = 1 - ease(gone), name = KIND[i % 3], size = plain ? PLAIN[name] : ([1, 1, 1] as const), [sx, sy, sz] = size.map(e => e * k)
      const m: Mat = new Float32Array([(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, v[0], v[1], v[2], 1])
      P.draw(plain ? 'orb' : name, m, SWEET[(i * 5) % 6], { shine: plain ? 0.6 : 0.85 })
    }
  }
  /** Paints both looks, each on its side of the line. */
  draw(c: CanvasRenderingContext2D, w: number, h: number, both = true) {
    const W = c.canvas.width, H = c.canvas.height, aspect = w / h, far = Math.max(4.95, 5.1 / aspect) / (2 * Math.tan(0.26)), x = w * this.line
    this.lens.look([0, 1.72, 0], this.yaw, this.pitch, far, 0.52, aspect)
    const mood = this.mood, heads = [this.pi, this.ip].map(b => [b.at[0], b.at[1] + HEAD, b.at[2] - 0.08, 0.72] as const)
    this.smooth.heads = heads; this.solids(this.smooth, false); this.smooth.flush(this.lens, W, H, mood); copyTo(c, this.smooth as unknown as Painter, W, H, w, h)
    if (!both || !this.today || this.line < 0.035) return
    this.solids(this.today, true); this.today.flush(this.lens, W, H, mood)
    c.save(); c.beginPath(); c.rect(0, 0, x, h); c.clip(); copyTo(c, this.today as unknown as Painter, W, H, w, h); c.restore()
  }
  private get mood(): Mood { const k = this.night, m = (a: V3, b: V3) => a.map((e, i) => lerp(e, b[i], k)) as unknown as V3; return { sun: m(LIGHT.sun, NIGHT.sun), sky: m(LIGHT.sky, NIGHT.sky), floor: m(LIGHT.floor, NIGHT.floor), top: m(LIGHT.top, NIGHT.top), low: m(LIGHT.low, NIGHT.low), light: LIGHT.light } }
  /** Finer or rougher shadows, for a slow phone. */
  shadows(size: number) { this.smooth.shadows(size) }
}
