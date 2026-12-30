import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/**
 * Borders: areas and votes. Berries and blueberries stand on an n × n cake cut
 * into n joined-up areas of n squares. Whoever has more fruit in an area wins
 * it, and there are always fewer berries than blueberries. A move trades two
 * squares between two areas, as long as both stay in one piece, and berries
 * need most of the areas.
 *
 * There are few enough maps to know them all (10 on 3 × 3, 4,006 on 5 × 5),
 * so par is exact: a breadth-first search over every map a trade can reach.
 *
 * "Can't be done" is only ever offered for a reason anyone can count: `need`
 * areas take `need` berries each, so fewer than need × need can never win.
 * With exactly enough berries some cakes fail too, but nothing the player can
 * see proves it, so those are never dealt.
 */

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]
export const levelKey = (l: Level) => `borders:${l}`

/** How many berries a winnable cake can have, its par, and how often a cake can't be done. */
export const RULES: Record<Level, { n: 3 | 5; berries: readonly number[]; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 3, berries: [4], par: [1, 2], impossible: 0 },
  Easy: { n: 5, berries: [11, 12], par: [2, 3], impossible: 0 },
  Medium: { n: 5, berries: [10], par: [3, 4], impossible: 1 / 6 },
  Hard: { n: 5, berries: [9, 10], par: [5, 7], impossible: 1 / 6 },
}

/** Two squares that change places, each joining the other's area. */
export type Trade = readonly [number, number]
export interface Board {
  level: Level
  n: number
  /** Whether each square holds a berry (or else a blueberry). */
  votes: readonly boolean[]
  /** The area each square is in at the start, 0 to n - 1. */
  start: readonly number[]
  /** Fewest trades to win, or null when it can't be done. */
  par: number | null
}

/** Fruit that wins an area, and areas that win the cake: more than half of n, both times. */
export const needOf = (n: number) => (n + 1) / 2
export const nextTo = (c: number, n: number) => [c - n, c + n, c % n ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1].filter(x => x >= 0 && x < n * n)
export const cellsOf = (map: readonly number[], area: number) => map.flatMap((a, c) => (a === area ? [c] : []))
export const berryCount = (votes: readonly boolean[]) => votes.filter(Boolean).length

/** How many berries each area has. */
export function tally(votes: readonly boolean[], map: readonly number[]): number[] {
  const out = new Array<number>(Math.sqrt(map.length)).fill(0)
  map.forEach((a, c) => { if (votes[c]) out[a]++ })
  return out
}
/** The areas berries win. */
export const won = (votes: readonly boolean[], map: readonly number[]) => tally(votes, map).flatMap((b, a) => (b * 2 > Math.sqrt(map.length) ? [a] : []))
export const isWin = (votes: readonly boolean[], map: readonly number[]) => won(votes, map).length >= needOf(Math.sqrt(map.length))

export const swap = (map: readonly number[], a: number, b: number) => map.map((x, c) => (c === a ? map[b] : c === b ? map[a] : x))

/** The squares of an area that its biggest piece can't be walked to from. */
function looseIn(map: readonly number[], area: number): number[] {
  const n = Math.sqrt(map.length), left = new Set(cellsOf(map, area)), parts: number[][] = []
  for (const c of left) {
    const part = [c]
    left.delete(c)
    for (const x of part) for (const y of nextTo(x, n)) if (left.delete(y)) part.push(y)
    parts.push(part)
  }
  return parts.sort((p, q) => q.length - p.length).slice(1).flat()
}
/** The squares a trade would leave cut off from their area. None means the trade is allowed. */
export const cutOff = (map: readonly number[], a: number, b: number) => { const m = swap(map, a, b); return [...looseIn(m, map[a]), ...looseIn(m, map[b])] }
export const canTrade = (map: readonly number[], a: number, b: number) => map[a] !== map[b] && !cutOff(map, a, b).length
/** Every square that `a` may be traded with. */
export const partners = (map: readonly number[], a: number) => map.flatMap((_, b) => (canTrade(map, a, b) ? [b] : []))

// ---------- every map ----------

/** All the maps of a size, as sets of squares (one bit each), and which maps are one trade apart. */
interface Atlas { maps: readonly (readonly number[])[]; index: ReadonlyMap<string, number>; near: readonly (readonly number[])[] }
const atlases = new Map<number, Atlas>()
const bits = (x: number) => { let k = 0; for (let v = x; v; v &= v - 1) k++; return k }
const keyOf = (areas: readonly number[]) => [...areas].sort((a, b) => a - b).join()

