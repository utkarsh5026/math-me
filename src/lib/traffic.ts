import { int, type Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Traffic: a 6 × 6 parking lot of cars and trucks. Each one slides along its
 * own lane, forwards or back, never sideways. Slide them out of the way until
 * your car (car 0, two long, in the exit's row) can drive out of the gap in
 * the right-hand wall.
 *
 * A move is one car slid any distance, and sliding the same car again right
 * after still counts as that one move (so a drag that stops halfway, then
 * goes on, isn't punished). Par is the fewest moves to the exit, found by a
 * breadth-first search over every position the traffic can reach, so it's
 * exact.
 *
 * A car's place along its lane is kept apart from the car, in `pos`: pos[i]
 * is the row of car i's top cell when it slides up and down, or the column of
 * its left cell when it slides left and right.
 */

export const N = 6
/** The row your car is in, and where the exit is. */
export const EXIT_ROW = 2
/** Your car's place when its nose reaches the exit. From there nothing can stop it driving out. */
export const GOAL = N - 2

export type Dir = 'h' | 'v'
/** A car or truck: which way it slides, its length, and its lane (its row if it slides left and right, its column if up and down). */
export interface Car { dir: Dir; len: 2 | 3; lane: number }

/** Your car is always car 0: two long, sliding left and right in the exit's row. */
export const YOU: Car = { dir: 'h', len: 2, lane: EXIT_ROW }

/** The cells a car covers at place p, numbered row * N + column. */
export function cells(c: Car, p: number): number[] {
  const out: number[] = []
  for (let k = 0; k < c.len; k++) out.push(c.dir === 'h' ? c.lane * N + p + k : (p + k) * N + c.lane)
  return out
}

/** Which car is in each cell, -1 for an empty one. */
export function grid(cars: readonly Car[], pos: readonly number[]): Int8Array {
  const g = new Int8Array(N * N).fill(-1)
  cars.forEach((c, i) => { for (const x of cells(c, pos[i])) g[x] = i })
  return g
}

/** How far car i can slide back (zero or less) and forward (zero or more) from where it is, before it meets a car or the wall. */
export function room(cars: readonly Car[], pos: readonly number[], i: number, g = grid(cars, pos)): [number, number] {
  const c = cars[i], at = (p: number) => (c.dir === 'h' ? c.lane * N + p : p * N + c.lane)
  let lo = 0, hi = 0
  while (pos[i] + lo - 1 >= 0 && g[at(pos[i] + lo - 1)] < 0) lo--
  while (pos[i] + c.len + hi < N && g[at(pos[i] + c.len + hi)] < 0) hi++
  return [lo, hi]
}

/**
 * Your car can see all the way to `goal` (the exit unless told otherwise):
 * nothing stands between it and the place that finishes the lot, ahead of it
 * or behind. Then it drives itself there (hook traffic-4). That drive is one
 * slide like any other, and always a best move, because it ends the lot.
 */
export function clearRoad(cars: readonly Car[], pos: readonly number[], goal = GOAL): boolean {
  const [lo, hi] = room(cars, pos, 0), d = goal - pos[0]
  return d >= lo && d <= hi
}

/** The car that car i would touch if it slid as far as it can forward (s = 1) or back (s = -1); -1 for the wall. */
export function touches(cars: readonly Car[], pos: readonly number[], i: number, s: 1 | -1): number {
  const g = grid(cars, pos), c = cars[i], [lo, hi] = room(cars, pos, i, g)
  const p = s > 0 ? pos[i] + c.len + hi : pos[i] + lo - 1
  return p < 0 || p >= N ? -1 : g[c.dir === 'h' ? c.lane * N + p : p * N + c.lane]
}

/** Every position one slide away: each car, each distance it can go. */
export function slides(cars: readonly Car[], pos: readonly number[]): number[][] {
  const g = grid(cars, pos), out: number[][] = []
  for (let i = 0; i < cars.length; i++) {
    const [lo, hi] = room(cars, pos, i, g)
    for (let d = lo; d <= hi; d++) if (d) { const q = pos.slice(); q[i] += d; out.push(q) }
  }
  return out
}

/** A position as one number: car i's place is digit i in base N. */
export const enc = (pos: readonly number[]) => pos.reduce((k, p) => k * N + p, 0)
const dec = (k: number, n: number) => {
  const pos = new Array<number>(n)
  for (let i = n - 1; i >= 0; i--) { pos[i] = k % N; k = (k - pos[i]) / N }
  return pos
}

/**
 * Your car is at the place that finishes the lot. That's `goal`, a place on
 * your car's lane: its nose at the exit (GOAL) unless the lot says otherwise,
 * as Park it's do with their bay.
 */
export const won = (pos: readonly number[], goal = GOAL) => pos[0] === goal

/**
 * The fewest moves from `start` until your car is at `goal` (the exit unless
 * told otherwise), by breadth-first search over positions (a move is one car
 * slid any distance). -1 if your car can never get there, or the search
 * passes `cap` positions.
 */
export function par(cars: readonly Car[], start: readonly number[], cap = 200000, goal = GOAL): number {
  if (won(start, goal)) return 0
  const seen = new Set([enc(start)])
  let layer = [start.slice()], d = 0
  while (layer.length && seen.size < cap) {
    d++
    const nx: number[][] = []
    for (const p of layer) for (const q of slides(cars, p)) {
      const k = enc(q)
      if (seen.has(k)) continue
      if (won(q, goal)) return d
      seen.add(k); nx.push(q)
    }
    layer = nx
  }
  return -1
}

/** A move in the history: which car, from where, to where. */
export interface Move { car: number; from: number; to: number }

/**
 * The history after car `car` slides from `from` to `to`. A slide of the car
 * moved last joins that move instead of adding one, and if it takes the car
 * back where that move started, the move is gone: nothing changed.
 */
export function addMove(hist: readonly Move[], car: number, from: number, to: number): Move[] {
  const last = hist[hist.length - 1]
  if (last && last.car === car) return last.from === to ? hist.slice(0, -1) : [...hist.slice(0, -1), { car, from: last.from, to }]
  return [...hist, { car, from, to }]
}

export const LEVELS = ['Easy', 'Normal', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Per level: how many two-long cars and three-long trucks to try to place
 * (besides yours), and the par range. A board's par is the most this traffic
 * allows, clipped to the top of the range, and a board below the range is
 * thrown away.
 */
export interface Rules { cars: readonly [number, number]; trucks: readonly [number, number]; par: readonly [number, number] }
export const RULES: Record<Level, Rules> = {
  Easy: { cars: [4, 6], trucks: [0, 1], par: [3, 5] },
  Normal: { cars: [6, 8], trucks: [1, 2], par: [6, 9] },
  Hard: { cars: [7, 9], trucks: [2, 3], par: [10, 16] },
}

export interface Board {
  level: Level
  cars: readonly Car[]
  /** Where every car starts. */
  pos: readonly number[]
  /** Your car's place that finishes the lot: GOAL at the exit, or where the bay is in Park it. */
  goal: number
  par: number
  /** Moves to the goal from any position this traffic can reach from the start, -1 for any other. */
  left: (pos: readonly number[]) => number
}

/** Positions explored before a traffic layout is thrown away as too big to map quickly. */
const MAX_STATES = 40000

/** Some random traffic for the rules, round your car at `at`. A car is skipped if there's no room for it, or if `skip` says no. */
function scatter(R: Rules, rng: Rng, you: Car, at: number, skip: (c: Car) => boolean = () => false): { cars: Car[]; pos: number[] } {
  const cars: Car[] = [you], pos = [at]
  const g = new Int8Array(N * N).fill(-1)
  for (const x of cells(you, at)) g[x] = 0
  const want = [...Array<2 | 3>(int(rng, ...R.trucks)).fill(3), ...Array<2 | 3>(int(rng, ...R.cars)).fill(2)]
  for (const len of want) {
    for (let t = 0; t < 30; t++) {
      const dir: Dir = rng() < 0.55 ? 'v' : 'h'
      const lane = int(rng, 0, N - 1)
      const c: Car = { dir, len, lane }
      if (skip(c)) continue
      const p = int(rng, 0, N - len)
      const cs = cells(c, p)
      if (cs.some(x => g[x] >= 0)) continue
      cs.forEach(x => (g[x] = cars.length)); cars.push(c); pos.push(p)
      break
    }
  }
  return { cars, pos }
}

/** Every position some traffic can reach: its number (`enc`) in the order found, the slides out of each as places in that list, and where each number is in it. */
interface Reach { keys: number[]; adj: number[][]; idx: Map<number, number> }

/** Maps every position this traffic can reach from `pos`; null when there are more than MAX_STATES. */
function explore(cars: readonly Car[], pos: readonly number[]): Reach | null {
  const n = cars.length, W = cars.map((_, i) => N ** (n - 1 - i))
  const k0 = enc(pos)
  const idx = new Map<number, number>([[k0, 0]]), keys: number[] = [k0], adj: number[][] = []
  const at = new Int8Array(n), occ = new Int8Array(N * N)
  for (let h = 0; h < keys.length; h++) {
    if (keys.length > MAX_STATES) return null
    let k = keys[h]
    for (let i = n - 1; i >= 0; i--) { at[i] = k % N; k = (k - at[i]) / N }
    occ.fill(-1)
    for (let i = 0; i < n; i++) { const c = cars[i]; for (let s = 0; s < c.len; s++) occ[c.dir === 'h' ? c.lane * N + at[i] + s : (at[i] + s) * N + c.lane] = i }
    const a: number[] = []
    for (let i = 0; i < n; i++) {
      const c = cars[i], step = c.dir === 'h' ? 1 : N, base = c.dir === 'h' ? c.lane * N : c.lane
      for (let p = at[i] - 1; p >= 0 && occ[base + p * step] < 0; p--) a.push(keys[h] + (p - at[i]) * W[i])
      for (let p = at[i] + 1; p + c.len - 1 < N && occ[base + (p + c.len - 1) * step] < 0; p++) a.push(keys[h] + (p - at[i]) * W[i])
    }
    for (let m = 0; m < a.length; m++) {
      let j = idx.get(a[m])
      if (j === undefined) { j = keys.length; idx.set(a[m], j); keys.push(a[m]) }
      a[m] = j
    }
    adj.push(a)
  }
  return { keys, adj, idx }
}

/**
 * Moves from every mapped position to the nearest one with your car at
 * `goal`, -1 if there's none, and the most any of them needs. One
 * breadth-first search out from all the finished positions at once, which
 * works because any slide can be slid back.
 */
function distances({ keys, adj }: Reach, n: number, goal: number): { dist: Int32Array; top: number } {
  const W0 = N ** (n - 1), dist = new Int32Array(keys.length).fill(-1), q: number[] = []
  keys.forEach((k, j) => { if (Math.floor(k / W0) === goal) { dist[j] = 0; q.push(j) } })
  for (let h = 0; h < q.length; h++) for (const j of adj[q[h]]) if (dist[j] < 0) { dist[j] = dist[q[h]] + 1; q.push(j) }
  let top = 0
  for (const d of dist) if (d > top) top = d
  return { dist, top }
}

/** The board that starts exactly `par` moves from the goal, at a random one of the positions that far away. */
function boardAt(level: Level, cars: readonly Car[], goal: number, { keys, idx }: Reach, dist: Int32Array, par: number, rng: Rng): Board {
  const n = cars.length, far: number[] = []
  dist.forEach((d, j) => { if (d === par) far.push(j) })
  const start = dec(keys[far[Math.floor(rng() * far.length)]], n)
  const left = (p: readonly number[]) => { const j = p.length === n ? idx.get(enc(p)) : undefined; return j === undefined ? -1 : dist[j] }
  return { level, cars, pos: start, goal, par, left }
}

/**
 * A board for the level. Your car and some random traffic are placed (never
 * a car across your row going your way, which could never get out of it).
 * Then every position this traffic can reach is mapped, with how many moves
 * each is from the exit. The board starts from one of the furthest positions
 * within the level's range, so par is exact and the board is as tangled as
 * that traffic allows.
 * `avoid` is the board just played, so the same one never comes twice in a row.
 * `rules` replaces the level's own, as Rush hour does to ask for one exact par.
 */
export function makeBoard(level: Level, rng: Rng = Math.random, avoid?: Board, rules: Rules = RULES[level]): Board {
  for (let tries = 0; tries < 1000; tries++) {
    const { cars, pos } = scatter(rules, rng, YOU, int(rng, 0, 2), c => c.dir === 'h' && c.lane === EXIT_ROW)
    const map = explore(cars, pos)
    if (!map) continue
    const { dist, top } = distances(map, cars.length, GOAL)
    const aim = Math.min(top, rules.par[1])
    if (aim < rules.par[0]) continue
    const b = boardAt(level, cars, GOAL, map, dist, aim, rng)
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`Traffic: no ${level} board found`)
}

const same = (a: Board, b: Board) =>
  a.goal === b.goal && a.cars.length === b.cars.length && a.pos.every((p, i) => p === b.pos[i]) && a.cars.every((c, i) => c.dir === b.cars[i].dir && c.len === b.cars[i].len && c.lane === b.cars[i].lane)

/** One best next move from here, as [car, its new place]; null when your car is already at the goal or can't get there. */
export function bestMove(b: Board, pos: readonly number[]): [number, number] | null {
  const d = b.left(pos)
  if (d <= 0) return null
  for (const q of slides(b.cars, pos)) if (b.left(q) === d - 1) { const i = q.findIndex((v, j) => v !== pos[j]); return [i, q[i]] }
  /* v8 ignore next */
  return null
}

/**
 * The cars on your road to the goal (`first`), and for each of those, the cars
 * standing where it would have to go to get off your road (`second`). The
 * first hint lights both, so the player sees which blocker to move first.
 * A blocker that crosses your lane has to end wholly to one side of it; one
 * in your own lane (only Park it has those) has to pull on past the bay.
 */
export function blockers(cars: readonly Car[], pos: readonly number[], goal = GOAL): { first: number[]; second: number[] } {
  const g = grid(cars, pos), first: number[] = [], second: number[] = []
  const you = cars[0], on = goal >= pos[0]
  const cell = (c: Car, p: number) => g[c.dir === 'h' ? c.lane * N + p : p * N + c.lane]
  for (let p = on ? pos[0] + you.len : pos[0] - 1; on ? p < goal + you.len : p >= goal; p += on ? 1 : -1) {
    const i = cell(you, p)
    if (i > 0 && !first.includes(i)) first.push(i)
  }
  for (const i of first) {
    const c = cars[i], L = you.lane
    // The stretches of its own lane it needs empty, one for each way it could go.
    const ways = c.dir !== you.dir ? [[L - c.len, pos[i]], [pos[i] + c.len, L + c.len + 1]]
      : on ? (goal + you.len + c.len <= N ? [[pos[i] + c.len, goal + you.len + c.len]] : [])
      : (goal - c.len >= 0 ? [[goal - c.len, pos[i]]] : [])
    for (const [a, z] of ways) {
      for (let p = Math.max(a, 0); p < Math.min(z, N); p++) {
        const j = cell(c, p)
        if (j >= 0 && j !== i && !first.includes(j) && !second.includes(j)) second.push(j)
      }
    }
  }
  return { first, second }
}

/** A slide in words: "up 2 spots", "right 1 spot". */
export const slideWord = (c: Car, d: number) =>
  `${c.dir === 'h' ? (d < 0 ? 'left' : 'right') : d < 0 ? 'up' : 'down'} ${Math.abs(d)} ${Math.abs(d) === 1 ? 'spot' : 'spots'}`

const LEVEL_XP: Record<Level, number> = { Easy: 0, Normal: 30, Hard: 70 }
/** XP for a board: the shared rule, with 30 more for Normal and 70 for Hard. */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `traffic:${level}`

/*
 * Rush hour (hook traffic-1): a run of lots, each with par one higher than
 * the last. A lot counts when your car is out in par moves or fewer; the
 * first lot finished over par ends the run. The score is lots at par in a row.
 */

/** The first lot's par: Easy's lowest. */
export const RUSH_START = RULES.Easy.par[0]
/** The highest par the run climbs to: Hard's highest. Lots above it can take seconds to make, so from here on every lot is par RUSH_TOP. */
export const RUSH_TOP = RULES.Hard.par[1]

/** The par of the next lot after `cleared` lots at par. */
export const rushPar = (cleared: number) => Math.min(RUSH_START + cleared, RUSH_TOP)

/** The level whose par range holds par p (Hard above its range): it sets how much traffic the lot gets. */
export const levelForPar = (p: number): Level => LEVELS.find(l => p <= RULES[l].par[1]) ?? 'Hard'

/** The next lot of a run after `cleared` lots: the traffic of its level, with a par range of one number, so par is exactly rushPar(cleared). */
export function rushBoard(cleared: number, rng: Rng = Math.random, avoid?: Board): Board {
  const p = rushPar(cleared), level = levelForPar(p)
  return makeBoard(level, rng, avoid, { ...RULES[level], par: [p, p] })
}

/** XP for a run: each lot at par earns what a 3-star lot of its level earns, banked when the run ends. */
export function rushXp(cleared: number): number {
  let xp = 0
  for (let i = 0; i < cleared; i++) xp += xpForBoard(levelForPar(rushPar(i)), 3)
  return xp
}

/** The best run is kept under this key in Data.best, and a run's session carries it as its tag. */
export const RUSH_KEY = 'traffic:rush'

/*
 * Park it (hook traffic-2): the goal is a marked bay instead of the exit. Your
 * car can stand in any lane, going either way, and the lot is done when it
 * stops in the bay. The bay is a place on its lane, so the same map of
 * positions gives an exact par.
 */

/** The session tag of a Park it lot on a level: kept apart from the exit lots, so Stats can tell them apart. */
export const parkKey = (level: Level) => `traffic:park:${level}`

/** The last place a two-long car can have on its lane. */
const LAST = N - 2

/**
 * A Park it lot for the level, with the level's own traffic and par range.
 * Your car goes in any lane, and other cars may share it: one ahead of you has
 * to pull past the bay, because nothing can jump over it. Every place your car
 * could park is tried as the bay, and one that makes a par in range is picked.
 */
export function parkBoard(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const R = RULES[level]
  for (let tries = 0; tries < 1000; tries++) {
    const you: Car = { dir: rng() < 0.5 ? 'v' : 'h', len: 2, lane: int(rng, 0, N - 1) }
    const { cars, pos } = scatter(R, rng, you, int(rng, 0, LAST))
    const map = explore(cars, pos)
    if (!map) continue
    const bays: { goal: number; dist: Int32Array; top: number }[] = []
    for (let goal = 0; goal <= LAST; goal++) {
      const d = distances(map, cars.length, goal)
      if (d.top >= R.par[0]) bays.push({ goal, ...d })
    }
    if (!bays.length) continue
    const { goal, dist, top } = bays[int(rng, 0, bays.length - 1)]
    const b = boardAt(level, cars, goal, map, dist, Math.min(top, R.par[1]), rng)
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`Traffic: no ${level} Park it lot found`)
}
