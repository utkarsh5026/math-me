import { clamp, ease, lerp } from '../show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Mood, type Painter, type V3 } from '../show/solid3d'
import { DARK, LIGHT, near, PiBody, WHITE, type Feel, type Pen } from './body'
import type { WinShowKind } from '../../lib/ending'
import { castPainter } from './painter'
import type { BuddyShow } from './useBuddies'
import { SITE } from './site'
import { flutterAt, follow, HILL, props, SCENES, SPOT, type Scene } from './scenes'

/** Can this browser draw them at all? Building the painter answers that. */
export const canDraw = () => castPainter() !== null
/** How fine the shadows are; see pace.ts. */
export const setShadows = (size: number) => { castPainter()?.shadows(size) }

/** One of them by itself, up close. The other shows build on this. */
export class PiShow implements BuddyShow {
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

/** Pi or Ip in front of one plain colour, for any game to put beside its words. Buddy.tsx is how a page uses it. */
export class SoloShow extends PiShow {
  private readonly plain: Mood
  constructor(who: 'pi' | 'ip', back: string) { super(); this.pi.sly = who === 'ip'; this.pi.room = 0.16; this.plain = { ...LIGHT, top: rgb(back), low: rgb(back) } }
  protected override get mood() { return this.plain }
  /** At rest between two feelings. Asleep or waiting, there's little to see. */
  get quiet() { return this.pi.feel === 'wait' || this.pi.feel === 'sleep' }
  feel(f: Feel) { if (f !== this.pi.feel) this.pi.set(f) }
  /** 0 to 1: how far back to stand, to fit the crown in. */
  private back = 0
  override update(dt: number) { super.update(dt); this.back = this.pi.calm ? +this.pi.crown : near(this.back, +this.pi.crown, 6, dt) }
  /** The crown goes to whoever just won. */
  crown(on: boolean) { this.pi.crown = on }
  protected override aim(aspect: number) { this.lens.look([0, 0.14 + this.back * 0.24, 0], 0, 0.06, (4.7 + this.back) * (aspect < 1 ? 1 / aspect : 1), 0.52, aspect) }
}

/** Ip at work on Cut's building site, over the board itself: it walks to its beam with its saw, watches what falls, and leaves with the crane. */
export class SiteShow extends PiShow {
  /** Where it should be, in the board's points. */
  private to = SITE.w - 50; private x = SITE.w - 50; private pace = 0; private up = 0; private gone = -1; private fresh = 0
  constructor() { super(); const p = this.pi; p.sly = p.tools = p.floor = true; p.room = 0.3; this.place() }
  private place() { this.pi.home = [(this.x - SITE.w / 2) / SITE.unit, this.up, 0] }
  /** Walks there in so many seconds. */
  walk(x: number, secs: number) { this.to = x; this.pace = Math.abs(x - this.x) / secs; this.fresh = 0 }
  feel(f: Feel) { if (f !== this.pi.feel) { this.pi.set(f); this.fresh = 0 } }
  /** Holds the saw out, or puts it back on its shoulder. */
  aimSaw(on: boolean) { this.pi.aim = on ? 1 : 0; this.fresh = 0 }
  saw(secs = 0.45) { this.pi.sawing = secs }
  hop() { this.pi.hop = 0 }
  crown(on: boolean) { this.pi.crown = on; this.fresh = 0 }
  /** The crane has it: up and away, once the hook is on. */
  lift() { if (this.gone < 0) this.gone = 0 }
  get walking() { return Math.abs(this.to - this.x) > 0.5 }
  get lifted() { return this.gone >= 0 }
  get spot() { return this.x }
  get quiet() { return (this.pi.feel === 'wait' || this.pi.feel === 'sleep') && !this.walking && !this.lifted && this.pi.hop > 0.5 && this.pi.sawing <= 0 }
  /** With reduced motion a change still has to be painted once. */
  override get resting() { return super.resting && this.fresh > 2 }
  override update(dt: number) {
    const p = this.pi, on = this.walking && !p.calm; this.fresh++
    if (p.calm) this.x = this.to
    else if (on) this.x += Math.sign(this.to - this.x) * Math.min(Math.abs(this.to - this.x), this.pace * dt)
    if (this.gone >= 0) { this.gone += dt; this.up = Math.max(0, this.gone - 0.42) ** 2 * 17 }
    p.led = on || this.lifted; p.yaw = on ? Math.sign(this.to - this.x) * 1.15 : 0
    this.place(); super.update(dt)
  }
  protected override get mood(): Mood { return { ...(this.dark ? DARK : LIGHT), clear: true } }
  protected override head(): V3 { return this.pi.at }
  /** The hook that takes it: down in a third of a second, then up with Ip on it. */
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    super.draw(c, w, h)
    if (!this.lifted || this.up > 11) return
    const k = h / SITE.h, y = SITE.floor - 84 - (1 - ease(Math.min(1, this.gone / 0.34))) * SITE.h - this.up * SITE.unit
    c.save(); c.scale(k, k); c.translate(this.x, y); c.lineCap = 'round'; c.strokeStyle = '#7d8592'
    c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -SITE.h * 2); c.stroke()
    c.lineWidth = 3.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(0, -7); c.arc(0, -1, 6, -Math.PI / 2, Math.PI); c.stroke()
    c.fillStyle = '#ffc83d'; c.strokeStyle = '#b87c08'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(-8, -22, 16, 10, 2.5); c.fill(); c.stroke(); c.restore()
  }
  /** Near enough that the painter's haze doesn't reach it. */
  protected override aim(aspect: number) { const tall = SITE.h / SITE.unit; this.lens.look([0, tall / 2 - 1.12 - (SITE.h - SITE.floor) / SITE.unit, 0], 0, 0, tall / (2 * Math.tan(0.36)), 0.72, aspect) }
  protected override solids(P: Pen) {
    if (this.up > 9) return
    const [x, y] = this.pi.at, k = 1 / (1 + Math.max(0, y) * 0.8)
    P.draw('orb', put(I, x, -1.14, 0, 0, 0, 0, 0.55 * k, 0.09 * k, 0.3), '#3a1c08', { alpha: 0.28 * k, shadow: false, shine: 0 })
    super.solids(P)
  }
}

