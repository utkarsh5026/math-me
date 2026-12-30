import type { Out, Place, Side } from '../lib/balance'
import type { Ctx } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp } from '../components/show/clock'
import { drawCoin, GROUND, H, LOOKS, MID, W, type Face, type LookArt, type PiPose } from './balance-art'

/**
 * Lab only: Balance as a show. The page asks src/lib/balance.ts first and hands
 * over the answer; this stages it. It is told where every coin is, which are
 * cleared and which way the seesaw went, all things the player can see, and
 * never how many or which coins Pi could still pick. So no face can tell.
 */
export type LookId = keyof typeof LOOKS
export type Beat = { k: 'hop' | 'land' | 'deal' | 'back' | 'hush' | 'shiver' | 'tip' | 'even' | 'heap' | 'phew' | 'no' | 'sneak' | 'caught' | 'spin' | 'me' | 'pick'; i?: number }
const U = 30, HOLD = 0.8, SHIVER = 0.2

export const homeAt = (c: number, n: number) => {
  const back = Math.ceil(n / 2), row = c < back ? 0 : 1, m = row ? n - back : back, i = row ? c - back : c
  return { x: MID + (i - (m - 1) / 2) * 49, y: row ? 330 : 274 }
}
/** Where each coin belongs: on its own spot, or along and up from the middle of the seesaw. */
function seats(look: LookArt, place: Place) {
  const out: ({ side: Side; u: number; v: number } | null)[] = place.map(() => null)
  for (const side of ['L', 'R'] as const) {
    const ids = place.flatMap((s, c) => (s === side ? [c] : []))
    ids.forEach((c, i) => { const row = Math.floor(i / 4), m = Math.min(4, ids.length - row * 4), k = (i % 4) - (m - 1) / 2; out[c] = { side, u: look.mid + (side === 'L' ? -1 : 1) * k * look.pitch, v: row * 33 } })
  }
  return out
}
/** The lean before a weighing: toward the end with more coins, as in the game. */
export const leanOf = (place: Place) => clamp((place.filter(s => s === 'L').length - place.filter(s => s === 'R').length) * 0.18, -0.6, 0.6)
/** Where to put the tap target of each coin. */
export const targets = (id: LookId, place: Place, tilt: number) => { const L = LOOKS[id], s = seats(L, place); return place.map((_, c) => { const q = s[c]; return q ? L.spot(q.side, q.u, q.v, tilt) : homeAt(c, place.length) }) }

interface Body {
  x: number; y: number; rot: number
  /** A jump from here to wherever its place is by then. */
  jump: { x: number; y: number; r: number; t: number; dur: number; h: number; spin: number; k: Beat['k'] } | null
  u: number; v: number
  sq: number; sv: number
  /** Lying in a heap: how far out of place, dying away. */
  mess: { x: number; r: number; t: number } | null
  face: Face | null; until: number; up: number
  look: number; blink: number
}

export class BalanceShow {
  readonly clock = new Clock()
  readonly bits: Bits
  tilt = 0
  private vel = 0
  private place: Place
  private seat: ReturnType<typeof seats>
  private readonly body: Body[]
  private cleared = new Set<number>()
  private marks: (string | null)[]
  private sel: number | null = null
  private named: number | null = null
  private mode: 'set' | 'hold' | 'fall' | 'down' = 'set'
  private held = 0
  private down: Out = 0
  private pi: { mood: PiPose['mood']; until: number } = { mood: 'ok', until: 0 }
  private piHop = 0
  private piNo = 0
  private drag: { c: number; x: number; y: number } | null = null
  private act: { c: number; d: 1 | -1; t: number } | null = null
  private meet: number | null = null
  private bg: HTMLCanvasElement | null = null
  private bgKey = ''
  private idle = 2
  readonly look: LookArt
  private readonly n: number
  private readonly labels: readonly string[]
  private readonly spare: number
  dark: boolean
  private readonly tell: (b: Beat) => void
  private readonly make: (w: number, h: number) => HTMLCanvasElement

