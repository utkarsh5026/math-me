import { clamp, ease, lerp, out } from '../../components/show/clock'
import { I, mix, put, rgb, type V3 } from '../../components/show/solid3d'
import { heapOf, isCold, isEmpty, taken, type Heaps } from '../../lib/nim'
import { near, PiBody, SWEETS, WHITE, type Feel, type Pen } from '../../components/buddies/body'
import { PiShow } from '../../components/buddies/shows'

/** Heaps in rows of 3 and 2, like bricks. */
function moundSpot(i: number): { half: number; row: number } {
  let row = 0, k = i
  while (k >= (row % 2 ? 2 : 3)) { k -= row % 2 ? 2 : 3; row++ }
  return { half: (row % 2 ? 1 : 0) + 2 * k, row }
}

/** Lab only: a game of Nim at a table. The naughty twin plays against you; Pi floats by your side. */
const SEAT: V3 = [0, 1.62, -1.35], SIDE: V3 = [-1.62, 1.72, 0.25], MIDDLE: V3 = [0, 1.75, -0.7]
interface Sweet { heap: number; i: number; col: string; gone?: number; mine?: boolean }

export class DuelShow extends PiShow {
  readonly twin = new PiBody()
  private sweets: Sweet[] = []; private raised: readonly [number, number] = [-1, 0]; private heaps = 3
  /** Seconds since the twin came in or was beaten, and which of the two it is. */
  private here = 0; private lost = -1; private won = false
  private spot: V3 = [...SIDE]; private readonly lifts: number[] = []
  /** Feelings waiting for their moment: which twin, when, what. */
  private later: { who: PiBody; in: number; feel: Feel }[] = []
  constructor() { super(); this.twin.sly = true }
  deal(h: Heaps) {
    this.heaps = h.length; this.sweets = h.flatMap((n, heap) => Array.from({ length: n }, (_, i) => ({ heap, i, col: SWEETS[(heap * 2 + i) % 5] })))
    this.lost = -1; this.won = this.twin.crown = false; this.here = 0; this.later = []; this.raised = [-1, 0]
    this.twin.set('hello'); this.pi.set('shock'); this.soon(this.pi, 1.3, 'wait'); this.soon(this.twin, 2, 'wait')
  }
  private soon(who: PiBody, at: number, feel: Feel) { this.later = this.later.filter(l => l.who !== who || l.in < at); this.later.push({ who, in: at, feel }) }
  feelNow(who: PiBody, feel: Feel, then: Feel = 'wait', at = 1.8) { this.later = this.later.filter(l => l.who !== who); who.set(feel); this.soon(who, at, then) }
  /** The sweets you're thinking of taking. */
  lift(heap: number, n: number) { this.raised = [heap, n]; if (this.twin.feel === 'wait') this.twin.look = [(heap - (this.heaps - 1) / 2) * 0.8, -0.8] }
  /** Someone takes sweets off the top of a heap. The rules have already said yes. */
  take(from: Heaps, to: Heaps, mine: boolean) {
    const heap = heapOf(from, to), n = taken(from, to)
    for (const s of this.sweets) if (s.heap === heap && s.gone === undefined && s.i >= to[heap]) { s.gone = -(s.i - to[heap]) * 0.07; s.mine = mine }
    this.raised = [-1, 0]
    if (isEmpty(to)) { this.over(mine); return n }
    // The twin's face never fibs: it worries only when it really is losing.
    if (mine) { if (isCold(to)) { this.feelNow(this.twin, 'shock', 'think', 1); this.feelNow(this.pi, 'happy') } else { this.feelNow(this.twin, 'plot', 'think', 0.9); this.feelNow(this.pi, 'think') } }
    else if (isCold(to)) { this.feelNow(this.twin, 'tease'); this.feelNow(this.pi, 'oops') } else { this.feelNow(this.twin, 'cheeky'); this.feelNow(this.pi, 'aha', 'wait', 1.4) }
    return n
  }
  private over(mine: boolean) {
    this.won = mine; this.lost = 0; this.later = []; this.twin.crown = !mine
    if (mine) { this.twin.set('shock'); this.soon(this.twin, 0.7, 'fume'); this.pi.set('star'); this.soon(this.pi, 2.3, 'party') }
    else { this.twin.set('gloat'); this.pi.set('sad'); this.soon(this.pi, 2, 'love') }
  }
  override get resting() { return this.pi.calm && this.pi.since > 1 && !this.later.length && this.here > 1 }
  override update(dt: number) {
    this.here += dt; if (this.lost >= 0) this.lost += dt
    for (const l of this.later) l.in -= dt
    const due = this.later.filter(l => l.in <= 0); this.later = this.later.filter(l => l.in > 0); for (const l of due) l.who.set(l.feel)
    for (const s of this.sweets) if (s.gone !== undefined) s.gone += dt
    const calm = this.pi.calm, up = this.won && this.lost > 2.1, to = up ? MIDDLE : SIDE; this.twin.calm = calm
    this.spot = this.spot.map((x, i) => near(x, to[i], calm ? 60 : 5, dt)) as unknown as V3
    this.pi.yaw = up ? 0 : 0.42; this.pi.look = this.at ?? [0.5, -0.2]; this.pi.bright = up ? 1 : 0; this.twin.update(dt); this.pi.update(dt)
    for (let h = 0; h < this.heaps; h++) this.lifts[h] = near(this.lifts[h] ?? 0, this.raised[0] === h ? 1 : 0, calm ? 60 : 18, dt)
  }
  protected override aim(aspect: number) { this.lens.look([0, 1.42, 0], 0, 0.3, 8.3, 0.58, aspect) }
  protected override head(): V3 { return this.spot }
  private home(s: { heap: number; i: number }): V3 { const m = moundSpot(s.i); return [(s.heap - (this.heaps - 1) / 2) * 1.06 + (m.half - 2) * 0.155, 0.56 + m.row * 0.24, 0.62 + (s.heap % 2 ? 0.2 : 0)] }
  /** Where each heap is on the picture, from 0 to 1, for the buttons laid over it. */
  heapAt(h: number, aspect: number) { this.aim(aspect); const a = this.lens.see([(h - (this.heaps - 1) / 2) * 1.06, 0.72, 0.65]); return { x: a.x, y: a.y } }
  protected override solids(P: Pen) {
    const calm = this.pi.calm, T = calm ? 0 : this.pi.t
    P.draw('table', put(I, 0, 0.36, 0, 0, 0, 0, 0.62), this.dark ? '#e2cfe0' : WHITE)
    for (let h = 0; h < this.heaps; h++) P.draw('can', put(I, (h - (this.heaps - 1) / 2) * 1.06, 0.4, 0.62 + (h % 2 ? 0.2 : 0), 0, 0, 0, 0.46, 0.035, 0.46), WHITE, { shine: 0.3 })
    for (const s of this.sweets) {
      let [x, y, z] = this.home(s), size = 0.145
      const up = s.gone === undefined && this.raised[0] === s.heap && s.i >= this.sweets.filter(q => q.heap === s.heap && q.gone === undefined).length - this.raised[1]
      if (up) { y += 0.2 * this.lifts[s.heap]; x += calm ? 0 : Math.sin(T * 24 + s.i) * 0.012 }
      if (s.gone !== undefined) { const k = clamp(s.gone / 0.5, 0, 1), to: V3 = s.mine ? [0.2, 0.2, 2.4] : [SEAT[0], SEAT[1] - 0.45, SEAT[2] + 0.5]; if (k >= 1) continue; const e = ease(Math.max(0, k)); x = lerp(x, to[0], e); y = lerp(y, to[1], e) + Math.sin(e * Math.PI) * 0.7; z = lerp(z, to[2], e); size *= 1 - e * 0.5 }
      P.draw('egg', put(I, x, y, z, 0, 0, 0, size, size * 0.88, size), mix(rgb(s.col), rgb(WHITE), up ? 0.35 : 0.08), { shine: 0.55 })
    }
    // The twin drops in out of a puff of smoke. Beaten, it stamps, then whirls away over the hills.
    const come = calm ? 1 : clamp((this.here - 0.15) / 0.5, 0, 1), left = this.won ? (calm ? (this.lost > 2 ? 1 : 0) : clamp((this.lost - 2) / 0.9, 0, 1)) : 0, puff = (at: V3, t: number) => { if (t > 0 && t < 0.8 && !calm) for (let i = 0; i < 9; i++) { const a = i * 0.7, k = out(t / 0.8); P.draw('egg', put(I, at[0] + Math.cos(a) * k * 0.9, at[1] + Math.sin(a) * k * 0.75, at[2] + 0.4, 0, 0, 0, 0.26 * (1 - k) * (1 + (i % 3) * 0.3)), i % 2 ? '#f3d4f0' : '#d9bdf0', { shadow: false, glow: 0.3 }) } }
    puff(SEAT, this.here); if (this.won) puff(SEAT, this.lost - 1.95)
    if (come > 0 && left < 1) { const k = ease(left), s = (0.4 + 0.6 * out(come)) * (1 - k * 0.85); P.draw('can', put(I, SEAT[0], 0.45, SEAT[2], 0, 0, 0, 0.001), WHITE); this.twin.draw(P, put(I, SEAT[0] + k * 2.6, SEAT[1] + (1 - out(come)) * 1.6 + Math.sin(k * 2.2) * 1.5, SEAT[2] - k * 3, 0, k * 14, k * -0.8, s)) }
    this.pi.draw(P, put(I, ...this.spot, 0, 0, 0, this.won && this.lost > 2.1 ? near(0.62, 0.95, 4, this.lost - 2.1) : 0.62))
  }
}