/** Words in a round bubble with a tail down to whoever says them, kept inside the picture. Ip's is lilac, Pi's white. */
function bubble(c: CanvasRenderingContext2D, words: string, x: number, y: number, w: number, h: number, ip: boolean, k: number) {
  if (k <= 0) return
  const f = Math.round(clamp(h * 0.06, 13, 22)); c.save(); c.font = `700 ${f}px Fredoka, sans-serif`
  const pw = c.measureText(words).width + f * 1.2, ph = f * 1.75, bx = clamp(x - pw / 2, 4, w - pw - 4), by = clamp(y - ph - f * 0.7, 4, h - ph - 4), tip = clamp(x, bx + ph * 0.5, bx + pw - ph * 0.5)
  c.translate(tip, by + ph); c.scale(0.6 + k * 0.4, 0.6 + k * 0.4); c.translate(-tip, -(by + ph)); c.globalAlpha = k
  c.beginPath(); c.roundRect(bx, by, pw, ph, ph / 2); c.moveTo(tip - f * 0.38, by + ph - 1); c.lineTo(clamp(x, tip - f, tip + f), by + ph + f * 0.6); c.lineTo(tip + f * 0.38, by + ph - 1)
  c.fillStyle = ip ? '#f3e6ff' : '#ffffff'; c.strokeStyle = ip ? '#9b6fd0' : '#c9b8f0'; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); c.fill()
  c.fillStyle = ip ? '#5a2f86' : '#3f3580'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, bx + pw / 2, by + ph / 2 + f * 0.06); c.restore()
}

/** The sky as the sun goes down: day, a peach evening, then a warm night. */
const blend = (a: readonly number[], b: readonly number[], k: number) => a.map((x, i) => lerp(x, b[i], k)) as unknown as V3
const EVENING: Mood = { sun: [0.72, 0.42, 0.26], sky: [0.6, 0.5, 0.56], floor: [0.62, 0.44, 0.44], top: rgb('#f7a6a0'), low: rgb('#ffd9a0'), light: [0.9, 0.55, 0.7] }
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }
const skyAt = (k: number): Mood => { const [a, b, q] = k < 0.5 ? [LIGHT, EVENING, k * 2] : [EVENING, NIGHT, k * 2 - 1]; return { sun: blend(a.sun, b.sun, q), sky: blend(a.sky, b.sky, q), floor: blend(a.floor, b.floor, q), top: blend(a.top, b.top, q), low: blend(a.low, b.low, q), light: blend(a.light, b.light, q) } }
const SECS = 3.2

