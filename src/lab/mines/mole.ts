import type { Pen } from '../../components/buddies/body'
import { near } from '../../components/buddies/body'
import { clamp, ease, lerp, out } from '../../components/show/clock'
import { I, put, rgb, type Mat, type Mood, type V3 } from '../../components/show/solid3d'
import { NEVER_AT, type Look } from './kinds'
import type { Tell } from './round'
import { SolidShow } from './solid'
import type { Tile } from './show'
import ownUrl from './minesMole.bin?url'
import { loadBits } from './solid'

/**
 * Mole's garden. You tap, and the mole does the digging: it runs along under
 * the turf and pushes each sod up with its head, one after another. It only
 * ever comes up where a lid is going anyway, and between digs it watches the
 * cell you touched last from its hill.
 */
export const loadMole = () => loadBits(ownUrl)
const WHITE = '#ffffff', INK = '#3b2857', FLAT = { shadow: false } as const
const HILL: V3 = [-2.15, -4.35, 0.25], BASKET: V3 = [1.95, -4.05, 0.1]
/** The sun comes up low over the left of the garden. In the dark theme it is the last of the evening, with the lamp on. */
const DAWN: Mood = { sun: [1.12, 0.92, 0.6], sky: [0.5, 0.58, 0.6], floor: [0.34, 0.42, 0.26], top: rgb('#cfe9b0'), low: rgb('#a9d77c'), light: [-1.0, 0.55, 0.72] }
const EVE: Mood = { sun: [0.72, 0.42, 0.34], sky: [0.42, 0.4, 0.46], floor: [0.3, 0.28, 0.26], top: rgb('#6a7a4a'), low: rgb('#58703f'), light: [-1.0, 0.45, 0.62], lamps: [{ at: [3.1, -3.3, 1.8], colour: [1.0, 0.62, 0.26], reach: 6 }, { at: [-3.2, -3.2, 2.2], colour: [0.8, 0.5, 0.24], reach: 5 }] }

export class MoleGarden extends SolidShow {
  protected readonly falls = 'back' as const
  protected readonly lidName = 'mSod'
  protected readonly crumbCols = ['#8a5a3c', '#a87450', '#6e4630', '#8fcf5f', '#8a5a3c', '#b98a62'] as const
  protected readonly plate = '#f7e3bf'
  protected readonly bare = '#c08f63'
  private look: Look = 'wait'; private since = 0; private up = 1; private lx = 0; private ly = 0.4; private back = NEVER_AT

  protected override greet() { this.set('wait'); this.up = 1; this.back = NEVER_AT }
  private set(l: Look) { this.look = l; this.since = 0 }
  protected override told(t: Tell) {
    if (t.k === 'open') { const end = Math.max(...t.cells.map(i => this.tiles[i].go + this.tiles[i].dur)); if (!t.lucky) { this.back = end + 0.06; this.set('dig') } else this.set('huh') }
    else if (t.k === 'boom') this.set('scared')
    else if (t.k === 'flag') this.set('nod')
  }
  protected override bang() { super.bang(this.tiles[this.eye]); this.set('dizzy') }
  protected override cheer() { this.set('party') }
  protected override move(d: number) {
    this.since += d
    // Down in the tunnel while it digs, and back up on its hill once the last lid is gone.
    const under = this.look === 'dig' && this.now < this.back
    this.up = this.calm ? 1 : near(this.up, under ? 0 : 1, under ? 34 : 15, d)
    if (this.look === 'dig' && !under && this.since > 0.2) this.set(this.size > 0.5 ? 'proud' : 'glad')
    const rest = { glad: 0.9, proud: 1.3, nod: 0.6, huh: 1.5, dizzy: 2.2 } as Partial<Record<Look, number>>
    if (this.since > (rest[this.look] ?? 99)) this.set('wait')
    const at = this.watched(), to = at ? [clamp((at[0] - HILL[0]) / 4, -1, 1), clamp((at[1] - HILL[1]) / 6, 0.1, 1)] : [this.calm ? 0.2 : Math.sin(this.now * 0.5) * 0.7, 0.45]
    this.lx = near(this.lx, to[0], 9, d); this.ly = near(this.ly, to[1], 9, d)
  }
  private get size() { return Math.max(0, ...this.tiles.map(q => (this.now - q.go < 0.8 ? q.size : 0))) }
  protected keep(n: number) { const a = n * 2.4, r = 0.11 * Math.sqrt(n) * 1.25; return { at: [BASKET[0] + Math.cos(a) * r * 1.2, BASKET[1] + 0.25 + Math.sin(a) * r * 0.8, BASKET[2] + 0.95 + (n % 4) * 0.1] as V3, rz: a, s: 0.78 } }
  protected mood(): Mood { return this.dark ? EVE : DAWN }

