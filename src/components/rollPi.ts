import { STEP } from '../lib/roll'
import type { RollShow, Tell } from './rollShow'
import { clamp, ease, lerp } from './show/clock'
import { box, move, mul, put, turnX, turnY, turnZ, type Mat, type V3 } from './show/solid3d'
import { PiBody, type Feel, type Pen } from './buddies/body'

/**
 * Pi, who pushes the die in the 3D Roll. Where it stands comes from the show
 * (rollShow.ts); this is how it acts on the way there and what it does about
 * everything that happens: a flip over the die, a bonk, a look in the mirror,
 * a dance on top, and a ball of wool or some knitting while you think. None of
 * it ever holds up a roll: whatever Pi is in the middle of is dropped.
 */

/** How big Pi is next to a square, and how far the middle of its head is over its feet, in its own size. */
export const PI = 0.46, TALL = 1.1
const TAU = Math.PI * 2, { sin, cos, abs } = Math, YARN = ['#3f8f9e', '#e58a4e', '#b34d63']
/** How Pi takes each thing that happens: what it feels, for how long (s), and what comes after that. */
const ACTS: Partial<Record<Tell['k'], readonly (readonly [Feel, number])[]>> = {
  toss: [['shock', 0.5]], thud: [['hello', 1.5]], tick: [['aha', 0.95]], blocked: [['dizzy', 1.15]], misfit: [['oops', 0.5], ['think', 1.7]], undo: [['shy', 0.7]], nope: [['fume', 0.75], ['cross', 1]], chess: [['star', 1.9]], proved: [['aha', 0.9], ['proud', 99]],
}
const HOME: Record<number, readonly (readonly [Feel, number])[]> = { 1: [['oops', 1.1], ['happy', 99]], 2: [['aha', 0.8], ['happy', 99]], 3: [['party', 99]] }
/** The swing of a ball kept in the air: how high it is, 0 to 1, and which kick this is. */
const juggle = (t: number) => { const u = t * 1.7; return { k: 4 * (u % 1) * (1 - (u % 1)), n: Math.floor(u) } }

export class RollPi {
  readonly body = new PiBody()
  /** What it is saying now, if anything, and how it feels as it does. */
  says: Feel | null = null
  asleep = false
  private e: RollShow
  private todo: { feel: Feel; left: number }[] = []
  /** Seconds since it came vaulting in, and which side from. */
  private come = 9; private side = 1
  private was: readonly [number, number] = [0, 0]; private way = 0; private kicks = -1; private snores = 0
  /** Stars round its head after a bonk, 1 to 0. */
  private stars = 0
  private t = 0
  /** Seen from up here a face is half hidden by its hood, so Pi leans back whenever it faces you. */
  private back = 0

  constructor(e: RollShow) { const { body } = this; body.led = true; body.room = 0.25; this.e = e; this.take(e) }
  take(e: RollShow) {
    this.e = e; this.todo = []; this.stars = 0; this.kicks = -1; this.was = [e.pal.x, e.pal.y]
    this.come = !e.o.quick && !e.o.calm && e.busy && !e.hist.length ? 0 : 9; this.side = e.pal.x < e.n / 2 ? -1 : 1
    if (e.state === 'home') this.todo = [{ feel: 'party', left: 99 }]; else if (e.state === 'cant') this.todo = [{ feel: 'proud', left: 99 }]
  }
  /** Acts on something the show has just told. */
  hear(k: Tell) {
    const acts = k.k === 'home' ? HOME[k.stars] : ACTS[k.k]
    if (k.k === 'roll' || k.k === 'lean') { this.todo = []; this.stars = 0 }
    if (k.k === 'blocked') this.stars = 1
    if (k.k === 'turn') this.body.set('star')
    if (!acts || (k.k === 'tick' && this.e.state === 'home')) return
    this.todo = acts.map(([feel, left]) => ({ feel, left })); this.body.set(acts[0][0])
  }
  /** Just waiting about: nothing here that a slower picture would spoil. */
  get still() { return !this.todo.length && this.come > 1 && !this.says && !this.stars }

