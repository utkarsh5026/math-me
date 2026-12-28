import { crosses, SIZE, type Edge, type Pt } from './untangle'

/**
 * Untangle's free play: balls on rubber bands to pull, throw and add to, with
 * no goal, no clock and nothing to wait for. Any ball can be caught at any
 * moment, mid-flight included, with as many fingers as the player likes.
 *
 * Nothing pulls a ball home. Put one down and it stays there, and its bands
 * are happy at their new length. Throw one and it flies, tugs the others along
 * and bounces off the edge. A tap on an empty spot adds a ball (`addBall`),
 * and one dragged off the board pops (`dropBall`).
 *
 * Nothing here is scored, so the numbers only have to feel right. `tick`,
 * `release`, `addBall` and `dropBall` change the world they are given: `tick`
 * runs 120 times a second on a phone.
 */

/** A network to start from: where each ball sits, and which are joined by a band. */
export interface FreeNet { edges: readonly Edge[]; home: readonly Pt[] }

const MID = SIZE / 2
/** n balls evenly round a circle, the first at the top. */
const circle = (n: number, r: number): Pt[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2
  return { x: Math.round(MID + r * Math.cos(a)), y: Math.round(MID + r * Math.sin(a)) }
})
/** The bands of a loop through balls `from` to `from + n − 1`. */
const loop = (n: number, from = 0): Edge[] => Array.from({ length: n }, (_, i): Edge => (i < n - 1 ? [from + i, from + i + 1] : [from, from + n - 1]))

/** A ring with a hub in the middle, like a spider's web. */
const web: FreeNet = { home: [...circle(7, 340), { x: MID, y: MID }], edges: [...loop(7), ...circle(7, 1).map((_, i): Edge => [i, 7])] }
/** A trampoline, three balls by three. */
const trampoline: FreeNet = {
  home: Array.from({ length: 9 }, (_, i) => ({ x: 200 + 300 * (i % 3), y: 200 + 300 * Math.floor(i / 3) })),
  edges: Array.from({ length: 9 }, (_, i): Edge[] => [...(i % 3 < 2 ? [[i, i + 1] as const] : []), ...(i < 6 ? [[i, i + 3] as const] : [])]).flat(),
}
/** Five balls all joined, the network nobody can untangle: a star in a ring. */
const star: FreeNet = { home: circle(5, 350), edges: [0, 1, 2, 3, 4].flatMap(u => [0, 1, 2, 3, 4].filter(v => v > u).map((v): Edge => [u, v])) }
/** One loose loop, shaped like a heart. */
const heart: FreeNet = {
  home: [{ x: 500, y: 330 }, { x: 660, y: 190 }, { x: 840, y: 260 }, { x: 850, y: 470 }, { x: 690, y: 670 }, { x: 500, y: 840 }, { x: 310, y: 670 }, { x: 150, y: 470 }, { x: 160, y: 260 }, { x: 340, y: 190 }],
  edges: loop(10),
}
/** Two squares joined corner to corner: a see-through cube. */
const cube: FreeNet = {
  home: [{ x: 170, y: 330 }, { x: 620, y: 330 }, { x: 620, y: 830 }, { x: 170, y: 830 }, { x: 380, y: 160 }, { x: 830, y: 160 }, { x: 830, y: 660 }, { x: 380, y: 660 }],
  edges: [...loop(4), ...loop(4, 4), ...[0, 1, 2, 3].map((i): Edge => [i, i + 4])],
}

/** Three balls, and plenty of room for more: where free play starts. */
const three: FreeNet = { home: [{ x: 300, y: 330 }, { x: 640, y: 250 }, { x: 480, y: 610 }], edges: [[0, 1], [1, 2], [0, 2]] }

/** The networks in free play, in the order "New bands" deals them. */
export const FREE_NETS: readonly FreeNet[] = [three, web, trampoline, star, heart, cube]

/** A ball's radius: about 22 px on a phone, a proper size for a finger. */
export const B = 60
const EDGE = B + 6
/** A touch this close to a ball picks it up. */
export const REACH = 125
/** The most balls a player can have out. */
export const MOST = 14

/** `part` is what the ball plays in the groove (an index into PARTS in untangleGroove.ts). */
export interface Ball { id: number; part: number; x: number; y: number; vx: number; vy: number }
export interface Band { id: number; a: number; b: number; rest: number }
export interface World { balls: Ball[]; bands: Band[]; next: { ball: number; band: number } }
/** Something was hit: ball i against ball j, or against the edge (j is −1). `x`, `y` point away from what it hit. */
export interface Bump { i: number; j: number; force: number; x: number; y: number }

