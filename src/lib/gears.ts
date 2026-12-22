import type { Rng } from './rng'
import { int, pick } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Gears: a motor turns one gear. Place gears from a small tray on a pegboard
 * so the output axle turns the way the goal asks, at the speed it asks.
 *
 * Geometry. Gears sit on the whole-number points of an n×n board. A gear's
 * size is its radius r (Small 1, Medium 2, Large 3), and it has 8·r teeth, so
 * all three share one tooth size. Two gears mesh when their rims just touch:
 * their centres are exactly r1 + r2 apart. Closer than that they would
 * overlap, so the gear can't go there. Everything is compared on squared
 * whole-number distances, so there is no floating point anywhere.
 *
 * Turning. Meshed gears turn opposite ways, and a gear with fewer teeth turns
 * faster: a gear of radius r driven (through any chain of plain gears) by the
 * motor of radius m turns at m/r of the motor's speed. Gears in between only
 * flip the way, never the speed.
 *
 * Jams. Going round a closed loop of meshed gears, the way flips at every
 * mesh, so a loop with an odd number of gears comes back to a gear that must
 * turn both ways at once: the whole machine locks. That is a 2-colouring of
 * the mesh graph failing, and the loop found is the proof shown to the player.
 *
 * The paint rule (why some boards can't be done). Paint every peg like a
 * chessboard, x + y even or odd, and flip the paint for an odd radius (Small
 * and Large). Every mesh joins two gears of the same paint: for centres
 * (dx, dy) apart with dx² + dy² = (r1 + r2)², dx + dy has the parity of
 * r1 + r2. So everything the motor can ever drive has the motor's paint. The
 * goal's speed fixes the output's size (m/r), and when that size on the output
 * axle has the other paint, no machine can work, whatever the tray.
 */

export type Size = 1 | 2 | 3
export const SIZES: readonly Size[] = [1, 2, 3]
export const teeth = (r: Size) => 8 * r
export const SIZE_NAME: Record<Size, string> = { 1: 'Small', 2: 'Medium', 3: 'Large' }

export interface Peg { x: number; y: number }
export interface Gear extends Peg { r: Size }
export type Way = 1 | -1
/** A speed as a fraction of the motor's speed, in lowest terms. */
export interface Speed { num: number; den: number }
export type Tray = Record<Size, number>

export interface Board {
  level: Level
  /** The board spans 0…n on both axes. */
  n: number
  motor: Gear
  /** Gears already on the board, locked in place. */
  fixed: readonly Gear[]
  /** The output axle: the player puts a gear on it. */
  out: Peg
  goal: { way: Way; speed: Speed }
  tray: Tray
  /** Fewest gears to place, from the exact solver; null when it can't be done. */
  par: number | null
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
export const speedOf = (motor: Size, r: Size): Speed => { const g = gcd(motor, r); return { num: motor / g, den: r / g } }
export const sameSpeed = (a: Speed, b: Speed) => a.num * b.den === b.num * a.den
/** The output size a goal speed needs: speed = m / r, so r = m / speed. Null when no size gives it. */
export function sizeFor(motor: Size, s: Speed): Size | null {
  return SIZES.find(r => sameSpeed(speedOf(motor, r), s)) ?? null
}

const FRACTIONS: Record<string, string> = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '3/2': '1½' }
export const speedText = (s: Speed) => `×${s.den === 1 ? s.num : FRACTIONS[`${s.num}/${s.den}`] ?? `${s.num}/${s.den}`}`
export const wayText = (w: Way) => (w > 0 ? '↻' : '↺')
export const WAY_WORD: Record<Way, string> = { 1: 'clockwise', [-1]: 'anticlockwise' }

const sq = (a: Peg, b: Peg) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
export const meshes = (a: Gear, b: Gear) => sq(a, b) === (a.r + b.r) ** 2
export const samePeg = (a: Peg, b: Peg) => a.x === b.x && a.y === b.y
/** The paint of a gear: chessboard colour of its peg, flipped for an odd radius. */
export const paint = (x: number, y: number, r: Size) => (x + y + r) & 1

/** Every whole-number offset (dx, dy) at exactly distance d, for d = 2…6. */
export const OFFSETS: Record<number, readonly (readonly [number, number])[]> = (() => {
  const out: Record<number, [number, number][]> = {}
  for (let d = 2; d <= 6; d++) {
    out[d] = []
    for (let dx = -d; dx <= d; dx++) for (let dy = -d; dy <= d; dy++) if (dx * dx + dy * dy === d * d) out[d].push([dx, dy])
  }
  return out
})()

/** All gears on the board in a fixed order: the motor, the fixed gears, then the player's. */
export const allGears = (b: Pick<Board, 'motor' | 'fixed'>, placed: readonly Gear[]): Gear[] => [b.motor, ...b.fixed, ...placed]

export interface Machine {
  /** For each gear (in allGears order): +1 clockwise, −1 anticlockwise, 0 not driven. Before a jam stops it. */
  way: number[]
  /** An odd loop, if there is one: the gears round it (indices, in order) and the two neighbours that clash. */
  jam: null | { loop: number[]; clash: [number, number] }
  /** Index of the gear on the output axle, if any. */
  outIdx: number
  /** What the output does: null if nothing turns it (no gear, not linked, or jammed). */
  output: null | { way: Way; speed: Speed }
  /** Every meshing pair, as indices. */
  pairs: [number, number][]
}

/** Runs the machine: who meshes with whom, which way each gear turns, and whether it jams. */
export function run(b: Pick<Board, 'motor' | 'fixed' | 'out'>, placed: readonly Gear[]): Machine {
  const gs = allGears(b, placed)
  const nb: number[][] = gs.map(() => [])
  const pairs: [number, number][] = []
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) if (meshes(gs[i], gs[j])) {
    pairs.push([i, j]); nb[i].push(j); nb[j].push(i)
  }
  const way = gs.map(() => 0), parent = gs.map(() => -1)
  way[0] = 1
  let clash: [number, number] | null = null
  const q = [0]
  for (let h = 0; h < q.length; h++) {
    const u = q[h]
    for (const v of nb[u]) {
      if (!way[v]) { way[v] = -way[u]; parent[v] = u; q.push(v) }
      else if (!clash && way[v] === way[u]) clash = [u, v]
    }
  }
  const outIdx = gs.findIndex(g => samePeg(g, b.out))
  let jam: Machine['jam'] = null
  if (clash) {
    const up = (i: number) => { const p = [i]; while (parent[p[p.length - 1]] >= 0) p.push(parent[p[p.length - 1]]); return p }
    const pu = up(clash[0]), pv = up(clash[1])
    const meet = pu.find(i => pv.includes(i))!
    jam = { loop: [...pu.slice(0, pu.indexOf(meet) + 1), ...pv.slice(0, pv.indexOf(meet)).reverse()], clash }
  }
  const output = !jam && outIdx >= 0 && way[outIdx] ? { way: way[outIdx] as Way, speed: speedOf(b.motor.r, gs[outIdx].r) } : null
  return { way, jam, outIdx, output, pairs }
}

