import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, mul, Lens, mix, put, rgb, spotOf, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, near, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { castPainter, loadModels, trianglesIn } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { PALETTE } from '../../components/ui'
import { LANE_TONES } from '../../components/BeatPieces'
import beatUrl from './beat.bin?url'
import castUrl from './cast.bin?url'
import doughUrl from './dough.bin?url'
import { after, player } from './beatBand'
import { PLAYERS, type BeatRun, type Heard } from './beatRun'

/**
 * Beat Tables in 3D, three ways: answers on wheels that roll down a road to a
 * xylophone at your feet; answers on a big music-box drum that turns towards
 * you; and only the band on its stage, for over the flat lanes. It shows one
 * run (beatRun.ts) and decides nothing: where an answer is comes straight from
 * the clock the taps are judged by.
 */
export type Look = 'road' | 'box' | 'stand'
/** Later files win where two have a model of the same name, so they go one after another. */
export const loadBeat = async () => { for (const u of [castUrl, doughUrl, beatUrl]) await loadModels(u) }

export const LANE_X = [-1.33, 0, 1.33] as const
const TINT = LANE_TONES.map(t => rgb(PALETTE[t][0])) as V3[], GREY = rgb('#b9b3c4'), WHITE = '#ffffff', CREAM = '#fff4e6'
const NIGHT: Mood = { ...DARK, top: rgb('#3b2f63'), low: rgb('#a37196') }, DAY: Mood = { ...LIGHT, top: rgb('#bfe6ff'), low: rgb('#fff0e2') }
/** How wide each digit is when it stands 1 high (dough.py). */
const WIDE = [0.743, 0.489, 0.765, 0.744, 0.738, 0.663, 0.692, 0.732, 0.706, 0.692], GAP = 0.09
/** The road, from where an answer comes into view to the keys. */
export const ROAD = 9.4
const STAGE: Record<Look, { at: V3; s: number }> = { road: { at: [0, 1, -ROAD - 3.6], s: 1.15 }, box: { at: [0, 3.35, -4.75], s: 0.84 }, stand: { at: [0, 0, 0], s: 1 } }
/** The music box: its drum's middle, and how far round an answer goes, from the top (radians above level) to the keys. */
const DRUM: V3 = [0, 1.3, -2.6], RAD = 2, TOP = 1.2, LOW = -0.2
const SPOT: readonly V3[] = [[0, 0.85, -0.95], [-1.95, 0.85, -0.75], [1.95, 0.85, -0.75], [-0.84, 0, 1.2]], PI_AT: V3 = [0.9, 0, 1.25]
/** The road is long: made smaller as a whole, its far end stays clear of the haze and inside the shadows. */
const SMALL: Record<Look, number> = { road: 0.6, box: 0.8, stand: 1 }
const FALL = 9
interface Bit { at: V3; v: V3; t: number; live: number; c: V3; r: number; m: string; turn: number; /** Flies up to the stage instead of falling. */ to?: V3 }
/** What the camera must keep in the picture, while you play and at the end. */
const onStage = (l: Look, p: V3): V3 => { const { at, s } = STAGE[l]; return [at[0] + p[0] * s, at[1] + p[1] * s, at[2] + p[2] * s] }
const CROWD: readonly V3[] = [[-3, 0, 0.6], [3, 0, 0.6], [-2.7, 2.1, 0], [2.7, 2.1, 0], [0, 3.3, -1.2], [0, -0.35, 2.9]]
const PLAY: Record<Look, { pitch: number; must: V3[] }> = {
  road: { pitch: 0.4, must: [[-2.12, -0.3, 0.95], [2.12, -0.3, 0.95], [-2.1, 0.9, 0], [2.1, 0.9, 0], ...CROWD.slice(2, 5).map(p => onStage('road', p))] },
  box: { pitch: 0.33, must: [[-2.6, -0.6, 1.1], [2.6, -0.6, 1.1], [-2.55, 2, -1.5], [2.55, 2, -1.5], onStage('box', [0, 3.35, -1.2]), onStage('box', [-2.7, 2.2, 0]), onStage('box', [2.7, 2.2, 0])] },
  stand: { pitch: 0.16, must: CROWD.map(p => onStage('stand', p)) },
}
interface View { at: V3; far: number; pitch: number }