  /** Where it is in the vault over the basket's side, 0 to 1. */
  private get vault() { return clamp(this.come / 0.5, 0, 1) }
  private feeling(): Feel {
    const { e } = this, f = e.fid?.k, push = e.pal.key.startsWith('push') && e.deg > 0.5
    if (this.asleep) return 'sleep'
    if (this.come < 0.5) return 'happy'
    if (this.todo.length) return this.todo[0].feel
    if (push) return 'push'
    if (f === 'wool') return 'giggle'
    if (f) return ({ yawn: 'sleep', knit: 'knit', wave: 'hello', nudge: 'push', hop: 'happy', glance: 'think' } as const)[f]
    return this.says ?? (e.state === 'play' && e.warm === 2 ? 'star' : 'wait')
  }

  update(dt: number) {
    const { e, body } = this, p = e.pal, { n } = e, calm = !!e.o.calm, f = e.fid?.k
    this.t += dt; this.come += dt; this.stars = Math.max(0, this.stars - dt / 1.2)
    if (this.todo.length && (this.todo[0].left -= dt) <= 0) this.todo.shift()
    // `giggle` rolls about on the floor; with the wool it only laughs, so the face is set and the dance is not.
    const feel = this.feeling(); if (feel !== body.feel) body.set(feel)
    body.talking = this.says !== null
    const [ux, uy] = STEP[e.d], push = feel === 'push' && f !== 'nudge', dx = p.x - this.was[0], dy = p.y - this.was[1], running = p.k < 1 && Math.hypot(dx, dy) > 1e-4; this.was = [p.x, p.y]
    if (running) this.way = Math.atan2(dx, dy)
    const die = Math.sign(e.at.x + 0.5 - p.x), lid = Math.atan2(e.glass - p.x, -0.62 - p.y)
    // It faces what it is busy with: the way it runs, what it pushes, the mirror. Otherwise you, turned a little to the die.
    body.yaw = push ? Math.atan2(ux, uy) : f === 'nudge' ? die * 1.3 : f === 'wave' || (feel === 'think' && e.state === 'play' && f !== 'glance') ? lid : running && p.key !== 'top' ? this.way : p.key === 'top' || e.state !== 'play' || f === 'wool' || f === 'knit' ? 0 : die * 0.45 + 0.16
    const g = e.o.board.goal; body.look = f === 'glance' ? [e.fid!.x, 0.2] : feel === 'shock' ? [0, 1] : [clamp(g.x + 0.5 - p.x, -1, 1) * 0.8, g.y + 0.5 > p.y ? -0.5 : 0.2]
    let x = p.x - n / 2, y = p.z + (p.key === 'top' ? e.z : 0) + e.jump, z = p.y - n / 2
    if (!calm) {
      if (running && p.high < 0.5) y += abs(sin(this.t * 24)) * 0.07
      if (this.come < 0.5) { const k = ease(this.vault); x = lerp(this.side * (n / 2 + 1.1), x, k); y = lerp(-0.5, y, k) + sin(k * Math.PI) * 1.25; z = lerp(z + 0.5, z, k) }
      if (f === 'wool') { const j = juggle(e.fid!.t); y += (1 - j.k) ** 4 * 0.06; if (j.n !== this.kicks) { this.kicks = j.n; e.tell({ k: 'kick' }) } }
      else if (f === 'knit') { const c = Math.floor(e.fid!.t * 3); if (c !== this.kicks) { this.kicks = c; e.tell({ k: 'click' }) } }
      if (feel === 'sleep') { this.snores -= dt; if (this.snores < 0) { this.snores = 0.95; e.bits.shout('z', p.x + 0.15, p.y, p.z + 0.9, 17, '#ffffff', 0.9) } } else this.snores = 0.9
    }
    body.home = [x / PI, y / PI + TALL, z / PI]; body.calm = calm; body.update(dt)
    const to = p.key.startsWith('push') && e.deg > 0.5 ? 0 : 0.5 * Math.max(0, cos(body.yaw)) * (feel === 'sleep' ? 0.4 : 1); this.back = calm ? to : lerp(this.back, to, 1 - Math.exp(-10 * dt))
  }
  /** Where the top of its hood and its feet are, in the scene. */
  get head(): V3 { const [x, y, z] = this.body.at; return [x * PI, (y + 0.92) * PI, z * PI] }
  get feet(): V3 { const [x, y, z] = this.body.at; return [x * PI, (y - TALL) * PI, z * PI] }

