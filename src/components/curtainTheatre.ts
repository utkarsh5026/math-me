import { between, castPainter } from './buddies/painter'
import { near, PiBody, type Feel, type Pen } from './buddies/body'
import type { BuddyShow } from './buddies/useBuddies'
import { ASPECT, FOV, halfOf, HIGH, sideOf, sizeOf, spotOf, STEP } from './curtainPlace'
import { box, copyTo, I, Lens, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type V3 } from './show/solid3d'
import { clamp, ease, lerp } from './show/clock'
import { isUp, type Act, type Scene } from './curtainScene'
import type { PiFeel, Who } from '../lib/curtainTalk'

/**
 * Curtain's theatre, in 3D: Ip the magician on its drum, a row of cards, and
 * the audience you sit behind, with Pi in it. The models are made in Blender
 * (src/lab/blender/curtain.py).
 *
 * It decides nothing. The page hands over the whole scene each time something
 * changes (`play`), and the theatre works out who has to walk where. So it is
 * always already right, however fast the moves come, and it can start in the
 * middle of a game. A card that travels far goes over the top of the others,
 * so none is ever lost behind another.
 */
interface Card { v: number; from: number; to: number; t: number; high: number; /** 0 face up, 1 face down; how fast; and how long it still waits. */ turn: number; tv: number; goal: number; wait: number; hop: number; shake: number }
const WHITE = '#ffffff', DUR = 0.42, sin = Math.sin, SOFT: Finish = { shine: -1, glow: 1, shadow: false }
const IP: Record<Act, Feel> = { study: 'wait', trick: 'cheeky', blind: 'wait', peek: 'cross', roll: 'plot', ok: 'fume', bad: 'gloat', replay: 'wait' }
const PI: Record<Act, Feel> = { study: 'wait', trick: 'wait', blind: 'wait', peek: 'wait', roll: 'wait', ok: 'party', bad: 'sad', replay: 'wait' }
const HOUSE: Record<Act, number> = { study: 1, trick: 0.12, blind: 0.5, peek: 0.8, roll: 0.05, ok: 1.25, bad: 0.4, replay: 0.7 }
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const HAT = [0.05, 0.67, -0.08, -0.06, 0, -0.12, 0.62] as const

export class CurtainTheatre implements BuddyShow {
  readonly ip = new PiBody(); readonly pi = new PiBody(); dark = false
  private cards: Card[] = []; private s: Scene; private lens = new Lens(); private t = 0; private still = 0; private since = 0; private speaker: Who | null = null
  private light: readonly [number, number] = [0, 0]; private lx = 0; private lw = 2; private house = 0.5; private open = 0; private ov = 0; private win = 0; private drop = 0
  /** Pi turning round to talk to you, or to be with you when it went wrong, and the hat on its way from Ip to Pi. */ private round = 0; private hat = 0
  /** Whoever talks is lit, however dark the house. */ private glow = { ip: 0, pi: 0 }
  constructor(scene: Scene) {
    for (const b of [this.pi, this.ip]) { b.led = true; b.room = 0 } this.ip.sly = true
    this.s = scene; this.cards = scene.row.map((v, i) => ({ v, from: i, to: i, t: 1, high: 0, turn: isUp(scene, i) ? 0 : 1, tv: 0, goal: isUp(scene, i) ? 0 : 1, wait: 0, hop: 9, shake: 9 }))
    this.open = scene.opened ? 1 : 0; this.enter(scene)
  }
  get resting() { return this.pi.calm && this.still > 1.2 }
  get quiet() { return this.still > 2 && !this.speaker && this.s.act !== 'ok' }
  /** The cards as they stand, for tests. */
  get row() { return [...this.cards].sort((a, b) => a.to - b.to).map(c => c.v) }
  get moving() { return this.cards.some(c => c.t < 1 || Math.abs(c.turn - c.goal) > 0.02) }