/** The top of Home. Pi stands on a hill to greet you, Ip is never far away, and the sky follows the theme. */
export class HomeShow extends PiShow {
  readonly twin = new PiBody()
  /** How far the picture reaches to either side, where they stand. The wider it is, the further off they have to come from. */
  private half = 2.3
  /** The camera on a phone: 1 is close to Pi while it talks to you, 0 is back far enough to see the whole hill. */
  private close = 1
  private get closer() { return this.until && !this.scene && !this.changing && !this.pi.calm ? 1 : 0 }
  get zoom() { return this.close }
  /** 0 by day, 1 by night, in between while it changes. */
  private night = -1
  private t = 0; private until = 0; private scene: Scene | null = null; private at0 = 0; private rest = 5; private left: string[] = []; private puff = 9; private puffAt: V3 = [0, 0, 0]
  private queued: string | Scene | null = null
  /** Tells the page that something is going on, so it can move its words out of the way. */
  onBusy?: (busy: false | 'scene' | 'sky') => void
  /** The sun or the moon has arrived. */
  onSky?: (night: boolean) => void
  constructor(hello: Feel = 'hello') { super(); this.twin.sly = true; this.twin.room = 0; this.pi.room = 0.12; this.stand(); this.pi.set(hello); this.until = 3.2 }
  get quiet() { return !this.scene && !this.changing && !this.until && this.puff > 0.7 && this.close < 0.01 }
  /** Left alone, Pi has a nap until somebody comes back. */
  doze(asleep: boolean) { if (asleep) { this.stop(1e9); this.until = 0; this.pi.set('sleep') } else this.say('hello') }
  override get resting() { return super.resting && !this.changing && !this.until && !this.scene && this.drawn === this.night }
  /** The sky as last drawn: with reduced motion it changes in one step, and that step still has to be painted. */
  private drawn = -1
  private stand() { follow(this.pi, [[0, SPOT[0], SPOT[1], undefined, 0.18]], 1, 1); this.pi.led = false }
  private get changing() { return this.night >= 0 && this.night !== (this.dark ? 1 : 0) }
  /** Ip vanishes in a puff when something more important happens. */
  private stop(rest = 6) { if (this.scene) { if (this.shown) { this.puff = 0; this.puffAt = this.twin.at } this.scene = null; this.onBusy?.(false) } this.pi.bare = this.twin.bare = false; this.pi.grab = this.twin.grab = null; this.pi.talking = this.twin.talking = false; this.rest = this.t + rest; this.stand() }
  private get shown() { return !!this.scene && Math.abs(this.twin.at[0]) < this.half + 0.6 && this.twin.at[1] > -2.2 }
  /** Pi feels something for a moment, then goes back to waiting for you. */
  say(f: Feel, secs = 3) { if (!this.changing) this.queued = null; this.stop(secs + 4); this.pi.set(f); this.until = this.t + secs }
  /** Plays one now, or as soon as the sky has finished changing: one of Home's by name, or any scene (the lab tries new ones this way). */
  play(name: string | Scene) { if (this.night >= 0 && this.changing) { this.queued = name; return } this.stop(); this.until = 0; this.scene = typeof name === 'string' ? SCENES.find(s => s.name === name)! : name; this.at0 = this.t; this.twin.set('plot'); this.twin.home = [9, 0, 0]; this.onBusy?.('scene') }
  /** The next scene that suits the time of day. All of them come round before one is seen again. */
  private next() {
    const fits = (n: string) => { const w = SCENES.find(s => s.name === n)!.when; return !w || w === (this.dark ? 'night' : 'day') }
    if (!this.left.some(fits)) this.left = SCENES.map(s => s.name).sort(() => Math.random() - 0.5)
    const n = this.left.find(fits)!; this.left = this.left.filter(x => x !== n); this.play(n)
  }
  /** Who was tapped, from 0 to 1 across the picture. */
  hit(x: number, y: number, aspect: number) {
    this.aim(aspect); const on = (b: PiBody) => { const p = this.lens.see(b.at); return Math.hypot((x - p.x) * aspect, y - p.y - 0.05) < p.s * 0.95 }
    return this.shown && on(this.twin) ? 'ip' : on(this.pi) ? 'pi' : null
  }
  poke() { this.twin.set('shock') }
  protected override get mood() { return skyAt(Math.max(0, this.night)) }
  override update(dt: number) {
    const { pi, twin } = this, calm = pi.calm, was = this.t, to = this.dark ? 1 : 0; this.t += dt; this.puff += dt; twin.calm = calm
    if (this.night < 0 || calm) this.night = to
    else if (this.changing) {
      if (this.night === 1 - to) { this.stop(8); this.until = 0; pi.set('aha'); this.onBusy?.('sky') }
      this.night = clamp(this.night + (to ? dt : -dt) / SECS, 0, 1)
      if (!this.changing) { const q = this.queued; this.say(to ? 'love' : 'happy', 3); this.queued = q; this.onBusy?.(false); this.onSky?.(this.dark); if (this.queued) this.rest = this.t + 3.2 }
    }
    if (this.until && this.t > this.until) { this.until = 0; pi.set('wait') }
    this.close = calm ? 0 : near(this.close, this.closer, 2.6, dt)
    const s = this.scene
    if (s) {
      const t = this.t - this.at0, w = Math.max(-1, was - this.at0 || -1)
      follow(pi, s.pi, t, w, undefined, this.half); follow(twin, s.ip, t, w, s.up?.(t), this.half)
      if (s.name === 'steal') pi.bare = t > 2.7 && t < 7.3
      if (s.bare) pi.bare = s.bare(t)
      s.act?.(t, pi, twin)
      if (s.says) { const on = this.lines(); pi.talking = on.some(l => l.who === 'pi'); twin.talking = on.some(l => l.who === 'ip') }
      const seen = this.shown, sky = s.watch?.(t), bug = s.name === 'butterfly' ? flutterAt(t) : s.eye?.(t) ?? null, see = (b: PiBody, o: V3): readonly [number, number] => { const [x, y, z] = b.at; return [clamp(Math.atan2(o[0] - x, Math.max(0.3, o[2] - z + 1.2)) - b.yaw * 0.6, -1, 1), clamp((o[1] - y) * 0.9, -1, 1)] }
      pi.look = sky ?? (bug ? see(pi, bug) : seen ? see(pi, twin.at) : [0, 0]); twin.look = sky ?? (bug ? see(twin, bug) : see(twin, pi.at))
      if (t > s.secs) { this.scene = null; this.rest = this.t + 4.5; this.stand(); pi.bare = twin.bare = false; pi.grab = twin.grab = null; pi.talking = twin.talking = false; if (pi.feel !== 'wait') pi.set('wait'); this.onBusy?.(false) }
    } else {
      if (!calm && !this.changing && !this.until && this.t > this.rest) { if (this.queued) { const n = this.queued; this.queued = null; this.play(n) } else this.next() }
      const o = this.orb(to ? 1 - this.night < 0.5 : this.night > 0.5); pi.look = this.changing ? [clamp(o[0] * 0.3 + 0.4, -1, 1), clamp(o[1] * 0.35, -0.4, 0.9)] : this.at ?? [0.25, 0.1]
    }
    pi.update(dt); twin.update(dt)
  }
  /** What they say in the scene just now: the newest line of each of them, and how far its bubble has popped open, 0 to 1. */
  lines(): { who: 'pi' | 'ip'; words: string; k: number }[] {
    const s = this.scene; if (!s?.says) return []
    const t = this.t - this.at0, out: { who: 'pi' | 'ip'; words: string; k: number }[] = []
    for (const who of ['pi', 'ip'] as const) {
      let i = -1; s.says.forEach((q, j) => { if (q[1] === who && q[0] <= t) i = j })
      if (i < 0) continue
      const q = s.says[i]; if (t < q[0] + (q[3] ?? 1.8)) out.push({ who, words: q[2], k: clamp((t - q[0]) / 0.18, 0, 1) })
    }
    return out
  }
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    super.draw(c, w, h)
    const s = this.scene; if (!s || this.pi.calm) return
    const see = (p: V3) => this.lens.see(p)
    s.sketch?.(c, this.t - this.at0, w, h, see)
    for (const l of this.lines()) { const b = l.who === 'pi' ? this.pi : this.twin, p = see([b.at[0], b.at[1] + 0.8, b.at[2]]); bubble(c, l.words, p.x * w, p.y * h, w, h, l.who === 'ip', ease(l.k)) }
  }
  /** Where the sun (or the moon) is: over the top from left to right, one down as the other comes up. */
  private orb(moon: boolean): V3 { const k = Math.max(0, this.night), a = moon ? lerp(3.8, 2.18, ease(k)) : lerp(2.22, -0.65, ease(k)), c = Math.cos(a); return [c * (c > 0 ? 3.5 : 6), Math.sin(a) * 3.6 - (moon ? 1.05 : 0.72 + 0.33 * k), -6.6] }
  protected override aim(aspect: number) {
    // A wide card shows the hill anyway. A phone's is nearly square, so there the camera has to go back for it.
    if (aspect > 1.9) { this.view(0.02, 0.16, 0.1, 6.4, aspect); return }
    const k = ease(this.close), back = Math.max(7.5, 3.05 / (Math.tan(0.26) * aspect))
    this.view(lerp(0.05, -0.12, k), lerp(0.42, 0.4, k), lerp(0.13, 0.1, k), lerp(back, 7.5, k), aspect)
  }
  /** Points the camera, and notes how much of the hill is in the picture. */
  private view(x: number, y: number, pitch: number, far: number, aspect: number) { this.half = Math.tan(0.26) * far * aspect; this.lens.look([x, y, 0], 0, pitch, far, 0.52, aspect) }
  protected override head(): V3 { const [x, y, z] = this.pi.at; return [x, y, z] }
  protected override solids(P: Pen) {
    this.drawn = this.night
    const calm = this.pi.calm, T = calm ? 0 : this.t, n = Math.max(0, this.night), LIT = { shadow: false, glow: 0.75 } as const, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n), hill = (at: readonly number[], size: readonly number[], a: string, b: string) => P.draw('orb', put(I, at[0], at[1], at[2], 0, 0, 0, size[0], size[1], size[2]), tint(a, b), { shine: 0.05 })
    // Both have a face: the sun smiles, the moon is asleep.
    const face = (at: V3, dx: number, r: number, ink: string, up: boolean) => { for (const k of [-1, 1]) P.draw('shut', put(I, at[0] + dx + k * r * 0.34, at[1] + r * 0.08, at[2] + r * 0.72, 0, 0, up ? Math.PI : 0, r * 0.17), ink, { shadow: false }); P.draw('smile', put(I, at[0] + dx, at[1] - r * 0.12, at[2] + r * 0.72, 0, 0, 0, r * 0.2), ink, { shadow: false }) }
    if (n < 1) { const s = this.orb(false); P.draw('sunny', put(I, ...s, 0, 0, T * 0.15, 0.5 + Math.sin(T * 2) * 0.01), WHITE, LIT); face(s, 0, 0.5, '#a8571c', true) }
    if (n > 0) { const m = this.orb(true); P.draw('moony', put(I, ...m, 0, 0, -0.35 + Math.sin(T * 0.8) * 0.06, 0.82), WHITE, LIT); face(m, -0.4, 0.4, '#8a6a4a', false) }
    if (n > 0.3) for (let i = 0; i < 16; i++) { const x = Math.sin(i * 7.7) * 4.6, y = 1 + ((i * 0.618) % 1) * 2.4; P.draw('glint', put(I, x, y, -7.9, 0, 0, i, clamp((n - 0.3 - i * 0.02) * 2.6, 0, 1) * (0.09 + (i % 3) * 0.035) * (0.75 + Math.sin(T * 2 + i * 2) * 0.25)), '#fff6d6', { glow: 1, shadow: false }) }
    hill([-3.4, -2.2, -4], [3.2, 1.9, 1.6], '#d5c8ff', '#8f7fc4'); hill([1.9, -2.72, -1.15], [2.5, 1.62, 0.85], '#a9e3c8', '#6fae9d'); hill(HILL.at, HILL.size, '#c3f0d4', '#7fc0a6')
    P.draw('tree', put(I, -2.65, -1.4, -0.9, 0, 0.4, 0, 0.8), WHITE); P.draw('tree', put(I, 2.75, -1.68, -0.75, 0, 2, 0, 0.62), WHITE)
    for (const [x, z, k] of [[-0.35, 1.3, 0.8], [0.7, 1.1, 0.65], [1.7, 0.7, 0.85], [-2.1, 1, 0.7]]) P.draw('flower', put(I, x, -1.2 - Math.abs(x + 1) * 0.12, z, 0, x, Math.sin(T * 1.3 + x) * 0.06, k), x > 0 ? '#ffd9ec' : WHITE)
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.1 + T * 0.06 + 3) % 9) - 4.5, 2 + (i % 2) * 0.5, -7.1, 0, 0, 0, 0.55), tint('#ffffff', '#c9b2d8'), { shadow: false })
    // Fireflies.
    if (n > 0.6) for (let i = 0; i < 6; i++) P.draw('orb', put(I, Math.sin(T * 0.3 + i * 2.1) * 2.3, -0.75 + Math.sin(T * 0.7 + i) * 0.35, 0.9 + Math.cos(T * 0.4 + i) * 0.5, 0, 0, 0, 0.028 * (n - 0.6) * 2.5 * (0.5 + Math.abs(Math.sin(T * 1.6 + i)) * 0.7)), '#fff3a0', { glow: 1, shadow: false })
    this.pi.draw(P, I); if (this.scene) { this.twin.draw(P, I); props(P, this.scene, this.t - this.at0, this.pi, this.twin); this.scene.draw?.(P, this.t - this.at0, this.pi, this.twin) }
    if (this.puff < 0.6 && !calm) for (let i = 0; i < 9; i++) { const a = i * 0.7, k = this.puff / 0.6; P.draw('orb', put(I, this.puffAt[0] + Math.cos(a) * k * 0.8, this.puffAt[1] - 0.2 + Math.sin(a) * k * 0.7, this.puffAt[2] + 0.3, 0, 0, 0, 0.3 * (1 - k) * (1 + (i % 3) * 0.3)), i % 2 ? '#f3d4f0' : '#d9bdf0', { shadow: false, glow: 0.3 }) }
  }
}

