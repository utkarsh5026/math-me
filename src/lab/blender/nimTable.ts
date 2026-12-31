import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, PiBody } from '../../components/buddies/body'
import { castPainter, type CastPainter } from '../../components/buddies/painter'
import { deal, heapOf, isCold, isEmpty, LEVEL, piMove, winningMoves, type Level } from '../../lib/nim'
import { DEEP, Macaron, Sweets } from './nimSweets'

/**
 * Nim at a table: Ip across from you, Pi by your bowl, and the heaps as towers
 * of macarons. The rules and Ip's play are the real ones (src/lib/nim.ts);
 * this only stages them. Press a macaron and it lifts with all above it, slide
 * to change your mind, let go to take them.
 */
export type Phase = 'you' | 'ip' | 'won' | 'lost'
export type Noise = 'lift' | 'swish' | 'clack' | 'aim' | 'gulp' | 'munch' | 'won' | 'lost' | 'shake' | 'squish' | 'nope'
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }, DAY: Mood = { ...LIGHT, low: rgb('#ffe9ee') }
export const COLOURS = ['#ff9dbd', '#ffb87a', '#8fd6ff', '#b5e88a']
const CREAM = ['#fff2f6', '#fff6e0', '#ffffff', '#fffbe0']
/** How far back the heaps stand. */
const ROW = -0.6
/** How tall a macaron is, and how much flatter than the model that makes it. Nine must not hide Ip. */
const TALL = 0.2, FLAT = TALL / 0.24, BASE = 0.06, SMALL = 0.76
/** Yours is by your hand, Ip's stands on a cake stand so the towers never hide it. */
const BOWLS = [{ x: 0.86, y: 0, z: 1.82 }, { x: 1.74, y: 0.82, z: -1.85 }] as const
const PI: V3 = [-0.98, 0.66, 1.9], IPK = 1.18, PIK = 0.56
/** Where Ip sits, and how far its arm goes: an arm never stretches, so Ip has to go to the macarons. */
const REST: V3 = [0.1, 1.02, -2.62], ARM = 0.6
interface Sweet { heap: number; i: number; up: number; vy: number; to: 'tower' | 'bowl' | 'mouth'; who: 0 | 1; t: number; from: V3; long: number; gone: boolean }
type Reach = { arm: { n: number[]; v: number[] } }

