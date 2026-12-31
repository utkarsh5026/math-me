import { clamp, ease, lerp } from '../../components/show/clock'
import { I, put, type V3 } from '../../components/show/solid3d'
import { near, PiBody, WHITE, type Feel, type Pen } from '../../components/buddies/body'
import { PiShow } from '../../components/buddies/shows'

/** Lab only: a round stage where Pi and Ip act with their whole body, alone, together, or in a short play. */
export type Who = 'pi' | 'ip' | 'both'
/** When, where on the stage, and in what mood. Without a mood it keeps the one it has. */
type Cue = readonly [at: number, x: number, z: number, feel?: Feel, face?: number]

const lap = (from: number, to: number, start: number, turns: number, late: number, feel: Feel): Cue[] => Array.from({ length: 25 }, (_, i) => { const k = i / 24, a = start + k * turns * Math.PI * 2 - late; return [lerp(from, to, k), Math.sin(a) * 1.25, Math.cos(a) * 1.05 - 0.05, i ? undefined : feel] as const })
const IP: readonly Cue[] = [[0, -2.1, -0.9, 'plot'], [0.6, -2.1, -0.9], [2.6, -0.4, -0.5], [3.1, -0.4, -0.5, 'giggle', 0.3], [4.3, -1.05, -0.35, 'tease', 0.4], ...lap(5, 9, -1.3, 2, 0, 'gloat'), [9.6, -0.95, 0.65, 'oops', 0.5], [11.8, -0.95, 0.6, 'fume', 0.4], [14, -0.95, 0.3, 'sulk', -0.9], [16, -0.95, 0.3, 'wait', 0.5], [16.8, -1, 0.1, 'party', 0], [22, -1, 0.1, 'party', 0]]
const PI: readonly Cue[] = [[0, 0.6, 0.25, 'wait', 0.1], [3.2, 0.6, 0.25, 'think', -0.2], [4.2, 0.6, 0.2, 'shock', -0.5], ...lap(5.1, 9.1, -1.3, 2, 1.5, 'cheeky'), [10, 0.95, 0.4, 'aha', -0.2], [11.6, 0.95, 0.3, 'happy', 0], [14, 0.85, 0.3, 'hello', -0.6], [15.4, 0.42, 0.2, 'love', -0.55], [16.8, 1, 0.1, 'party', 0], [22, 1, 0.1, 'party', 0]]
export const PLAY_LENGTH = 22
/** What is going on, for a line under the stage. */
export const STORY: readonly (readonly [number, string])[] = [[0, 'Somebody is creeping up…'], [2.9, 'Ip has got Pi’s golden π!'], [4.9, 'After it! Twice round the stage!'], [9.2, 'Whoops. Ip trips, and the π flies free.'], [11.6, 'Pi is delighted. Ip is not.'], [14.4, 'Pi can’t stay cross for long.'], [16.8, 'Party!']]

