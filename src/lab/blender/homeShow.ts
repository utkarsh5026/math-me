import { ease } from '../../components/show/clock'
import { I, put, rgb, type Mood, type V3 } from '../../components/show/solid3d'
import { LIGHT, near, PiBody, WHITE, type Feel, type Pen } from './piBody'
import { PiShow } from './piShow'

/** Lab only: the top of Home. Pi stands on a hill to greet you, and now and then Ip pops up behind the next one. */
export class HomeShow extends PiShow {
  readonly twin = new PiBody()
  private t = 0; private up = 0; private act = 0; private rest: Feel = 'wait'; private until = 0
  constructor() { super(); this.twin.sly = true; this.pi.home = [-1.2, -0.05, 0.3]; this.pi.room = 0.12; this.pi.yaw = 0.18; this.twin.room = 0; this.pi.set('hello'); this.until = 3.2 }
  /** Pi feels something for a moment, then goes back to waiting for you. */
  say(f: Feel, secs = 3) { this.pi.set(f); this.until = this.t + secs }
  /** What was tapped, from 0 to 1 across the picture. */
  hit(x: number, y: number) { return x > 0.66 && y > 0.45 && this.up > 0.4 ? 'ip' : x < 0.48 ? 'pi' : null }
  poke() { this.twin.set('giggle'); this.act = 9 }
  override update(dt: number) {
    const { pi, twin } = this; this.t += dt; twin.calm = pi.calm
    if (this.until && this.t > this.until) { this.until = 0; pi.set(this.rest) }
    // Every eleven seconds Ip peeps out, pulls a face, is spotted, and ducks.
    const k = this.t % 11, shown = pi.calm || (k > 4 && k < 9.2), beat = pi.calm ? 0 : k < 4 ? 0 : k < 5.8 ? 1 : k < 8.2 ? 2 : k < 9.4 ? 3 : 0
    if (beat !== this.act && this.act !== 9) { this.act = beat; if (beat) twin.set((['cheeky', 'cheeky', 'gloat', 'shock'] as const)[beat]); if (beat === 3 && !this.until) this.say('think', 1.4) }
    if (this.act === 9 && k > 9.4) this.act = 0
    this.up = near(this.up, shown ? 1 : 0, pi.calm ? 60 : 7, dt); twin.yaw = -0.35; twin.home = [1.42, -2.75 + this.up * 1.72, -1.9]
    pi.look = this.at ?? (beat === 3 ? [0.9, 0.1] : [0.25, 0.1]); twin.look = [-0.7, 0]; pi.update(dt); twin.update(dt)
  }
  protected override aim(aspect: number) { this.lens.look([0.02, 0.16, 0], 0, 0.1, aspect < 1.9 ? 6.9 : 6.4, 0.52, aspect) }
  protected override head(): V3 { return this.pi.at }
  protected override solids(P: Pen) {
    const T = this.pi.calm ? 0 : this.t, d = this.dark, hill = (x: number, y: number, z: number, a: number, b: number, c: number, col: string) => P.draw('orb', put(I, x, y, z, 0, 0, 0, a, b, c), col, { shine: 0.05 })
    hill(-3.4, -2.2, -4, 3.2, 1.9, 1.6, d ? '#8f7fc4' : '#d5c8ff'); hill(1.9, -2.72, -1.15, 2.5, 1.62, 0.85, d ? '#6fae9d' : '#a9e3c8'); hill(-1, -3.05, 0.3, 4.6, 2, 2.4, d ? '#7fc0a6' : '#c3f0d4')
    P.draw('tree', put(I, -2.65, -1.4, -0.9, 0, 0.4, 0, 0.8), WHITE); P.draw('tree', put(I, 2.75, -1.68, -0.75, 0, 2, 0, 0.62), WHITE)
    for (const [x, z, k] of [[-0.35, 1.3, 0.8], [0.7, 1.1, 0.65], [1.7, 0.7, 0.85], [-2.1, 1, 0.7]]) P.draw('flower', put(I, x, -1.2 - Math.abs(x + 1) * 0.12, z, 0, x, Math.sin(T * 1.3 + x) * 0.06, k), x > 0 ? '#ffd9ec' : WHITE)
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.1 + T * 0.06 + 3) % 9) - 4.5, 1.75 + (i % 2) * 0.45, -5, 0, 0, 0, 0.55), d ? '#c9b2d8' : WHITE, { shadow: false })
    this.pi.draw(P, I); if (this.up > 0.02) this.twin.draw(P, I)
  }
}

