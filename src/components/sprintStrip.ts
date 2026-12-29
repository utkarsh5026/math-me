import { drawPi, line, type Ctx, type Mood } from './chaserArt'
import { DAY, GROUND, NIGHT, PI_SIZE, RunStrip, type Look, type MakeScene, type Palette } from './runStrip'
import { clamp } from './show/clock'
import { makeCanvas } from './show/stage'

/**
 * Sprint's strip: a race. Your best run is a see-through Pi in the far lane,
 * as far ahead or behind as its points were at this second. Every level
 * passes a board with its number, and every other level is a new place.
 */

/** How far apart the two run, in pixels, for a gap in points. Small gaps are easy to see, and a huge one stays on screen. */
export function spread(gap: number): number {
  if (!gap) return 0
  const g = Math.abs(gap)
  return Math.sign(gap) * (14 + (96 * g) / (g + 40))
}
/** Behind for this long, getting past is a big moment. Shorter than that you're just trading places. */
export const CHASE = 3

/** Just past the right edge of the widest strip, so a sign rolls in and never pops up. */
const AHEAD = 262

const PLACES: readonly { day: Palette; night: Palette }[] = [
  { day: DAY, night: NIGHT },
  { day: { sky: '#d8f6ff', far: '#ffe9b8', near: '#ffdb8f', grass: '#ffd07a', track: '#ffab91', edge: '#ea8568' }, night: { sky: '#2d2a4d', far: '#5a4a4c', near: '#6e5742', grass: '#80653f', track: '#99533f', edge: '#743d2f' } },
  { day: { sky: '#ffeaf4', far: '#ffcfe2', near: '#ffb5d2', grass: '#f79cc1', track: '#d9c4ff', edge: '#b698ea' }, night: { sky: '#3a2145', far: '#563058', near: '#6d3a63', grass: '#80416b', track: '#5f4a92', edge: '#483673' } },
  { day: { sky: '#fff0d6', far: '#ffd0a8', near: '#f7ae86', grass: '#ea966d', track: '#f7c96a', edge: '#d9a63c' }, night: { sky: '#40233c', far: '#643643', near: '#7a4240', grass: '#8a4e3e', track: '#8f6a2c', edge: '#6e501f' } },
  { day: { sky: '#e9e4ff', far: '#cfc3ff', near: '#b6a5fa', grass: '#a08cf0', track: '#a8e6d3', edge: '#76c9b1' }, night: { sky: '#31234f', far: '#4a3a78', near: '#5c4a90', grass: '#6a56a2', track: '#2f7566', edge: '#22594d' } },
]
const placeOf = (level: number) => PLACES[clamp(Math.floor((level - 1) / 2), 0, PLACES.length - 1)]
const mix = (a: string, b: string, k: number) => {
  const n = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  return `rgb(${[1, 3, 5].map(i => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k)).join(',')})`
}

export type Tell = 'passed' | 'overtaken'

export class SprintStrip extends RunStrip {
  /** Points ahead of the ghost, or null with nobody to race. */
  gap: number | null = null
  /** Pixels Pi is ahead of the ghost on screen. */
  lead = 0
  private readonly tell?: (e: Tell) => void
  /** Who was in front last: 1 is you. */
  private front = 0
  private behindFor = 0
  private rival: { mood: Mood; left: number } = { mood: 'ok', left: 0 }
  private proud = 0
  private gz = 0
  private gvz = 0
  private lv = 0
  private from: Palette | null = null
  private blend = 1
  private signs: { x: number; n: number }[] = []
  private layer: HTMLCanvasElement | null = null
  protected override readonly trackTop = 66

  constructor(l: Look, tell?: (e: Tell) => void, dice?: () => number) { super(l, dice); this.tell = tell }

  override ghost(gap: number) {
    const was = this.gap
    if (gap === was) return
    this.gap = gap; this.dirty = true
    if (was === null) { this.lead = spread(gap); this.front = Math.sign(gap); return }
    // It scored just now, back then: it leaps too.
    if (gap < was && !this.calm) this.gvz = 190
    const side = Math.sign(gap)
    if (side && side !== this.front) {
      if (this.front) { if (side > 0) this.pass(); else this.lose() }
      this.front = side
    }
    // A tie isn't past it yet: the chase goes on.
    if (side > 0) this.behindFor = 0
  }
  private pass() {
    this.tell?.('passed')
    this.rival = { mood: 'shock', left: 1.2 }; this.proud = 1.2
    if (this.behindFor < CHASE) return
    // It stays with the ground, so it starts well ahead and is gone before it reaches Pi.
    this.bits.shout('PASSED!', (this.dist + 165) / 34, 0, 1.1, 22, '#ffc83d', 0.9)
    this.bits.spray('star', 12, this.dist / 34, 0, 0.7, 3, ['#ffc83d', '#ff8fb8', '#6fd3ff', '#ffffff'], 0.17, 0.8)
  }
  private lose() { this.tell?.('overtaken'); this.rival = { mood: 'gotcha', left: 1 } }