export class StageShow extends PiShow {
  readonly twin = new PiBody()
  who: Who = 'pi'; playing = false; clock = 0
  /** Turned by a finger. */
  orbit = 0
  private round = 0; private close = 1; private mid: V3 = [0, 0, 0]
  onEnd?: () => void
  constructor() { super(); this.twin.sly = true; for (const b of [this.pi, this.twin]) { b.floor = true; b.room = 1 } }
  act(f: Feel) { this.playing = false; for (const b of [this.pi, this.twin]) { b.led = false; b.bare = false; b.yaw = 0; b.set(f) } }
  play() { this.playing = true; this.clock = 0; this.pi.bare = false; this.pi.set('wait'); this.twin.set('plot'); this.pi.home = [PI[0][1], 0, PI[0][2]]; this.twin.home = [IP[0][1], 0, IP[0][2]] }
  override get resting() { return super.resting && !this.playing }
  private follow(b: PiBody, cues: readonly Cue[], t: number, was: number) {
    let i = 0; while (i < cues.length - 1 && cues[i + 1][0] <= t) i++
    const a = cues[i], c = cues[Math.min(i + 1, cues.length - 1)], k = c[0] > a[0] ? clamp((t - a[0]) / (c[0] - a[0]), 0, 1) : 1
    for (const q of cues) if (q[3] && q[0] > was && q[0] <= t) b.set(q[3])
    const x = lerp(a[1], c[1], k), z = lerp(a[2], c[2], k), far = Math.hypot(c[1] - a[1], c[2] - a[2]), speed = far / Math.max(0.01, c[0] - a[0]); b.home = [x, 0, z]
    // Walking, it looks where it's going; standing, it turns to whoever matters.
    b.led = true; b.yaw = speed > 0.5 ? Math.atan2(c[1] - a[1], c[2] - a[2]) : a[4] ?? c[4] ?? 0
    if (speed > 1.2) b.home = [x, Math.abs(Math.sin(t * 11)) * 0.13, z]
  }
  override update(dt: number) {
    const both = this.who === 'both' || this.playing, { pi, twin } = this; twin.calm = pi.calm
    if (this.playing) {
      const was = this.clock || -1; this.clock += dt; this.follow(pi, PI, this.clock, was); this.follow(twin, IP, this.clock, was); pi.bare = this.clock > 2.95 && this.clock < 10
      if (this.clock > PLAY_LENGTH) { this.playing = false; this.onEnd?.(); this.act('hello') }
    } else { pi.home = [both ? 1.02 : 0, 0, 0]; twin.home = [both ? -1.02 : 0, 0, 0]; pi.room = twin.room = both ? 0.6 : 1 }
    pi.look = twin.look = this.at ?? [0, 0]; pi.update(dt); twin.update(dt)
    // The camera leans round them a little and keeps whoever jumps in the picture.
    const a = pi.at, b = twin.at, m: V3 = both ? [(a[0] + b[0]) / 2, Math.max(a[1], b[1]), (a[2] + b[2]) / 2] : this.who === 'ip' ? b : a, k = pi.calm ? 60 : 3
    this.mid = this.mid.map((x, i) => near(x, m[i] * [0.35, 0.5, 0.3][i], k, dt)) as unknown as V3; this.close = near(this.close, both ? 1.2 : 1, k, dt); this.round = near(this.round, this.orbit + (pi.calm ? 0 : Math.sin(pi.t * 0.35) * 0.16), 9, dt)
  }
  protected override aim(aspect: number) { this.lens.look([this.mid[0], 1.16 + this.mid[1], this.mid[2]], this.round, 0.2, 7.1 * this.close * (aspect < 1 ? 1.1 : 1), 0.52, aspect) }
  protected override head(): V3 { const [x, y, z] = (this.who === 'ip' ? this.twin : this.pi).at; return [x, y + 1.17, z] }
  protected override solids(P: Pen) {
    P.draw('stage', I, this.dark ? '#d9c8ea' : WHITE)
    const G = put(I, 0, 1.17, 0), both = this.who === 'both' || this.playing
    if (both || this.who === 'pi') this.pi.draw(P, G)
    if (both || this.who === 'ip') this.twin.draw(P, G)
    // The stolen golden pi: snatched, carried off, thrown up when Ip trips, and home again.
    const t = this.clock
    if (this.playing && this.pi.bare) {
      const a = this.pi.at, b = this.twin.at, up: V3 = [a[0], a[1] + 0.98, a[2]], held: V3 = [b[0] + Math.sin(this.twin.yaw) * 0.55, b[1] - 0.2, b[2] + Math.cos(this.twin.yaw) * 0.55], k = t < 9.55 ? ease(clamp((t - 2.95) / 0.45, 0, 1)) : 1 - ease(clamp((t - 9.55) / 0.45, 0, 1)), arc = Math.sin(k * Math.PI) * (t > 9 ? 1.1 : 0.4)
      P.draw('goldPi', put(G, lerp(up[0], held[0], k), lerp(up[1], held[1], k) + arc, lerp(up[2], held[2], k), 0, t * (t > 9 ? 12 : 2), Math.sin(t * 9) * 0.2, 1.05), WHITE, { shadow: false, glow: 0.4 })
    }
  }
}
