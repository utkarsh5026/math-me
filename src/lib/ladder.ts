import { boardXp, starsFor } from './puzzle'
import type { Rng } from './rng'
import { distances, hamming, type Dict, type WordLength } from './words'

export { starsFor }

/**
 * Ladder (word ladder): turn the start word into the goal, one letter at a
 * time, every step a real word.
 *
 * Fair by construction: a board picks its start, then searches outward from it
 * (src/lib/words.ts) and picks the goal only from words that search reached.
 * So every board has a ladder, and its par, the fewest steps, is exact. Steps
 * may use any word in the big list, and par is worked out over that same list,
 * so par can't be beaten. Start and goal are everyday words, and at least one
 * shortest ladder uses only everyday words, so par never needs an odd word.
 */

export const LEVELS = ['3', '4', '5', '6'] as const
export type Level = (typeof LEVELS)[number]

/** Word length, the par range and the XP bonus per level. Longer words have fewer neighbours, so 6-letter ladders are hard even when short. */
export const RULES: Record<Level, { len: WordLength; par: readonly [number, number]; xp: number }> = {
  '3': { len: 3, par: [3, 4], xp: 0 },
  '4': { len: 4, par: [4, 6], xp: 20 },
  '5': { len: 5, par: [4, 7], xp: 40 },
  '6': { len: 6, par: [3, 6], xp: 60 },
}

export interface Board { level: Level; start: string; goal: string; par: number }

/**
 * A random board for the level. Tries everyday start words until one has an
 * everyday goal whose distance is in the level's par range and which can be
 * reached in par steps through everyday words alone. `avoid` is the board just
 * played, never dealt twice in a row.
 */
export function generate(dict: Dict, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { len, par: [lo, hi] } = RULES[level]
  if (dict.len !== len) throw new Error(`level ${level} needs ${len}-letter words, got ${dict.len}`)
  const starts = dict.common
  for (let tries = 0; tries < 400; tries++) {
    const start = starts[Math.floor(rng() * starts.length)]
    const all = distances(dict, start)
    const usual = distances(dict, start, dict.isCommon)
    const goals = dict.common.filter(g => {
      const d = all.get(g)
      return d !== undefined && d >= lo && d <= hi && usual.get(g) === d && !(avoid && avoid.start === start && avoid.goal === g)
    })
    if (!goals.length) continue
    const goal = goals[Math.floor(rng() * goals.length)]
    return { level, start, goal, par: all.get(goal)! }
  }
  /* v8 ignore next */
  throw new Error(`no ${level}-letter board found`)
}

/** Exact steps left from each word to the goal (the network goes both ways, so this is a search from the goal). */
export const fromGoal = (dict: Dict, goal: string) => distances(dict, goal)

/**
 * One best next word toward the goal, for the last hint: a neighbour one step
 * closer, an everyday word if there is one, else the first in A–Z order.
 * Null at the goal or if the goal can't be reached from here.
 */
export function nextWord(dict: Dict, toGoal: ReadonlyMap<string, number>, word: string): string | null {
  const d = toGoal.get(word)
  if (!d) return null
  const closer = dict.neighbours(word).filter(n => toGoal.get(n) === d - 1).sort()
  return closer.find(dict.isCommon) ?? closer[0]
}

/** Which letter (0-based) the next best word changes. */
export const changedAt = (a: string, b: string) => [...b].findIndex((c, i) => c !== a[i])

/**
 * A few shortest ladders from start to goal, everyday words first, for the
 * after-solve reveal. Each is a real ladder of exactly par steps.
 */
export function shortestLadders(dict: Dict, start: string, goal: string, max = 3): string[][] {
  const toGoal = fromGoal(dict, goal), par = toGoal.get(start)
  if (par === undefined) return []
  const out: string[][] = []
  const walk = (path: string[]) => {
    if (out.length >= max) return
    const w = path[path.length - 1], d = toGoal.get(w)!
    if (d === 0) { out.push(path); return }
    const next = dict.neighbours(w).filter(n => toGoal.get(n) === d - 1)
      .sort((a, b) => Number(dict.isCommon(b)) - Number(dict.isCommon(a)) || (a < b ? -1 : 1))
    for (const n of next) walk([...path, n])
  }
  walk([start])
  return out
}

export interface Network {
  /** Rows by distance from the start: row 0 is the start. */
  rows: string[][]
  edges: { a: string; b: string; kind: 'par' | 'you' }[]
}

/**
 * The picture shown after a solve: a few shortest ladders (mint) and the
 * player's own ladder (violet), each word in the row of its distance from the
 * start.
 */
export function network(dict: Dict, board: Board, path: readonly string[], max = 3): Network {
  const fromStart = distances(dict, board.start)
  const ladders = shortestLadders(dict, board.start, board.goal, max)
  const rows: string[][] = []
  const add = (w: string) => {
    const r = fromStart.get(w)!
    rows[r] ??= []
    if (!rows[r].includes(w)) rows[r].push(w)
  }
  ladders.forEach(l => l.forEach(add))
  path.forEach(add)
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  const seen = new Set<string>()
  const edges: Network['edges'] = []
  for (const l of ladders) for (let i = 1; i < l.length; i++) {
    const k = key(l[i - 1], l[i])
    if (!seen.has(k)) { seen.add(k); edges.push({ a: l[i - 1], b: l[i], kind: 'par' }) }
  }
  for (let i = 1; i < path.length; i++) edges.push({ a: path[i - 1], b: path[i], kind: 'you' })
  return { rows: rows.map(r => r ?? []), edges }
}

/**
 * Why par can't be beaten: each step changes one letter, so a ladder needs at
 * least as many steps as letters that differ. Par above that floor means a
 * detour: some letter has to change twice.
 */
export function floor(board: Board) {
  const differ = hamming(board.start, board.goal)
  return { differ, detour: board.par - differ }
}

export const xpForBoard = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `ladder:${level}`