  private enter(s: Scene) {
    this.since = 0; this.ip.set(IP[s.act]); if (this.pi.feel !== PI[s.act]) this.pi.set(PI[s.act])
    if (s.act === 'ok') for (const c of this.cards) c.hop = -c.to * 0.07
    if (s.act === 'bad') for (const c of this.cards) if (c.v !== c.to + 1) c.shake = 0
  }
  play(s: Scene) {
    const was = this.s; this.s = s; this.still = 0; const n = s.row.length
    if (s.row.length !== this.cards.length) { const fresh = new CurtainTheatre(s); this.cards = fresh.cards }
    const go = this.cards.map(c => s.row.indexOf(c.v) - c.to), far = go.filter(d => Math.abs(d) > 1).length, few = go.filter(Boolean).length
    this.cards.forEach((c, i) => {
      const d = go[i]; if (!d) return
      c.from = this.x(c); c.to += d; c.t = 0; const f = Math.abs(d)
      // The one that goes furthest goes over the top. When two cross, the one going right is above.
      c.high = f > 1 ? (d > 0 || far === 1 ? 0.55 + f * 0.11 : 0.18 + f * 0.06) : few === 2 ? (d > 0 ? 0.5 : 0.12) : 0.14
    })
    // The cards turn one after another, except on the reveal, where the page says which.
    const gap = s.act === 'roll' ? 0 : s.act === 'trick' ? 0.07 : 0.04
    for (const c of this.cards) { const goal = isUp(s, c.to) ? 0 : 1; if (goal !== c.goal) { c.goal = goal; c.wait = c.to * gap } }
    if (s.act !== was.act) this.enter(s)
    if (s.act === 'trick' && s.spot && s.spot !== was.spot) this.ip.set('point')
    const first = this.cards.filter(c => c.v !== c.to + 1).map(c => c.to).sort((a, b) => a - b)[0] ?? 0, last = Math.max(0, (s.up ?? 0) - 1)
    this.light = s.act === 'bad' ? [first, first] : s.act === 'roll' ? [last, last] : s.act === 'trick' && s.spot ? s.spot : [0, n - 1]
  }
  /** Somebody starts to talk, or everybody stops. */
  say(who: Who | null, feel?: PiFeel) { this.speaker = who; this.still = 0; this.ip.talking = who === 'ip'; this.pi.talking = who === 'pi'; if (who === 'pi' && feel) this.pi.set(feel) }
  /** A tap on one of them. */
  poke(who: Who) { this.still = 0; (who === 'ip' ? this.ip : this.pi).set('giggle') }
  /** Who is under a point of the picture (0 to 1 across and down). */
  whoAt(x: number, y: number): Who | null { return Math.abs(x - 0.5) < 0.14 && y > 0.12 && y < 0.55 ? 'ip' : this.win < 0.5 && y > 0.8 && Math.abs(x - this.seat()) < 0.13 ? 'pi' : null }
  private seat() { return 0.5 - (halfOf(this.cards.length) * 0.46) / (2 * sideOf(this.cards.length)) }

