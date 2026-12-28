import { shuffle, type Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Past Me: get out of a room with help from your earlier selves.
 *
 * You record one walk, rewind to turn 0, then walk again while the self you
 * just recorded repeats its walk beside you. All selves start on `start` and
 * act at once: each turn every one of them steps (up, right, down, left) or
 * waits. A self whose walk is over stays where it is.
 *
 * Each gate is a door and the pad that holds it open. A door's cell can be
 * entered only if an EARLIER self stood on its pad when the turn began: later
 * selves didn't exist yet when that walk was recorded. So a new self can never
 * break an old walk, and a pad only ever helps whoever comes after. Leaving a
 * door's cell is always allowed. The room is won the turn any self reaches
 * `exit`.
 *
 * Par is the fewest turns with the selves the room gives, from an exact
 * breadth-first search over where all the selves stand (at most 36³ places).
 * A room is impossible, with any number of selves, exactly when `flood` never
 * reaches the exit: colour where you can walk, open every door whose pad is
 * coloured (one self can wait there for good), and repeat until nothing opens.
 *
 * Cells are numbered r * n + c.
 */
export interface Room {
  n: number
  start: number
  exit: number
  walls: readonly number[]
  gates: readonly { pad: number; door: number }[]
  /** How many selves the player gets. On a solvable room, the fewest that can do it. */
  selves: number
}

/** The move that stands still. Moves 0 to 3 are up, right, down, left. */
export const WAIT = 4
const DR = [-1, 0, 1, 0, 0], DC = [0, 1, 0, -1, 0]

/** The cell a move leads to, or null when it runs off the board or into a wall. Doors are not looked at. */
export function dest(r: Room, from: number, move: number): number | null {
  const y = Math.floor(from / r.n) + DR[move], x = (from % r.n) + DC[move]
  if (y < 0 || x < 0 || y >= r.n || x >= r.n) return null
  const to = y * r.n + x
  return r.walls.includes(to) ? null : to
}

/** The gate that stops a step from `from` to `to`, or -1. `earlier` is where the earlier selves stand as the turn begins. */
export function shutDoor(r: Room, from: number, to: number, earlier: readonly number[]): number {
  if (from === to) return -1
  const g = r.gates.findIndex(x => x.door === to)
  return g < 0 || earlier.includes(r.gates[g].pad) ? -1 : g
}

export interface Replay {
  /** at[self][t] is where a self stands after t turns, for t = 0 to `turns`. */
  at: number[][]
  /** The turn (from 0) a self met a wall or a shut door and stopped for good, or null. */
  jam: (number | null)[]
}

/** Plays every walk together for `turns` turns. Walks are in the order they were recorded. */
export function play(r: Room, walks: readonly (readonly number[])[], turns: number): Replay {
  const at = walks.map(() => [r.start]), jam: (number | null)[] = walks.map(() => null)
  for (let t = 0; t < turns; t++) {
    const now = at.map(a => a[t])
    walks.forEach((w, i) => {
      let to = now[i]
      if (t < w.length && jam[i] === null) {
        const d = dest(r, to, w[t])
        if (d === null || shutDoor(r, to, d, now.slice(0, i)) >= 0) jam[i] = t
        else to = d
      }
      at[i].push(to)
    })
  }
  return { at, jam }
}

/**
 * A walk with one more move recorded at turn t. Repeating what is already
 * there changes nothing; anything else records over the rest. If time was
 * dragged past the end, the gap is filled with waits, and whatever came after
 * a jam is dropped.
 */
export function record(walk: readonly number[], jam: number | null, t: number, move: number): number[] {
  const good = walk.slice(0, jam ?? walk.length)
  if (good[t] === move) return good
  const kept = good.slice(0, t)
  while (kept.length < t) kept.push(WAIT)
  return [...kept, move]
}

export interface Way {
  /** Turns until somebody is out, counted from turn 0. */
  par: number
  /** One best walk per self, each `par` moves long, with as few steps (and so as many waits) as par allows. */
  walks: number[][]
}

/** What the search needs to know about a room, worked out once. */
function compile(r: Room) {
  const N = r.n * r.n, gate = new Int8Array(N).fill(-1), pad = new Int32Array(N)
  r.gates.forEach((g, i) => { gate[g.door] = i; pad[g.pad] |= 1 << i })
  const next = Array.from({ length: N }, (_, c) => [0, 1, 2, 3, WAIT].flatMap(m => { const to = dest(r, c, m); return to === null ? [] : [to] }))
  return { N, gate, pad, next }
}

/**
 * The fewest turns to get out with `selves` selves, or null if they can't.
 * `fixed` holds the walks of the earlier selves, already recorded, and
 * `begun` what the next self has recorded so far; both are kept as they are
 * (they must play without a jam). The rest are free. Without them this is the
 * room's par.
 *
 * One layer of the search is one turn. A place seen before is skipped once
 * the recorded walks are over; until then the same place at another turn is a
 * different one. Every place on a shortest way is met at its first turn, so
 * keeping the cheapest arrival within a layer gives the fewest steps among
 * all the ways at par.
 */
export function solve(r: Room, selves = r.selves, fixed: readonly (readonly number[])[] = [], begun: readonly number[] = [], limit = Infinity): Way | null {
  const { N, gate, pad, next } = compile(r), free = selves - fixed.length
  const settled = Math.max(begun.length, ...fixed.map(w => w.length))
  const old = play(r, [...fixed, begun], settled).at
  const seen = new Int32Array(N ** free).fill(-1), slot = new Int32Array(N ** free)
  type Layer = { code: number[]; from: number[]; steps: number[] }
  const decode = (code: number) => { const a = new Array<number>(free); for (let i = free - 1; i >= 0; i--) { a[i] = code % N; code = Math.floor(code / N) } return a }
  const layers: Layer[] = [{ code: [Array.from({ length: free }).reduce<number>(c => c * N + r.start, 0)], from: [-1], steps: [0] }]
  seen[layers[0].code[0]] = 0
  for (let t = 0; t < limit; t++) {
    const cur = layers[t], out: Layer = { code: [], from: [], steps: [] }, stamp = Math.min(t + 1, settled)
    let base = 0
    for (let j = 0; j < fixed.length; j++) base |= pad[old[j][Math.min(t, settled)]]
    let won = -1
    for (let s = 0; s < cur.code.length; s++) {
      const a = decode(cur.code[s])
      const go = (i: number, held: number, code: number, steps: number, home: boolean) => {
        if (i === free) {
          if (seen[code] === stamp) {
            // Met earlier in this very layer? Keep the cheaper way in.
            const k = slot[code]
            if (out.code[k] === code && steps < out.steps[k]) { out.from[k] = s; out.steps[k] = steps } else return
            if (home && steps < out.steps[won]) won = k
            return
          }
          seen[code] = stamp; slot[code] = out.code.length
          if (home && (won < 0 || steps < out.steps[won])) won = out.code.length
          out.code.push(code); out.from.push(s); out.steps.push(steps)
          return
        }
        const c = a[i], after = held | pad[c]
        if (i === 0 && t < begun.length) { const to = old[fixed.length][t + 1]; go(1, after, to, steps + (to === c ? 0 : 1), home || to === r.exit); return }
        for (const to of next[c]) {
          const g = gate[to]
          if (g >= 0 && to !== c && !(held & (1 << g))) continue
          go(i + 1, after, code * N + to, steps + (to === c ? 0 : 1), home || to === r.exit)
        }
      }
      go(0, base, 0, cur.steps[s], false)
    }
    if (!out.code.length) return null
    layers.push(out)
    if (won >= 0) {
      const path: number[][] = []
      for (let k = won, l = t + 1; l >= 0; k = layers[l].from[k], l--) path.unshift(decode(layers[l].code[k]))
      const moves = (i: number) => path.slice(1).map((p, k) => [0, 1, 2, 3, WAIT].find(m => dest(r, path[k][i], m) === p[i])!)
      return { par: t + 1, walks: [...fixed.map(w => [...w]), ...Array.from({ length: free }, (_, i) => moves(i))] }
    }
  }
  return null
}

/**
 * Everywhere anyone could ever stand, with as many selves as you like, in
 * rounds: the cells coloured before any door opens, then those each new batch
 * of open doors adds. Doors listed in `shut` never open.
 */
export function flood(r: Room, shut: readonly number[] = []): number[][] {
  const seen = new Set<number>([r.start]), open = new Set<number>(), rounds: number[][] = []
  let first = [r.start]
  for (;;) {
    const round = first, q = [...seen]
    first = []
    while (q.length) {
      const c = q.pop()!
      for (let m = 0; m < 4; m++) {
        const to = dest(r, c, m)
        if (to === null || seen.has(to)) continue
        const g = r.gates.findIndex(x => x.door === to)
        if (g >= 0 && !open.has(g)) continue
        seen.add(to); round.push(to); q.push(to)
      }
    }
    rounds.push(round)
    const more = r.gates.flatMap((g, i) => (!open.has(i) && !shut.includes(i) && seen.has(g.pad) ? [i] : []))
    if (!more.length) return rounds
    more.forEach(i => open.add(i))
  }
}

/** Whether enough selves could get out. */
export const canEscape = (r: Room, shut?: readonly number[]) => flood(r, shut).some(cells => cells.includes(r.exit))

/** The gates that never open: their pads are out of everyone's reach. Empty on a solvable room that needs every door. */
export function stuckGates(r: Room): number[] {
  const seen = new Set(flood(r).flat())
  return r.gates.flatMap((g, i) => (seen.has(g.pad) ? [] : [i]))
}

export type Advice =
  | { do: 'move'; move: number }
  /** This self has done its part: rewind. */
  | { do: 'rewind' }
  /** An earlier walk (or the start of this one) rules out getting out. Record self `self` again. */
  | { do: 'redo'; self: number }

/** Hint 3 on a solvable room: the best thing to do next with self `cur` standing at turn t. */
export function advise(r: Room, walks: readonly (readonly number[])[], cur: number, t: number): Advice {
  // What this self has really done by turn t, as clean moves (a jam becomes waits).
  const { at } = play(r, walks.slice(0, cur + 1), Math.max(t, ...walks.map(w => w.length)))
  const clean = (i: number, len: number) => Array.from({ length: len }, (_, k) => [0, 1, 2, 3, WAIT].find(m => dest(r, at[i][k], m) === at[i][k + 1])!)
  const fixed = walks.slice(0, cur).map((w, i) => clean(i, w.length))
  const way = solve(r, r.selves, fixed, clean(cur, t))
  if (way) {
    const rest = way.walks[cur].slice(t)
    if (cur + 1 < r.selves && rest.every(m => m === WAIT)) return { do: 'rewind' }
    // Told to wait? If the next real step is just as good now, say that instead.
    const step = rest.find(m => m !== WAIT)
    if (rest[0] === WAIT && step !== undefined) {
      const c = at[cur][t], to = dest(r, c, step)!, now = at.slice(0, cur).map(a => a[t])
      if (shutDoor(r, c, to, now) < 0 && solve(r, r.selves, fixed, [...clean(cur, t), step])?.par === way.par) return { do: 'move', move: step }
    }
    return { do: 'move', move: rest[0] }
  }
  let self = cur
  while (self > 0 && !solve(r, r.selves, fixed.slice(0, self))) self--
  return { do: 'redo', self }
}

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Per level: board size, doors, walls, selves, the par range and the share of rooms that can't be done. */
export const RULES: Record<Level, { n: number; gates: number; walls: number; selves: number; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 4, gates: 1, walls: 5, selves: 2, par: [4, 6], impossible: 0 },
  Easy: { n: 5, gates: 1, walls: 8, selves: 2, par: [7, 10], impossible: 0 },
  Medium: { n: 5, gates: 2, walls: 8, selves: 2, par: [9, 16], impossible: 0.2 },
  Hard: { n: 6, gates: 3, walls: 14, selves: 3, par: [11, 20], impossible: 0.25 },
}