  protected world(P: Pen) {
    const T = this.calm ? 0 : this.now
    P.draw('mLawn', I)
    for (const k of [-1, 1]) { P.draw('mPlankV', put(I, k * 3.72, 1.05, 0.14), WHITE); P.draw('mPlankH', put(I, 0, 1.05 + k * 3.72, 0.18), WHITE) }
    // Flowers in the grass round the bed, nodding.
    FLOWERS.forEach(([x, y, r, kind], i) => { const b = put(I, x, y, 0.2, 0.25 + Math.sin(T * 1.3 + i) * 0.12, Math.sin(T * 1.1 + i * 2) * 0.14, i, r); P.draw(kind ? 'mClover' : 'mDaisy', b, kind === 2 ? '#ffffff' : WHITE) })
    P.draw('mStone0', put(I, 0.05, -4.75, 0.1, 0, 0, 0.3)); P.draw('mStone1', put(I, 0.35, -3.55, 0.08, 0, 0, 1.2, 0.8)); P.draw('mStone1', put(I, -0.5, -3.95, 0.05, 0, 0, 0.1, 0.55))
    // The basket, tipped towards you so you can see into it.
    const B = put(I, ...BASKET, 0.85, 0, 0, 1.18); P.draw('mBasket', B); P.draw('mHandle', put(B, 0, 0.6, -0.1, -0.5))
    P.draw('mCan', put(I, 3.25, -4.85, 0.5, 0.5, 0.5, -0.05, 0.92))
    const H = put(I, ...HILL, 0.75, 0, 0, 1.06); P.draw('mHill', H)
    const sink = (1 - this.up) * 1.25, J = this.look === 'party' && !this.calm ? Math.abs(Math.sin(this.since * 7)) * 0.5 : this.look === 'glad' && !this.calm ? Math.abs(Math.sin(this.since * 8)) * 0.22 * Math.exp(-this.since * 2) : 0
    if (this.up > 0.04) this.mole(P, put(I, HILL[0], HILL[1] + 0.92 - sink + J, HILL[2] + 0.72 - sink * 0.35, 0.08, this.lx * 0.3, this.calm ? 0 : Math.sin(T * 1.6) * 0.03 + (this.look === 'huh' ? 0.16 : 0), 0.95), this.look, true)
    // The mole under the lids: up with each sod, and straight back down.
    if (!this.calm) for (const q of this.tiles) if (q.c.s === 'open' && !q.plain) {
      const a = (this.now - q.go) / q.dur; if (a <= 0 || a >= 0.86) continue
      if (a < 0.2) continue
      const u = a < 0.42 ? out((a - 0.2) / 0.22) : 1 - ease((a - 0.42) / 0.44); if (u < 0.05) continue
      this.mole(P, put(I, q.x, q.y - 0.02, (-0.75 + u * 0.8) * this.s, -0.35, 0, 0, this.s * 0.62 * (0.7 + 0.3 * u)), 'dig', false)
    }
  }
  /** Grass on every sod, and a daisy on every fifth in an even pattern, so nobody takes one for a sign. */
  protected override trim(P: Pen, q: Tile, m: Mat) {
    P.draw('mBlades', put(m, 0, 0, 0, 0, 0, (q.i % 4) * (Math.PI / 2)), WHITE, { shadow: false })
    const x = q.i % this.seen.w, y = Math.floor(q.i / this.seen.w)
    if ((x + y * 2) % 5 === 1) P.draw('mDaisy', put(m, 0.2, 0.2, 0.35, this.calm ? 0 : Math.sin(this.now * 1.4 + q.i) * 0.13, 0, q.i, 0.95), WHITE)
  }
  private mole(P: Pen, m: Mat, look: Look, whole: boolean) {
    const T = this.calm ? 0 : this.now, t = this.since, talk = look === 'party' ? Math.sin(T * 12) * 0.1 : 0
    P.draw('mMole', m, WHITE)
    if (whole) P.draw('mScarf', put(m, 0, -0.42, 0, 0.1, 0, 0, 1.02, 1, 1))
    const sniff = this.calm ? 0 : Math.max(0, Math.sin(T * 1.9)) ** 8 * Math.sin(T * 40) * 0.02
    P.draw('mNose', put(m, 0, -0.03 + sniff, 0.655), WHITE)
    const G = put(m, 0, 0.13 - (look === 'huh' ? 0.05 : 0), 0.475, 0, 0, look === 'dizzy' ? 0.2 : 0)
    for (const k of [-1, 1]) {
      const e = put(G, k * 0.2, 0, -0.03), blink = !this.calm && T % 3.3 < 0.1
      if (look === 'dizzy') P.draw('swirl', put(e, 0, 0, 0.05, 0, 0, -T * 5 * k, 0.11), WHITE, FLAT)
      else if (look === 'party' || look === 'glad' || look === 'proud' || look === 'dig' || blink) P.draw('shut', put(e, 0, look === 'wait' ? -0.01 : 0.01, 0.05, 0, 0, look === 'wait' ? 0 : Math.PI, 0.1, 0.11, 0.09), INK, FLAT)
      else {
        const big = look === 'scared' ? 1.25 : 1, x = this.lx * 0.035, y = (this.ly - 0.3) * 0.04
        P.draw('orb', put(e, 0, 0, 0.0, 0, 0, 0, 0.13 * big, 0.14 * big, 0.06), WHITE, FLAT); P.draw('orb', put(e, x, y, 0.035, 0, 0, 0, 0.09, 0.1, 0.045), INK, FLAT)
        P.draw('bead', put(e, x - 0.03, y + 0.04, 0.075, 0, 0, 0, 0.034), WHITE, { glow: 1, shadow: false }); P.draw('bead', put(e, x + 0.032, y - 0.035, 0.078, 0, 0, 0, 0.016), WHITE, { glow: 1, shadow: false })
      }
      P.draw('blush', put(m, k * 0.4, -0.1, 0.33, 0, k * 0.85, 0, 0.11, 0.075, 0.012), '#ff8fb0', { shine: -1, glow: 0.7, shadow: false, alpha: 0.8 })
    }
    P.draw('mSpecs', put(G, 0, 0, 0.06), WHITE, FLAT)
    const M = put(m, 0, -0.235, 0.625, 0.3)
    if (look === 'scared') P.draw('egg', put(M, 0, 0, 0, 0, 0, 0, 0.045, 0.055, 0.02), '#8f3a5c', FLAT)
    else if (look === 'party' || look === 'proud' || look === 'dig' || look === 'glad') P.draw('laugh', put(M, 0, 0.03, 0, 0, 0, 0, 0.085 + talk * 0.1, 0.085 + talk * 0.15, 0.06), WHITE, FLAT)
    else P.draw(look === 'dizzy' ? 'wavy' : 'smile', put(M, 0, 0.035, 0, 0, 0, 0, 0.065), '#7c3d62', FLAT)
    // Paws: on the edge of its hill, up in the air, or holding up the sod.
    for (const k of [-1, 1]) {
      const up = look === 'dig' ? 1 : look === 'party' ? 0.75 + Math.sin(T * 14 + k) * 0.25 : look === 'huh' ? 0.5 : look === 'nod' ? (k > 0 ? 1 - ease(clamp(t / 0.5, 0, 1)) : 0) : 0
      P.draw('mPaw', put(m, k * lerp(0.52, look === 'dig' ? 0.42 : 0.66, up), lerp(-0.5, look === 'dig' ? 0.3 : 0.12, up), lerp(0.42, look === 'dig' ? 0.62 : 0.3, up), look === 'dig' ? 0.7 : 0, 0, k * lerp(0.1, -0.35, up), k * 1.05, 1.05, 1.05), WHITE)
    }
  }
}
/** Across, up, how big, and what: a daisy, a clover. */
const FLOWERS: readonly (readonly [number, number, number, 0 | 1 | 2])[] = [[-3.75, -3.2, 1.3, 0], [-3.4, -4.95, 1.1, 0], [-3.72, -4.4, 1.2, 1], [-0.95, -5.05, 1.2, 0], [-0.6, -3.2, 0.9, 1], [0.95, -3.15, 1.1, 0], [1.1, -5.05, 1.3, 1], [3.7, -3.2, 1.2, 0], [3.3, -3.35, 0.9, 1], [-1.2, -3.1, 0.9, 0], [2.5, -5.15, 1.0, 0], [0.55, -4.2, 0.9, 1]]