  /** A flip or a twirl on the way over, about the middle of its tummy. */
  private trick(): Mat | null {
    const { e } = this, p = e.pal
    if (e.o.calm) return null
    let turn: Mat | null = null
    if (this.come < 0.5) turn = turnZ(this.side * TAU * ease(this.vault))
    else if (p.k < 1 && p.high > 0.6) { const k = ease(p.k) * TAU, ax = p.x - p.from.x, ay = p.y - p.from.y; turn = p.key === 'top' ? turnY(k) : abs(ax) >= abs(ay) ? turnZ(-Math.sign(ax) * k) : turnX(Math.sign(ay) * k) }
    if (!turn) return null
    const [x, y, z] = this.body.at, c: V3 = [x * PI, (y - 0.42) * PI, z * PI]
    return mul(mul(move(...c), turn), move(-c[0], -c[1], -c[2]))
  }
  draw(P: Pen) {
    const [fx, fy, fz] = this.feet, lean = mul(mul(move(fx, fy, fz), turnX(-this.back)), move(-fx, -fy, -fz)), t = this.trick()
    this.body.draw(P, put(t ? mul(t, lean) : lean, 0, 0, 0, 0, 0, 0, PI)); this.props({ draw: (s, m, c, f) => { P.draw(s, mul(lean, m), c, f) } })
  }
  /** Whatever it has in its hands, and the stars it sees. */
  private props(P: Pen) {
    const { e, body } = this, f = e.fid, [hx, hy, hz] = body.at.map(v => v * PI), yarn = YARN[e.o.skin % YARN.length], up = e.o.calm ? 0 : this.t
    const at = (x: number, y: number, z: number, ...more: number[]) => put(move(hx, hy, hz), x * PI, y * PI, z * PI, ...(more as []))
    if (f?.k === 'wool' && f.t > 0.1) { const j = juggle(f.t), s = Math.min(1, f.t * 5, (f.dur - f.t) * 5); P.draw('aWool', at(0.55 + sin(f.t * 2.1) * 0.12, -0.75 + j.k * 1.75, 0.5, f.t * 6, 0, f.t * 4, 0.2 * PI * s), yarn) }
    if (f?.k === 'knit' && f.t > 0.15) {
      const s = Math.min(1, (f.t - 0.15) * 5, (f.dur - f.t) * 5) * PI, rows = Math.ceil(7 * clamp(f.t / f.dur, 0, 1)), tick = sin(f.t * 9) * 0.16
      for (const k of [-1, 1]) P.draw('can', at(k * 0.16, -0.42, 0.72, 0.5, 0, k * (0.95 + tick * k), 0.035 * s, 0.8 * s, 0.035 * s), '#a8622c', { shine: 1 })
      // It grows, row by row, in two colours.
      for (let i = 0; i < rows; i++) P.draw(box(0.24, 0.06, 0.035, 0.025), at(0, -0.52 - i * 0.11, 0.78 + i * 0.05, -0.4, 0, 0, s), i % 2 ? '#fff6e4' : yarn)
      P.draw('aWool', at(0.68, -0.88, 0.45, f.t * 2, f.t, 0, 0.2 * s), yarn)
    }
    if (this.stars > 0 && !e.o.calm) for (let i = 0; i < 5; i++) { const a = up * 7 + (i / 5) * TAU, s = Math.min(1, this.stars * 3); P.draw('glint', put(move(0, 0, 0), hx + cos(a) * 0.36, hy + 0.36 + sin(a * 2) * 0.02, hz + sin(a) * 0.36, 0, 0, a, 0.2 * s), '#ffc83d', { glow: 0.9, shadow: false }) }
  }
}
