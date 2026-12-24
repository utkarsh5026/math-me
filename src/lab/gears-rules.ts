/**
 * Rules for the Gears prototypes (gears-new.proto.tsx): no UI, no storage.
 *
 * Every gear is the same size and sits in a hole of a honeycomb of holes, so
 * two gears in neighbouring holes always touch. Touching gears turn opposite
 * ways, so three gears that all touch each other can't turn: the machine
 * jams. The same goes for any loop with an odd number of gears.
 */
import type { Rng } from '../lib/rng'

export type Way = 1 | -1
export interface Cell { x: number; y: number }
/** A set of holes with the neighbours of each one. */
export interface Grid { cells: Cell[]; nb: number[][] }

const S = Math.sqrt(3) / 2
/** Holes given as "q,r" steps: q to the right, r down and half a step right. Neighbours are one apart. */
export function grid(qr: readonly (readonly [number, number])[]): Grid {
  const cells = qr.map(([q, r]) => ({ x: q + r / 2, y: r * S }))
  return { cells, nb: qr.map(([q, r]) => qr.flatMap(([a, b], j) => { const dq = a - q, dr = b - r; return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 1 ? [j] : [] })) }
}
/** A hexagon of holes, `n` steps out from the middle. The middle is listed first. */
export function hexagon(n: number): [number, number][] {
  const out: [number, number][] = []
  for (let r = -n; r <= n; r++) for (let q = -n; q <= n; q++) if (Math.abs(q + r) <= n) out.push([q, r])
  return out.sort((a, b) => Math.hypot(a[0] + a[1] / 2, a[1] * S) - Math.hypot(b[0] + b[1] / 2, b[1] * S))
}

export interface Machine {
  /** 1 or −1 for every gear the motor reaches (its way if nothing jams), 0 for the rest. */
  way: number[]
  jam: boolean
  /** The gears to blame: every loop of three, or the odd loop found when there is no three. */
  bad: number[][]
}

/** Runs the machine from the motor (hole `from`) over the holes that hold a gear. */
export function run(g: Grid, on: readonly boolean[], from: number): Machine {
  const way = on.map(() => 0), up = on.map(() => -1)
  way[from] = 1
  const q = [from]
  let clash: [number, number] | null = null
  for (let h = 0; h < q.length; h++) for (const v of g.nb[q[h]]) {
    if (!on[v]) continue
    if (!way[v]) { way[v] = -way[q[h]]; up[v] = q[h]; q.push(v) } else if (!clash && way[v] === way[q[h]]) clash = [q[h], v]
  }
  if (!clash) return { way, jam: false, bad: [] }
  const bad: number[][] = []
  for (const a of q) for (const b of g.nb[a]) if (b > a && way[b]) for (const c of g.nb[b]) if (c > b && way[c] && g.nb[a].includes(c)) bad.push([a, b, c])
  if (!bad.length) {
    const climb = (i: number) => { const p = [i]; while (up[p[p.length - 1]] >= 0) p.push(up[p[p.length - 1]]); return p }
    const p = climb(clash[0]), r = climb(clash[1]), meet = p.find(i => r.includes(i))!
    bad.push([...p.slice(0, p.indexOf(meet) + 1), ...r.slice(0, r.indexOf(meet)).reverse()])
  }
  return { way, jam: true, bad }
}

/** A friend who wants a ride: the hole they sit in and the way they like to spin (0: either way). */
export interface Friend { at: number; way: Way | 0 }

export const happy = (m: Machine, f: Friend) => !m.jam && m.way[f.at] !== 0 && (f.way === 0 || m.way[f.at] === f.way)

// ------------------------------------------------ Non-stop

export interface Stop {
  on: boolean[]
  friends: Friend[]
  /** Who sits down next, and after how many more turns. */
  next: Friend | null
  wait: number
  turns: number
  score: number
  served: number
  over: boolean
}

export const NON_STOP = grid(hexagon(2))
export const MIDDLE = 0

/** Turns between one friend and the next: 3 at first, then 2, then 1 more often as you go. */
export const gap = (arrived: number) => arrived < 5 ? 3 : arrived < 14 ? 2 : arrived % 3 === 0 ? 2 : 1

/** Would a gear in hole `i` close an odd loop, with or without the motor? */
export function jams(g: Grid, on: readonly boolean[], i: number): boolean {
  const all = on.slice()
  all[i] = true
  return run(g, all, i).jam
}

/** A friend for a random free hole where sitting down doesn't jam anything, or null when there is no room. */
export function arrive(s: Pick<Stop, 'on' | 'friends'>, rng: Rng): Friend | null {
  const g = NON_STOP
  const free = g.cells.flatMap((_, i) => !s.on[i] && !jams(g, s.on, i) ? [i] : [])
  // Someone next to the motor would be riding before you did anything, so those seats go last.
  const far = free.filter(i => !g.nb[i].some(j => run(g, s.on, MIDDLE).way[j]))
  const from = far.length ? far : free
  return from.length ? { at: from[Math.floor(rng() * from.length)], way: rng() < 0.5 ? 1 : -1 } : null
}

/** Points for friends who leave together: 1, 3, 6, 10. */
export const pay = (n: number) => (n * (n + 1)) / 2