export interface Board extends Room { level: Level; /** null: it can't be done. */ par: number | null }

const same = (a: Room, b: Room) => a.start === b.start && a.exit === b.exit && a.walls.join() === b.walls.join() && JSON.stringify(a.gates) === JSON.stringify(b.gates)

/**
 * A random room for the level. A solvable one is kept only if every door is
 * needed (shut any one for good and no number of selves gets out), one self
 * fewer can't do it, and par is in range. An impossible one is kept only if
 * the exit and every pad would be in reach with the doors gone, and at least
 * one door does open, so the trap has to be looked for.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Room): Board {
  const R = RULES[level], N = R.n * R.n, all = Array.from({ length: N }, (_, i) => i)
  const wantCant = rng() < R.impossible
  for (let tries = 0; tries < 500_000; tries++) {
    const p = shuffle(rng, all), gates = Array.from({ length: R.gates }, (_, i) => ({ pad: p[2 + 2 * i], door: p[3 + 2 * i] }))
    const at = 2 + 2 * R.gates
    const room: Room = { n: R.n, start: p[0], exit: p[1], gates, walls: p.slice(at, at + R.walls).sort((a, b) => a - b), selves: R.selves }
    if (avoid && same(room, avoid)) continue
    if (canEscape(room) === wantCant) continue
    if (wantCant) {
      const bare = flood({ ...room, gates: [] })[0]
      if (flood(room).length < 2 || !bare.includes(room.exit) || gates.some(g => !bare.includes(g.pad))) continue
      return { ...room, level, par: null }
    }
    if (gates.some((_, i) => canEscape(room, [i])) || solve(room, R.selves - 1)) continue
    const way = solve(room, R.selves, [], [], R.par[1])
    if (!way || way.par < R.par[0]) continue
    return { ...room, level, par: way.par }
  }
  /* v8 ignore next */
  throw new Error(`no ${level} room found`)
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 45, Hard: 80 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `pastme:${level}`
