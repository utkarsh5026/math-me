import { EDGE, moveDot, SIZE, type Edge, type Pt } from './untangle'

/**
 * Untangle's free play: a network of rubber bands to pull, with no goal, no
 * clock and nothing to get wrong. Every dot has a home and every band a length
 * it is happy at, and both work like springs: pull a dot and its neighbours are
 * tugged after it, let go and the whole network boings back into shape.
 *
 * Nothing here is scored, so the numbers only have to feel right. They are
 * picked so that the network always comes to rest at home (see `calm`), which
 * lets the page stop drawing. Every function returns new state and changes
 * nothing it is given.
 */

/** The bands, and where each dot sits when nobody is pulling. */
export interface FreeNet { edges: readonly Edge[]; home: readonly Pt[] }
/** Where the dots are and how fast they are going, in board units a second. */
export interface FreeState { pos: Pt[]; vel: Pt[] }

const MID = SIZE / 2
/** n dots evenly round a circle, the first at the top. */
const circle = (n: number, r: number): Pt[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2
  return { x: Math.round(MID + r * Math.cos(a)), y: Math.round(MID + r * Math.sin(a)) }
})
/** The bands of a loop through dots `from` to `from + n − 1`. */
const loop = (n: number, from = 0): Edge[] => Array.from({ length: n }, (_, i): Edge => (i < n - 1 ? [from + i, from + i + 1] : [from, from + n - 1]))

/** A ring with a hub in the middle, like a spider's web. */
const web: FreeNet = { home: [...circle(7, 340), { x: MID, y: MID }], edges: [...loop(7), ...circle(7, 1).map((_, i): Edge => [i, 7])] }
/** A trampoline, three dots by three. */
const trampoline: FreeNet = {
  home: Array.from({ length: 9 }, (_, i) => ({ x: 200 + 300 * (i % 3), y: 200 + 300 * Math.floor(i / 3) })),
  edges: Array.from({ length: 9 }, (_, i): Edge[] => [...(i % 3 < 2 ? [[i, i + 1] as const] : []), ...(i < 6 ? [[i, i + 3] as const] : [])]).flat(),
}
/** Five dots all joined, the network nobody can untangle: a star in a ring. */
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

/** The networks in free play, in the order "New bands" deals them. */
export const FREE_NETS: readonly FreeNet[] = [web, trampoline, star, heart, cube]

/** Every dot at home and still. */
export const atHome = (net: FreeNet): FreeState => ({ pos: net.home.map(p => ({ ...p })), vel: net.home.map(() => ({ x: 0, y: 0 })) })
/** Every dot bunched up in the middle, so a new network bursts open. */
export const bunched = (net: FreeNet): FreeState => ({ ...atHome(net), pos: net.home.map(p => ({ x: MID + (p.x - MID) * 0.15, y: MID + (p.y - MID) * 0.15 })) })

/** How hard home pulls and how hard a band pulls, for each unit a dot or a band is out of place, and how fast the motion dies away. */
const HOME = 110, BAND = 55, DRAG = 3.6
/** One step of the motion, in seconds: short enough that the stiffest dot stays steady. */
export const STEP = 1 / 120

function tick(net: FreeNet, { pos, vel }: FreeState, held: number | null): FreeState {
  const f = pos.map((p, i) => ({ x: HOME * (net.home[i].x - p.x), y: HOME * (net.home[i].y - p.y) }))
  for (const [u, v] of net.edges) {
    const dx = pos[v].x - pos[u].x, dy = pos[v].y - pos[u].y, d = Math.hypot(dx, dy)
    if (d === 0) continue
    const rest = Math.hypot(net.home[v].x - net.home[u].x, net.home[v].y - net.home[u].y), k = (BAND * (d - rest)) / d
    f[u].x += k * dx; f[u].y += k * dy; f[v].x -= k * dx; f[v].y -= k * dy
  }
  const next: FreeState = { pos: [], vel: [] }
  pos.forEach((p, i) => {
    if (i === held) { next.pos.push(p); next.vel.push({ x: 0, y: 0 }); return }
    const v = { x: (vel[i].x + f[i].x * STEP) * (1 - DRAG * STEP), y: (vel[i].y + f[i].y * STEP) * (1 - DRAG * STEP) }
    const q = { x: p.x + v.x * STEP, y: p.y + v.y * STEP }
    // The edge of the board is a soft wall: a dot bounces off it at half speed.
    for (const k of ['x', 'y'] as const) {
      const to = Math.max(EDGE, Math.min(SIZE - EDGE, q[k]))
      if (to !== q[k]) { q[k] = to; v[k] *= -0.5 }
    }
    next.pos.push(q); next.vel.push(v)
  })
  return next
}

/** The network a number of steps (see STEP) later. The held dot stays under the finger. */
export function advance(net: FreeNet, s: FreeState, held: number | null, steps: number): FreeState {
  let out = s
  for (let k = 0; k < steps; k++) out = tick(net, out, held)
  return out
}

/** Dot v moved to p (kept on the board): the finger's pull, or a flick from the keyboard. */
export const pull = (s: FreeState, v: number, p: Pt): FreeState => ({ pos: moveDot(s.pos, v, p), vel: s.vel })

/** How fast dot v is going. */
export const speed = (s: FreeState, v: number) => Math.hypot(s.vel[v].x, s.vel[v].y)
/** Whether every dot has all but stopped at home, so there is nothing left to draw. */
export const calm = (net: FreeNet, s: FreeState) => s.pos.every((p, v) => speed(s, v) < 6 && Math.hypot(p.x - net.home[v].x, p.y - net.home[v].y) < 1.5)

/** Dots going "wheee": a dot starts when it gets fast and stops when it is slow again, with a gap between the two so a face never flickers. */
export function wheee(was: ReadonlySet<number>, s: FreeState): Set<number> {
  return new Set(s.pos.map((_, v) => v).filter(v => speed(s, v) > (was.has(v) ? 120 : 420)))
}