export function atlas(n: number): Atlas {
  const had = atlases.get(n)
  if (had) return had
  const N = n * n, all = 2 ** N - 1, beside = Array.from({ length: N }, (_, c) => nextTo(c, n).reduce((s, x) => s | (1 << x), 0))
  // Every joined-up shape of n squares, grown a square at a time.
  let shapes = new Set(beside.map((_, c) => 1 << c))
  for (let k = 1; k < n; k++) {
    const grown = new Set<number>()
    for (const s of shapes) for (let c = 0; c < N; c++) if (!(s & (1 << c)) && s & beside[c]) grown.add(s | (1 << c))
    shapes = grown
  }
  // Fill the board by always covering its first empty square, so each map comes up once.
  const from = Array.from({ length: N }, () => [] as number[]), maps: number[][] = []
  for (const s of shapes) from[31 - Math.clz32(s & -s)].push(s)
  const fill = (used: number, areas: number[]) => {
    const free = all & ~used
    if (!free) { maps.push(areas); return }
    for (const s of from[31 - Math.clz32(free & -free)]) if (!(s & used)) fill(used | s, [...areas, s])
  }
  fill(0, [])
  // Two maps are a trade apart when they share all but two areas, and those differ by one square each.
  const near = maps.map(() => [] as number[]), kin = new Map<string, { i: number; a: number; b: number }[]>()
  maps.forEach((m, i) => {
    for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
      const key = keyOf(m.filter((_, k) => k !== x && k !== y)), list = kin.get(key) ?? []
      for (const o of list) if (bits(m[x] & ~o.a) === 1 || bits(m[x] & ~o.b) === 1) { near[i].push(o.i); near[o.i].push(i) }
      list.push({ i, a: m[x], b: m[y] }); kin.set(key, list)
    }
  })
  const made: Atlas = { maps, index: new Map(maps.map((m, i) => [keyOf(m), i])), near }
  atlases.set(n, made)
  return made
}

const asBits = (cells: readonly boolean[]) => cells.reduce((s, on, c) => (on ? s | (1 << c) : s), 0)
const areasOf = (map: readonly number[]) => Array.from({ length: Math.sqrt(map.length) }, (_, a) => asBits(map.map(x => x === a)))
const winsOf = (berries: number, map: readonly number[]) => map.reduce((s, a) => s + (bits(a & berries) * 2 > map.length ? 1 : 0), 0)

/** Fewest trades from this map to a win, and the first of them. Null when no map wins. */
export function solve(votes: readonly boolean[], map: readonly number[]): { par: number; first: Trade | null } | null {
  const n = Math.sqrt(map.length), { maps, index, near } = atlas(n), berries = asBits(votes), here = index.get(keyOf(areasOf(map)))!
  const came = new Map<number, number>([[here, -1]]), queue = [here]
  for (const i of queue) {
    if (winsOf(berries, maps[i]) >= needOf(n)) {
      let par = 0, step = i, next = i
      for (; came.get(step) !== -1; step = came.get(step)!) { next = step; par++ }
      return { par, first: par ? between(map, maps[next]) : null }
    }
    for (const j of near[i]) if (!came.has(j)) { came.set(j, i); queue.push(j) }
  }
  return null
}
/** The two squares that turn a map into the one given as areas, a trade away. */
function between(map: readonly number[], to: readonly number[]): Trade {
  const target = keyOf(to)
  for (let a = 0; ; a++) for (let b = a + 1; b < map.length; b++) if (map[a] !== map[b] && keyOf(areasOf(swap(map, a, b))) === target) return [a, b]
}

// ---------- dealing ----------

const pickOf = <T>(a: readonly T[], rng: Rng) => a[Math.floor(rng() * a.length)]
/** `count` berries on a cake of n × n, anywhere. */
function scatter(n: number, count: number, rng: Rng): boolean[] {
  const cells = Array.from({ length: n * n }, (_, c) => c)
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]] }
  const on = new Set(cells.slice(0, count))
  return cells.map((_, c) => on.has(c))
}
const labelled = (areas: readonly number[], n: number) => Array.from({ length: n * n }, (_, c) => areas.findIndex(a => a & (1 << c)))

/**
 * A cake of a level. Berries start with one area at most, and a cake that can
 * be done has its par in the level's range. `can` forces the kind (for tests).
 */
export function generate(level: Level, rng: Rng = Math.random, can?: boolean): Board {
  const { n, berries, par: [lo, hi], impossible } = RULES[level], { maps } = atlas(n), need = needOf(n), fair = can ?? rng() >= impossible
  for (;;) {
    const votes = scatter(n, fair ? pickOf(berries, rng) : need * need - 1, rng), start = labelled(pickOf(maps, rng), n)
    if (won(votes, start).length > 1) continue
    if (!fair) return { level, n, votes, start, par: null }
    const par = solve(votes, start)?.par ?? 0
    if (par >= lo && par <= hi) return { level, n, votes, start, par }
  }
}

// ---------- seeing why ----------

/** Fruit that made no difference in an area: the winner's beyond `need`, and all of the loser's. */
export function waste(berries: number, n: number): { berries: number; blue: number } {
  const need = needOf(n), blue = n - berries
  return berries >= need ? { berries: berries - need, blue } : { berries, blue: blue - need }
}
export function wasted(votes: readonly boolean[], map: readonly number[]) {
  const n = Math.sqrt(map.length)
  return tally(votes, map).map(b => waste(b, n)).reduce((s, w) => ({ berries: s.berries + w.berries, blue: s.blue + w.blue }))
}
/** The second hint: the area where the most berries make no difference. It is the same on every cake, so it never says whether one can be done. */
export function wasteful(votes: readonly boolean[], map: readonly number[]): number {
  const n = Math.sqrt(map.length), w = tally(votes, map).map(b => waste(b, n).berries)
  return w.indexOf(Math.max(...w))
}
/** "Can't be done", shown: the berries in groups of `need`, one for each area to win. The last comes up short exactly when there are too few. */
export function groups(votes: readonly boolean[]): number[][] {
  const need = needOf(Math.sqrt(votes.length)), berries = votes.flatMap((b, c) => (b ? [c] : []))
  return Array.from({ length: need }, (_, g) => berries.slice(g * need, (g + 1) * need))
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 75 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export { starsFor }