/** Ip on the card for the games you play against it. The sky is the card's own purple. */
const PURPLE: Mood = { ...LIGHT, top: rgb('#7c56bd'), low: rgb('#7c56bd') }
export class RivalShow extends PiShow {
  get quiet() { return this.pi.since > 2 }
  private t = 0; private next = 4; private i = 0
  constructor() { super(); this.pi.sly = true; this.pi.room = 0.25; this.pi.set('hello') }
  protected override get mood() { return PURPLE }
  dare() { this.pi.set('gloat'); this.next = this.t + 3 }
  override update(dt: number) { this.t += dt; if (this.t > this.next && !this.pi.calm) { this.next = this.t + 4.2; this.pi.set((['cheeky', 'tease', 'plot', 'wait'] as const)[this.i++ % 4]) } super.update(dt) }
  protected override aim(aspect: number) { this.lens.look([0, -0.06, 0], 0, 0.06, 5.6, 0.52, aspect) }
}

/** One moment of the opening: who does what, which way it turns (up is to the right), and what it says. */
interface Beat { at: number; who: 'pi' | 'ip'; feel?: Feel; face?: number; say?: string }
/**
 * Pi runs in. Ip creeps up behind it and shouts; Pi has had this before and is
 * fed up with it. Then each tells you whose side it's on, and they glare at
 * each other. Every step ends in something they can keep doing while you wait.
 */