  /** Where a card is, counted in places. */
  private x(c: Card) { return lerp(c.from, c.to, ease(clamp(c.t, 0, 1))) }
  update(dt: number) {
    const h = Math.min(dt, 1 / 30), calm = this.pi.calm, { act } = this.s, n = this.cards.length; this.t += dt; this.still += dt; this.since += dt
    for (const c of this.cards) {
      c.t = calm ? 1 : Math.min(1, c.t + dt / DUR); c.hop += dt; c.shake += dt; if (c.wait > 0) c.wait -= dt
      if (calm) { c.turn = c.goal; c.tv = 0 } else if (c.wait <= 0) { c.tv += ((c.goal - c.turn) * 260 - c.tv * 24) * h; c.turn += c.tv * h }
    }
    if (calm) { this.open = 1; this.ov = 0 } else { this.ov += ((1 - this.open) * 34 - this.ov * 9.5) * h; this.open += this.ov * h }
    const k = calm ? 999 : 1
    this.house = near(this.house, HOUSE[act], 6 * k, dt); this.win = near(this.win, act === 'ok' ? 1 : 0, 4 * k, dt); this.drop = near(this.drop, act === 'bad' ? 1 : 0, 3 * k, dt)
    this.round = near(this.round, (this.speaker === 'pi' && act !== 'ok') || act === 'bad' ? 1 : 0, 9 * k, dt)
    for (const w of ['ip', 'pi'] as const) this.glow[w] = near(this.glow[w], this.speaker === w ? 1 : w === 'pi' && act === 'bad' ? 0.7 : 0, 8 * k, dt)
    // Full marks: once Pi is up there, the hat changes heads.
    const hat = act === 'ok' && (this.s.stars ?? 0) > 2; this.hat = calm ? +hat : clamp(this.hat + (hat && this.since > 0.75 ? dt / 0.6 : hat ? 0 : -dt * 4), 0, 1)
    // It stops its somersaults to show the hat off.
    if (this.hat > 0.4 && this.pi.feel === 'party') this.pi.set('proud')
    this.ip.hat = this.hat > 0.5 ? 0 : 1.05; this.pi.hat = this.hat > 0.5 ? 1.05 : 0
    const [a, b] = this.light, all = act !== 'trick' && act !== 'roll' && act !== 'bad', sa = spotOf(a, n), sb = spotOf(b, n)
    this.lx = near(this.lx, all ? 0 : (sa + sb) / 2, 13 * k, dt); this.lw = near(this.lw, all ? halfOf(n) + 0.25 : (sb - sa) / 2 + 0.52, 13 * k, dt)
    // Its feeling passes once it has pointed, or been tickled.
    if (this.ip.since > 1.1 && (this.ip.feel === 'point' || this.ip.feel === 'giggle')) this.ip.set(IP[act])
    if (this.pi.since > 1.1 && this.pi.feel === 'giggle') this.pi.set(PI[act])
    this.ip.calm = calm; this.ip.look = [clamp(this.lx / halfOf(n), -1, 1), -0.6]; this.ip.update(dt); this.pi.update(dt)
  }
  /** Where a card is, its height and tilt included. */
  private place(c: Card): Mat {
    const n = this.cards.length, s = sin(clamp(c.t, 0, 1) * Math.PI), over = c.high > 0.3 ? 1 : -1, { hover = null, act } = this.s, calm = this.pi.calm
    const lift = hover !== null && act === 'blind' && c.t >= 1 && (c.to === hover || c.to === hover + 1) ? 0.1 : 0
    const jump = act === 'ok' && !calm && c.hop > 0 && c.hop < 0.42 ? sin((c.hop / 0.42) * Math.PI) * 0.3 : 0, shake = !calm && c.shake < 0.45 ? sin(c.shake * 42) * 0.05 * (1 - c.shake / 0.45) : 0
    return put(I, spotOf(this.x(c), n) + shake, HIGH / 2 + 0.02 + s * c.high + lift + jump, 0.1 + s * 0.24 * over, 0, 0, s * (c.to > c.from ? -0.14 : 0.14))
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.frame(w / h); this.solids(P); const W = c.canvas.width, H = c.canvas.height
    P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
  /** Stands the camera so the row and the wings fit across, and the stalls along the bottom. */
  private frame(aspect: number = ASPECT) {
    const n = this.cards.length, t = Math.tan(FOV / 2), far = sideOf(n) / (Math.min(aspect, ASPECT) * t)
    this.lens.look([0, far * t - 0.95 * sizeOf(n), 0], 0, 0.06, far, FOV, aspect)
  }
  private mood(): Mood {
    const n = this.cards.length, k = sizeOf(n), { house: h, win } = this, to: V3 = [this.lx, 0.42, 0], at: V3 = [this.lx * 0.4 - 1.1 * k, 4.1 * k, 6.6 * k], far = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]), warm: V3 = mix([1.1, 0.5, 0.22], [1.3, 0.8, 0.3], win)
    return {
      sun: mix([1.0, 0.86, 0.64], [1.1, 0.95, 0.68], win), sky: mix([0.07, 0.05, 0.12], [0.4, 0.31, 0.34], h), floor: mix([0.09, 0.04, 0.06], [0.4, 0.22, 0.2], h), top: rgb('#12060f'), low: rgb('#1c0813'),
      light: [at[0] - to[0], at[1] - to[1], at[2] - to[2]], spot: { at, to, wide: Math.atan(((this.lw + 0.32) * lerp(1, 2.4, win)) / far) },
      // The footlights, and one soft white lamp that is only for Ip's face: it stands behind the row, so it gives nothing to the cards.
      lamps: [...[-0.95, 0, 0.95].map(x => ({ at: [x * halfOf(n), 0.16, 1.5] as V3, colour: times(warm, (0.35 + h * 0.65) * 0.8), reach: 2.7 * k })), { at: [0.1 * k, 1.75 * k, 0.75 * k], colour: times([1.0, 0.92, 1.0], (0.46 + 0.14 * clamp(h, 0, 1)) * (1 - win * 0.45)), reach: 3.4 * k }],
    }
  }
  private solids(P: Pen) {
    const n = this.cards.length, half = halfOf(n), k = sizeOf(n), { t: T, win } = this, { act } = this.s, calm = this.pi.calm, go = calm ? 0 : 1, lit = clamp(this.house, 0, 1), outer = half + 0.3 * k, rail = 2.92 * k, tall = rail + 0.15
    // The back cloth, the boards and the front of the stage.
    P.draw('drape', put(I, -outer - 0.6 * k, rail, -1.7 * k, 0, 0, 0, (outer + 0.6 * k) * 2.35, tall, 2.6 * k), '#54203f', { hang: [0.86, 0, T * go, 0], shine: 0.02 })
    P.draw(box(1, 1, 1, 0.02), put(I, 0, -0.1, -0.4 * k, 0, 0, 0, outer * 1.3, 0.1, 1.7 * k), '#b8693c', { shine: 0.35, pic: { name: 'wood', size: 2.4, at: [0.2, 0.1] } })
    P.draw(box(1, 1, 1, 0.02), put(I, 0, -0.95 * k, 1.3 * k, 0, 0, 0, outer * 1.3, 0.92 * k, 0.05), '#6d1230', { shine: 0.2 })
    P.draw(box(1, 1, 1, 0.3), put(I, 0, -0.04, 1.34 * k, 0, 0, 0, outer * 1.3, 0.045 * k, 0.06), '#ffc04a', { shine: 0.8 })
    // The footlights run along in a wave when you win.
    for (let i = 0; i <= n; i++) { const x = (i - n / 2) * STEP, on = clamp(lit + (act === 'ok' ? go * sin(T * 9 - i * 0.9) * 0.35 : 0), 0, 1.2); P.draw('footlamp', put(I, x, 0, 1.12 * k, 0, Math.PI, 0, 0.62 * k), WHITE); P.draw('bulb', put(I, x, 0.1 * k, 1.06 * k, 0, 0, 0, 0.7 * k), mix(rgb('#a8642a'), rgb('#ffe9b0'), Math.min(1, on)), { glow: 0.9, shadow: false }); P.draw('glowy', put(I, x, 0.1 * k, k, 0, 0, 0, 0.42 * k), '#ffb45a', { ...SOFT, alpha: 0.16 + 0.2 * on }) }
    // Ip on its drum, behind the row and above it. Its hat goes wherever its hood goes, until it is Pi's.
    const s = 0.64 * k, drum = 0.95 * k, tread = 0.825 * k, stamp = act === 'ok' && !calm ? Math.abs(sin(T * 11)) * 0.05 * k : 0, hoods: Record<string, Mat> = {}
    const lamp = (w: Who): Pen => ({ draw: (q, m, c, f) => { P.draw(q, m, c, { ...f, glow: Math.max(f?.glow ?? 0, this.glow[w] * (1 - clamp(this.house, 0, 1) * 0.6) * (w === 'pi' ? 0.6 : 0.4)) }); if (q === 'hood' || q === 'hood2') hoods[q] = m } })
    P.draw('drum', put(I, 0, 0, -0.95 * k, 0, 0, 0, drum, 1.5 * k, drum), WHITE); this.ip.draw(lamp('ip'), put(I, 0, tread + 1.05 * s + stamp, -0.9 * k, 0, 0, 0, s))
    if (act === 'trick') P.draw('wand', put(I, 0.76 * s + 0.1, tread + 0.86 * s, -0.7 * k, 0.5, 0, -0.75 - sin(Math.min(1, this.ip.since * 3) * Math.PI) * 0.7, s * 1.1), WHITE)
    // The row.
    for (const c of this.cards) {
      const m = put(this.place(c), 0, 0, 0, 0, c.turn * Math.PI), bad = act === 'bad' && c.v !== c.to + 1
      P.draw('cBody', m, bad ? '#ff9a88' : mix(rgb(WHITE), rgb('#ffe7a8'), win)); if (c.turn < 0.98) P.draw(`cNum${c.v}`, m, bad ? '#8a1022' : '#3b1240'); P.draw('cBack', put(m, 0, 0, 0, 0, Math.PI), WHITE)
    }
    // The beam you can see.
    if (act === 'trick' || act === 'roll' || act === 'bad') P.draw('ray', between(I, [this.lx, 0.05, 0.1], [this.lx * 0.6 - 1.7 * k, 3.4 * k, 0.6 * k], this.lw + 0.25), '#ffe6b0', { ...SOFT, alpha: 0.085 })
    // The curtain. It sinks in a little on a wrong row, and its hem trails when it moves.
    const shut = clamp(1 - this.open + this.drop * 0.07, 0, 1.02), wide = outer + 0.04, tie = clamp(1 - shut * 3, 0, 1)
    for (const e of [-1, 1]) {
      P.draw('drape', put(I, e * outer, rail, 0.95 * k, 0, 0, 0, -e * wide, tall, 2.1 * k), '#d0193a', { hang: [lerp(0.36, 1.0, shut), clamp(this.ov * 0.05, -0.16, 0.16) + go * sin(T * 0.9 + e) * 0.004, T * go, clamp(1 - shut * 2.2, 0, 1)], shine: 0.04 })
      if (tie > 0.2) { P.draw('orb', put(I, e * (outer - 0.065 * wide), rail - 0.6 * tall, 1.05 * k, 0, 0, 0, 0.09 * wide, 0.05 * k, 0.12 * k), '#ffc04a', { shine: 0.8 }); P.draw('tassel', put(I, e * (outer - 0.14 * wide), rail - 0.64 * tall, 1.14 * k, 0, 0, go * sin(T * 1.7 + e) * 0.06, k), WHITE) }
    }
    const m = 5, w = (outer * 2) / m; for (let i = 0; i < m; i++) { P.draw('swag', put(I, (i - (m - 1) / 2) * w, rail + 0.02, 1.15 * k, 0, 0, 0, w * 1.02, 1.15 * k, k), '#e8294a', { shine: 0.04 }); if (i) P.draw('tassel', put(I, (i - m / 2) * w, rail - 0.08 * k, 1.35 * k, 0, 0, 0, 0.85 * k), WHITE) }
    P.draw(box(1, 1, 1, 0.3), put(I, 0, rail + 0.12 * k, 1.2 * k, 0, 0, 0, outer * 1.3, 0.1 * k, 0.14 * k), '#ffc04a', { shine: 0.8 })
    // The people in front. They only move once it's over, or they'd be a hint.
    ;(['bunny', null, 'bear', 'cat', 'mouse'] as const).forEach((who, i) => {
      if (this.win > 0.1 && !calm) { const f = (T * 0.75 + i * 0.31) % 1; P.draw('party', put(I, (i - 2) * half * 0.46, (0.3 + sin(f * Math.PI) * 1.9) * k, -1.55 * k, T * 3 + i, 0, T * 2, 0.6 * k * win), ['#ff6f91', '#6fd3ff', '#8fe0a0', '#ffd34d', '#c9a0ff'][i], { shadow: false }) }
      if (!who) return
      const x = (i - 2) * half * 0.46, up = !calm && act === 'ok' ? Math.abs(sin(T * 7 + i * 1.3)) * 0.16 * k : act === 'bad' ? -0.05 * k : 0
      P.draw(who, put(I, x, (-0.3 + [0, 0, 0.02, -0.02, 0.01][i]) * k + up + win * 0.1 * k, 2.35 * k, 0, 0, go * sin(T * 0.8 + i * 2) * 0.03, 0.5 * k), mix(rgb(['#3d2340', '', '#40242c', '#2f2746', '#3a2838'][i] || WHITE), rgb(['#ffc7d8', '', '#c98a5a', '#9aa3e8', '#c9b7c4'][i] || WHITE), win * 0.7), { shine: 0.04 })
    })
    // Pi sits among them, and turns round to talk to you. When you win it flies up on its cape to cheer.
    const fly = ease(clamp(win, 0, 1)), r = ease(clamp(this.round, 0, 1)), p = mix([-half * 0.46, (-0.34 + (0.24 + 0.1 * this.drop) * r) * k, 2.2 * k], [-1.18 * k, 1.78 * k, -0.35 * k], fly)
    this.pi.bare = fly < 0.6
    this.pi.draw(lamp('pi'), put(I, p[0], p[1] + sin(fly * Math.PI) * 0.35 * k + go * sin(T * 2.2) * 0.04 * k * fly, p[2], 0, Math.PI * (1 - Math.max(fly, r)), 0, lerp(0.42, 0.5, fly) * k))
    // One hat, on whoever has it, or in the air between them.
    const on = (q: string) => put(hoods[q], ...HAT), e = ease(this.hat), a = on('hood2'), b = on('hood'), hat = e <= 0 ? a : e >= 1 ? b : a.map((v, i) => lerp(v, b[i], e)) as unknown as Mat
    if (e > 0 && e < 1) hat[13] += sin(e * Math.PI) * 0.3 * k
    P.draw('topHat', hat, WHITE)
  }
}
