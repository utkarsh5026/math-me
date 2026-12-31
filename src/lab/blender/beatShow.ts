import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, mul, Lens, mix, put, rgb, spotOf, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { near, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { castPainter, loadModels, putPicture, trianglesIn } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import beatUrl from './beat.bin?url'
import castUrl from './cast.bin?url'
import doughUrl from './dough.bin?url'
import { after, player } from './beatBand'
import { PLAYERS, type BeatRun, type Heard } from './beatRun'

/**
 * Beat Tables on a pier at sunset. You stand at the near end with a xylophone
 * of sea glass at your feet. The band's stage is at the far end with the sun
 * going down behind it, so the light, the shadows and the answers all come the
 * same way: towards you. It shows one run (beatRun.ts) and decides nothing:
 * where an answer is comes straight from the clock the taps are judged by.
 */
/** Later files win where two have a model of the same name, so they go one after another. */
export const loadBeat = async () => { for (const u of [castUrl, doughUrl, beatUrl]) await loadModels(u) }

export const LANE_X = [-1.33, 0, 1.33] as const
const TINT: readonly V3[] = ['#ff7d68', '#ffc14a', '#3fc9bd'].map(rgb), GREY = rgb('#8d8a93'), WHITE = '#ffffff', CREAM = '#fff4e6', GOLD = rgb('#ffe27a')
/** The sun is low, behind the stage and a little to the right. By night it has just gone, and the strings of lights take over. */
const SUN: V3 = [0.34, 0.44, -1]
const DAY: Mood = { sun: [1.75, 1.2, 0.68], sky: [0.5, 0.45, 0.58], floor: [0.42, 0.34, 0.42], top: rgb('#f0846e'), low: rgb('#ffd9a0'), light: SUN }
const NIGHT: Mood = { sun: [0.34, 0.2, 0.3], sky: [0.4, 0.44, 0.6], floor: [0.28, 0.28, 0.42], top: rgb('#12304f'), low: rgb('#d1707c'), light: SUN }
/** How wide each digit is when it stands 1 high (dough.py). */
const WIDE = [0.743, 0.489, 0.765, 0.744, 0.738, 0.663, 0.692, 0.732, 0.706, 0.692], GAP = 0.09
/** The way an answer rolls, from where it comes into view to the keys. */
export const ROAD = 9.4
const STAGE: V3 = [0, 0.42, -ROAD - 3.5], BIG = 1.15
/** The pier is long: made smaller as a whole, its far end stays clear of the haze and inside the shadows. */
export const SMALL = 0.6
/** The sea lies this far below the boards. */
const SEA = -1.15, POSTS = [-1.6, -4.5, -7.4, -10.3], OUT = 2.34
const SPOT: readonly V3[] = [[0, 0.85, -0.95], [-1.95, 0.85, -0.75], [1.95, 0.85, -0.75], [-0.84, 0, 1.2]], PI_AT: V3 = [0.9, 0, 1.25]
const FALL = 9
interface Bit { at: V3; v: V3; t: number; live: number; c: V3; r: number; m: string; turn: number; /** Flies up to the stage instead of falling. */ to?: V3; /** Part of a firework: stops quickly and sinks slowly. */ slow?: boolean }
/** What the camera must keep in the picture, while you play and at the end. */
const onStage = (p: V3): V3 => [STAGE[0] + p[0] * BIG, STAGE[1] + p[1] * BIG, STAGE[2] + p[2] * BIG]
const CROWD: readonly V3[] = [[-3, 0, 0.6], [3, 0, 0.6], [-2.7, 2.1, 0], [2.7, 2.1, 0], [0, 3.3, -1.2], [0, -0.35, 2.9]]
const PLAY = { pitch: 0.275, must: [[-2.12, -0.3, 0.95], [2.12, -0.3, 0.95], [-2.1, 0.9, 0], [2.1, 0.9, 0], ...CROWD.slice(2, 5).map(onStage)] as V3[] }
/** Weathered wood, drawn once: long grain, a few knots, and salt in the cracks. */
function planks() {
  if (typeof document === 'undefined') return
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); if (!c) return
  c.fillStyle = '#e6cdb0'; c.fillRect(0, 0, 256, 256); let a = 7; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 190; i++) { const y = rnd() * 256, l = 40 + rnd() * 200, x = rnd() * 256, up = rnd(); c.strokeStyle = up > 0.55 ? `rgb(255 240 220 / ${0.1 + rnd() * 0.2})` : `rgb(88 58 48 / ${0.08 + rnd() * 0.24})`; c.lineWidth = 0.6 + rnd() * 2.2; for (const o of [-256, 0]) { c.beginPath(); c.moveTo(x + o, y); c.bezierCurveTo(x + o + l / 3, y + rnd() * 5 - 2.5, x + o + l / 1.5, y + rnd() * 5 - 2.5, x + o + l, y); c.stroke() } }
  for (let i = 0; i < 4; i++) { const x = 30 + rnd() * 196, y = 30 + rnd() * 196; for (const [q, k] of [[7, 0.12], [4.5, 0.2], [2, 0.35]]) { c.fillStyle = `rgb(80 50 42 / ${k})`; c.beginPath(); c.ellipse(x, y, q * 1.7, q, 0, 0, 7); c.fill() } }
  putPicture('pier', cv)
}
const wood = (k: number) => ({ shine: 0.04, pic: { name: 'pier', size: 2.2, at: [(k * 0.37) % 1, (k * 0.61) % 1] as const } })
/** The song's own fireworks, for a full band: when, and where over the stage. */
const ROCKETS = [[0.25, -2.6, 5.2], [0.65, 2.4, 6], [1.05, -0.4, 6.8], [1.6, 2.9, 4.9], [2, -2.2, 6.3]] as const
interface View { at: V3; far: number; pitch: number }

