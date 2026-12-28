/**
 * Cut's falls: what happens to the canes a cut brings down. This only stages
 * what src/lib/cut.ts already decided (which canes come off); it never
 * decides anything.
 *
 * Each cane is its own stiff rod with its own push and its own spin. Gravity
 * pulls it, it hits the frosting, bounces, and slides to a stop, and then it
 * sinks into the frosting and is gone. Some canes come down end first, steep
 * and fast, and stick in the cake upside down for a moment, but only where no
 * standing cane is near, so a fallen cane never sits on one you need to see
 * (the board also draws every fallen cane behind the standing ones).
 *
 * Every fall gets its own seed, so no two falls look alike, even the same cut
 * made twice. A fall holds at most MAX_BITS pieces (canes and crumbs of
 * frosting), and everything has left the board by LIFE seconds.
 */
import { GROUND, has, type Drawing } from './cut'
import { seeded, type Rng } from './rng'

/** Seconds the scissors take to close, then the freeze before the canes let go (the hit). */
export const SNIP = 0.11
export const FREEZE = 0.06
/** When the canes let go, after the snip and the freeze. */
export const LETGO = SNIP + FREEZE
/** Seconds from the snip until every piece of the fall has left the board. */
export const LIFE = 2.2
/** The most pieces one fall draws: canes plus crumbs. */
export const MAX_BITS = 60
/** The top of the frosting, where canes land. A cane is RADIUS thick each side of its middle line. */
export const FLOOR = GROUND - 4
export const RADIUS = 7
/** A stuck cane may not come closer than this to a standing cane (middle line to middle line). */
export const CLEAR = 30

const G = 1500
const STEP = 1 / 120
const BOUNCE = 0.38
const FRICTION = 0.55
/** How long a stuck cane stays up, then how long it takes to sink. */
const HOLD = 0.75
const SINK = 0.4
/** How long a cane lies on the frosting before it sinks away, and the latest it may start sinking. */
const REST = 0.35
const LAST_SINK = LIFE - SINK - 0.05

export type CanePhase = 'wait' | 'fly' | 'stuck' | 'sink' | 'gone'

export type Cane = {
  /** The stick it was in the drawing. */
  i: number
  len: number
  /** Its middle and its angle (radians, from end a to end b), as drawn now. */
  x: number
  y: number
  a: number
  vx: number
  vy: number
  /** Spin, radians a second. */
  w: number
  /** Seconds after LETGO before this cane moves: the cut one first, then the rest. */
  delay: number
  phase: CanePhase
  /** How far into the frosting it has sunk, 0 to 1, and how see-through it is (1 is solid). */
  sunk: number
  alpha: number
  /** Times it has hit the frosting. */
  hits: number
  /** When it came to rest or stuck, in seconds since the snip. */
  since: number
  /** A stuck cane rocks on its buried end: the swing left, in radians. */
  rock: number
  /** Where this cane's underside meets the frosting: the frosting top, or lower for a cane that started in it. */
  floor: number
}

export type Crumb = { x: number; y: number; vx: number; vy: number; life: number; age: number; tone: number }

/** Something to hear: a cane landing (how hard, 0 to 1, and how long it is) or sticking in the cake. */
export type FallEvent = { kind: 'land' | 'stick'; i: number; hard: number; len: number }

export type Fall = {
  canes: Cane[]
  crumbs: Crumb[]
  /** Seconds since the snip. */
  t: number
  /** Where the standing canes are, as segments, so none is ever covered by a stuck one. */
  standing: Seg[]
  rng: Rng
}

type Seg = { ax: number; ay: number; bx: number; by: number }

const ends = (c: Pick<Cane, 'x' | 'y' | 'a' | 'len'>) => {
  const dx = (Math.cos(c.a) * c.len) / 2, dy = (Math.sin(c.a) * c.len) / 2
  return [{ x: c.x - dx, y: c.y - dy }, { x: c.x + dx, y: c.y + dy }]
}

/** The distance from point p to segment s. */
export function toSeg(px: number, py: number, s: Seg): number {
  const ux = s.bx - s.ax, uy = s.by - s.ay, l2 = ux * ux + uy * uy
  const k = l2 ? Math.max(0, Math.min(1, ((px - s.ax) * ux + (py - s.ay) * uy) / l2)) : 0
  return Math.hypot(px - (s.ax + k * ux), py - (s.ay + k * uy))
}