  override level(n: number) {
    if (n === this.lv) return
    const was = this.lv
    if (was && placeOf(n) !== placeOf(was)) { this.from = this.dark ? placeOf(was).night : placeOf(was).day; this.blend = this.calm ? 1 : 0 }
    this.lv = n; this.dirty = true
    if (was && n > was && !this.calm) this.signs = [...this.signs.slice(-2), { x: this.dist + AHEAD, n }]
  }

  override get resting() { return super.resting && this.rival.left <= 0 && this.proud <= 0 && this.lead === spread(this.gap ?? 0) }

  protected override step(d: number) {
    super.step(d)
    if ((this.gap ?? 0) < 0) this.behindFor += d
    if (this.rival.left > 0 && (this.rival.left -= d) <= 0) { this.rival = { mood: 'ok', left: 0 }; this.dirty = true }
    if (this.proud > 0 && (this.proud -= d) <= 0) { this.proud = 0; this.dirty = true }
    this.blend = Math.min(1, this.blend + d * 1.2)
    const to = spread(this.gap ?? 0), off = to - this.lead
    this.lead = Math.abs(off) < 0.5 ? to : this.lead + off * Math.min(1, d * 7)
    if (this.gvz || this.gz) { this.gz += this.gvz * d; this.gvz -= 900 * d; if (this.gz <= 0) this.gz = this.gvz = 0 }
    this.signs = this.signs.filter(s => s.x > this.dist - 300)
  }

  protected override mood(): Mood { return this.trip <= 0 && this.proud > 0 ? 'gotcha' : super.mood() }
  protected override palette(): Palette {
    const p = placeOf(this.lv || 1), to = this.dark ? p.night : p.day, a = this.from
    if (!a || this.blend >= 1) return to
    const k = this.blend
    return { sky: mix(a.sky, to.sky, k), far: mix(a.far, to.far, k), near: mix(a.near, to.near, k), grass: mix(a.grass, to.grass, k), track: mix(a.track, to.track, k), edge: mix(a.edge, to.edge, k) }
  }

  protected override behind(c: Ctx, w: number, hx: number) {
    for (const s of this.signs) this.sign(c, hx + s.x - this.dist, s.n)
    if (this.gap === null) return
    // The line between the two lanes.
    c.fillStyle = '#ffffff88'; c.fillRect(0, GROUND - 9, w, 1.5)
    const x = hx - this.lead, lane = GROUND - 12
    c.fillStyle = '#2a1f5c1f'; c.beginPath(); c.ellipse(x, lane + 1, 14, 3, 0, 0, 7); c.fill()
    this.paintGhost(c, x, lane - this.gz)
  }

  /** Painted whole on its own small canvas first: see-through piece by piece, its arms would show through its body. */
  private paintGhost(c: Ctx, x: number, y: number) {
    const S = 72, R = 2, cv = (this.layer ??= makeCanvas(S * R, S * R)), g = cv.getContext('2d')
    if (!g) return
    g.setTransform(R, 0, 0, R, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, S, S)
    const run = this.calm ? 0 : Math.sin(this.t * 13)
    g.save(); g.translate(S / 2, S - 8); g.rotate(this.calm ? 0 : 0.1); g.scale(PI_SIZE * 0.92, PI_SIZE * 0.92)
    // It looks at you.
    drawPi(g, { mood: this.rival.mood, look: { x: clamp(this.lead / 20, -1, 1) || 0.9, y: 0.3 }, t: this.t, kick: this.gz ? 1 : run, up: this.gz ? 0.8 : 0, swing: run * 0.8 })
    g.restore()
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#b9a8ff99'; g.fillRect(0, 0, S, S)
    c.save(); c.globalAlpha = 0.62; c.drawImage(cv, x - S / 2, y - S + 8, S, S); c.restore()
  }

  private sign(c: Ctx, x: number, n: number) {
    if (x < -30) return
    const y = this.trackTop
    line(c, 3.5, '#7b61ff', () => { c.moveTo(x, y); c.lineTo(x, y - 16) })
    c.fillStyle = '#5a3fd6'; c.beginPath(); c.roundRect(x - 15, y - 33, 30, 20, 6); c.fill()
    c.fillStyle = '#7b61ff'; c.beginPath(); c.roundRect(x - 15, y - 35, 30, 20, 6); c.fill()
    c.fillStyle = '#fff'; c.font = '700 14px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), x, y - 24.5)
  }
}

export const sprintStrip: MakeScene = l => new SprintStrip(l)