  constructor(o: { look: LookId; place: Place; spare: number; dark: boolean; calm: boolean; deal: boolean; tell: (b: Beat) => void; make: (w: number, h: number) => HTMLCanvasElement }) {
    this.look = LOOKS[o.look]; this.place = o.place; this.n = o.place.length; this.spare = o.spare; this.dark = o.dark; this.tell = o.tell; this.make = o.make
    this.labels = o.place.map((_, c) => (c >= this.n - o.spare ? 'R' : `${c + 1}`)); this.marks = o.place.map(() => null)
    this.bits = new Bits(Math.random); this.clock.calm = this.bits.calm = o.calm
    this.seat = seats(this.look, this.place); this.tilt = leanOf(this.place)
    this.body = o.place.map((_, c) => {
      const q = this.goal(c), b: Body = { ...q, jump: null, u: this.seat[c]?.u ?? 0, v: this.seat[c]?.v ?? 0, sq: 0, sv: 0, mess: null, face: null, until: 0, up: 0, look: 0, blink: Math.random() * 4 }
      if (o.deal && !o.calm) { b.x = q.x < MID ? -40 : W + 40; b.y = q.y; b.jump = { x: b.x, y: b.y, r: 0, t: -0.05 * c, dur: 0.45, h: 70, spin: 0, k: 'deal' } }
      return b
    })
  }
  get calm() { return this.clock.calm }
  get holding() { return this.mode === 'hold' }

  private goal(c: number) {
    const s = this.seat[c], b = this.body?.[c]
    if (s) return this.look.spot(s.side, b?.u ?? s.u, b?.v ?? s.v, this.tilt)
    const h = homeAt(c, this.n)
    return { x: h.x, y: h.y - (this.cleared.has(c) ? this.look.seatUp : 0), rot: 0 }
  }
  private hop(c: number, k: Beat['k'], h: number, dur: number, spin = 0, delay = 0) { const b = this.body[c]; b.jump = { x: b.x, y: b.y, r: b.rot, t: -delay, dur: this.calm ? 0.14 : dur, h: this.calm ? 0 : h, spin: this.calm ? 0 : spin, k } }
  private wear(c: number, face: Face, s: number) { const b = this.body[c]; b.face = face; b.until = this.clock.t + s }
  private piWears(mood: PiPose['mood'], s: number) { this.pi = { mood, until: this.clock.t + s } }

  /** The player moved coins. */
  put(place: Place) {
    this.drag = null
    place.forEach((s, c) => {
      if (s === this.place[c]) return
      const b = this.body[c]
      this.place = place
      this.seat = seats(this.look, place)
      if (s) { b.u = this.seat[c]!.u; b.v = this.seat[c]!.v }
      this.hop(c, s ? 'land' : 'back', 46, 0.24); this.tell({ k: 'hop' })
    })
    this.place = place; this.seat = seats(this.look, place)
    if (this.mode !== 'hold' && this.mode !== 'fall') this.mode = 'set'
  }
  select(c: number | null) { if (c !== null && c !== this.sel) this.tell({ k: 'pick' }); this.sel = c }
  choose(c: number | null) { this.named = c; if (c !== null) { this.hop(c, 'pick', 16, 0.2) } }
  carry(c: number | null, x = 0, y = 0) { this.drag = c === null ? null : { c, x, y }; if (c === null) return; this.body[c].jump = null }
  drop(c: number) { this.drag = null; this.hop(c, 'back', 12, 0.18) }
  hurry() { this.clock.hurry = true }

  /** A weighing that can't be made yet. */
  refuse() { this.piWears('cross', 0.8); this.piNo = 0.5; if (!this.calm) this.vel += (leanOf(this.place) < 0 ? -1 : 1) * 5; this.tell({ k: 'no' }) }