/** One step, in seconds. */
export const STEP = 1 / 120
/** Slower than this when let go and a ball is put down, not thrown. */
export const THROW = 600
const FASTEST = 3400
/** How hard a band pulls, for each unit it is stretched or squashed, and how fast motion dies away. */
const PULL = 42, DRAG = 4.2
/** A band gets used to its new length this fast (a share a second): quickly under a finger, slowly otherwise. */
const CREEP = { held: 3, free: 0.8 }
/** A ball at rest sits tight until it is pulled harder than this: a careful move leaves the others where they were put, a yank takes them along. */
const GRIP = 8500, REST = 60

const inside = (k: number) => Math.max(EDGE, Math.min(SIZE - EDGE, k))
const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** A network laid out and still, with every band happy at its length. */
export function world(net: FreeNet): World {
  const next = { ball: 0, band: 0 }
  const balls = net.home.map((p): Ball => ({ id: next.ball, part: next.ball++, x: inside(p.x), y: inside(p.y), vx: 0, vy: 0 }))
  const bands = net.edges.map(([a, b]: Edge): Band => ({ id: next.band++, a, b, rest: gap(balls[a], balls[b]) }))
  return { balls, bands, next }
}

/** Moves everything on by one step. `held` says which balls are under a finger, and where the finger is. Hits are added to `bumps`. */
export function tick(w: World, held: ReadonlyMap<number, Pt>, bumps: Bump[]) {
  const { balls, bands } = w, pull = balls.map(() => ({ x: 0, y: 0 }))
  for (const s of bands) {
    const a = balls[s.a], b = balls[s.b], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
    s.rest = Math.max(2.2 * B, s.rest + (d - s.rest) * (held.has(s.a) || held.has(s.b) ? CREEP.held : CREEP.free) * STEP)
    const f = (PULL * (d - s.rest)) / d
    pull[s.a].x += f * dx; pull[s.a].y += f * dy; pull[s.b].x -= f * dx; pull[s.b].y -= f * dy
  }
  const slow = 1 - DRAG * STEP
  balls.forEach((p, i) => {
    const at = held.get(i)
    if (at) {
      // Under a finger: go straight there, and remember how fast, for a throw.
      const x = inside(at.x), y = inside(at.y)
      p.vx = p.vx * 0.82 + ((x - p.x) / STEP) * 0.18; p.vy = p.vy * 0.82 + ((y - p.y) / STEP) * 0.18
      p.x = x; p.y = y
      return
    }
    const by = pull[i]
    if (Math.hypot(p.vx, p.vy) < REST && Math.hypot(by.x, by.y) < GRIP) { p.vx = p.vy = 0; return }
    p.vx += by.x * STEP; p.vy += by.y * STEP
    p.vx *= slow; p.vy *= slow
    p.x += p.vx * STEP; p.y += p.vy * STEP
    if (p.x !== inside(p.x)) { const n = Math.sign(SIZE / 2 - p.x); bumps.push({ i, j: -1, force: Math.abs(p.vx), x: n, y: 0 }); p.x = inside(p.x); p.vx = n * Math.abs(p.vx) * 0.65 }
    if (p.y !== inside(p.y)) { const n = Math.sign(SIZE / 2 - p.y); bumps.push({ i, j: -1, force: Math.abs(p.vy), x: 0, y: n }); p.y = inside(p.y); p.vy = n * Math.abs(p.vy) * 0.65 }
  })
  // Balls are solid: they push each other apart and bounce, and a held one doesn't give way.
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const p = balls[i], q = balls[j]
    let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy)
    if (d >= 2 * B) continue
    if (d === 0) { dx = 1; dy = 0; d = 1 }
    const nx = dx / d, ny = dy / d, wp = held.has(i) ? 0 : 1, wq = held.has(j) ? 0 : 1, sum = wp + wq
    if (!sum) continue
    const over = (2 * B - d) / sum
    p.x = inside(p.x - nx * over * wp); p.y = inside(p.y - ny * over * wp)
    q.x = inside(q.x + nx * over * wq); q.y = inside(q.y + ny * over * wq)
    const into = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny
    if (into <= 0) continue
    const kick = (into * 1.6) / sum
    p.vx -= nx * kick * wp; p.vy -= ny * kick * wp; q.vx += nx * kick * wq; q.vy += ny * kick * wq
    bumps.push({ i, j, force: into, x: -nx, y: -ny })
  }
}