export class BeatShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  private t = 0; private readonly lens = new Lens(); private readonly off: () => void
  private readonly key = [0, 0, 0]; private readonly kv = [0, 0, 0]; private readonly ring = [9, 9, 9]; private readonly swing = [9, 9]; private readonly side = [0, 2]
  private readonly here: number[]; private readonly lost = [0, 0, 0, 0]; private lit: number; private yay = 0; private fin = 0; private since = 0; private rockets = 0; private shake = 0
  private bits: Bit[] = []; private mood = 0; private gull = 9; private views = new Map<string, View>()
  constructor(readonly run: BeatRun) {
    planks()
    this.here = Array.from({ length: PLAYERS }, (_, i) => (i < run.band.here ? 2 : 0)); this.lit = run.band.here / PLAYERS
    this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.set('hello'); this.off = run.on(e => { this.hear(e) })
  }
  close() { this.off() }
  get resting() { return false }

  private feel(f: Feel, long = 0.7) { this.pi.set(f); this.mood = long }
  private strike(lane: number) { this.kv[lane] = this.pi.calm ? 0 : -3.4; const m = lane === 1 ? (this.swing[0] > this.swing[1] ? 0 : 1) : lane / 2; this.swing[m] = 0; this.side[m] = lane }
  /** Where a key is struck. */
  private keyAt(lane: number): V3 { return [LANE_X[lane], 0, 0] }
  private burst(at: V3, n: number, speed: number, cs: readonly V3[], m = 'spark', r = 0.11, live = 0.7) {
    if (this.pi.calm) return
    for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.6 + ((i * 37) % 10) / 16; this.bits.push({ at, v: [Math.cos(a) * speed * k, speed * (0.9 + k * 0.7), Math.sin(a) * speed * k * 0.7], t: 0, live, c: cs[i % cs.length], r: r * (0.7 + k * 0.5), m, turn: i * 1.7 }) }
  }
  private hear(e: Heard) {
    const calm = this.pi.calm
    if (e.k === 'tap') this.strike(e.lane)
    else if (e.k === 'hit') {
      this.strike(e.lane); this.ring[e.lane] = 0; const p = this.keyAt(e.lane), fine = e.grade === 'perfect'
      { // Low and towards the player, like a splash: the next answers are right behind and must stay clear.
        const n = fine ? 9 : 4; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI; this.bits.push({ at: [p[0], p[1] + 0.2, p[2] + 0.35], v: [Math.cos(a) * (fine ? 2.4 : 1.7), 1.5 + (i % 3) * 0.4, 0.7 + Math.sin(a) * 1.5], t: 0, live: 0.6, c: i % 2 ? GOLD : mix(TINT[e.lane], [1, 1, 1], 0.4), r: 0.13, m: 'spark', turn: i * 1.7 }) }
      }
      // On the beat, the note itself goes up to the band.
      if (fine && !calm) { const s = onStage([LANE_X[e.lane] * 0.8, 1.6, 0.6]); this.bits.push({ at: [p[0] < 0 ? -2.6 : 2.6, 0.7, -0.6], v: [0, 0, 0], t: 0, live: 0.75, c: TINT[e.lane], r: 0.62, m: 'quaver', turn: 0, to: s }) }
      if (e.run % 5 === 0) this.feel('happy', 1); else if (fine && this.mood <= 0) this.feel('giggle', 0.45)
    } else if (e.k === 'miss') { if (e.lane !== null) this.strike(e.lane); this.feel('oops', 0.9); this.shake = calm ? 0 : 0.5 }
    else if (e.k === 'join') { this.gull = 0; this.feel('party', 1.6); const p = onStage(SPOT[e.who]); this.burst([p[0], p[1] + 1.2, p[2] + 0.5], 14, 2.8, [GOLD, ...TINT], 'spark', 0.15, 0.9) }
    else if (e.k === 'back') this.feel('proud', 0.9)
    else if (e.k === 'end') {
      const full = this.run.band.here; this.feel(this.run.right >= 23 ? 'star' : this.run.right > 14 ? 'party' : 'happy', 99)
      for (const x of [-2.6, 2.6]) for (const y of [0.5, 1.6]) { const p = onStage([x, y, 0.4]); this.burst(p, 6 + full * 5, 3.6 + y, [GOLD, ...TINT, rgb('#fff4e6')], 'chip', 0.13, 2.6) }
    }
  }
  update(dt: number) {
    const { run, pi } = this, calm = pi.calm; this.t += dt
    const h = Math.min(dt, 1 / 30)
    for (let i = 0; i < 3; i++) { this.kv[i] += (-this.key[i] * 420 - this.kv[i] * 22) * h; this.key[i] += this.kv[i] * h; this.ring[i] += dt }
    this.gull += dt; for (const i of [0, 1]) this.swing[i] += dt
    for (let i = 0; i < PLAYERS; i++) { if (i < run.band.here) this.here[i] = calm ? 2 : Math.min(2, this.here[i] + dt / 0.55); this.lost[i] = calm ? +(run.band.lost === i) : near(this.lost[i], +(run.band.lost === i && !run.over), 12, dt) }
    this.lit = near(this.lit, run.band.here / PLAYERS, 4, dt); this.yay = calm ? +run.over : near(this.yay, +run.over, 9, dt); this.fin = calm ? 0 : clamp(this.fin + (run.over ? dt / 1.1 : 0), 0, 1); this.shake = near(this.shake, 0, 9, dt)
    if (run.over) this.since += dt
    while (!calm && run.band.here === PLAYERS && this.rockets < ROCKETS.length && this.since > ROCKETS[this.rockets][0]) {
      const [, x, y] = ROCKETS[this.rockets++], at: V3 = [x, y, STAGE[2] - 2.5], c = TINT[this.rockets % 3]
      for (let i = 0; i < 26; i++) { const a = i * 2.4, u = 1 - (2 * (i + 0.5)) / 26, q = Math.sqrt(1 - u * u); this.bits.push({ at, v: [Math.cos(a) * q * 4.4, u * 4.4, Math.sin(a) * q * 2], t: 0, live: 1.15, c: i % 3 ? c : GOLD, r: 0.16, m: 'spark', turn: i, slow: true }) }
    }
    for (const b of this.bits) {
      b.t += dt
      if (b.to) continue
      const drag = 1 - dt * (b.slow ? 2.6 : 1.4); b.v = [b.v[0] * drag, b.slow ? b.v[1] * drag - 1.4 * dt : b.v[1] - (b.live > 2 ? 4.2 : FALL) * dt, b.v[2] * drag]; b.at = [b.at[0] + b.v[0] * dt, b.at[1] + b.v[1] * dt, b.at[2] + b.v[2] * dt]
    }
    this.bits = this.bits.filter(b => b.t < b.live)
    if (this.mood > 0 && (this.mood -= dt) <= 0) pi.set('wait')
    // Pi leads the band: a little hop on every beat, higher with more of them.
    const p = PI_AT, hop = calm || run.over ? 0 : Math.abs(Math.sin(run.beat() * Math.PI)) * (0.05 + 0.16 * this.lit), s = 1 / 0.92
    pi.home = [p[0] * s, (p[1] + 1.02 + hop) * s, p[2] * s]; pi.look = [this.fin ? 0 : -0.2, -0.3]; pi.update(dt)
  }

  // ---------- the picture ----------
  private view(aspect: number, end: boolean): View {
    const k = `${end}${aspect.toFixed(2)}`, had = this.views.get(k); if (had) return had
    const pitch = end ? 0.1 : PLAY.pitch, must = end ? CROWD.map(p => onStage(p)) : PLAY.must, l = new Lens(), at: [number, number, number] = [0, 1, must.reduce((n, p) => n + p[2], 0) / must.length]
    let far = 14
    // Stand as close as shows everything, and look at the middle of it.
    for (let i = 0; i < 40; i++) {
      l.look(at, 0, pitch, far, 0.72, aspect); const q = must.map(p => l.see(p)), xs = q.map(p => Math.abs(p.x - 0.5) * 2), ys = q.map(p => p.y), top = Math.min(...ys), low = Math.max(...ys), mid = l.see(at).s
      at[1] -= ((top + low) / 2 - 0.5) / mid * 0.8; far *= lerp(1, Math.max(Math.max(...xs) / 0.97, (low - top) / 0.95), 0.6)
    }
    const m = SMALL, v = { at: [at[0] * m, at[1] * m, at[2] * m] as V3, far: far * m, pitch }; this.views.set(k, v); return v
  }
  aim(w: number, h: number) {
    const a = this.view(w / h, false), T = this.t, b = this.fin ? this.view(w / h, true) : a, k = ease(this.fin), sway = this.pi.calm ? 0 : Math.sin(T * 0.4) * 0.012
    this.lens.look([Math.sin(T * 50) * 0.04 * this.shake, lerp(a.at[1], b.at[1], k), lerp(a.at[2], b.at[2], k)], sway, lerp(a.pitch, b.pitch, k), lerp(a.far, b.far, k), 0.72, w / h)
    return this.lens
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height, tiny = put(I, 0, 0, 0, 0, 0, 0, SMALL); this.aim(w, h); this.solids({ draw: (s, at, col, f) => { P.draw(s, mul(tiny, at), col, f) } })
    P.flush(this.lens, W, H, this.mood3()); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
  /** The sky and the sun, and the lamps that keep faces and numbers bright with the sun behind them. */
  private mood3(): Mood {
    const base = this.dark ? NIGHT : DAY, k = SMALL, at = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k], glow = (this.dark ? 0.95 : 0.78) * (0.7 + 0.3 * this.lit), warm: V3 = [1 * glow, 0.78 * glow, 0.58 * glow], fill = this.dark ? 0.75 : 0.3
    return { ...base, lamps: [
      ...[-1.9, 1.9].map(x => ({ at: at(onStage([x, 1.7, 4])), colour: warm, reach: 7.5 * k })), { at: at(onStage([0, 3.2, 3])), colour: warm, reach: 8 * k },
      { at: at([0, 2.6, 3.4]), colour: [fill, fill * 0.9, fill * 0.82] as V3, reach: 9 * k },
    ] }
  }
  /** The triangles in one picture, and in how many goes. */
  weigh() { let tris = 0, goes = 0; this.solids({ draw: s => { tris += trianglesIn(s); goes++ } }); return { tris, goes } }
  solids(P: Pen) {
    this.sea(P); this.pier(P); this.stage(P); this.mallets(P)
    for (const b of this.bits) {
      const k = b.t / b.live
      if (b.to) { const e = ease(k); P.draw(b.m, put(I, lerp(b.at[0], b.to[0], e) + Math.sin(k * Math.PI) * (b.at[0] < 0 ? -1.1 : 1.1), lerp(b.at[1], b.to[1], e) + Math.sin(k * Math.PI) * 2.2, lerp(b.at[2], b.to[2], e), 0, Math.sin(b.t * 9) * 0.4, Math.sin(b.t * 7) * 0.25, b.r * 1.7 * Math.min(1, k * 8) * (k > 0.85 ? (1 - k) / 0.15 : 1)), b.c, { shadow: false, glow: 0.25 }) }
      else P.draw(b.m, put(I, ...b.at, b.turn + b.t * 5, b.turn, b.t * 4, b.r * Math.min(1, (1 - k) * 4)), b.c, { shadow: false, glow: 0.35 })
    }
  }
  /** A number, standing on a flat face. */
  private number(P: Pen, M: Mat, n: number, tint: V3) {
    const ds = [...String(n)].map(Number), wide = ds.reduce((s, d) => s + WIDE[d], 0) + GAP * (ds.length - 1), h = Math.min(0.6, 0.94 / wide); let x = (-wide * h) / 2
    for (const d of ds) { P.draw(`n${d}`, put(M, x + (WIDE[d] * h) / 2, 0, 0, 0, 0, 0, h), tint, { shadow: false, glow: 0.3 }); x += (WIDE[d] + GAP) * h }
  }
  /**
   * One answer, from its place on the road or the drum (`M`, its feet at 0).
   * Decided ones do what was decided: a right one hops onto its key and is
   * gone in a burst, a wrong one goes grey and bounces away over your
   * shoulder, and the one you wanted stays lit.
   */
  private answer(i: number, lane: number, base: Mat, how: (M: Mat, tint: V3, glow: number) => void) {
    const { run, pi: { calm } } = this, row = run.rows[i], m = run.marks[i], since = (run.now - run.when[i]) / 1000, late = clamp((run.along(i) - 1.06) / 0.16, 0, 1)
    if (m === 'open') { how(base, TINT[lane], 0); return }
    const mine = run.lanes[i] === lane, p = spotOf(base), key = this.keyAt(lane)
    if (m !== 'miss' && mine) {
      if (calm || since > 0.26) return
      const k = since / 0.26, s = k < 0.4 ? 1 + k * 0.2 : 1.08 * (1 - (k - 0.4) / 0.6); how(put(I, lerp(p[0], key[0], k), key[1] + Math.sin(k * Math.PI) * 0.12, lerp(p[2], key[2], k), 0, 0, 0, s), mix(TINT[lane], [1, 1, 1], k * 0.6), k)
    } else if (m === 'miss' && mine) {
      if (calm) { if (late < 1) how(put(base, 0, 0, 0, 0, 0, 0, 1 - late), GREY, 0); return }
      if (since > 0.75) return
      const k = since / 0.75, out = lane === 0 ? -1 : 1; how(put(I, key[0] + out * k * 2.2, key[1] + 0.2 + Math.abs(Math.sin(k * Math.PI * 1.15)) * 2.1, key[2] + k * 3.4, k * 5, 0, -out * k * 3), GREY, 0)
    } else if (m === 'miss' && lane === row.lane) { if (late < 1) { const b = calm ? 1 : 1 + Math.sin(clamp(since * 5, 0, 1) * Math.PI) * 0.14; how(put(base, 0, 0, 0, 0, 0, 0, b * (1 - late)), TINT[lane], 0.45) } }
    else { const k = calm ? late : clamp(since / 0.16, 0, 1); if (k < 1) how(put(base, 0, -k * 0.3, 0, 0, 0, 0, 1 - k), mix(TINT[lane], GREY, 0.6), 0) }
  }
  private keys(P: Pen, base: Mat, long: number) {
    P.draw('frame', put(base, 0, 0, 0, 0, 0, 0, 1, 1, long))
    for (let l = 0; l < 3; l++) {
      const g = this.pi.calm ? 0 : Math.exp(-this.ring[l] * 5), hum = g * Math.sin(this.ring[l] * 60) * 0.012
      P.draw('key', put(base, LANE_X[l], this.key[l] + hum, 0, 0, 0, 0, 1, 1, long * (1.08 - l * 0.08)), mix(TINT[l], [1, 1, 1], g * 0.4), { glow: g * 0.5, glass: true, shine: 1 })
    }
  }
  private mallets(P: Pen) {
    for (const i of [0, 1]) {
      const k = this.pi.calm ? 1 : clamp(this.swing[i] / 0.3, 0, 1), hit = this.keyAt(this.side[i]), o = i ? 1 : -1, z = hit[2]
      // Down in no time, for the key answers at once; back up slowly.
      const rest: V3 = [o * 0.68, hit[1] + 0.62, z + 0.95], e = ease(k), at: V3 = [lerp(hit[0], rest[0], e), lerp(hit[1] + 0.2, rest[1], ease(Math.min(1, k * 1.6))), lerp(z + 0.12, rest[2], e)]
      P.draw('mallet', put(I, ...at, 0.3 + (1 - e) * 0.15, o * 0.3, 0, 0.85), i ? '#ffe9c4' : '#fff4e6')
    }
  }
  private sea(P: Pen) {
    const T = this.pi.calm ? 0 : this.t, { dark } = this
    P.draw('water', put(I, 0, SEA, -6), dark ? '#1d5566' : '#2a8f93', { sea: T, shadow: false })
    // The sun, wide and low, or what is left of it, with a haze round it that fades out.
    const at: V3 = [9.5, dark ? -3.1 : 3.1, -62]
    if (!dark) { P.draw('disc', put(I, ...at, 0, 0, 0, 5.4, 5.4, 0.1), '#fff3cf', { glow: 1, shadow: false }); P.draw('halo', put(I, at[0], at[1], at[2] + 1, 0, 0, 0, 30), '#ffe9b8', { glow: 1, shadow: false, alpha: 0.9, shine: -1 }) }
    else for (let i = 0; i < 34; i++) { const x = ((i * 37) % 68) - 34, y = 5 + ((i * 53) % 29), tw = 0.65 + 0.35 * Math.sin(T * 1.6 + i * 2.1); P.draw('spark', put(I, x * 0.7, y * 0.75, -60, 0, 0, i, (0.1 + (i % 4) * 0.035) * tw), '#fff2cf', { glow: 1, shadow: false }) }
    for (const [x, z, s, w] of [[-9.5, -26, 1.5, 0], [-15, -40, 1.4, 2]] as const) P.draw('boat', put(I, x + Math.sin(T * 0.12 + w) * 0.8, SEA + 0.1 + Math.sin(T * 0.9 + w) * 0.06, z, 0, 0.35, Math.sin(T * 0.8 + w) * 0.05, s), WHITE, { shadow: false })
  }
  private pier(P: Pen) {
    const { run, pi: { calm }, lit } = this, now = run.now, beat = run.beat(now), T = calm ? 0 : this.t
    // Two boards to a beat, always coming: a pale one wherever a row stands, so the beat can be seen before it arrives.
    const step = ROAD / 16, move = calm ? 0 : beat * 4, first = Math.ceil(move + 1.7)
    for (let i = 0; i < 18; i++) { const n = first + i, z = -(n - move) * step; P.draw('slat', put(I, 0, -0.05, z, 0, ((n * 7) % 5 - 2) * 0.004, 0), n % 8 === 0 ? '#ffffff' : ['#f3e3d2', '#e6d3c0', '#eddbc8'][((n % 3) + 3) % 3], wood(((n % 8) + 8) % 8)) }
    for (const x of [-2.08, 2.08]) P.draw('beam', put(I, x, -0.02, 0.2), '#d8b79c')
    // Posts, and strings of lights between them: more of them light with every player.
    for (const o of [-1, 1]) POSTS.forEach((z, i) => {
      P.draw('pile', put(I, o * OUT, 0, z, 0, i, 0, 1, 1.15, 1)); if (i === POSTS.length - 1) return
      const long = z - POSTS[i + 1]; P.draw('string', put(I, o * OUT, 1.3, z, 0, 0, 0, 1, 1, long), WHITE, { shadow: false })
      for (let b = 0; b < 5; b++) {
        const t = (b + 0.5) / 5, n = (2 - i) * 5 + (4 - b), on = clamp((this.dark ? 0.35 : 0.1) + lit * 1.4 * 15 / 15 - n / 22, 0, 1), pulse = calm ? 0.7 : 0.55 + 0.45 * after(beat + (b % 2) * 0.5, 4)
        P.draw('bulb', put(I, o * OUT, 1.24 - 0.34 * (1 - (2 * t - 1) ** 2), z - t * long, 0, 0, 0, 1.05, 1.2, 1.05), mix(rgb('#f0d9bd'), rgb('#ffe08a'), on), { glow: on * pulse, shadow: false })
      }
    })
    // A gull on a post nods along, and hops when somebody new comes on.
    const nod = calm ? 0 : after(beat, 5), hop = calm ? 0 : Math.max(0, Math.sin(clamp(this.gull / 0.5, 0, 1) * Math.PI)) * 0.5
    P.draw('gull', put(I, -OUT, 1.32 + hop, POSTS[1], nod * 0.14, 1.0 + Math.sin(T * 0.5) * 0.35, 0, 1.15, 1.15 - nod * 0.06, 1.15)); P.draw('gull', put(I, OUT, 1.32, POSTS[2], 0, -0.7 + Math.sin(T * 0.37 + 2) * 0.4, 0, 1.1))
    this.keys(P, I, 1)
    for (let i = 0; i < run.rows.length; i++) {
      const y = run.along(i, now); if (y < -0.12 || y > 1.35) continue
      const z = -(1 - y) * ROAD, grow = clamp((y + 0.12) / 0.1, 0, 1)
      for (let l = 0; l < 3; l++) this.answer(i, l, put(I, LANE_X[l], 0, z, 0, 0, 0, grow), (M, tint, glow) => {
        const roll = calm ? 0 : z / 0.17, B = put(M, 0, calm ? 0 : Math.abs(Math.sin(z * 2.6 + l)) * 0.025, 0)
        P.draw('slab', B, tint, { glow: Math.max(glow, this.dark ? 0.22 : 0.08), glass: true, shine: 0.9 }); P.draw('trolley', B, '#e9c3a0', { shine: 0.8 }); for (const [x, q] of [[-0.46, 0.24], [0.46, 0.24], [-0.46, -0.24], [0.46, -0.24]]) P.draw('wheel', put(M, x, 0.17, q, roll, 0, 0, Math.sign(x), 1, 1))
        this.number(P, put(put(B, 0, 0.62, 0, -0.3), 0, 0, 0.155), run.rows[i].opts[l], rgb(CREAM))
      })
    }
  }
  private stage(P: Pen) {
    const { run, pi } = this, { calm } = pi, S = put(I, ...STAGE, 0, 0, 0, BIG), beat = run.beat(), T = this.t, lit = this.lit
    P.draw('deck', S); P.draw('shell', S, mix(rgb('#b98f96'), [1, 1, 1], 0.35 + lit * 0.65), { glow: 0.12 + 0.2 * lit, shadow: false })
    // It stands in the sea on legs of its own.
    for (const x of [-2.4, 0, 2.4]) P.draw('pile', put(S, x, -1.6, x ? 0.8 : 2.4))
    // The lights of the shell: a quarter of them for every player, blinking on the beat.
    for (let i = 0; i < 19; i++) {
      const a = (Math.PI * (i + 0.5)) / 19, on = clamp(lit * 19 - (i % 2 ? i : 18 - i) * 0.98, 0, 1), now = calm ? 0.6 : i % 2 === Math.floor(beat) % 2 || this.yay > 0.5 ? 1 : 0.35
      P.draw('bulb', put(S, -Math.cos(a) * 3.12 * 1.04, Math.sin(a) * 3.1, -0.92, 0, 0, 0, 1.25), mix(rgb('#b9a0a0'), rgb('#ffe08a'), on), { glow: on * now, shadow: false })
    }
    P.draw('deck', put(S, 0, 0.83, -0.85, 0, 0, 0, 0.94, 1.18, 0.36))
    for (let i = 0; i < PLAYERS; i++) player(P, i, put(S, ...SPOT[i], 0, -SPOT[i][0] * 0.1, 0, 0.98), { beat, t: T, here: this.here[i], lost: this.lost[i], yay: this.yay, calm, look: this.fin ? 0 : -SPOT[i][0] * 0.3 })
    pi.draw(P, put(S, 0, 0, 0, 0, 0, 0, 0.92))
  }
}