  /** Pi lets go: level, hush, a shiver, and then `out`. `freed` are the coins this result clears. */
  weigh(out: Out, freed: readonly number[], done: () => void) {
    this.mode = 'hold'; this.held = 0; this.sel = null; this.drag = null; this.clock.hurry = false
    this.tell({ k: 'hush' })
    const wait = this.calm ? 0.4 : HOLD
    this.clock.at(wait - SHIVER, () => this.tell({ k: 'shiver' }))
    this.clock.act(0, wait, k => { this.held = k * wait })
    this.clock.at(wait, () => {
      this.down = out
      if (out === 0) { this.mode = 'down'; this.vel = this.calm ? 0 : 3.4; this.clock.hurry = false; this.tell({ k: 'even' }); this.each(c => this.wear(c, 'phew', 1.1)); this.piWears('happy', 1.4); this.free(freed, 0.7); done(); return }
      this.mode = 'fall'
      this.clock.act(0, this.calm ? 0.18 : 0.15, k => { this.tilt = out * k * k })
      this.clock.at(this.calm ? 0.18 : 0.15, () => { this.hit(out); this.free(freed, 1); done() })
    })
  }
  private each(go: (c: number) => void) { for (let c = 0; c < this.n; c++) go(c) }
  private hit(out: 1 | -1) {
    const low: Side = out === 1 ? 'L' : 'R', x = this.look.spot(low, 150, 0, out).x
    this.mode = 'down'; this.vel = 0; this.tilt = out; this.clock.hurry = false
    this.clock.freeze(0.085); this.clock.jolt(0.8); this.tell({ k: 'tip' })
    this.piWears('happy', 1.5); this.piHop = this.calm ? 0 : 1
    const { kind, cols } = this.look.bits, wet = this.look.id === 'pond'
    this.bits.spray(kind, wet ? 34 : 18, x / U, 0, wet ? 0.8 : 0, wet ? 4.2 : 2.6, cols, wet ? 0.2 : 0.16, 0.8, 1.2)
    this.bits.ring(x / U, 0, 0, wet ? 2.4 : 1.8, '#ffffff', 0.45)
    let i = 0
    this.each(c => {
      const b = this.body[c]
      if (this.place[c] === low) { b.sv = this.calm ? 0 : 9; this.wear(c, 'oof', 0.9) }
      else if (this.place[c]) {
        const k = i++
        this.wear(c, 'whee', 0.95)
        this.hop(c, 'heap', Math.min(48 + (k % 3) * 13, Math.max(18, b.y - 52 - (k % 3) * 6)), 0.56 + (k % 4) * 0.05, (k % 2 ? 1 : -1) * Math.PI * 2, 0)
        if (!this.calm) b.mess = { x: ((k * 7) % 5 - 2) * 4.5, r: ((k * 5) % 7 - 3) * 0.2, t: -0.62 - (k % 4) * 0.05 }
      } else { this.wear(c, 'gasp', 0.7); if (!this.calm) b.sv = -5 }
    })
  }
  /** Cleared coins breathe out, wave and sit down. */
  private free(ids: readonly number[], at: number) {
    ids.forEach((c, i) => this.clock.at(this.calm ? 0 : at + i * 0.05, () => { this.cleared.add(c); this.wear(c, 'proud', 1); this.body[c].up = this.calm ? 0 : 1; if (!this.place[c]) this.hop(c, 'phew', 14, 0.22); else this.tell({ k: 'phew', i }) }))
  }
  setMarks(m: (string | null)[]) { this.marks = m }
  /** Skips to a position: for the lab's jump buttons. */
  know(cleared: readonly number[]) { this.cleared = new Set(cleared) }