const TALK: readonly { beats: readonly Beat[]; again: readonly Beat[]; every: number }[] = [
  { beats: [{ at: 0, who: 'pi', feel: 'hello', face: 0 }, { at: 0.8, who: 'pi', say: 'Hi! I’m Pi!' }, { at: 3, who: 'pi', feel: 'happy', say: 'I’ll show you around!' }], every: 6, again: [{ at: 0, who: 'pi', feel: 'hello' }, { at: 3, who: 'pi', feel: 'wait' }] },
  { beats: [{ at: 0, who: 'pi', feel: 'wait', face: 0.15 }, { at: 0, who: 'ip', feel: 'plot' }, { at: 1.7, who: 'ip', feel: 'gloat', face: 0.9, say: 'BOO!' }, { at: 1.8, who: 'pi', feel: 'shock', face: -0.3 },
    { at: 3.1, who: 'pi', feel: 'cross', face: -0.85, say: 'Ugh, Ip! Not you again!' }, { at: 3.4, who: 'ip', feel: 'cheeky', face: 0.7 },
    { at: 5.6, who: 'ip', feel: 'gloat', face: 0, say: 'I’m Ip. I play AGAINST you!' }, { at: 8, who: 'ip', feel: 'tease', face: 0.8 }],
    every: 7, again: [{ at: 0, who: 'ip', feel: 'cheeky', face: 0 }, { at: 1.5, who: 'pi', feel: 'cross', face: -0.85 }, { at: 3.5, who: 'ip', feel: 'tease', face: 0.8 }] },
  { beats: [{ at: 0, who: 'pi', feel: 'proud', face: 0, say: 'I’m on your side. I’ll help you!' }, { at: 0.4, who: 'ip', feel: 'wait', face: 0.85 }, { at: 1.9, who: 'pi', feel: 'hello' },
    { at: 3, who: 'ip', feel: 'gloat', face: 0, say: 'And I’ll be against you!' }, { at: 3.4, who: 'pi', feel: 'cross', face: -0.85 },
    { at: 5.6, who: 'pi', feel: 'cheeky', face: -0.9, say: 'We’ll beat you. Just watch!' }, { at: 5.9, who: 'ip', feel: 'shock', face: 0.7 }, { at: 7.2, who: 'ip', feel: 'cross', face: 0.95, say: 'Hmph! We’ll see!' }, { at: 9, who: 'pi', feel: 'happy', face: 0 }, { at: 9.2, who: 'ip', feel: 'plot', face: 0 }],
    every: 8, again: [{ at: 0, who: 'pi', feel: 'cross', face: -0.95 }, { at: 0, who: 'ip', feel: 'cross', face: 0.95 }, { at: 3, who: 'pi', feel: 'hello', face: 0 }, { at: 3.4, who: 'ip', feel: 'cheeky', face: 0 }] },
]

