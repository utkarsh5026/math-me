import { near, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { clamp } from '../../components/show/clock'
import { I, put, rgb, spotOf, type Finish, type Mat, type Mood, type Solid, type V3 } from '../../components/show/solid3d'
import type { Tell } from './round'
import { loadBits, SolidShow } from './solid'
import type { Tile } from './show'
import ownUrl from './minesCave.bin?url'

/**
 * The honeycomb mine: a wall of crunchy honeycomb in a warm cave, lit by what
 * grows there. What you break falls down the wall. Pi stands at the foot of it
 * in a helmet, looks where you last touched, and keeps the sweets in a cart.
 */
export const loadCave = () => loadBits(ownUrl)
const WHITE = '#ffffff'
const CART: V3 = [1.75, -4.92, 0.3], PI_AT: V3 = [-1.45, -3.98, 0.7], BIG = 0.86
const ROSE = '#ff9fc4', MINT = '#8fe6cf', GOLD = '#ffd27a', LILAC = '#cdb0ff'
/** Across, up, out, lean, size, kind and colour of each clump of rock candy. */
const ROCKS: readonly (readonly [number, number, number, number, number, 0 | 1 | 2, string])[] = [
  [-3.35, -4.75, -0.5, 0.25, 1.35, 0, ROSE], [3.55, -4.8, -0.6, -0.3, 1.25, 2, MINT], [0.35, -4.8, -0.9, 0, 0.95, 1, LILAC], [-2.5, -4.75, -1.1, 0.1, 0.8, 1, GOLD], [-0.45, -4.85, -1.2, -0.15, 0.6, 2, ROSE],
]

export class HoneycombMine extends SolidShow {
  protected readonly falls = 'down' as const
  protected readonly lidName = 'mComb'
  protected readonly crumbCols = ['#f6b048', '#ffd486', '#e2912f', '#ffe6b0', '#f6b048', '#ffc76a'] as const
  protected readonly plate = '#fff3de'
  protected readonly bare = '#e2b88e'
  readonly body = new PiBody()
  private glow = 1; private joy = 0; private settle = 0
  private feel: Feel = 'wait'; private turn = 0

  constructor(...a: ConstructorParameters<typeof SolidShow>) { super(...a); this.body.led = true; this.body.room = 0; this.body.hat = 1.05; this.body.home = [0, 0, 0]; this.act('wait') }
  private act(f: Feel, secs = 99) { this.feel = f; this.body.set(f); this.settle = secs }
  protected override greet() { this.act('wait'); this.joy = 0 }
  protected override told(t: Tell) {
    if (t.k === 'open') { if (t.lucky) this.act('think', 1.3); else if (t.won) this.act('aha', 9); else if (t.streak >= 5) this.act(t.streak % 5 ? 'happy' : 'star', 1.1); else if (t.cells.length > 4) this.act('happy', 0.9) }
    else if (t.k === 'boom') this.act('shock', 9)
  }
  protected override bang(q: Tile) { super.bang(q); this.act(this.seen.over === 'lost' ? 'sad' : 'oops', this.seen.over === 'lost' ? 99 : 1.6) }
  protected override cheer() { this.act('party'); this.joy = 0.001 }
  protected override move(d: number) {
    const b = this.body; b.calm = this.calm; this.settle -= d; if (this.settle < 0 && this.feel !== 'wait') this.act('wait')
    const at = this.watched(), lx = at ? clamp((at[0] - PI_AT[0]) / 4, -0.9, 0.9) : 0, ly = at ? 0.9 : 0.2
    b.look = [lx, ly]; this.turn = near(this.turn, this.feel === 'party' ? 0 : lx * 0.5, 7, d); b.yaw = this.turn; b.update(d)
    if (this.joy) this.joy += d
    // Light flares a little with every dig, wherever it was.
    const fresh = Math.max(0, ...this.tiles.map(q => (this.now >= q.go && this.now - q.go < 0.4 ? 1 - (this.now - q.go) / 0.4 : 0))); this.glow = near(this.glow, 1 + fresh * 0.35 + (this.joy ? 0.4 : 0), 10, d)
  }
  protected keep(n: number) { const a = n * 2.4, r = 0.17 * Math.sqrt(n); return { at: [CART[0] + Math.cos(a) * r * 1.35, CART[1] + 1.18 + (n % 5) * 0.045, CART[2] + Math.sin(a) * r * 0.6 + 0.12] as V3, rz: a, s: 0.72 } }
  protected mood(): Mood {
    const g = this.glow, f = this.calm ? 1 : 1 + Math.sin(this.now * 7.3) * 0.02 + Math.sin(this.now * 11.9) * 0.015, k = this.dark ? 0.8 : 1
    return {
      // No sun down here: the key light is only strong enough to throw a shadow. The rest comes from the lantern and the rock candy.
      sun: [0.72 * k, 0.6 * k, 0.5 * k], sky: [0.5 * k, 0.4 * k, 0.42 * k], floor: [0.5 * k, 0.33 * k, 0.28 * k], top: rgb('#5a3226'), low: rgb('#6e4030'), light: [0.55, 0.8, 1.15],
      lamps: [{ at: [0.2, -3.1, 1.9], colour: [1.1 * f * g, 0.7 * f * g, 0.32 * f * g], reach: 8.5 }, { at: [-3.6, -3.6, 0.6], colour: [0.62 * g, 0.26 * g, 0.42 * g], reach: 3.4 }, { at: [3.5, -3.5, 0.6], colour: [0.2 * g, 0.62 * g, 0.5 * g], reach: 3.8 }, { at: [-0.9, -3.4, 3.2], colour: [0.42, 0.4, 0.42], reach: 4 }],
    }
  }
  protected world(P: Pen) {
    const T = this.calm ? 0 : this.now
    P.draw('mCave', I); P.draw('mGround', I); P.draw('mRail', put(I, 0, -4.98, CART[2]))
    for (const k of [-1, 1]) { P.draw('mPost', put(I, k * 3.74, 0.85, 0.2), WHITE); for (const y of [-2.2, 4.1]) P.draw('mPeg', put(I, k * 3.74, y, 0.42), WHITE) }
    P.draw('mLintel', put(I, 0, 4.78, 0.24)); P.draw('mLintel', put(I, 0, -2.66, 0.2, 0, 0, Math.PI, 1, 0.9, 1))
    for (const [x, y, z, r, s, kind, c] of ROCKS) { const tw = 0.34 + Math.sin(T * 1.6 + x * 3) * 0.1 + (this.glow - 1) * 0.6; P.draw(`mRock${kind}`, put(I, x, y, z, 0.35, 0, r, s), c, { shine: 1, glow: tw, glass: true }) }
    // The lantern swings from the beam under the board, clear of every cell.
    const L = put(I, 0.18, -2.72, 0.5, 0, 0, Math.sin(T * 1.2) * 0.09); P.draw('mLamp', put(L, 0, -0.48, 0, 0, 0, 0, 1.25)); P.draw('mGlass', put(L, 0, -0.48, 0, 0, 0, 0, 1.25), '#ffe9a8', { glow: 1, shadow: false })
    // The cart, which rattles with every sweet that lands in it.
    const C = put(I, CART[0], CART[1] + (this.calm ? 0 : Math.abs(Math.sin(T * 9)) * 0.02 * (this.joy ? 1 : 0)), CART[2]); P.draw('mCart', C)
    for (const x of [-0.58, 0.58]) P.draw('mWheel', put(C, x, 0.25, 0.46), WHITE)
    // Honeycomb that fell: a few lumps on the ground, always the same ones.
    for (const [x, y, z, r, s] of LUMPS) P.draw('mCrumb', put(I, x, y, z, r, r * 2, 0, s), '#f6b048')
    // Pi's helmet goes wherever its hood goes.
    const pen: Pen = { draw: (s: Solid, m: Mat, c?: V3 | string, f?: Finish) => { P.draw(s, m, c, f); if (s === 'hood') { const h = put(m, 0, 0.53, -0.02, -0.1); P.draw('hardhat', h, '#ffffff'); const l = put(h, 0, 0.2, 0.36, -0.25); P.draw('orb', put(l, 0, 0, 0, 0, 0, 0, 0.1, 0.1, 0.05), '#fff0d8', { shine: 0.8, shadow: false }); P.draw('bead', put(l, 0, 0, 0.035, 0, 0, 0, 0.07, 0.07, 0.03), '#fffbe0', { glow: 1, shadow: false }) } } }
    this.body.draw(pen, put(I, ...PI_AT, 0, 0, 0, BIG))
  }
  /** Where Pi's head is, for a page that wants to know. */
  get head(): V3 { return spotOf(put(I, ...PI_AT), ...this.body.at) }
}
const LUMPS = [[-2.9, -4.85, 1.1, 0.4, 0.34], [-2.62, -4.88, 1.35, 1.2, 0.2], [0.2, -4.84, 0.9, 2.1, 0.28], [0.47, -4.88, 1.2, 0.7, 0.16], [3.2, -4.85, 1.2, 1.7, 0.3], [-0.35, -4.9, 1.4, 2.9, 0.15]] as const