export class BeatShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  private t = 0; private readonly lens = new Lens(); private readonly off: () => void
  private readonly key = [0, 0, 0]; private readonly kv = [0, 0, 0]; private readonly ring = [9, 9, 9]; private readonly swing = [9, 9]; private readonly side = [0, 2]
  private readonly here: number[]; private readonly lost = [0, 0, 0, 0]; private lit: number; private yay = 0; private fin = 0; private shake = 0
  private bits: Bit[] = []; private mood = 0; private views = new Map<string, View>()
  constructor(readonly run: BeatRun, readonly look: Look) {
    this.here = Array.from({ length: PLAYERS }, (_, i) => (i < run.band.here ? 2 : 0)); this.lit = run.band.here / PLAYERS
    this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.set('hello'); this.off = run.on(e => { this.hear(e) })
  }
  close() { this.off() }
  get resting() { return false }

  private feel(f: Feel, long = 0.7) { this.pi.set(f); this.mood = long }
  private strike(lane: number) { this.kv[lane] = this.pi.calm ? 0 : -3.4; const m = lane === 1 ? (this.swing[0] > this.swing[1] ? 0 : 1) : lane / 2; this.swing[m] = 0; this.side[m] = lane }
  /** Where a key is struck. */
  private keyAt(lane: number): V3 { return this.look === 'box' ? [LANE_X[lane], 0.15, 0.35] : [LANE_X[lane], 0, 0] }
  private burst(at: V3, n: number, speed: number, cs: readonly V3[], m = 'spark', r = 0.11, live = 0.7) {
    if (this.pi.calm) return
    for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.6 + ((i * 37) % 10) / 16; this.bits.push({ at, v: [Math.cos(a) * speed * k, speed * (0.9 + k * 0.7), Math.sin(a) * speed * k * 0.7], t: 0, live, c: cs[i % cs.length], r: r * (0.7 + k * 0.5), m, turn: i * 1.7 }) }
  }
  private hear(e: Heard) {
    const calm = this.pi.calm
    if (e.k === 'tap') this.strike(e.lane)
    else if (e.k === 'hit') {
      this.strike(e.lane); this.ring[e.lane] = 0; const p = this.keyAt(e.lane), fine = e.grade === 'perfect'
      this.burst([p[0], p[1] + 0.3, p[2]], fine ? 9 : 4, fine ? 2.6 : 1.8, [rgb('#ffe27a'), mix(TINT[e.lane], [1, 1, 1], 0.4)])
      // On the beat, the note itself goes up to the band.
      if (fine && !calm) { const s = onStage(this.look, [LANE_X[e.lane] * 0.8, 1.6, 0.6]); this.bits.push({ at: [p[0], p[1] + 0.5, p[2]], v: [0, 0, 0], t: 0, live: 0.75, c: TINT[e.lane], r: 0.62, m: 'quaver', turn: 0, to: s }) }
      if (e.run % 5 === 0) this.feel('happy', 1); else if (fine && this.mood <= 0) this.feel('giggle', 0.45)
    } else if (e.k === 'miss') { if (e.lane !== null) this.strike(e.lane); this.feel('oops', 0.9); this.shake = calm ? 0 : 0.5 }
    else if (e.k === 'join') { this.feel('party', 1.6); const p = onStage(this.look, SPOT[e.who]); this.burst([p[0], p[1] + 1.2, p[2] + 0.5], 14, 2.8, [rgb('#ffe27a'), ...TINT], 'spark', 0.15, 0.9) }
    else if (e.k === 'back') this.feel('proud', 0.9)
    else if (e.k === 'end') {
      const full = this.run.band.here; this.feel(this.run.right >= 23 ? 'star' : this.run.right > 14 ? 'party' : 'happy', 99)
      for (const x of [-2.6, 2.6]) for (const y of [0.5, 1.6]) { const p = onStage(this.look, [x, y, 0.4]); this.burst(p, 6 + full * 5, 3.6 + y, [rgb('#ffe27a'), ...TINT, rgb('#cdb8ff')], 'chip', 0.13, 2.6) }
    }
  }
  update(dt: number) {
    const { run, pi } = this, calm = pi.calm; this.t += dt
    const h = Math.min(dt, 1 / 30)
    for (let i = 0; i < 3; i++) { this.kv[i] += (-this.key[i] * 420 - this.kv[i] * 22) * h; this.key[i] += this.kv[i] * h; this.ring[i] += dt }
    for (const i of [0, 1]) this.swing[i] += dt
    for (let i = 0; i < PLAYERS; i++) { if (i < run.band.here) this.here[i] = calm ? 2 : Math.min(2, this.here[i] + dt / 0.55); this.lost[i] = calm ? +(run.band.lost === i) : near(this.lost[i], +(run.band.lost === i && !run.over), 12, dt) }
    this.lit = near(this.lit, run.band.here / PLAYERS, 4, dt); this.yay = calm ? +run.over : near(this.yay, +run.over, 9, dt); this.fin = calm ? 0 : clamp(this.fin + (run.over ? dt / 1.1 : 0), 0, 1); this.shake = near(this.shake, 0, 9, dt)
    for (const b of this.bits) {
      b.t += dt
      if (b.to) continue
      b.v = [b.v[0] * (1 - dt * 1.4), b.v[1] - (b.live > 2 ? 4.2 : FALL) * dt, b.v[2] * (1 - dt * 1.4)]; b.at = [b.at[0] + b.v[0] * dt, b.at[1] + b.v[1] * dt, b.at[2] + b.v[2] * dt]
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
    const pitch = end ? 0.13 : PLAY[this.look].pitch, must = end ? CROWD.map(p => onStage(this.look, p)) : PLAY[this.look].must, l = new Lens(), at: [number, number, number] = [0, 1, must.reduce((n, p) => n + p[2], 0) / must.length]
    let far = 14
    // Stand as close as shows everything, and look at the middle of it.
    for (let i = 0; i < 40; i++) {
      l.look(at, 0, pitch, far, 0.72, aspect); const q = must.map(p => l.see(p)), xs = q.map(p => Math.abs(p.x - 0.5) * 2), ys = q.map(p => p.y), top = Math.min(...ys), low = Math.max(...ys), mid = l.see(at).s
      at[1] -= ((top + low) / 2 - 0.5) / mid * 0.8; far *= lerp(1, Math.max(Math.max(...xs) / 0.97, (low - top) / 0.95), 0.6)
    }
    const m = SMALL[this.look], v = { at: [at[0] * m, at[1] * m, at[2] * m] as V3, far: far * m, pitch }; this.views.set(k, v); return v
  }
  aim(w: number, h: number) {
    const a = this.view(w / h, false), T = this.t, b = this.fin && this.look !== 'stand' ? this.view(w / h, true) : a, k = ease(this.fin), sway = this.pi.calm ? 0 : Math.sin(T * 0.4) * 0.012
    this.lens.look([Math.sin(T * 50) * 0.04 * this.shake, lerp(a.at[1], b.at[1], k), lerp(a.at[2], b.at[2], k)], sway, lerp(a.pitch, b.pitch, k), lerp(a.far, b.far, k), 0.72, w / h)
    return this.lens
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height; this.aim(w, h); const m = SMALL[this.look], tiny = put(I, 0, 0, 0, 0, 0, 0, m); this.solids({ draw: (s, at, col, f) => { P.draw(s, mul(tiny, at), col, f) } })
    P.flush(this.lens, W, H, this.dark ? NIGHT : DAY); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
  /** The triangles in one picture, and in how many goes. */
  weigh() { let tris = 0, goes = 0; this.solids({ draw: s => { tris += trianglesIn(s); goes++ } }); return { tris, goes } }
  solids(P: Pen) {
    if (this.look === 'road') this.road(P); else if (this.look === 'box') this.box(P)
    this.stage(P)
    if (this.look !== 'stand') this.mallets(P)
    for (const b of this.bits) {
      const k = b.t / b.live
      if (b.to) { const e = ease(k); P.draw(b.m, put(I, lerp(b.at[0], b.to[0], e), lerp(b.at[1], b.to[1], e) + Math.sin(k * Math.PI) * 1.5, lerp(b.at[2], b.to[2], e), 0, Math.sin(b.t * 9) * 0.4, Math.sin(b.t * 7) * 0.25, b.r * 1.7 * Math.min(1, k * 8) * (k > 0.85 ? (1 - k) / 0.15 : 1)), b.c, { shadow: false, glow: 0.25 }) }
      else P.draw(b.m, put(I, ...b.at, b.turn + b.t * 5, b.turn, b.t * 4, b.r * Math.min(1, (1 - k) * 4)), b.c, { shadow: false, glow: 0.35 })
    }
  }
  /** A number, standing on a flat face. */
  private number(P: Pen, M: Mat, n: number, tint: V3) {
    const ds = [...String(n)].map(Number), wide = ds.reduce((s, d) => s + WIDE[d], 0) + GAP * (ds.length - 1), h = Math.min(0.6, 0.94 / wide); let x = (-wide * h) / 2
    for (const d of ds) { P.draw(`n${d}`, put(M, x + (WIDE[d] * h) / 2, 0, 0, 0, 0, 0, h), tint, { shadow: false }); x += (WIDE[d] + GAP) * h }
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
      const k = since / 0.26, s = k < 0.5 ? 1 + k * 0.5 : 1.25 * (1 - (k - 0.5) * 2); how(put(I, lerp(p[0], key[0], k), key[1] + Math.sin(k * Math.PI) * 0.45, lerp(p[2], key[2], k), 0, 0, 0, s), mix(TINT[lane], [1, 1, 1], k * 0.6), k)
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
      P.draw('key', put(base, LANE_X[l], this.key[l] + hum, 0, 0, 0, 0, 1, 1, long * (1.08 - l * 0.08)), mix(TINT[l], [1, 1, 1], g * 0.4), { glow: g * 0.5 })
    }
  }
  private mallets(P: Pen) {
    for (const i of [0, 1]) {
      const k = this.pi.calm ? 1 : clamp(this.swing[i] / 0.3, 0, 1), hit = this.keyAt(this.side[i]), o = i ? 1 : -1, z = hit[2]
      // Down in no time, for the key answers at once; back up slowly.
      const rest: V3 = [o * 0.68, hit[1] + 0.62, z + 0.95], e = ease(k), at: V3 = [lerp(hit[0], rest[0], e), lerp(hit[1] + 0.2, rest[1], ease(Math.min(1, k * 1.6))), lerp(z + 0.12, rest[2], e)]
      P.draw('mallet', put(I, ...at, 0.3 + (1 - e) * 0.15, o * 0.3, 0, 0.85), i ? '#cfe6ff' : '#ffd0de')
    }
  }
  private road(P: Pen) {
    const { run, pi: { calm } } = this, now = run.now, beat = run.beat(now), T = calm ? 0 : this.t
    P.draw('lawn', put(I, 0, -0.62, -6), this.dark ? '#a79fd0' : WHITE)
    for (const [x, z, s] of [[-9, -17, 5], [8.5, -18, 5.5], [-4, -22, 5], [4.5, -23, 6]] as const) P.draw('hill', put(I, x, -0.9, z, 0, 0, 0, s), this.dark ? '#a79fd0' : WHITE, { shadow: false })
    for (const [x, z, s] of [[-3.5, -3.4, 0.9], [3.6, -4.8, 1], [-4.6, -7.6, 1.15], [4.8, -8.6, 1.2]] as const) P.draw('tree', put(I, x, -0.62, z, 0, x, Math.sin(T * 1.3 + x) * 0.03, s))
    for (const [x, z] of [[-2.9, -1.3], [2.9, -2.1], [-3.2, -5.4], [3.1, -6.6]] as const) P.draw('flower', put(I, x, -0.6, z, 0, x, Math.sin(T * 1.7 + z) * 0.1, 1.5))
    // The road is one long belt. Four slats to a beat, and a pale one wherever a row stands, so the beat can be seen coming.
    const step = ROAD / 16, move = calm ? 0 : beat * 4, first = Math.ceil(move + 1.7)
    for (let i = 0; i < 18; i++) { const n = first + i, z = -(n - move) * step; P.draw('slat', put(I, 0, -0.05, z), n % 8 === 0 ? '#fff6ea' : n % 2 ? '#f6d9ae' : '#efcb9b') }
    for (const x of [-2.02, 2.02]) P.draw('rail', put(I, x, 0.02, -0.5, 0, 0, 0, 1, 1, 0.83))
    for (const x of [-0.665, 0.665]) P.draw('rail', put(I, x, -0.005, -0.95, 0, 0, 0, 0.35, 0.35, 0.79), '#ffe9c8', { shadow: false })
    for (let i = 0; i < 9; i++) for (const x of [-2.02, 2.02]) { const on = calm ? 0.4 : after(beat - i * 0.0, 4) * (0.35 + 0.65 * this.lit); P.draw('bulb', put(I, x, 0.13, -0.9 - i * 1.1), mix(rgb('#ffe9b0'), rgb('#fff7d8'), on), { glow: 0.25 + on * 0.75, shadow: false }) }
    this.keys(P, I, 1)
    for (let i = 0; i < run.rows.length; i++) {
      const y = run.along(i, now); if (y < -0.12 || y > 1.35) continue
      const z = -(1 - y) * ROAD, grow = clamp((y + 0.12) / 0.1, 0, 1)
      for (let l = 0; l < 3; l++) this.answer(i, l, put(I, LANE_X[l], 0, z, 0, 0, 0, grow), (M, tint, glow) => {
        const roll = calm ? 0 : z / 0.17, B = put(M, 0, calm ? 0 : Math.abs(Math.sin(z * 2.6 + l)) * 0.025, 0)
        P.draw('cart', B, tint, { glow }); for (const [x, q] of [[-0.46, 0.26], [0.46, 0.26], [-0.46, -0.26], [0.46, -0.26]]) P.draw('wheel', put(M, x, 0.17, q, roll, 0, 0, Math.sign(x), 1, 1), mix(tint, rgb('#7d5fc9'), 0.35))
        this.number(P, put(put(B, 0, 0.56, 0, -0.42), 0, 0, 0.205), run.rows[i].opts[l], rgb(CREAM))
      }, )
    }
  }
  /** How high round the drum an answer is, in radians above level. */
  static around(y: number) { return lerp(TOP, LOW, y) }
  private box(P: Pen) {
    const { run, pi: { calm } } = this, now = run.now, D = put(I, ...DRUM), turn = calm ? 0 : -BeatShow.around(run.beat(now) / 4)
    P.draw('barrel', put(D, 0, 0, 0, turn)); for (const x of [-2.4, 2.4]) P.draw('side', put(D, x, 0, 0, turn))
    P.draw('case', put(I, 0, -1.02, 0.62)); P.draw('shelf', put(I, 0, 3.05, -4.9, 0, 0, 0, 0.98, 1, 1.5)); P.draw('case', put(I, 0, 1.6, -4.7, 0, 0, 0, 0.98, 2, 1), '#e6d6ff')
    P.draw('lawn', put(I, 0, -1.4, -6), this.dark ? '#a79fd0' : WHITE)
    this.keys(P, put(I, 0, 0.1, 0.4, 0.34), 0.72)
    for (let i = 0; i < run.rows.length; i++) {
      const y = run.along(i, now); if (y < -0.2 || y > 1.3) continue
      const a = BeatShow.around(y)
      for (let l = 0; l < 3; l++) this.answer(i, l, put(put(D, LANE_X[l], 0, 0, -a), 0, 0, RAD + 0.13), (M, tint, glow) => { P.draw('tile', M, tint, { glow }); this.number(P, put(M, 0, 0, 0.13), run.rows[i].opts[l], rgb(CREAM)) })
    }
  }
  private stage(P: Pen) {
    const { run, pi, look } = this, { calm } = pi, { at, s } = STAGE[look], S = put(I, ...at, 0, 0, 0, s), beat = run.beat(), T = this.t, lit = this.lit, dim = (c: V3): V3 => mix(mix(c, rgb('#8f7fc4'), 0.42), c, 0.25 + lit * 0.75)
    P.draw('deck', S); P.draw('shell', put(S, 0, 0, 0), dim([1, 1, 1]), { glow: 0.12 * lit })
    if (look === 'stand') P.draw('lawn', put(S, 0, -0.75, -2), this.dark ? '#a79fd0' : WHITE)
    // The lights of the shell: a quarter of them for every player, blinking on the beat.
    for (let i = 0; i < 19; i++) {
      const a = (Math.PI * (i + 0.5)) / 19, on = clamp(lit * 19 - (i % 2 ? i : 18 - i) * 0.98, 0, 1), now = calm ? 0.6 : i % 2 === Math.floor(beat) % 2 || this.yay > 0.5 ? 1 : 0.35
      P.draw('bulb', put(S, -Math.cos(a) * 3.12 * 1.04, Math.sin(a) * 3.1, -0.92, 0, 0, 0, 1.25), mix(rgb('#c4b6dd'), rgb('#ffe48a'), on), { glow: on * now, shadow: false })
    }
    P.draw('deck', put(S, 0, 0.83, -0.85, 0, 0, 0, 0.94, 1.18, 0.36))
    for (let i = 0; i < PLAYERS; i++) player(P, i, put(S, ...SPOT[i], 0, -SPOT[i][0] * 0.1, 0, 0.98), { beat, t: T, here: this.here[i], lost: this.lost[i], yay: this.yay, calm, look: this.fin ? 0 : -SPOT[i][0] * 0.3 })
    pi.draw(P, put(S, 0, 0, 0, 0, 0, 0, 0.92))
  }
}