  /** The right coin: it tiptoes off, freezes, and spins round to show the trick. */
  catchIt(c: number, d: 1 | -1, done: () => void) {
    this.act = { c, d, t: 0 }; this.sel = this.named = null; this.tell({ k: 'sneak' })
    const b = this.body[c], from = { x: b.x, y: b.y }, way = b.x < MID ? 1 : -1, walk = this.calm ? 0 : 0.75, S = { x: MID, y: 226 }
    b.jump = null
    this.clock.act(0, walk + 0.001, k => { b.x = from.x + way * 46 * k; b.y = from.y - Math.abs(Math.sin(k * 16)) * 3; b.rot = Math.sin(k * 16) * 0.12; this.act!.t = 0 })
    this.clock.at(walk, () => { this.piWears('shock', 3); this.clock.freeze(0.12); this.tell({ k: 'caught' }); this.bits.shout('GOTCHA!', MID / U, 0, 5.2, 34, '#ffc83d', 1.3) })
    this.clock.act(walk + 0.12, 0.35, k => { b.x = lerp(from.x + way * 46, S.x, ease(k)); b.y = lerp(from.y, S.y, ease(k)) - Math.sin(k * Math.PI) * (this.calm ? 0 : 50); b.rot = 0; b.up = 0 })
    this.clock.at(walk + 0.5, () => { this.tell({ k: 'spin' }); this.each(o => { if (o !== c) { this.wear(o, 'cheer', 3); this.body[o].up = this.calm ? 0 : 1; if (!this.calm) this.hop(o, 'pick', 16, 0.3, 0, (o % 5) * 0.07) } }) })
    this.clock.act(walk + 0.5, this.calm ? 0.1 : 0.9, k => { this.act!.t = 0.001 + k })
    this.clock.at(walk + 1.4, () => { if (d === 1) { this.clock.jolt(0.5); b.sv = 8 } this.bits.spray('paper', 40, MID / U, 0, 4, 3.4, ['#ffc83d', '#7b61ff', '#ff8fb8', '#22c493'], 0.2, 1.5) })
    this.clock.at(walk + 2.2, done)
  }
  /** Too early: another coin puts its hand up. */
  tooEarly(other: number | null) {
    this.named = null; this.meet = other; this.piWears('gotcha', 4); this.piHop = this.calm ? 0 : 1; this.tell({ k: 'me' })
    if (other === null) return
    this.each(c => { if (c !== other) this.wear(c, 'gasp', 1.6) }); this.wear(other, 'me', 99); this.hop(other, 'pick', 30, 0.34)
    const g = this.goal(other); this.bits.shout('ME!', g.x / U, 0, (GROUND - g.y + 78) / U, 24, '#ff8fb8', 1)
  }

  update(dt: number) {
    const d = this.clock.tick(dt), t = this.clock.t
    if (d <= 0) return
    this.bits.update(d); this.piHop = Math.max(0, this.piHop - d * 2.4); this.piNo = Math.max(0, this.piNo - d)
    // The seesaw. In a fall the act above drives it; otherwise it is a spring.
    if (this.mode !== 'fall') {
      const to = this.mode === 'hold' ? 0 : this.mode === 'down' ? this.down : leanOf(this.place)
      if (this.calm) this.tilt = lerp(this.tilt, to, Math.min(1, d * 14))
      else { const [k, f] = this.mode === 'down' && this.down === 0 ? [110, 3.2] : [this.mode === 'hold' ? 500 : 260, this.mode === 'hold' ? 40 : 15]; for (let i = 0; i < 4; i++) { this.vel += ((to - this.tilt) * k - this.vel * f) * (d / 4); this.tilt += this.vel * (d / 4) } }
      if (Math.abs(this.tilt) > 1) { this.tilt = Math.sign(this.tilt); this.vel *= -0.3 }
    }
    if ((this.idle -= d) < 0 && this.mode !== 'hold' && !this.act) { this.idle = 1.1 + Math.random() * 1.6; const c = Math.floor(Math.random() * this.n), b = this.body[c]; if (Math.random() < 0.55) b.look = Math.random() < 0.5 ? -1 : 1; else if (!this.calm && !b.jump && !this.place[c] && !this.cleared.has(c)) b.sv = -6 }
    this.each(c => {
      const b = this.body[c], s = this.seat[c]
      if (s) { const k = Math.min(1, d * 16); b.u = lerp(b.u, s.u, k); b.v = lerp(b.v, s.v, k) }
      if ((b.blink -= d) < -0.12) b.blink = 1.6 + Math.random() * 3.4
      if (b.face && t > b.until) { b.face = null; b.up = 0 }
      for (let i = 0; i < 3; i++) { b.sv += (-b.sq * 340 - b.sv * 13) * (d / 3); b.sq = clamp(b.sq + b.sv * (d / 3), -0.3, 0.45) }
      if (this.act?.c === c) return
      if (this.drag?.c === c) { b.x = this.drag.x; b.y = this.drag.y + 22; b.rot = 0; return }
      const g = this.goal(c), j = b.jump
      if (b.mess && (b.mess.t += d) > 0.62) b.mess = null
      const m = b.mess, left = m ? (m.t < 0.18 ? 1 : 1 - ease((m.t - 0.18) / 0.44)) : 0, gx = g.x + (m?.x ?? 0) * left, gr = g.rot + (m?.r ?? 0) * left
      if (j) {
        j.t += d
        const k = clamp(j.t / j.dur, 0, 1)
        b.x = lerp(j.x, gx, k); b.y = lerp(j.y, g.y, k) - Math.sin(k * Math.PI) * j.h; b.rot = lerp(j.r, gr, k) + j.spin * k
        if (k >= 1) { b.jump = null; b.sv = this.calm ? 0 : 6; b.rot = gr; if (j.k === 'land') { if (this.mode === 'set' && !this.calm) this.vel += s?.side === 'L' ? 2.2 : -2.2 } this.tell({ k: j.k, i: c }) }
      } else { b.x = gx; b.y = g.y; b.rot = gr }
    })
  }