export class NimTable {
  readonly ip = new PiBody(); readonly pi = new PiBody()
  heaps: number[] = []; phase: Phase = 'you'; coached = false
  dark = false; calm = false
  on?: (what: Noise, n: number) => void
  onChange?: () => void
  say = ''
  /** What Pi says when you ask for help. */
  tip = ''
  /** What a finger or the keys are on: a heap, and how many would stay. */
  aim: { heap: number; from: number; who: 0 | 1 } | null = null
  /** The macaron Pi's coaching points at. */
  hint: { heap: number; from: number } | null = null
  private level: Level = 'Easy'; private sweets: Sweet[] = []; private crumbs: { at: V3; v: V3; t: number; c: string }[] = []
  private bowls = new Sweets(BOWLS); private t = 0; private night = 0; private jobs: { at: number; run: () => void }[] = []
  /** What Ip is holding on to, on which side of it, and how firmly. */
  private paw: V3 | null = null; private hand: [number, number, number] = [0, 0, 0]; private side: 1 | -1 = 1; private out = 0
  private hop: { from: V3; to: V3; t: number } | null = null; private stand: V3 | null = null
  private slow = 1; private near = 0; private focus: V3 = [0, 0.5, -0.15]; private yaw = 0; private turn = 0; private held = false
  /** Ip sits up higher behind tall towers, so you can always read its face. */
  private rise = 0; private seat: [number, number, number] = [...REST]
  private readonly lens = new Lens(); private winner = -1
  constructor(private readonly rng: () => number = Math.random) {
    this.ip.sly = true; this.ip.home = [REST[0] / IPK, REST[1] / IPK, REST[2] / IPK]; this.ip.calm = true; this.ip.update(1 / 60); this.pi.home = [0, 0, 0]
    // They keep to their places: jumping is fine, walking off isn't.
    this.ip.led = this.pi.led = true; this.ip.room = this.pi.room = 0; this.pi.floor = true
    this.bowls.onLand = (m, hard) => { this.on?.('clack', hard + (m.id % 5)) }
  }
  // ---------- the game ----------
  start(level: Level, ipFirst = false) {
    this.level = level; this.heaps = deal(level, ipFirst, this.rng); this.jobs = []; this.aim = this.hint = null; this.paw = null; this.goTo(null); this.winner = -1; this.coached = false; this.slow = 1
    this.sweets = this.heaps.flatMap((n, heap) => Array.from({ length: n }, (_, i) => ({ heap, i, up: this.calm ? 0 : 1.6 + i * 0.5 + heap * 0.3, vy: 0, to: 'tower' as const, who: 0 as const, t: 0, from: [0, 0, 0] as V3, long: 1, gone: false })))
    this.bowls.all.length = 0; this.ip.crown = this.pi.crown = this.ip.talking = this.pi.talking = false; this.tip = ''; this.ip.set('hello'); this.pi.set('hello')
    this.phase = ipFirst ? 'ip' : 'you'; this.tell(ipFirst ? 'I’ll go first. Hehe!' : 'Your move. If you dare!')
    if (ipFirst) this.later(1.8, () => this.think())
    else this.later(2, () => { if (this.phase === 'you' && !this.aim) { this.ip.set('wait'); this.pi.set('wait') } })
  }
  private tell(s: string) { this.say = s; this.onChange?.() }
  private later(secs: number, run: () => void) { this.jobs.push({ at: this.t + secs, run }) }
  /** Your move: leave `from` in this heap. */
  play(heap: number, from: number) {
    if (this.phase !== 'you' || from < 0 || from >= (this.heaps[heap] ?? 0)) return
    this.hint = null; this.tip = ''; this.take(heap, from, 0)
  }
  private take(heap: number, from: number, who: 0 | 1) {
    const n = this.heaps[heap] - from, left = this.heaps.map((h, i) => (i === heap ? from : h)), last = isEmpty(left)
    this.heaps = left; this.aim = null; this.on?.('swish', n)
    for (const s of this.sweets) if (s.heap === heap && s.to === 'tower' && s.i >= from) {
      const k = n - 1 - (s.i - from), final = last && s.i === 0
      Object.assign(s, { to: final ? 'mouth' : 'bowl', who, t: -k * (this.calm ? 0 : 0.085) - (final ? 0.35 : 0), from: this.spot(s), long: final ? 1.5 : 0.5 })
    }
    if (last) { this.end(who, n); return }
    if (who === 0) {
      this.phase = 'ip'
      // Ip's face never fibs: it panics only when it really can't win from here.
      if (isCold(left)) { this.ip.set('shock'); this.pi.set('happy'); this.on?.('gulp', 0); this.tell('Gulp!'); this.later(1.05, () => this.think()) }
      else { this.ip.set('plot'); this.pi.set('oops'); this.tell('Ooh, thank you…'); this.later(0.75, () => this.think()) }
    } else {
      this.phase = 'you'
      const lost = isCold(left); this.ip.set(lost ? 'cheeky' : 'oops'); this.pi.set(lost ? 'think' : 'aha')
      this.tell(lost ? 'Your move. Hehehe.' : 'Er… your move.'); this.later(1.8, () => { if (this.phase === 'you') { if (this.ip.feel === 'cheeky') this.ip.set('wait'); this.pi.set('wait') } })
    }
    this.onChange?.()
  }
  private think() {
    if (this.phase !== 'ip') return
    const stuck = isCold(this.heaps), to = piMove(this.heaps, LEVEL[this.level].slip, this.rng)!, heap = heapOf(this.heaps, to), from = to[heap]
    this.ip.set(stuck ? 'oops' : 'think'); this.tell(stuck ? 'Hmm… hmmmm…' : 'Hmm…')
    // Stuck, it dithers over another heap first.
    const other = this.heaps.findIndex((h, i) => i !== heap && h > 0), wait = stuck && other >= 0 && !this.calm ? 1 : 0
    if (wait) this.later(0.35, () => { this.goTo(other, Math.max(0, this.heaps[other] - 2)) })
    this.later(0.45 + wait, () => { this.goTo(heap, from) })
    this.later(0.98 + wait, () => { this.aim = { heap, from, who: 1 }; this.paw = this.grip(heap, from); this.on?.('aim', 0); this.tell(`I’ll take ${this.heaps[heap] - from}!`) })
    this.later(1.55 + wait, () => { const p = this.grip(heap, from); this.paw = [p[0], p[1] + 0.5, p[2]]; this.take(heap, from, 1); this.later(0.3, () => { this.paw = null }); this.later(0.45, () => { this.goTo(null) }) })
  }
  /** The side of the lowest macaron Ip wants. */
  private grip(heap: number, from: number): V3 { return [this.x(heap) - this.side * 0.33, BASE + (from + 0.5) * TALL + 0.14, ROW - 0.08] }
  /** Ip hops over the table to stand by a heap, on the side with the shorter neighbour so you still see its face, or back to its seat. */
  private goTo(heap: number | null, from = 0) {
    if (heap === null) { if (this.stand) this.hop = { from: [...this.seat], to: REST, t: 0 }; this.stand = null; this.onChange?.(); return }
    const last = this.heaps.length - 1, tall = (i: number) => (i < 0 || i > last ? 99 : this.heaps[i]); this.side = tall(heap - 1) <= tall(heap + 1) ? 1 : -1
    const y = Math.max(1.3, BASE + from * TALL + 0.55, BASE + tall(heap - this.side) * TALL - 0.1)
    this.stand = [this.x(heap) - this.side * 0.8, y, ROW - 0.58]; this.hop = { from: [...this.seat], to: this.stand, t: 0 }; this.onChange?.()
  }
  private end(who: 0 | 1, n: number) {
    this.phase = 'ip'; this.winner = who; this.slow = this.calm ? 1 : 0.55
    const w = who ? this.ip : this.pi, l = who ? this.pi : this.ip; w.set('star'); l.set('shock'); this.tell(who ? 'The last one…' : 'No no no no!')
    this.later((n * 0.085 + 1.85), () => {
      this.slow = 1; w.set('giggle'); w.talking = true; this.on?.('munch', 0); const at = this.mouth(who)
      for (let i = 0; i < 14 && !this.calm; i++) this.crumbs.push({ at, v: [Math.sin(i * 2.4) * 0.9, 0.8 + (i % 4) * 0.35, 0.5 + Math.cos(i * 2.4) * 0.6], t: 0, c: i % 3 ? '#fff2f6' : '#ff9dbd' })
      this.later(0.75, () => {
        w.talking = false; this.phase = who ? 'lost' : 'won'; this.on?.(who ? 'lost' : 'won', 0); w.crown = true
        w.set(who ? 'gloat' : 'party'); l.set(who ? 'sad' : 'fume'); this.tell(who ? 'Yum! I win!' : 'I LET you win!')
        this.later(3.4, () => l.set(who ? 'love' : 'sulk'))
      })
    })
  }
  coach() {
    if (this.phase !== 'you') return
    this.coached = true; const m = winningMoves(this.heaps)[0]
    if (!m) { this.pi.set('oops'); this.on?.('nope', 0); this.hint = null; this.tip = 'Nothing wins from here. Take one and hope Ip slips!'; this.onChange?.(); return }
    const heap = heapOf(this.heaps, m); this.hint = { heap, from: m[heap] }; this.pi.set('point'); this.on?.('lift', 1); this.tip = `Take ${this.heaps[heap] - m[heap]} of the glowing ones!`; this.onChange?.()
  }
  // ---------- where things are ----------
  private x(heap: number) { const n = this.heaps.length; return (heap - (n - 1) / 2) * (n > 3 ? 0.98 : 1.2) }
  private spot(s: Sweet): V3 { return [this.x(s.heap) + Math.sin(s.i * 2.3 + s.heap) * 0.018, BASE + (s.i + 0.5) * TALL + s.up, ROW] }
  private top(heap: number, i: number): V3 { return [this.x(heap) + 0.1, BASE + (i + 1) * TALL + 0.22, ROW - 0.08] }
  /** Ip is over on the left, so its words go on the right. */
  get left() { return !!this.stand && this.stand[0] < -0.3 }
  /** The middle of Ip's head just now. */
  private get head(): V3 { const a = this.ip.at; return [a[0] * IPK, a[1] * IPK, a[2] * IPK] }
  private mouth(who: 0 | 1): V3 { const h = this.head; return who ? [h[0], h[1] - 0.3, h[2] + 0.78] : [PI[0], PI[1] - 0.16, PI[2] + 0.42] }
  private lifted(s: Sweet) { const a = this.aim; return !!a && s.to === 'tower' && a.heap === s.heap && s.i >= a.from }
  // ---------- fingers ----------
  /** Which macaron is under this point of the picture, 0 to 1 each way. */
  pick(px: number, py: number, aspect: number) {
    let best: { heap: number; from: number } | null = null, near = 1e9
    this.heaps.forEach((n, heap) => { for (let i = 0; i < n; i++) { const c = this.lens.see([this.x(heap), BASE + (i + 0.5) * TALL, ROW + 0.22]), dx = Math.abs(px - c.x) * aspect / c.s, dy = Math.abs(py - c.y) / c.s; if (dx < 0.52 && dy < (i === n - 1 ? 0.45 : 0.24) && dy + dx * 0.3 < near) { near = dy + dx * 0.3; best = { heap, from: i } } } })
    return best as { heap: number; from: number } | null
  }
  private bowlAt(px: number, py: number, aspect: number) { return BOWLS.findIndex(b => { const c = this.lens.see([b.x, b.y + 0.3, b.z]); return Math.hypot((px - c.x) * aspect, (py - c.y) * 1.3) < c.s * 0.78 }) }
  private whoAt(px: number, py: number, aspect: number) { return ([[this.ip, this.head, IPK], [this.pi, PI, PIK]] as const).find(([, p, k]) => { const c = this.lens.see(p); return Math.hypot((px - c.x) * aspect, py - c.y) < c.s * 0.66 * k })?.[0] }
  private point(a: { heap: number; from: number } | null) {
    const b = this.aim; if (this.phase !== 'you' || (a?.heap === b?.heap && a?.from === b?.from)) return
    this.aim = a && { ...a, who: 0 }; if (a) this.on?.('lift', this.heaps[a.heap] - a.from); this.onChange?.()
  }
  hover(x: number, y: number, aspect: number) { if (!this.held) this.point(this.pick(x, y, aspect)) }
  leave() { if (!this.held) this.point(null) }
  down(x: number, y: number, aspect: number) {
    this.held = true; const a = this.pick(x, y, aspect); if (a) { this.point(a); return }
    const b = this.bowlAt(x, y, aspect), who = this.whoAt(x, y, aspect)
    if (b >= 0) { this.bowls.shake(b); for (const m of this.bowls.all) if (m.bowl === b) m.met = false; this.on?.('shake', 0) }
    else if (who) { this.on?.('squish', who.sly ? 1 : 0); if (this.phase === 'you') { who.set(who.sly ? 'fume' : 'giggle'); this.later(2, () => { if (this.phase === 'you') who.set('wait') }) } }
  }
  move(x: number, y: number, aspect: number) { if (this.held) this.point(this.pick(x, y, aspect)); this.turn = (x - 0.5) * -0.16 }
  /** Letting go takes them; sliding off the tower first means "never mind". */
  up(touch: boolean) { const a = this.aim; this.held = false; if (a && a.who === 0) this.play(a.heap, a.from); if (touch) this.point(null) }
  cancel() { this.held = false; this.point(null) }
  /** The keys: left and right between heaps, up and down a tower. */
  key(dx: number, dy: number) {
    if (this.phase !== 'you') return
    const live = this.heaps.flatMap((n, i) => (n ? [i] : [])), a = this.aim, at = a ? live.indexOf(a.heap) : -1
    const heap = a ? live[(at + dx + live.length) % live.length] : live[0], n = this.heaps[heap]; this.point({ heap, from: clamp((a ? a.from : n - 1) + dy, 0, n - 1) })
  }
  // ---------- time ----------
  update(real: number) {
    const dt = real * this.slow, { ip, pi } = this; this.t += real; ip.calm = pi.calm = this.calm
    for (const j of [...this.jobs]) if (this.t >= j.at) { this.jobs.splice(this.jobs.indexOf(j), 1); j.run() }
    const soft = (k: number) => (this.calm ? 1 : 1 - Math.exp(-k * real))
    this.night = lerp(this.night, +this.dark, soft(3)); this.yaw = lerp(this.yaw, this.calm ? 0 : this.turn, soft(3))
    for (const s of this.sweets) {
      if (s.gone) continue
      if (s.to === 'tower') {
        const a = this.lifted(s), hint = !this.aim && this.hint?.heap === s.heap && s.i >= this.hint.from, hold = a ? 0.13 + (s.i - this.aim!.from) * 0.03 : hint ? 0.08 : 0
        if (this.calm) { s.up = hold; continue }
        const below = this.sweets.find(o => o.heap === s.heap && o.i === s.i - 1 && o.to === 'tower'), floor = a || hint ? hold : Math.min(hold, below ? below.up : 0)
        if (s.up > 0.45) { s.vy -= 16 * dt; s.up += s.vy * dt; if (s.up < 0.1) { s.up = floor; s.vy = 0; this.on?.('clack', s.i % 5) } } else { s.vy += ((floor - s.up) * 420 - s.vy * 22) * dt; s.up += s.vy * dt }
        continue
      }
      s.t += dt
      if (s.t < s.long && !(this.calm && s.to === 'bowl')) continue
      s.gone = true
      if (s.to === 'bowl') { const b = BOWLS[s.who], r = this.rng; this.bowls.add(new Macaron(s.heap * 16 + s.i, s.who, [b.x + (r() - 0.5) * 0.36, b.y + DEEP + (this.calm ? 0.2 + s.i * 0.1 : 0.42), b.z + (r() - 0.5) * 0.36], [(r() - 0.5) * 0.5, -1.4, (r() - 0.5) * 0.5], [(r() - 0.5) * 9, 0, (r() - 0.5) * 9], [r() * 2, 0, r() * 2], SMALL)) }
    }
    if (this.calm) { for (let k = 0; k < 240 && !this.bowls.resting; k++) this.bowls.step(1 / 60) } else this.bowls.step(Math.min(dt, 1 / 40))
    for (const c of this.crumbs) { c.t += dt; c.v = [c.v[0], c.v[1] - 5 * dt, c.v[2]]; c.at = [c.at[0] + c.v[0] * dt, c.at[1] + c.v[1] * dt, c.at[2] + c.v[2] * dt] } this.crumbs = this.crumbs.filter(c => c.t < 0.9)
    // Everybody watches what's going on.
    const flying = this.sweets.find(s => !s.gone && s.to !== 'tower'), see = flying ? this.flight(flying) : this.aim ? this.top(this.aim.heap, this.aim.from) : null
    ip.look = see ? [clamp((see[0] - this.seat[0]) * 0.8, -1, 1), clamp((see[1] - this.seat[1]) * 0.7, -1, 0.6)] : this.phase === 'you' ? [0, -0.15] : [0.1, -0.7]
    pi.look = see ? [clamp((see[0] - PI[0]) * 0.5, -1, 1), 0.7] : [0.55, 0.55]; pi.yaw = this.winner === 0 ? 0 : 0.5
    const up = clamp(Math.max(0, ...this.heaps) - 5, 0, 4) * 0.13; this.rise = lerp(this.rise, up, soft(3))
    if (this.hop) { const j = this.hop, u = this.calm ? 1 : Math.min(1, (j.t += real) / 0.4), e = u * u * (3 - 2 * u); this.seat = [lerp(j.from[0], j.to[0], e), lerp(j.from[1], j.to[1] + (j.to === REST ? this.rise : 0), u) + 4 * 0.42 * u * (1 - u), lerp(j.from[2], j.to[2], e)]; if (u === 1) { this.hop = null; if (this.stand) this.on?.('clack', 0) } }
    else if (!this.stand) this.seat = [REST[0], REST[1] + this.rise, REST[2]]
    ip.home = [this.seat[0] / IPK, this.seat[1] / IPK, this.seat[2] / IPK]; ip.yaw = this.stand && !this.hop ? this.side * 0.3 : 0
    ip.update(dt); pi.update(dt)
    // The hand holds what it's holding, but only as far as a real arm goes.
    this.out = this.calm ? +!!this.paw : lerp(this.out, +!!this.paw, soft(this.paw ? 14 : 9)); if (this.paw) for (const k of [0, 1, 2]) this.hand[k] = this.out < 0.1 ? this.paw[k] : lerp(this.hand[k], this.paw[k], soft(14))
    if (this.out > 0.02) {
      const n = (ip as unknown as Reach['arm']).n, h = this.head, c = Math.cos(ip.yaw), s = Math.sin(ip.yaw), d = [0, 1, 2].map(k => (this.hand[k] - h[k]) / IPK), at = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]
      const root = [this.side * 0.19, -0.6, 0.04], far = Math.hypot(...root.map((q, k) => at[k] - q)), fit = Math.min(1, ARM / far), o = this.side > 0 ? 22 : 19
      for (const k of [0, 1, 2]) n[o + k] = lerp(n[o + k], root[k] + (at[k] - root[k]) * fit, this.out)
    }
    const close = this.winner >= 0 ? 1 : this.heaps.filter(Boolean).length === 1 ? 0.35 : 0; this.near = this.calm ? 0 : lerp(this.near, close, soft(1.6))
    const aim: V3 = this.winner === 1 ? [0.15, 0.75, -0.7] : this.winner === 0 ? [0, 0.5, 0.1] : [0, 0.5 + this.rise * 0.6, -0.15]; this.focus = mix(this.focus, aim, soft(1.8))
  }
  private flight(s: Sweet): V3 {
    if (s.t <= 0) return s.from
    const u = clamp(s.t / s.long, 0, 1), b = BOWLS[s.who], to: V3 = s.to === 'mouth' ? this.mouth(s.who) : [b.x, b.y + DEEP + 0.42, b.z], e = s.to === 'mouth' ? ease(u) : u, high = s.to === 'mouth' ? 0.75 : 1 + s.from[1] * 0.25 + s.who * 0.5
    return [lerp(s.from[0], to[0], e), lerp(s.from[1], to[1], e) + 4 * high * u * (1 - u), lerp(s.from[2], to[2], e)]
  }
  // ---------- the picture ----------
  private solids(P: CastPainter) {
    const n = this.night, T = this.calm ? 0 : this.t, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n), white = tint('#ffffff', '#e2d4f0')
    const hill = (at: V3, s: V3, a: string, b: string) => P.draw('orb', put(I, at[0], at[1], at[2], 0, 0, 0, s[0], s[1], s[2]), tint(a, b), { shine: 0.05, shadow: false })
    hill([-4.6, -3.6, -9], [5, 3.6, 2], '#d5c8ff', '#8f7fc4'); hill([4.4, -4.2, -8.4], [5.4, 3.9, 2], '#a9e3c8', '#6fae9d'); hill([0, -6.2, -4], [11, 4.4, 9], '#c3f0d4', '#7fc0a6')
    P.draw('tree', put(I, -3.1, -1.75, -5, 0, 0.4, 0, 1.3), white, { shadow: false }); P.draw('tree', put(I, 3.5, -1.85, -5.4, 0, 2, 0, 1.15), white, { shadow: false })
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.6 + T * 0.05 + 1) % 11) - 5.5, 1.4 + (i % 2) * 0.8, -10, 0, 0, 0, 0.8), tint('#ffffff', '#c9b2d8'), { shadow: false })
    P.draw('cloth', put(I, 0, 0, 0, 0, 0, 0, 0.95, 1, 0.88), white)
    this.heaps.forEach((_, h) => P.draw('plate', put(I, this.x(h), 0, ROW), white))
    P.draw('pole', put(I, BOWLS[1].x, 0, BOWLS[1].z, 0, 0, 0, 0.9, BOWLS[1].y, 0.9), tint('#d9c8ff', '#b7a1e6'))
    BOWLS.forEach((b, i) => P.draw('dish', put(I, b.x, b.y, b.z), i ? tint('#a888e0', '#8f70cc') : tint('#ffd98a', '#e8bd70')))
    const sweet = (m: Mat, h: number, glow = 0) => { P.draw('shell', m, COLOURS[h % 4], glow ? { shine: 0.5, glow } : { shine: 0.55 }); P.draw('cream', m, CREAM[h % 4], { shine: 0.2, shadow: false }) }
    for (const s of this.sweets) {
      if (s.gone) continue
      if (s.to === 'tower') {
        const at = this.spot(s), on = this.lifted(s), ip = on && this.aim!.who === 1, wig = this.calm ? 0 : on ? Math.sin(T * 26 + s.i * 1.7) * (ip ? 0.07 : 0.035) : 0, h = this.hint?.heap === s.heap && s.i >= this.hint.from
        sweet(put(I, at[0], at[1], at[2], wig, s.i * 1.1, wig * 0.7, 1, FLAT, 1), s.heap, on ? 0.16 : h ? 0.36 + Math.sin(T * 6) * 0.2 : 0)
      } else { const p = this.flight(s), u = clamp(s.t / s.long, 0, 1), k = s.to === 'mouth' ? 1 - 0.55 * u ** 3 : lerp(1, SMALL, u); sweet(put(I, ...p, u * (s.to === 'mouth' ? 6.28 : 5 + s.i), s.i * 1.1, u * 2 * (s.i % 2 ? 1 : -1), k, k * lerp(FLAT, 1, u), k), s.heap) }
    }
    for (const m of this.bowls.all) sweet(m.matrix(), m.id >> 4)
    for (const c of this.crumbs) P.draw('orb', put(I, ...c.at, 0, 0, 0, 0.045 * (1 - c.t / 0.9)), c.c, { shine: 0.2, shadow: false })
    this.ip.draw(P, put(I, 0, 0, 0, 0, 0, 0, IPK)); this.pi.draw(P, put(I, ...PI, 0, 0, 0, PIK))
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height, aspect = w / h, far = Math.max(5.5, 4.75 / aspect) / (2 * Math.tan(0.26)) * (1 - this.near * 0.12)
    this.lens.look(this.focus, this.yaw, 0.54, far, 0.52, aspect); this.solids(P)
    const k = this.night, m = (a: V3, b: V3) => mix(a, b, k)
    P.flush(this.lens, W, H, { sun: m(DAY.sun, NIGHT.sun), sky: m(DAY.sky, NIGHT.sky), floor: m(DAY.floor, NIGHT.floor), top: m(DAY.top, NIGHT.top), low: m(DAY.low, NIGHT.low), light: DAY.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
    this.tags(c, w, h)
  }
  /** The numbers: how many in each heap, how many you're about to take, and who has what. */
  private tags(c: CanvasRenderingContext2D, w: number, h: number) {
    const tag = (at: V3, s: string, back: string, ink: string, size: number) => { const p = this.lens.see(at), u = Math.max(15, h * p.s * size); c.font = `700 ${u}px Fredoka, ui-rounded, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const q = Math.max(u * 1.5, c.measureText(s).width + u * 0.8); c.fillStyle = back; c.beginPath(); c.roundRect(w * p.x - q / 2, h * p.y - u * 0.72, q, u * 1.44, u * 0.72); c.fill(); c.fillStyle = ink; c.fillText(s, w * p.x, h * p.y + u * 0.06) }
    if (this.winner < 0) this.heaps.forEach((n, i) => { if (n) tag([this.x(i), 0, ROW + 0.64], String(n), '#ffffff', '#2a1f5c', 0.2) })
    const a = this.aim; if (a) { const n = this.heaps[a.heap] - a.from, p = this.top(a.heap, this.heaps[a.heap]); tag([this.x(a.heap) + (a.who ? this.side * 0.45 : 0), p[1] + 0.2, 0], `−${n}`, a.who ? '#7c56bd' : '#ffc83d', a.who ? '#ffffff' : '#4a2c00', 0.22) }
    BOWLS.forEach((b, i) => { const n = this.bowls.all.filter(m => m.bowl === i).length; if (n) tag([b.x, b.y + 0.05, b.z + 0.78], String(n), i ? '#7c56bd' : '#ffc83d', i ? '#ffffff' : '#4a2c00', 0.17) })
  }
  /** Who has how many. */
  get count() { return [0, 1].map(i => this.sweets.filter(s => s.gone && s.to === 'bowl' && s.who === i).length) }
}