/** The first thing a player sees. */
export class MeetShow extends PiShow {
  readonly twin = new PiBody()
  step = 0
  private t = 0; private start = 0; private cam: V3 = [0, 0, 0]; private far = 5.9; private ipIn = 0; private face = { pi: 0, ip: 0 }; private hush = 0; private todo: Beat[] = []
  /** Somebody says something. */
  onSay?: (who: 'pi' | 'ip', text: string) => void
  constructor() { super(); this.twin.sly = true; for (const b of [this.pi, this.twin]) { b.floor = true; b.room = 0.3 } this.pi.room = 1; this.go(0) }
  go(step: number) { this.step = step; this.start = this.t; this.todo = [...TALK[step].beats]; if (!step) this.ipIn = 0; this.hushed() }
  private hushed() { this.pi.talking = this.twin.talking = false }
  poke(right: boolean) { const b = this.step && !right ? this.twin : this.pi; b.set(b.sly ? 'fume' : 'giggle') }
  override get resting() { return false }
  override update(dt: number) {
    const { pi, twin, step } = this, calm = pi.calm; this.t += dt; twin.calm = calm
    let t = this.t - this.start
    for (const b of this.todo) if (b.at <= t) {
      const who = b.who === 'pi' ? pi : twin; if (b.feel) who.set(b.feel); if (b.face !== undefined) this.face[b.who] = b.face
      if (b.say) { this.hushed(); who.talking = true; this.hush = this.t + 0.5 + b.say.length * 0.052; this.onSay?.(b.who, b.say) }
    }
    this.todo = this.todo.filter(b => b.at > t); if (this.t > this.hush) this.hushed()
    if (!this.todo.length && !calm) { const last = Math.max(...TALK[step].beats.map(b => b.at)) + 4; t -= last; if (t > 0) { this.start += TALK[step].every; this.todo = TALK[step].again.map(b => ({ ...b, at: b.at + last - TALK[step].every + t + 0.01 })) } }
    // Ip tiptoes in from the wings, right up behind Pi's shoulder, then steps back to its own place.
    this.ipIn = step ? (calm ? 1 : Math.min(1, this.ipIn + dt / 1.5)) : 0
    const k = calm ? 60 : 5, walking = this.ipIn > 0 && this.ipIn < 1, close = step === 1 && this.t - this.start < 2.6 && !calm && this.todo.length > 3
    pi.led = step > 0; pi.home = [near(pi.home[0], step ? 0.98 : 0, k, dt), 0, 0]; pi.yaw = near(pi.yaw, this.face.pi, 12, dt); pi.room = step ? 0.3 : 1
    twin.led = true; twin.home = this.ipIn < 1 || !step ? [-3.6 + ease(this.ipIn) * 2.95, 0, -0.35 * this.ipIn] : [near(twin.home[0], close ? -0.65 : -0.98, k, dt), 0, near(twin.home[2], close ? -0.35 : 0.1, k, dt)]; twin.yaw = walking ? 1.35 : this.face.ip
    // Turned to each other, they look each other in the eye; turned to you, they look at you.
    pi.look = Math.abs(this.face.pi) > 0.5 ? [-0.75, 0] : this.at ?? [0, 0]; twin.look = walking || Math.abs(this.face.ip) > 0.5 ? [0.75, 0] : this.at ?? [0, 0]; pi.update(dt); twin.update(dt)
    const to: V3 = step === 0 ? [pi.at[0] * 0.3, pi.at[1] * 0.35, 0] : [0, Math.max(pi.at[1], twin.at[1]) * 0.25, 0], c = calm ? 60 : 3
    this.cam = this.cam.map((x, i) => near(x, to[i], c, dt)) as unknown as V3; this.far = near(this.far, step === 0 ? 6.4 : 8.1, c, dt)
  }
  protected override aim(aspect: number) { this.lens.look([this.cam[0], 1.42 + this.cam[1], this.cam[2]], this.pi.calm ? 0 : Math.sin(this.t * 0.3) * 0.1, 0.15, this.far * (aspect < 0.95 ? 0.95 / aspect : 1), 0.52, aspect) }
  protected override head(): V3 { const [x, y, z] = this.pi.at; return [x, y + 1.17, z] }
  protected override solids(P: Pen) {
    const G = put(I, 0, 1.17, 0); P.draw('stage', I, this.dark ? '#d9c8ea' : WHITE)
    for (let i = 0; i < 4; i++) P.draw('cloud', put(I, i * 3 - 4.5, 2.6 + (i % 2) * 0.8, -5, 0, 0, 0, 0.6), this.dark ? '#c9b2d8' : WHITE, { shadow: false })
    this.pi.draw(P, G); if (this.ipIn > 0) this.twin.draw(P, G)
  }
}