export const solved = (b: Board, placed: readonly Gear[]) => {
  const o = run(b, placed).output
  return !!o && o.way === b.goal.way && sameSpeed(o.speed, b.goal.speed)
}

export const left = (b: Pick<Board, 'tray'>, placed: readonly Gear[], r: Size) => b.tray[r] - placed.filter(g => g.r === r).length

/** Whether a gear can go here: on the board, not overlapping any gear (touching rims is fine), and one left in the tray. */
export function canPlace(b: Board, placed: readonly Gear[], g: Gear): boolean {
  if (g.x - g.r < 0 || g.y - g.r < 0 || g.x + g.r > b.n || g.y + g.r > b.n) return false
  if (left(b, placed, g.r) <= 0) return false
  return allGears(b, placed).every(h => sq(h, g) >= (h.r + g.r) ** 2)
}

/** The output can only ever work if the size the goal needs has the motor's paint on the output axle. */
export function paintAllows(b: Pick<Board, 'motor' | 'out' | 'goal'>): boolean {
  const r = sizeFor(b.motor.r, b.goal.speed)
  return r !== null && paint(b.out.x, b.out.y, r) === paint(b.motor.x, b.motor.y, b.motor.r)
}

/** Deepest search: no level's par goes past this. */
export const MAX_PAR = 7

/**
 * The fewest gears to add to `placed` so the output matches the goal, by
 * iterative deepening over sets of placements. Only gears that mesh a gear
 * the motor already drives are tried: in a shortest machine every placed gear
 * lies on the chain to the output, and that chain can be laid from the motor
 * outwards. A jam never clears by adding gears, so jammed states are dropped.
 * Returns the gears to add, in an order that can be placed one by one, or
 * null if no machine of up to `max` more gears works.
 */