/** Lab only: Ip on the card for the games you play against it. The sky is the card's own purple. */
const PURPLE: Mood = { ...LIGHT, top: rgb('#7c56bd'), low: rgb('#7c56bd') }
export class RivalShow extends PiShow {
  private t = 0; private next = 4; private i = 0
  constructor() { super(); this.pi.sly = true; this.pi.room = 0.25; this.pi.set('hello') }
  protected override get mood() { return PURPLE }
  dare() { this.pi.set('gloat'); this.next = this.t + 3 }
  override update(dt: number) { this.t += dt; if (this.t > this.next && !this.pi.calm) { this.next = this.t + 4.2; this.pi.set((['cheeky', 'tease', 'plot', 'wait'] as const)[this.i++ % 4]) } super.update(dt) }
  protected override aim(aspect: number) { this.lens.look([0, -0.06, 0], 0, 0.06, 5.6, 0.52, aspect) }
}

/** Lab only: the first thing a player sees. Pi runs in, then Ip sneaks up beside it, then both together. */
export class MeetShow extends PiShow {
  readonly twin = new PiBody()
  step = 0
  private t = 0; private cam: V3 = [0, 0, 0]; private far = 5.9; private ipIn = 0; private queue: { at: number; who: PiBody; feel: Feel }[] = []
  constructor() { super(); this.twin.sly = true; for (const b of [this.pi, this.twin]) { b.floor = true; b.room = 0.3 } this.pi.room = 1; this.go(0) }
  go(step: number) {
    this.step = step; const { pi, twin } = this, q = (at: number, who: PiBody, feel: Feel) => ({ at: this.t + at, who, feel })
    if (step === 0) { this.ipIn = 0; twin.crown = false; pi.set('hello'); this.queue = [q(3.4, pi, 'happy'), q(7.4, pi, 'hello')] }
    else if (step === 1) { pi.set('wait'); twin.set('plot'); this.queue = [q(1.5, twin, 'gloat'), q(1.6, pi, 'shock'), q(3.4, pi, 'think'), q(5.4, twin, 'tease'), q(9.2, twin, 'cheeky')] }
    else { pi.set('happy'); twin.set('party'); this.queue = [q(3.8, pi, 'hello'), q(4.8, twin, 'cheeky')] }
  }
  poke(right: boolean) { const b = this.step && !right ? this.twin : this.pi; this.queue = this.queue.filter(q => q.who !== b); b.set(b.sly ? 'fume' : 'giggle'); this.queue.push({ at: this.t + 3.6, who: b, feel: b.sly ? 'cheeky' : 'hello' }) }
  override get resting() { return super.resting && !this.queue.length }
  override update(dt: number) {
    const { pi, twin, step } = this, calm = pi.calm; this.t += dt; twin.calm = calm
    for (const q of this.queue) if (q.at <= this.t) q.who.set(q.feel)
    this.queue = this.queue.filter(q => q.at > this.t)
    // Ip tiptoes in from the wings, looking where it's going.
    this.ipIn = step ? (calm ? 1 : Math.min(1, this.ipIn + dt / 1.35)) : 0
    const k = calm ? 60 : 4, side = step ? 0.98 : 0, walking = this.ipIn > 0 && this.ipIn < 1
    pi.home = [near(pi.home[0], side, k, dt), 0, 0]; pi.room = near(pi.room, step ? 0.25 : 1, k, dt)
    twin.home = [-3.6 + ease(this.ipIn) * 2.62, 0, 0.1]; twin.led = walking; twin.yaw = walking ? 1.3 : step === 1 ? 0.12 : 0
    pi.look = this.at ?? (step === 1 ? [-0.8, 0] : [0, 0]); twin.look = this.at ?? [0, 0]; pi.update(dt); twin.update(dt)
    const to: V3 = step === 0 ? [pi.at[0] * 0.3, pi.at[1] * 0.35, 0] : step === 1 ? [-0.14, twin.at[1] * 0.3, 0] : [0, 0.05, 0], c = calm ? 60 : 3
    this.cam = this.cam.map((x, i) => near(x, to[i], c, dt)) as unknown as V3; this.far = near(this.far, step === 0 ? 5.9 : step === 1 ? 7.9 : 8.1, c, dt)
  }
  protected override aim(aspect: number) { this.lens.look([this.cam[0], 1.12 + this.cam[1], this.cam[2]], this.pi.calm ? 0 : Math.sin(this.t * 0.3) * 0.1, 0.15, this.far * (aspect < 0.95 ? 0.95 / aspect : 1), 0.52, aspect) }
  protected override head(): V3 { const [x, y, z] = this.pi.at; return [x, y + 1.17, z] }
  protected override solids(P: Pen) {
    const G = put(I, 0, 1.17, 0); P.draw('stage', I, this.dark ? '#d9c8ea' : WHITE)
    for (let i = 0; i < 4; i++) P.draw('cloud', put(I, i * 3 - 4.5, 2.6 + (i % 2) * 0.8, -5, 0, 0, 0, 0.6), this.dark ? '#c9b2d8' : WHITE, { shadow: false })
    this.pi.draw(P, G); if (this.ipIn > 0) this.twin.draw(P, G)
  }
}