/** How each ending of a game goes: what Pi (and Ip) act out, one after another, in seconds. The last one stays. */
type Acts = readonly (readonly [number, Feel])[]
const ENDS: Record<WinShowKind, Acts> = {
  perfect: [[0, 'party'], [5, 'star'], [7.2, 'happy'], [11, 'wait']], cheer: [[0, 'happy'], [4, 'party'], [9, 'wait']], solved: [[0, 'happy'], [4, 'proud'], [9.5, 'wait']],
  best: [[0, 'aha'], [1.1, 'proud'], [6.4, 'party'], [11.2, 'wait']], duel: [[0, 'party'], [5, 'cheeky'], [9.2, 'happy'], [13, 'wait']], beaten: [[0, 'dizzy'], [5.4, 'happy'], [9.4, 'wait']], over: [[0, 'sad'], [2, 'love'], [5, 'point'], [8, 'wait']],
}
const LOST: Acts = [[0, 'shock'], [0.9, 'fume'], [5.8, 'sulk'], [13, 'cross']]
/** Seconds from one star to the next, and from Pi's crouch to its head reaching one. */
const EACH = 0.95, REACH = 0.62
const STARS: readonly V3[] = [[-1.45, 3.2, 0], [0, 3.42, 0], [1.45, 3.2, 0]]
/** The third star's own show. Seconds from Pi's hit until it's big in the middle, until it dives, and until it slams back home. */
const RISE = 0.3, DIVE = 0.62, HOME = 0.85, MIDDLE: V3 = [0, 2.75, 1.3]
/** How far out of its place the third star is, `k` seconds after the hit: 0 at home, 1 in the middle. */
const outAt = (k: number) => (k < RISE ? ease(k / RISE) : k < DIVE ? 1 : k < HOME ? 1 - ((k - DIVE) / (HOME - DIVE)) ** 2 : 0)
/** The star is made of gold; these take the gold out of one nobody has caught. */
const DULL: V3 = [0.8, 0.92, 2.9], DULL_NIGHT: V3 = [0.43, 0.47, 1.8]