  private face(c: number): Face {
    const b = this.body[c]
    if (this.act?.c === c) return this.act.t > 0 ? 'caught' : this.clock.busy && this.pi.mood !== 'shock' ? 'sneak' : 'caught'
    if (this.meet === c) return 'me'
    if (this.mode === 'hold' || this.mode === 'fall') return 'held'
    return b.face ?? (this.cleared.has(c) ? 'home' : 'wait')
  }

  draw(c: Ctx, w: number, h: number) {
    const k = w / W, t = this.clock.t, px = c.getTransform().a, key = `${w}:${px}:${this.dark}`
    if (this.bgKey !== key) { this.bgKey = key; this.bg = this.make(Math.ceil((w + 16) * px), Math.ceil((h + 16) * px)); const b = this.bg.getContext('2d')!; b.scale(px * k * (w + 16) / w, px * k * (w + 16) / w); this.look.back(b, this.dark) }
    c.save()
    if (this.clock.shake > 0) c.translate(Math.sin(t * 71) * this.clock.shake * 4, Math.cos(t * 83) * this.clock.shake * 4)
    c.drawImage(this.bg!, -8, -8, w + 16, h + 16)
    c.scale(k, k)
    const hold = this.mode === 'hold', wait = this.calm ? 0.4 : HOLD, left = wait - this.held
    // The shiver grows until it goes.
    const shiver = hold && !this.calm && left < SHIVER ? Math.sin(t * 95) * (0.02 + 0.075 * (1 - left / SHIVER)) : 0, a = this.tilt + shiver
    const n = { L: this.place.filter(s => s === 'L').length, R: this.place.filter(s => s === 'R').length }
    const worn = t < this.pi.until ? this.pi.mood : null, scales = this.look.id !== 'park'
    const pi: PiPose = { mood: worn ?? (hold ? (this.look.id === 'arms' ? 'cross' : 'scared') : 'ok'), lx: hold ? (this.calm || left < SHIVER ? 0 : Math.sin(this.held * 10) * 1) : this.drag ? clamp((this.drag.x - MID) / 90, -1, 1) : this.sel !== null ? clamp((homeAt(this.sel, this.n).x - MID) / 90, -1, 1) : 0, ly: hold ? 0 : 0.5, shut: this.look.id === 'arms' && hold && left < SHIVER + 0.12 ? true : t % 3.7 < 0.12, t, up: worn === 'gotcha' || worn === 'shock' ? 1 : hold && this.look.id === 'park' ? 1 : this.look.id === 'pond' ? 0.45 + (hold ? 0.4 : 0) : 0, hop: Math.sin(this.piHop * Math.PI) * (scales ? 8 : 14), shake: this.piNo > 0 ? Math.sin(this.piNo * 38) * 5 : hold && this.look.id === 'arms' && left < SHIVER ? Math.sin(t * 90) * 1.5 : 0, hand: this.look.id === 'park' && this.mode === 'set' && !worn }

    this.look.behind(c, a, pi, n, this.dark)
    const paint = (i: number) => {
      const b = this.body[i], s = this.seat[i], act = this.act?.c === i ? this.act : null, sel = this.sel === i || this.named === i, puff = hold && !this.calm ? Math.min(0.08, this.held * 0.2) : 0
      let { x, y } = b
      if (s && shiver && !b.jump) { const q = this.look.spot(s.side, b.u, b.v, a); x = q.x + Math.sin(t * 80 + i) * 0.7; y = q.y }
      if (!s && !act) { const g = homeAt(i, this.n), air = clamp((g.y - y) / 60, 0, 1); c.globalAlpha = 0.18 * (1 - air); c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, g.y, 14 * (1 - air * 0.5), 4.5 * (1 - air * 0.5), 0, 0, 7); c.fill(); c.globalAlpha = 1 }
      const big = this.drag?.c === i ? 1.2 : act && act.t > 0 ? 1 + Math.min(1, act.t * 3) * 0.9 : 1
      c.save(); c.translate(x, y - (sel && !b.jump ? 7 + (this.calm ? 0 : Math.sin(t * 7) * 1.5) : 0)); if (b.jump?.spin) { c.translate(0, -20); c.rotate(b.rot); c.translate(0, 20) } else c.rotate(b.rot)
      c.scale(big * (1 + b.sq * 0.6 + puff), big * (1 - b.sq + puff * 0.4))
      drawCoin(c, { id: i, label: this.labels[i], silver: i >= this.n - this.spare, face: this.face(i), lx: hold ? 0 : this.act && !act ? clamp((this.body[this.act.c].x - x) / 60, -1, 1) : s ? b.look * 0.8 : b.look * 0.5 + clamp((MID - x) / 200, -0.5, 0.5), ly: hold ? 0 : s ? 0.2 : -0.6, shut: b.blink < 0 && !hold, t, up: b.up, ring: sel ? '#7b61ff' : this.meet === i ? '#ff6b6b' : undefined, mark: !s && !act ? this.marks[i] ?? undefined : undefined, pale: this.cleared.has(i) && !act, spin: act && act.t > 0 ? act.t * Math.PI * (this.calm ? 1 : 5) : 0, trick: act ? (act.d === 1 ? 'lead' : 'hollow') : null, step: act && act.t === 0 && !this.calm ? t : 0 })
      c.restore()
    }
    const top = this.drag?.c ?? this.act?.c
    // The upper rows first, so those below stand in front.
    const riders = this.body.map((_, i) => i).filter(i => this.seat[i] && i !== top && !this.body[i].jump).sort((p, q) => this.seat[q]!.v - this.seat[p]!.v)
    const flying = this.body.map((_, i) => i).filter(i => this.body[i].jump && i !== top)
    riders.forEach(paint); flying.filter(i => this.seat[i]).forEach(paint)
    this.look.front(c, a, pi, this.dark)
    for (let i = 0; i < this.n; i++) {
      const g = homeAt(i, this.n)
      if (this.cleared.has(i)) { c.save(); c.translate(g.x, g.y); this.look.seat(c); c.restore() }
      else if (this.seat[i]) { c.fillStyle = '#0000001c'; c.beginPath(); c.ellipse(g.x, g.y - 2, 15, 6, 0, 0, 7); c.fill() }
      if (this.seat[i]) { c.fillStyle = '#00000066'; c.font = '700 11px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.labels[i], g.x, g.y - 2 - (this.cleared.has(i) ? this.look.seatUp - 1 : 0)) }
    }
    this.body.forEach((b, i) => { if (!this.seat[i] && i !== top && !b.jump) paint(i) })
    flying.filter(i => !this.seat[i]).forEach(paint)
    if (top !== undefined) paint(top)
    c.restore()
    const eye: Eye = { cos: 0.28, p: (x, y, z = 0) => ({ x: x * U * k, y: (GROUND + y * U * 0.28 - z * U) * k, f: U * k }) }
    this.bits.draw(c, eye); this.bits.drawWords(c, eye, w, h)
  }
}
export { H, W }
