import { int, shuffle, type Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts; a run that gets a cake wet caps them. */
export { starsFor }

/**
 * Achoo: keep the cakes dry while everybody sneezes.
 *
 * Creatures sneeze once each, in order, creature 0 first. A sneeze flies
 * straight the way its creature faces and stops at the first thing it meets:
 * a block stops it, a cake gets wet, and a creature is blown one square
 * further on, still facing the same way. It stays put if a block, a cake,
 * another creature or the edge is behind it. So an early sneeze can move the
 * creature that fires a later one.
 *
 * Before the chain starts the player nudges creatures, one square at a time,
 * onto empty squares. Nudging never turns anyone. The board is solved when the
 * whole chain leaves every cake dry.
 *
 * Par is the fewest nudges, from an exact breadth-first search over where
 * everybody stands. Every dealt board has one, so there is no "Can't be done".
 *
 * Cells are numbered r * n + c. Directions 0 to 3 are up, right, down, left.
 */
export interface Setup {
  n: number
  /** Where each creature starts, in the order they sneeze. */
  pos: readonly number[]
  dir: readonly number[]
  cakes: readonly number[]
  blocks: readonly number[]
}
type Fixed = Omit<Setup, 'pos'>

/** Row and column steps for each direction. */
export const STEP = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const

/** The cell one step away, or null past the edge. */
export function beside(n: number, cell: number, dir: number): number | null {
  const r = Math.floor(cell / n) + STEP[dir][0], c = (cell % n) + STEP[dir][1]
  return r < 0 || c < 0 || r >= n || c >= n ? null : r * n + c
}

/** Where a creature on `cell` can be nudged (or blown) in a direction, or null if something is in the way. */
export function room(b: Fixed, pos: readonly number[], cell: number, dir: number): number | null {
  const to = beside(b.n, cell, dir)
  return to === null || b.blocks.includes(to) || b.cakes.includes(to) || pos.includes(to) ? null : to
}

export interface Sneeze {
  who: number
  from: number
  dir: number
  /** How many empty squares it crosses. */
  gap: number
  hit: 'none' | 'block' | 'cake' | 'creature'
  /** The square it stops at, or null when it leaves the board. */
  at: number | null
  /** The creature it hits, and where that creature ends up (`at` itself if it can't move). */
  target: number | null
  to: number | null
}

/** Creature `who`'s sneeze with everybody standing at `pos`. */
export function aim(b: Fixed, pos: readonly number[], who: number): Sneeze {
  const from = pos[who], dir = b.dir[who]
  let gap = 0, at = beside(b.n, from, dir)
  while (at !== null && !b.blocks.includes(at) && !b.cakes.includes(at) && !pos.includes(at)) { gap++; at = beside(b.n, at, dir) }
  const miss = { who, from, dir, gap, at, target: null, to: null }
  if (at === null) return { ...miss, hit: 'none' }
  if (b.blocks.includes(at)) return { ...miss, hit: 'block' }
  if (b.cakes.includes(at)) return { ...miss, hit: 'cake' }
  return { ...miss, hit: 'creature', target: pos.indexOf(at), to: room(b, pos, at, dir) ?? at }
}

export interface Chain {
  sneezes: Sneeze[]
  /** at[k] is where everybody stands before sneeze k; the last entry is after them all. */
  at: number[][]
  /** The sneezes that got a cake wet. */
  wet: number[]
}

/** The whole chain. `held` creatures' sneezes blow nobody back (pass everyone for a world with no blow-back at all). */
export function run(b: Fixed, start: readonly number[], held: readonly number[] = []): Chain {
  const at = [[...start]], sneezes: Sneeze[] = []
  start.forEach((_, i) => {
    const s = aim(b, at[i], i), then = [...at[i]]
    if (s.target !== null && !held.includes(i)) then[s.target] = s.to!
    sneezes.push(s); at.push(then)
  })
  return { sneezes, at, wet: sneezes.filter(s => s.hit === 'cake').map(s => s.who) }
}

export interface Nudge { who: number; dir: number }
export interface Plan { pos: number[]; nudges: Nudge[] }
type Node = { pos: number[]; prev: Node | null; by: Nudge | null }

function plan(end: Node): Plan {
  const nudges: Nudge[] = []
  for (let n: Node = end; n.prev; n = n.prev) nudges.unshift(n.by!)
  return { pos: end.pos, nudges }
}

/**
 * The fewest nudges from `start`, with every place everybody can stand that
 * manages it, or null if it takes more than `max`. With `blow` false it is the
 * answer a player gets who forgets that sneezes move creatures.
 */
export function solve(b: Fixed, start: readonly number[], max: number, blow = true): { par: number; plans: Plan[] } | null {
  const held = blow ? [] : start.map((_, i) => i)
  let layer: Node[] = [{ pos: [...start], prev: null, by: null }]
  const seen = new Set([start.join()])
  for (let par = 0; ; par++) {
    const ends = layer.filter(s => run(b, s.pos, held).wet.length === 0)
    if (ends.length) return { par, plans: ends.map(plan) }
    if (par >= max || !layer.length) return null
    const then: Node[] = []
    for (const s of layer) for (let who = 0; who < start.length; who++) for (let dir = 0; dir < 4; dir++) {
      const to = room(b, s.pos, s.pos[who], dir)
      if (to === null) continue
      const pos = s.pos.slice(); pos[who] = to
      const key = pos.join()
      if (!seen.has(key)) { seen.add(key); then.push({ pos, prev: s, by: { who, dir } }) }
    }
    layer = then
  }
}

/**
 * Whether the blow-back decides the board: every shortest answer that forgets
 * it gets a cake wet (or there is none within par). Then the chain has to be
 * run in your head, not just each sneeze on its own. `naive` is how many
 * nudges the forgetful answer thinks it needs, or null past par.
 */
export function twist(b: Fixed, start: readonly number[], par: number): { decides: boolean; naive: number | null } {
  const flat = solve(b, start, par, false)
  return { decides: !flat || flat.plans.every(p => run(b, p.pos).wet.length > 0), naive: flat?.par ?? null }
}

/** The blow-back that saved the cakes: the first sneeze that moved somebody and, had it not, would have left one wet. Null when no single one did. */
export function saver(b: Fixed, start: readonly number[]): Sneeze | null {
  return run(b, start).sneezes.find(s => s.target !== null && s.to !== s.at && run(b, start, [s.who]).wet.length > 0) ?? null
}

export type Level = 'Learn' | 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Learn', 'Easy', 'Medium', 'Hard']
export interface Rules {
  n: number; creatures: number; cakes: number; blocks: number
  par: readonly [number, number]
  /** Learn only shows somebody being blown back; every other level keeps only boards the blow-back decides. */
  twist: boolean
}
export const RULES: Record<Level, Rules> = {
  Learn: { n: 4, creatures: 2, cakes: 1, blocks: 2, par: [1, 1], twist: false },
  Easy: { n: 5, creatures: 3, cakes: 2, blocks: 3, par: [1, 1], twist: true },
  Medium: { n: 5, creatures: 4, cakes: 3, blocks: 3, par: [2, 2], twist: true },
  Hard: { n: 6, creatures: 5, cakes: 5, blocks: 4, par: [3, 5], twist: true },
}

export interface Board extends Setup { level: Level; par: number }

/** Deals a board: random ones, thrown back until par is in the level's range and the blow-back matters. `avoid` is the board just played. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Setup): Board {
  const R = RULES[level], all = Array.from({ length: R.n * R.n }, (_, i) => i)
  for (;;) {
    const p = shuffle(rng, all), k = R.creatures, c = k + R.cakes
    const b: Setup = { n: R.n, pos: p.slice(0, k), dir: p.slice(0, k).map(() => int(rng, 0, 3)), cakes: p.slice(k, c), blocks: p.slice(c, c + R.blocks) }
    if (avoid && avoid.n === b.n && avoid.pos.join() === b.pos.join()) continue
    const s = solve(b, b.pos, R.par[1])
    if (!s || s.par < R.par[0]) continue
    if (R.twist ? twist(b, b.pos, s.par).decides : run(b, b.pos).sneezes.some(x => x.to !== x.at && x.target !== null)) return { ...b, level, par: s.par }
  }
}

/** Hint 2: who moves in a par answer, in sneezing order. Says where to look, not what to do. */
export function movers(b: Board): number[] {
  const { nudges } = solve(b, b.pos, b.par)!.plans[0]
  return b.pos.flatMap((_, i) => (nudges.some(x => x.who === i) ? [i] : []))
}

/** How far hint 3 looks from where the player has got to. */
export const HINT_DEPTH = 5
/** Hint 3 from any position: the next nudge of a shortest answer, 'go' if the chain is already safe, or 'undo' if they have wandered too far. */
export function advise(b: Fixed, pos: readonly number[]): Nudge | 'go' | 'undo' {
  const s = solve(b, pos, HINT_DEPTH)
  return !s ? 'undo' : s.par === 0 ? 'go' : s.plans[0].nudges[0]
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 45, Hard: 80 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `achoo:${level}`