/** Over the score at the end of a game: Pi knocks the stars you earned alight, then celebrates or comforts you. Ip is there too when it was Ip you beat. */
export class WinShow extends PiShow {
  readonly twin = new PiBody()
  /** Pi's head has reached this star. */
  onStar?: (i: number) => void
  /** The stars are caught (and the third is back from its lap of honour), and the party can start. */
  onDone?: () => void
  /** Stars alight so far. */
  caught = 0
  private t = 0; private hits = [-9, -9, -9]; private readonly start: number
  constructor(readonly end: WinShowKind, readonly stars = 0) {
    super(); this.twin.sly = true; this.start = stars >= 3 ? 0.35 + 2 * EACH + REACH + HOME : stars ? 0.7 + stars * EACH : 0
    for (const b of [this.pi, this.twin]) { b.floor = true; b.room = 0.3 }
    if (this.duo) this.twin.home = [-1.05, 0, -0.1]; else this.pi.room = 0.4
    this.pi.home = stars ? [STARS[0][0], 0, 0] : [this.spot, 0, 0.1]
  }
  get duo() { return this.end === 'duel' }
  /** Every star: seconds since the third was hit, or -1 before that, without one, and with reduced motion. */
  private get finale() { return this.caught > 2 && !this.pi.calm ? this.t - this.hits[2] : -1 }
  /** Where Pi ends up: one side is for Ip, or for Pi's own words. */
  private get spot() { return this.duo ? 1 : -0.85 }
  get quiet() { return this.pi.feel === 'wait' && this.pi.since > 1 }
  poke(left: boolean) { if (this.t < this.start) return; const b = this.duo && left ? this.twin : this.pi; b.set(b.sly ? 'fume' : 'giggle') }
  override update(dt: number) {
    const { pi, twin } = this, calm = pi.calm, was = this.t; this.t += dt; twin.calm = calm
    const t = this.t - this.start, w = was ? was - this.start : -99, cue = (b: PiBody, list: Acts) => { for (const [s, f] of list) if (s <= t && s > w) b.set(f) }
    if (calm) {
      // Nothing moves: the stars are up, and each has the one face that says it all.
      if (this.caught < this.stars || !was) { this.caught = this.stars; pi.led = false; pi.home = [this.spot, 0, 0.1]; pi.crown = this.end === 'best'; pi.set(this.end === 'over' ? 'love' : this.end === 'best' ? 'proud' : ENDS[this.end][0][1]); twin.set('sulk'); this.onDone?.() }
    } else {
      cue(pi, ENDS[this.end]); if (this.duo) cue(twin, LOST)
      if (this.end === 'best' && t > 0.5) pi.crown = true
      if (t < 0) {
        const s = this.t - 0.35, i = Math.floor(s / EACH), u = s - i * EACH
        pi.led = true
        if (i >= 0 && i < this.stars) { pi.home = [STARS[i][0], 0, 0]; if (u < dt) pi.set('aha'); if (u >= REACH && this.caught === i) { this.caught = i + 1; this.hits[i] = this.t; this.onStar?.(i) } }
      } else if (w < 0) { pi.led = false; this.caught = this.stars; pi.home = [this.spot, 0, 0.1]; this.onDone?.() }
    }
    pi.look = t < 0 ? [0, 0.9] : this.at ?? [0, 0]; twin.look = this.at ?? [0.6, 0]
    pi.update(dt); twin.update(dt)
  }
  protected override get mood(): Mood { return this.dark ? NIGHT : LIGHT }
  /** With two of them, there's room under the stage for what they say (WinStage.tsx), so no words cover a face or a foot. */
  protected override aim(aspect: number) { const tall = this.stars ? 4.95 : this.duo ? 5 : 4.2, wide = this.stars ? 5 : 4.7, f = this.finale, slam = f > HOME ? Math.exp(-(f - HOME) * 7) * Math.sin((f - HOME) * 34) * 0.07 : 0, closer = f > 0 ? 1 - outAt(f) * 0.05 : 1; this.lens.look([0, (this.stars ? 1.9 : this.duo ? 1.2 : 1.6) + slam, 0], 0, 0.08, (closer * Math.max(tall, wide / aspect)) / (2 * Math.tan(0.26)), 0.52, aspect) }
  protected override head(): V3 { const [x, y, z] = this.pi.at; return [x, y + 1.17, z] }
  protected override solids(P: Pen) {
    const calm = this.pi.calm, T = calm ? 0 : this.t, G = put(I, 0, 1.17, 0)
    P.draw('stage', I, this.dark ? '#d9c8ea' : WHITE)
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.1 + T * 0.06 + 1) % 9) - 4.5, 3.4 + (i % 2) * 0.7, -5.5, 0, 0, 0, 0.55), this.dark ? '#c9b2d8' : WHITE, { shadow: false })
    const f = this.finale; if (f >= 0) this.rays(P, f)
    if (this.stars) STARS.forEach(([x, y, z], i) => {
      if (i === 2 && f >= 0 && f < HOME) { this.lap(P, f); return }
      const on = i < this.caught, k = on && !calm ? this.t - this.hits[i] : 9, bump = Math.exp(-k * 4) * Math.sin(k * 16) * 0.35
      // The slam sets all three off: a hop and a twirl, starting from the third and running along the row, twice.
      const d = f - HOME - (2 - i) * 0.11, hop = f >= HOME && d > 0 && d < 1.5 ? Math.abs(Math.sin((d / 0.75) * Math.PI)) * (d < 0.75 ? 0.2 : 0.11) : 0, up = (i === 2 && f >= 0 ? 0 : bump) + hop
      // The one Pi is about to go for shivers, if it's the last of three.
      const shiver = i === 2 && this.stars > 2 && !on && !calm && this.caught === 2 ? Math.sin(T * 48) * 0.07 : 0
      const turn = (i < 2 || f < 0) && k < 1 ? ease(Math.min(1, k / 0.9)) * Math.PI * 2 : 0, twirl = f >= HOME ? ease(clamp(d / 0.75, 0, 1)) * Math.PI * 2 : 0
      P.draw('star', put(I, x, y + up + Math.sin(T * 1.7 + i) * 0.04, z, 0, turn + twirl + Math.sin(T * 1.2 + i) * 0.18, (i - 1) * -0.14 + shiver, 0.52 * (1 + up)), on ? WHITE : this.dark ? DULL_NIGHT : DULL, on ? { shine: 0.8, glow: 0.12 } : { shine: 0.1 })
      if (k < 0.6 && !(i === 2 && f >= 0)) for (let j = 0; j < 8; j++) { const a = j * 0.785, r = 0.5 + k * 1.5; P.draw('glint', put(I, x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.2, 0, 0, a, 0.24 * (1 - k / 0.6)), '#fff0a8', { glow: 1, shadow: false }) }
    })
    // Where it slams home, a ring of sparks twice as wide as the others got.
    if (f >= HOME && f < HOME + 0.7) { const k = (f - HOME) / 0.7, [x, y] = STARS[2]; for (let j = 0; j < 14; j++) { const a = j * 0.449, r = 0.45 + (1 - (1 - k) ** 2) * (j % 2 ? 1.9 : 1.3); P.draw('glint', put(I, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.4, 0, 0, a + k * 2, 0.34 * (1 - k)), j % 2 ? '#fff0a8' : WHITE, { glow: 1, shadow: false }) } }
    this.pi.draw(P, G); if (this.duo) this.twin.draw(P, G)
  }
  /** The third star flies to the middle, spinning, twice its size, and dives back with a tail of sparks. */
  private lap(P: Pen, f: number) {
    const at = (k: number): V3 => { const q = outAt(Math.max(0, k)), [x, y, z] = STARS[2]; return [lerp(x, MIDDLE[0], q), lerp(y, MIDDLE[1], q) + Math.sin(q * Math.PI) * 0.3, lerp(z, MIDDLE[2], q)] }
    const q = outAt(f), beat = f > RISE && f < DIVE ? Math.sin(((f - RISE) / (DIVE - RISE)) * Math.PI) * 0.12 : 0
    P.draw('star', put(I, ...at(f), 0, ease(f / HOME) * Math.PI * 6, -0.14 * (1 - q), 0.52 * (1 + q * 0.9 + beat)), WHITE, { shine: 0.9, glow: 0.12 + q * 0.2 })
    for (let j = 1; j < 9; j++) { const [x, y, z] = at(f - j * 0.028), a = j * 2.4; P.draw('glint', put(I, x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z - 0.3, 0, 0, a, 0.3 * (1 - j / 9)), '#fff0a8', { glow: 1, shadow: false }) }
  }
  /** Gold light wheeling behind the stars, from the hit until Pi is well into its dance. */
  private rays(P: Pen, f: number) {
    const k = ease(clamp(f / 0.35, 0, 1)) * (1 - ease(clamp((f - 2.6) / 0.9, 0, 1))); if (k <= 0) return
    for (let j = 0; j < 12; j++) { const a = (j / 12) * Math.PI * 2 + f * 0.7, r = (j % 2 ? 2.5 : 3.1) * k; P.draw('orb', put(I, Math.cos(a) * r, 2.9 + Math.sin(a) * r, -3.2, 0, 0, a, r * 0.8, 0.17 * k, 0.02), '#ffd75e', { glow: 1, shadow: false, shine: -1, alpha: 0.36 * k }) }
  }
}