export function solve(b: Board, placed: readonly Gear[] = [], max = MAX_PAR): Gear[] | null {
  const need = sizeFor(b.motor.r, b.goal.speed)
  if (need === null || !paintAllows(b)) return null
  const target: Gear = { ...b.out, r: need }
  const key = (gs: readonly Gear[]) => gs.map(g => `${g.x},${g.y},${g.r}`).sort().join(';')

  // A lower bound on gears still to place. Every link spans r1 + r2, and a gear
  // in the middle of a chain adds at most its diameter (6, for a Large).
  const bound = (gs: Gear[], m: Machine) => {
    const there = m.outIdx >= 0
    if (there && gs[m.outIdx].r !== need) return Infinity
    let best = Infinity
    gs.forEach((g, i) => {
      if (!m.way[i]) return
      const d = Math.max(0, Math.sqrt(sq(g, target)) - g.r - need - 1e-9)
      best = Math.min(best, there ? Math.max(1, Math.ceil(d / 6)) : 1 + Math.ceil(d / 6))
    })
    return best
  }

  for (let depth = 0; depth <= max; depth++) {
    const seen = new Set<string>()
    const path: Gear[] = []
    const dfs = (cur: Gear[], rest: number): boolean => {
      const m = run(b, cur)
      if (m.jam) return false
      if (m.output) return m.output.way === b.goal.way && sameSpeed(m.output.speed, b.goal.speed)
      if (rest === 0 || bound(allGears(b, cur), m) > rest) return false
      const k = key(cur)
      if (seen.has(k)) return false
      seen.add(k)
      const gs = allGears(b, cur)
      for (let i = 0; i < gs.length; i++) {
        if (!m.way[i]) continue
        for (const r of SIZES) {
          if (left(b, cur, r) <= 0) continue
          for (const [dx, dy] of OFFSETS[gs[i].r + r]) {
            const g: Gear = { x: gs[i].x + dx, y: gs[i].y + dy, r }
            if (!canPlace(b, cur, g)) continue
            path.push(g)
            if (dfs([...cur, g], rest - 1)) return true
            path.pop()
          }
        }
      }
      return false
    }
    if (dfs([...placed], depth)) return path
  }
  return null
}

// ---------------------------------------------------------------- levels

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Learn: a small board, a Medium motor and an empty board, par 2–3, never
 * impossible. Easy: one locked gear in the way, par 3–4, one board in five
 * can't be done. Hard: any motor size, two locked gears, a tight tray,
 * par 4–6, one in four can't be done.
 */
export const RULES: Record<Level, { n: number; motor: readonly Size[]; fixed: number; tray: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 8, motor: [2], fixed: 0, tray: [2, 2], par: [2, 3], impossible: 0 },
  Easy: { n: 10, motor: [2], fixed: 1, tray: [1, 3], par: [3, 4], impossible: 0.2 },
  Hard: { n: 12, motor: [1, 2, 3], fixed: 2, tray: [1, 2], par: [4, 6], impossible: 0.25 },
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `gears:${level}`

const sameBoard = (a: Board, b: Board) => samePeg(a.motor, b.motor) && samePeg(a.out, b.out) && a.fixed.length === b.fixed.length && a.fixed.every((g, i) => samePeg(g, b.fixed[i]))

/**
 * A fresh board for a level. Solvable boards are kept only when the exact
 * solver's par lands in the level's range; impossible ones only when the
 * paint rule rules them out, so a right "Can't be done" always has a reason
 * the player can see. `avoid` skips repeating the board just played.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const R = RULES[level], n = R.n
  const wantCant = rng() < R.impossible
  for (;;) {
    const mr = pick(rng, R.motor)
    const motor: Gear = { x: int(rng, mr, n - mr), y: int(rng, mr, n - mr), r: mr }
    // The goal: any way, and a speed that some size gives.
    const need = pick(rng, SIZES)
    const way: Way = rng() < 0.5 ? 1 : -1
    const out: Peg = { x: int(rng, need, n - need), y: int(rng, need, n - need) }
    const fixed: Gear[] = []
    for (let tries = 0; fixed.length < R.fixed && tries < 50; tries++) {
      const r = pick(rng, SIZES)
      const g: Gear = { x: int(rng, r, n - r), y: int(rng, r, n - r), r }
      if ([motor, ...fixed].every(h => sq(h, g) >= (h.r + g.r) ** 2) && sq(g, out) >= (g.r + 3) ** 2) fixed.push(g)
    }
    const tray: Tray = { 1: int(rng, R.tray[0], R.tray[1]), 2: int(rng, R.tray[0], R.tray[1]), 3: int(rng, R.tray[0], R.tray[1]) }
    const base: Board = { level, n, motor, fixed, out, goal: { way, speed: speedOf(mr, need) }, tray, par: null }
    // Throw the board back if the output sits too close to the motor, its paint isn't the kind wanted, a locked
    // gear didn't fit, the locked gears already jam, it repeats the last board, or (when it can't be done) a gear
    // of the size the goal needs couldn't even sit on the axle.
    const reject = sq(motor, out) <= (mr + need + 1) ** 2
      || (paint(out.x, out.y, need) === paint(motor.x, motor.y, mr)) === wantCant
      || fixed.length < R.fixed
      || !!run(base, []).jam
      || (!!avoid && sameBoard(base, avoid))
      || (wantCant && !canPlace(base, [], { ...out, r: need }))
    if (reject) continue
    if (wantCant) return base
    const path = solve(base, [], R.par[1])
    if (path && path.length >= R.par[0]) return { ...base, par: path.length }
  }
}
