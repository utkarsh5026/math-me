import { word, type Ctx, type Mood } from './chaserArt'
import { archFar, archNear, rays } from './runArt'
import { DAY, GROUND, NIGHT, PI_SIZE, Runner, RunStrip, type Look, type MakeScene, type Palette } from './runStrip'
import { clamp } from './show/clock'
import { makeCanvas } from './show/stage'

/**
 * Sprint's strip: a race. Your best run is a see-through Pi in the far lane,
 * as far ahead or behind as its points were at this second. Every level
 * is an arch with its number to run through, and every other one a new place.
 */

/** How far apart the two run, in pixels, for a gap in points. Small gaps are easy to see, and a huge one stays on screen. */
export function spread(gap: number): number {
  if (!gap) return 0
  const g = Math.abs(gap)
  return Math.sign(gap) * (14 + (96 * g) / (g + 40))
}
/** Behind for this long, getting past is a big moment. Shorter than that you're just trading places. */
export const CHASE = 3

/** Just past the right edge of the widest strip, so an arch rolls in and never pops up. */
const AHEAD = 262

const PLACES: readonly { day: Palette; night: Palette }[] = [
  { day: DAY, night: NIGHT },
  { day: { sky: '#d8f6ff', far: '#ffe9b8', near: '#ffdb8f', grass: '#ffd07a', track: '#ffab91', edge: '#ea8568', prop: 'palm', leaf: '#4fc08d' }, night: { sky: '#44293f', far: '#5a4a4c', near: '#6e5742', grass: '#80653f', track: '#99533f', edge: '#743d2f', prop: 'palm', leaf: '#3f8a6a' } },
  { day: { sky: '#ffeaf4', far: '#ffcfe2', near: '#ffb5d2', grass: '#f79cc1', track: '#d9c4ff', edge: '#b698ea', prop: 'lolly', leaf: '#ff6f9f' }, night: { sky: '#3a2145', far: '#563058', near: '#6d3a63', grass: '#80416b', track: '#5f4a92', edge: '#483673', prop: 'lolly', leaf: '#b8447c' } },
  { day: { sky: '#fff0d6', far: '#ffd0a8', near: '#f7ae86', grass: '#ea966d', track: '#f7c96a', edge: '#d9a63c', prop: 'cactus', leaf: '#58b06a' }, night: { sky: '#40233c', far: '#643643', near: '#7a4240', grass: '#8a4e3e', track: '#8f6a2c', edge: '#6e501f', prop: 'cactus', leaf: '#3d7a4c' } },
  { day: { sky: '#e9e4ff', far: '#cfc3ff', near: '#b6a5fa', grass: '#a08cf0', track: '#a8e6d3', edge: '#76c9b1', prop: 'shroom', leaf: '#ff7f8f' }, night: { sky: '#3b2350', far: '#4a3a78', near: '#5c4a90', grass: '#6a56a2', track: '#2f7566', edge: '#22594d', prop: 'shroom', leaf: '#b04a6a' } },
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
  private leader = 0
  private behindFor = 0
  private rival: { mood: Mood; left: number } = { mood: 'ok', left: 0 }
  private proud = 0
  private readonly rivalRun = new Runner()
  private stride2 = 0
  /** Rays behind Pi after a big pass, 1 down to 0. */
  private glory = 0
  private gz = 0
  private gvz = 0
  private lv = 0
  private from: Palette | null = null
  private blend = 1
  private arches: { x: number; n: number; /** Seconds since Pi ran through it. */ through: number }[] = []
  private layer: HTMLCanvasElement | null = null
  protected override readonly trackTop = 66

  constructor(l: Look, tell?: (e: Tell) => void, dice?: () => number) { super(l, dice); this.tell = tell }

  override ghost(gap: number) {
    const was = this.gap
    if (gap === was) return
    this.gap = gap; this.dirty = true
    if (was === null) { this.lead = spread(gap); this.leader = Math.sign(gap); return }
    // It scored just now, back then: it leaps too.
    if (gap < was && !this.calm) { this.gvz = 190; this.rivalRun.kick(5) }
    const side = Math.sign(gap)
    if (side && side !== this.leader) {
      if (this.leader) { if (side > 0) this.pass(); else this.lose() }
      this.leader = side
    }
    // A tie isn't past it yet: the chase goes on.
    if (side > 0) this.behindFor = 0
  }
  private pass() {
    this.tell?.('passed')
    this.rival = { mood: 'shock', left: 1.2 }; this.proud = 1.2
    if (this.behindFor < CHASE) return
    // The wind of it spins the ghost right round, and the whole stand goes up.
    this.glory = 1; this.cheer = 1
    if (!this.calm) { this.rivalRun.flip(2, 0.7); this.gvz = 210 }
    this.bits.spray('paper', 26, (this.dist + 30) / 34, 0, 1.6, 2.6, ['#ff6b6b', '#ffc83d', '#22c493', '#6fd3ff', '#ff8fb8'], 0.14, 1.5, 2.5)
    this.bits.spray('star', 12, this.dist / 34, 0, 0.7, 3, ['#ffc83d', '#ff8fb8', '#6fd3ff', '#ffffff'], 0.17, 0.8)
  }
  private lose() { this.tell?.('overtaken'); this.rival = { mood: 'gotcha', left: 1 } }

  override level(n: number) {
    if (n === this.lv) return
    const was = this.lv
    if (was && placeOf(n) !== placeOf(was)) { this.from = this.dark ? placeOf(was).night : placeOf(was).day; this.blend = this.calm ? 1 : 0 }
    this.lv = n; this.dirty = true
    if (was && n > was && !this.calm) {
      // Levels can come faster than Pi runs: the newest arch replaces any it hasn't reached.
      const old = this.arches.find(a => a.through < 0)
      if (old) old.n = n; else this.arches.push({ x: this.dist + AHEAD, n, through: -1 })
    }
  }

  override get resting() { return super.resting && this.glory <= 0 && this.rival.left <= 0 && this.proud <= 0 && this.lead === spread(this.gap ?? 0) }

  protected override step(d: number) {
    super.step(d)
    if (this.glory > 0 && (this.glory -= d * 0.8) <= 0) { this.glory = 0; this.dirty = true }
    if ((this.gap ?? 0) < 0) this.behindFor += d
    if (this.rival.left > 0 && (this.rival.left -= d) <= 0) { this.rival = { mood: 'ok', left: 0 }; this.dirty = true }
    if (this.proud > 0 && (this.proud -= d) <= 0) { this.proud = 0; this.dirty = true }
    this.blend = Math.min(1, this.blend + d * 1.2)
    const to = spread(this.gap ?? 0), off = to - this.lead
    this.lead = Math.abs(off) < 0.5 ? to : this.lead + off * Math.min(1, d * 7)
    if (this.gvz || this.gz) { this.gz += this.gvz * d; this.gvz -= 900 * d; if (this.gz <= 0) { this.gz = this.gvz = 0; this.rivalRun.kick(-7) } }
    if (this.calm) this.rivalRun.still('stand')
    else {
      this.stride2 += d * 15
      this.rivalRun.step(d, this.gz > 0 ? 'star' : 'run', this.stride2, 0.9, this.gvz)
      if (this.rivalRun.spin >= Math.PI * 4 - 0.1) this.rivalRun.upright()
    }
    for (const a of this.arches) {
      if (a.through >= 0) a.through += d
      else if (a.x <= this.dist) {
        a.through = 0; this.cheer = Math.max(this.cheer, 0.7)
        this.bits.spray('paper', 14, a.x / 34, 0, 1.1, 2.2, ['#7b61ff', '#ff8fb8', '#ffc83d', '#ffffff'], 0.13, 1)
      }
    }
    this.arches = this.arches.filter(a => a.x > this.dist - 300)
  }

  protected override mood(): Mood { return this.trip <= 0 && this.proud > 0 ? 'gotcha' : super.mood() }
  protected override palette(): Palette {
    const p = placeOf(this.lv || 1), to = this.dark ? p.night : p.day, a = this.from
    if (!a || this.blend >= 1) return to
    const k = this.blend
    return { sky: mix(a.sky, to.sky, k), far: mix(a.far, to.far, k), near: mix(a.near, to.near, k), grass: mix(a.grass, to.grass, k), track: mix(a.track, to.track, k), edge: mix(a.edge, to.edge, k), prop: to.prop, leaf: to.leaf }
  }

  protected override sky(c: Ctx, hx: number) { if (this.glory > 0 && !this.calm) rays(c, hx, GROUND - 24, this.t, this.glory, this.dark ? '#ffd36b88' : '#fff3c2') }

  protected override behind(c: Ctx, w: number, hx: number) {
    for (const a of this.arches) archFar(c, hx + a.x - this.dist, this.trackTop, a.n, a.through < 0 ? 0 : Math.PI * 4 * (1 - Math.exp(-a.through * 3)), this.t * 3)
    if (this.gap === null) return
    // The line between the two lanes.
    c.fillStyle = '#ffffff88'; c.fillRect(-4, GROUND - 9, w + 8, 1.5)
    const x = hx - this.lead, lane = GROUND - 12
    c.fillStyle = '#2a1f5c1f'; c.beginPath(); c.ellipse(x, lane + 1, 14, 3, 0, 0, 7); c.fill()
    this.paintGhost(c, x, lane - this.gz)
  }
  protected override front(c: Ctx, _w: number, hx: number) {
    for (const a of this.arches) archNear(c, hx + a.x - this.dist, GROUND + 7, this.trackTop)
    if (this.glory <= 0) return
    // It keeps its distance in front of Pi, clear of its face.
    const k = 1 - this.glory, pop = this.calm ? 1 : k < 0.08 ? 0.3 + k * 13 : k < 0.18 ? 1.34 - (k - 0.08) * 3.4 : 1
    c.save(); c.translate(hx + 92, 50); c.rotate(this.calm ? 0 : -0.07 + Math.sin(this.t * 9) * 0.03); c.scale(pop, pop); c.globalAlpha = Math.min(1, this.glory * 5); word(c, 'PASSED!', 21, '#ffc83d'); c.restore()
  }

  /** Painted whole on its own small canvas first: see-through piece by piece, its arms would show through its body. */
  private paintGhost(c: Ctx, x: number, y: number) {
    const S = 96, R = 2, cv = (this.layer ??= makeCanvas(S * R, S * R)), g = cv.getContext('2d')
    if (!g) return
    g.setTransform(R, 0, 0, R, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, S, S)
    // It looks at you.
    this.runner(g, this.rivalRun, S / 2 + 8, S - 22, PI_SIZE * 0.92, this.rival.mood, { x: clamp(this.lead / 20, -1, 1) || 0.9, y: 0.3 }, 1, 0.9)
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#b9a8ff99'; g.fillRect(0, 0, S, S)
    c.save(); c.globalAlpha = 0.62; c.drawImage(cv, x - S / 2 - 8, y - S + 22, S, S); c.restore()
  }
}

export const sprintStrip: MakeScene = l => new SprintStrip(l)