/** The closest two segments come to each other (0 if they cross). */
export function segGap(p: Seg, q: Seg): number {
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const P1 = { x: p.ax, y: p.ay }, P2 = { x: p.bx, y: p.by }, Q1 = { x: q.ax, y: q.ay }, Q2 = { x: q.bx, y: q.by }
  const d1 = cross(Q1, Q2, P1), d2 = cross(Q1, Q2, P2), d3 = cross(P1, P2, Q1), d4 = cross(P1, P2, Q2)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  return Math.min(toSeg(p.ax, p.ay, q), toSeg(p.bx, p.by, q), toSeg(q.ax, q.ay, p), toSeg(q.bx, q.by, p))
}

/** A cane's middle line as a segment. */
export const segOf = (c: Pick<Cane, 'x' | 'y' | 'a' | 'len'>): Seg => {
  const [p, q] = ends(c)
  return { ax: p.x, ay: p.y, bx: q.x, by: q.y }
}

/**
 * Start a fall: `gone` is what the cut brought down (src/lib/cut.ts `drop`),
 * `left` what still stands, `at` the stick that was cut and `seed` this
 * fall's own seed. Each cane starts exactly where it was drawn.
 */
export function startFall(d: Drawing, gone: number, left: number, at: number, seed: number): Fall {
  const rng = seeded(seed)
  const standing = d.sticks.flatMap((s, i) => {
    if (!has(left, i)) return []
    const a = d.nodes[s.a], b = d.nodes[s.b]
    return [{ ax: a.x, ay: a.y, bx: b.x, by: b.y }]
  })
  const cutAt = d.sticks[at] ? d.nodes[d.sticks[at].a] : { x: 0, y: GROUND }
  const idx = d.sticks.flatMap((_, i) => (has(gone, i) ? [i] : [])).slice(0, MAX_BITS)
  // One spin size for each cane, shuffled, so no two canes in a fall turn alike.
  const spins = idx.map((_, k) => (2.2 + (k * 4.2) / Math.max(1, idx.length - 1)) * (rng() < 0.5 ? -1 : 1))
  for (let k = spins.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [spins[k], spins[j]] = [spins[j], spins[k]] }
  if (!idx.length) return { canes: [], crumbs: [], t: 0, standing, rng }
  const lowest = Math.max(...idx.map(i => Math.max(d.nodes[d.sticks[i].a].y, d.nodes[d.sticks[i].b].y)))
  const canes = idx.map((i, k): Cane => {
    const s = d.sticks[i], p = d.nodes[s.a], q = d.nodes[s.b]
    const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2
    const away = Math.sign(x - cutAt.x) || (rng() < 0.5 ? -1 : 1)
    return {
      i, len: Math.hypot(q.x - p.x, q.y - p.y), x, y, a: Math.atan2(q.y - p.y, q.x - p.x),
      vx: away * (20 + rng() * 70) + (rng() - 0.5) * 60,
      vy: -(40 + rng() * 140),
      w: spins[k],
      // The canes lowest down let go first, so a tower comes down from the cut up.
      delay: i === at ? 0 : Math.min(0.12, ((lowest - Math.max(p.y, q.y)) / 250) * 0.12 + rng() * 0.03),
      phase: 'wait', sunk: 0, alpha: 1, hits: 0, since: 0, rock: 0,
      // A cane standing on the ground starts with its foot in the frosting; let it stay that deep.
      floor: Math.max(FLOOR, Math.max(p.y, q.y) + RADIUS),
    }
  })
  return { canes, crumbs: [], t: 0, standing, rng }
}

/** Run a fall on by `dt` seconds, in small steps. Returns what happened, to be heard. */
export function stepFall(f: Fall, dt: number): FallEvent[] {
  const out: FallEvent[] = []
  let left = Math.max(0, dt)
  while (left > 1e-9) {
    const h = Math.min(STEP, left)
    left -= h
    tick(f, h, out)
  }
  return out
}

/** Whether nothing of the fall is left to draw. */
export const fallDone = (f: Fall) => f.canes.every(c => c.phase === 'gone') && f.crumbs.length === 0