/** Ball i is let go: put down where it is, or thrown if the finger was moving. Returns how fast it was thrown, 0 for put down. */
export function release(w: World, i: number): number {
  const p = w.balls[i], v = Math.hypot(p.vx, p.vy)
  if (v < THROW) {
    // Everything is happy just where it is now. The others keep a little of their swing.
    for (const b of w.balls) { b.vx *= 0.25; b.vy *= 0.25 }
    p.vx = p.vy = 0
    for (const s of w.bands) s.rest = Math.max(2.2 * B, gap(w.balls[s.a], w.balls[s.b]))
    return 0
  }
  const cap = Math.min(1, FASTEST / v)
  p.vx *= cap; p.vy *= cap
  return v * cap
}

/** The ball a touch at p picks up, or −1. `was` is where the balls were a moment ago, because a finger lands where the eye last saw a ball. */
export function nearest(w: World, p: Pt, was: readonly Pt[], taken: ReadonlyMap<number, Pt>): number {
  let best = -1, far = REACH
  w.balls.forEach((b, i) => {
    if (taken.has(i)) return
    const d = Math.min(gap(b, p), was[i] ? gap(was[i], p) : Infinity)
    if (d < far) { far = d; best = i }
  })
  return best
}

/** The bands a finger sliding from p to q runs over, like harp strings. */
export const strummed = (w: World, p: Pt, q: Pt): number[] =>
  w.bands.flatMap((s, i) => (crosses(p, q, w.balls[s.a], w.balls[s.b]) ? [i] : []))

/** The band under a tap at p, or −1. */
export function bandAt(w: World, p: Pt, within = 26): number {
  let best = -1, far = within
  w.bands.forEach((s, i) => {
    const a = w.balls[s.a], b = w.balls[s.b], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)), d = Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y)
    if (d < far) { far = d; best = i }
  })
  return best
}

const join = (w: World, a: number, b: number) => { w.bands.push({ id: w.next.band++, a, b, rest: Math.max(2.2 * B, gap(w.balls[a], w.balls[b])) }) }
const byDistance = (w: World, i: number) => w.balls.map((_, j) => j).filter(j => j !== i).sort((j, k) => gap(w.balls[i], w.balls[j]) - gap(w.balls[i], w.balls[k]))

/** The first part nobody plays yet, so a ball that joins fills the gap one left. */
const freePart = (w: World) => { let k = 0; while (w.balls.some(b => b.part === k)) k++; return k }

/** A new ball at p, on bands to the two nearest. Returns its index. */
export function addBall(w: World, p: Pt): number {
  const x = inside(p.x), y = inside(p.y), i = w.balls.push({ id: w.next.ball++, part: freePart(w), x, y, vx: 0, vy: 0 }) - 1
  for (const j of byDistance(w, i).slice(0, 2)) join(w, i, j)
  return i
}

/** Takes ball i away with its bands. A ball left with no band at all is joined to the nearest, so nobody is alone. */
export function dropBall(w: World, i: number) {
  w.balls.splice(i, 1)
  w.bands = w.bands.filter(s => s.a !== i && s.b !== i).map(s => ({ ...s, a: s.a - +(s.a > i), b: s.b - +(s.b > i) }))
  w.balls.forEach((_, j) => {
    const to = byDistance(w, j)[0]
    if (to !== undefined && !w.bands.some(s => s.a === j || s.b === j)) join(w, j, to)
  })
}

export const speedOf = (b: Ball) => Math.hypot(b.vx, b.vy)
/** The step of the music's scale (0 to TOP) a stretch from 0 to 1 plays: the further, the higher. */
export const TOP = 13
export const stepAt = (reach: number) => Math.round(reach * TOP)
/** How far a length reaches, from 0 (short) to 1 (right across the board). */
const share = (length: number) => Math.max(0, Math.min(1, (length - 130) / 640))
/** The same for one band. */
export const bandReach = (w: World, i: number) => share(gap(w.balls[w.bands[i].a], w.balls[w.bands[i].b]))
/** How far a ball's bands reach on average, from 0 to 1. A ball with no bands is in the middle. */
export function reachOf(w: World, i: number): number {
  const mine = w.bands.filter(s => s.a === i || s.b === i)
  return mine.length ? share(mine.reduce((sum, s) => sum + gap(w.balls[s.a], w.balls[s.b]), 0) / mine.length) : 0.4
}

/** This far outside the board, a finger is about to pop the ball it holds. */
export const OUT = 50
export const isOut = (p: Pt) => p.x < -OUT || p.x > SIZE + OUT || p.y < -OUT || p.y > SIZE + OUT
/** Whether a ball could be added at p without landing on another. */
export const roomAt = (w: World, p: Pt) => w.balls.every(b => gap(b, p) > 2 * B)