function tick(f: Fall, h: number, out: FallEvent[]) {
  f.t += h
  for (const c of f.canes) {
    if (c.phase === 'gone') continue
    if (c.phase === 'wait') {
      if (f.t >= LETGO + c.delay) c.phase = 'fly'
      else continue
    }
    if (c.phase === 'stuck') {
      // Rock on the buried end, dying away, then sink.
      c.rock *= Math.exp(-5 * h)
      c.a += Math.cos((f.t - c.since) * 26) * c.rock * h * 26
      if (f.t - c.since >= HOLD || f.t >= LAST_SINK) { c.phase = 'sink'; c.since = f.t }
      continue
    }
    if (c.phase === 'sink') {
      c.sunk = Math.min(1, (f.t - c.since) / SINK)
      c.alpha = Math.min(c.alpha, 1 - c.sunk)
      if (c.sunk >= 1) c.phase = 'gone'
      continue
    }
    fly(f, c, h, out)
  }
  for (const k of f.crumbs) { k.age += h; k.vy += G * h; k.x += k.vx * h; k.y += k.vy * h }
  f.crumbs = f.crumbs.filter(k => k.age < k.life)
}

function fly(f: Fall, c: Cane, h: number, out: FallEvent[]) {
  c.vy += G * h
  c.x += c.vx * h; c.y += c.vy * h; c.a += c.w * h
  // A rod's turning weight: len² / 12 per unit of mass.
  const inertia = (c.len * c.len) / 12
  for (const end of [0, 1]) {
    const e = ends(c)[end]
    const pen = e.y + RADIUS - c.floor
    if (pen <= 0) continue
    const rx = e.x - c.x, ry = e.y - c.y
    const vn = c.vy + c.w * rx // how fast this end moves down
    if (vn > 0) {
      const steep = Math.abs(Math.sin(c.a)) > 0.62
      if (c.hits === 0 && vn > 260 && steep && f.rng() < 0.65 && clearOf(f, e.x) && plant(f, c, e, pen, vn, out)) return
      const j = ((1 + BOUNCE) * vn) / (1 + (rx * rx) / inertia)
      c.vy -= j; c.w -= (j * rx) / inertia
      // Frosting grabs: slow the slide and the spin a little at every touch.
      const vt = c.vx - c.w * ry
      const jt = Math.max(-FRICTION * j, Math.min(FRICTION * j, vt / (1 + (ry * ry) / inertia)))
      c.vx -= jt; c.w += (jt * ry) / inertia
      if (vn > 120 || c.hits === 0) {
        c.hits++
        out.push({ kind: 'land', i: c.i, hard: Math.min(1, vn / 900), len: c.len })
        puff(f, e.x, Math.min(5, 1 + Math.floor(vn / 220)))
      }
    }
    c.y -= pen
  }
  const slow = Math.hypot(c.vx, c.vy) < 45 && Math.abs(c.w) < 1.6
  const low = Math.max(...ends(c).map(e => e.y)) + RADIUS >= c.floor - 1
  if (c.hits > 0 && low && slow) {
    if (!c.since) c.since = f.t
    if (f.t - c.since >= REST) { c.phase = 'sink'; c.since = f.t }
  } else c.since = 0
  // Never on the board past its time, wherever it is.
  if (f.t >= LAST_SINK || c.y > 900 || Math.abs(c.x) > 2000) { c.phase = 'sink'; c.since = f.t }
}

/** Whether a cane stuck in the cake at x would stand clear of every standing cane. */
function clearOf(f: Fall, x: number): boolean {
  return f.standing.every(s => Math.min(Math.abs(s.ax - x), Math.abs(s.bx - x)) > CLEAR && toSeg(x, FLOOR, s) > CLEAR)
}

function plant(f: Fall, c: Cane, e: { x: number; y: number }, pen: number, vn: number, out: FallEvent[]): boolean {
  // Bury the tip a little and keep the lean it came in with, unless that would put it on a standing cane.
  const tip = 9
  if (f.standing.some(s => segGap(segOf({ ...c, y: c.y - pen + tip }), s) <= CLEAR)) return false
  c.y -= pen - tip
  c.vx = c.vy = c.w = 0
  c.phase = 'stuck'; c.since = f.t; c.hits++; c.alpha = 0.9
  c.rock = 0.07 * (f.rng() < 0.5 ? -1 : 1)
  out.push({ kind: 'stick', i: c.i, hard: Math.min(1, vn / 900), len: c.len })
  puff(f, e.x, 4)
  return true
}

function puff(f: Fall, x: number, n: number) {
  const room = MAX_BITS - f.canes.length - f.crumbs.length
  for (let k = 0; k < Math.min(n, room); k++) {
    f.crumbs.push({ x: x + (f.rng() - 0.5) * 10, y: FLOOR - 2, vx: (f.rng() - 0.5) * 160, vy: -(120 + f.rng() * 180), life: 0.28 + f.rng() * 0.12, age: 0, tone: k % 3 })
  }
}
