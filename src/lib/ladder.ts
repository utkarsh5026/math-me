import pairData from '../data/opposites.json'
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

/** The candy colours an opposite pair is drawn in: names from PALETTE in src/components/ui.tsx. */
export const PAIR_TONES = ['violet', 'mint', 'sun', 'pink', 'sky', 'lime', 'orange', 'lilac', 'coral'] as const
export type PairTone = (typeof PAIR_TONES)[number]

/**
 * An opposite ladder (docs/hooks/ladder.md, ladder-1): a start and goal that
 * mean something together, like COLD and WARM, drawn in two colours. `also`
 * names words a person checked as everyday that the everyday list leaves out
 * (CORD for COLD to WARM); they count as everyday for this pair only.
 */
export interface Pair { start: string; goal: string; tones: readonly [PairTone, PairTone]; also?: readonly string[] }

/** The hand-made list in src/data/opposites.json. */
export const PAIRS: readonly Pair[] = (pairData as unknown as { pairs: Pair[] }).pairs

/** A board. `tones` and `also` mark an opposite ladder: its two colours and the extra everyday words of its pair. */
export interface Board { level: Level; start: string; goal: string; par: number; tones?: readonly [PairTone, PairTone]; also?: readonly string[] }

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

/**
 * Par for a board from `start` to `goal` on the level, or null if it isn't
 * fair. Fair means what `generate` promises for every board: start and goal
 * are different everyday words of the level's length, par (the fewest steps
 * over the whole list) is in the level's range, and some shortest ladder uses
 * only everyday words, here with `also` counted as everyday.
 */
export function legPar(dict: Dict, level: Level, start: string, goal: string, also?: readonly string[]): number | null {
  const { len, par: [lo, hi] } = RULES[level]
  if (dict.len !== len || start.length !== len || goal.length !== len || start === goal) return null
  if (!dict.isCommon(start) || !dict.isCommon(goal)) return null
  const par = distances(dict, start).get(goal)
  if (par === undefined || par < lo || par > hi) return null
  const usual = distances(dict, start, usualOn(dict, also)).get(goal)
  return usual === par ? par : null
}

/**
 * Par for an opposite pair on a level, or null if the pair isn't fair there
 * (see `legPar`, with the pair's `also` words counted as everyday). Every
 * `also` word must be in the list.
 */
export function pairPar(dict: Dict, level: Level, pair: Pair): number | null {
  if (pair.also?.some(w => !dict.has(w))) return null
  return legPar(dict, level, pair.start, pair.goal, pair.also)
}

/** The level's fair opposite ladders, as boards, in list order. Pairs of another length are skipped. */
export function opposites(dict: Dict, level: Level, pairs: readonly Pair[] = PAIRS): Board[] {
  const out: Board[] = []
  for (const p of pairs) {
    if (p.start.length !== RULES[level].len) continue
    const par = pairPar(dict, level, p)
    if (par !== null) out.push({ level, start: p.start, goal: p.goal, par, tones: p.tones, ...(p.also?.length ? { also: p.also } : {}) })
  }
  return out
}

/** The levels that have at least one opposite pair in the list (by word length). */
export const oppositeLevels = (pairs: readonly Pair[] = PAIRS): Level[] =>
  LEVELS.filter(l => pairs.some(p => p.start.length === RULES[l].len))

/**
 * A shuffled order to deal boards in, so none repeats until all have been
 * played. `avoid` (the board just played) never comes first when there's a choice.
 */
export function deck(boards: readonly Board[], rng: Rng = Math.random, avoid?: Board): Board[] {
  const out = [...boards]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  if (avoid && out.length > 1 && out[0].start === avoid.start && out[0].goal === avoid.goal) [out[0], out[out.length - 1]] = [out[out.length - 1], out[0]]
  return out
}

/** Whether a word counts as everyday on this board: the list's everyday words plus an opposite pair's `also` words. */
function usualOn(dict: Dict, also?: readonly string[]) { return (w: string) => dict.isCommon(w) || !!also?.includes(w) }

/* Relays (docs/hooks/ladder.md, ladder-2) */

/** Ladders in a relay. */
export const RELAY_LEGS = 5
/** Extra XP for a relay at par with no help from Pi's word, paid with the last leg. */
export const RELAY_BONUS = 40

/**
 * Every fair goal for a board starting at `start` (the rule `generate` uses),
 * leaving out words in `used`. In A–Z order.
 */
export function legGoals(dict: Dict, level: Level, start: string, used: ReadonlySet<string> = new Set()): string[] {
  const { par: [lo, hi] } = RULES[level]
  const all = distances(dict, start), usual = distances(dict, start, dict.isCommon)
  return dict.common.filter(g => {
    const d = all.get(g)
    return d !== undefined && d >= lo && d <= hi && usual.get(g) === d && !used.has(g)
  })
}

/** How many goals each leg tries before giving up on its start, and how many legs one search may look at in all. */
const CHAIN_TRIES = 8, CHAIN_BUDGET = 60

/**
 * A chain of `legs` fair legs from `from`, as its words (legs + 1 of them),
 * with no word twice. Goals are tried in a random order, and a goal with no
 * fair onward leg is dropped for the next one (backtracking).
 */
function chain(dict: Dict, level: Level, from: string, legs: number, used: Set<string>, rng: Rng, budget: { left: number }): string[] | null {
  if (legs === 0) return [from]
  if (budget.left-- <= 0) return null
  const goals = legGoals(dict, level, from, used)
  for (let k = 0; k < CHAIN_TRIES && goals.length; k++) {
    const g = goals.splice(Math.floor(rng() * goals.length), 1)[0]
    used.add(g)
    const rest = chain(dict, level, g, legs - 1, used, rng, budget)
    if (rest) return [from, ...rest]
    used.delete(g)
  }
  return null
}

/** Boards for consecutive words of a chain: each goal is the next leg's start. */
const legsOf = (dict: Dict, level: Level, words: readonly string[]): Board[] =>
  words.slice(1).map((goal, i) => ({ level, start: words[i], goal, par: distances(dict, words[i]).get(goal)! }))

/**
 * A relay: `legs` boards in a chain, where each leg starts on the last leg's
 * goal. Every leg is fair by the same rule as `generate` (so its par is exact),
 * no word is a start or goal twice, and the relay's par is the sum of the legs'.
 *
 * - With `start`, the first leg starts there.
 * - With `last` (an opposite pair's board), the relay ends on it: the other
 *   legs are found backwards from its start. The network goes both ways and
 *   fairness doesn't care about direction, so each leg read forwards is fair.
 * - With neither, the start is a random everyday word, tried again until a
 *   chain is found.
 *
 * Null when a given `start` or `last` has no chain.
 */
export function relay(dict: Dict, level: Level, rng: Rng = Math.random, opts: { legs?: number; start?: string; last?: Board } = {}): Board[] | null {
  const legs = opts.legs ?? RELAY_LEGS
  if (dict.len !== RULES[level].len) throw new Error(`level ${level} needs ${RULES[level].len}-letter words, got ${dict.len}`)
  const { last } = opts
  if (last) {
    if (legs < 1) return null
    const back = chain(dict, level, last.start, legs - 1, new Set([last.start, last.goal]), rng, { left: CHAIN_BUDGET })
    return back && [...legsOf(dict, level, [...back].reverse()), last]
  }
  if (opts.start !== undefined) {
    const words = chain(dict, level, opts.start, legs, new Set([opts.start]), rng, { left: CHAIN_BUDGET })
    return words && legsOf(dict, level, words)
  }
  for (let tries = 0; tries < 50; tries++) {
    const start = dict.common[Math.floor(rng() * dict.common.length)]
    const words = chain(dict, level, start, legs, new Set([start]), rng, { left: CHAIN_BUDGET })
    if (words) return legsOf(dict, level, words)
  }
  /* v8 ignore next */
  throw new Error(`no ${level}-letter relay found`)
}

/**
 * A relay for the deal: one that ends on the first of `pairs` (opposite
 * boards, in deck order) that a chain can reach, else a plain relay. Returns
 * the legs and which pair it used (its index in `pairs`), if any.
 */
export function dealRelay(dict: Dict, level: Level, pairs: readonly Board[], rng: Rng = Math.random): { legs: Board[]; pair: number | null } {
  for (let i = 0; i < pairs.length; i++) {
    const legs = relay(dict, level, rng, { last: pairs[i] })
    if (legs) return { legs, pair: i }
  }
  return { legs: relay(dict, level, rng)!, pair: null }
}

/** How one leg went: steps taken, whether Pi's word was used, and whether this result came from trying the leg again. */
export interface LegResult { steps: number; helped: boolean; retried?: boolean }

/**
 * The result a leg keeps after another try: the new one if it earns more stars,
 * or the same stars in fewer steps, else the old one. A kept retry is marked,
 * because the relay bonus is for legs at par the first time.
 */
export function bestLeg(par: number, before: LegResult, now: LegResult): LegResult {
  const a = starsFor(before.steps, par, before.helped), b = starsFor(now.steps, par, now.helped)
  return b > a || (b === a && now.steps < before.steps) ? { steps: now.steps, helped: now.helped, retried: true } : before
}

/**
 * A relay's score from its legs so far: total steps against total par, stars
 * by the shared rule on the totals, and the bonus for a relay at par with no
 * help and no leg tried again. A leg can't beat its par, so the relay is at par only when every leg is.
 */
export function relayScore(legs: readonly Board[], results: readonly LegResult[]) {
  const par = legs.slice(0, results.length).reduce((s, l) => s + l.par, 0)
  const steps = results.reduce((s, r) => s + r.steps, 0)
  const helped = results.some(r => r.helped)
  const perfect = steps <= par && !helped && !results.some(r => r.retried)
  return { par, steps, helped, perfect, stars: starsFor(steps, par, helped), bonus: perfect ? RELAY_BONUS : 0 }
}

/** A relay in progress as kept in storage: its words, whether the last leg is an opposite pair, and the legs played so far. */
export interface SavedRelay { level: Level; words: string[]; pair: boolean; results: LegResult[]; n: number }

export const saveRelay = (legs: readonly Board[], results: readonly LegResult[], n: number): SavedRelay => ({
  level: legs[0].level, words: [legs[0].start, ...legs.map(l => l.goal)], pair: !!legs[legs.length - 1].tones, results: results.map(r => ({ ...r })), n,
})

/**
 * A saved relay back as boards, checked again against today's word lists, or
 * null if anything is off: a word list change that breaks a leg, a broken
 * chain, a repeated word, a pair that's no longer listed, odd results, or a
 * relay that's already over. The pair's colours and extra words come from the
 * list, not from storage.
 */
export function loadRelay(dict: Dict, level: Level, saved: unknown, pairs: readonly Pair[] = PAIRS): { legs: Board[]; results: LegResult[]; n: number } | null {
  if (!saved || typeof saved !== 'object') return null
  const s = saved as Partial<SavedRelay>
  if (s.level !== level || !Array.isArray(s.words) || s.words.length !== RELAY_LEGS + 1 || !Array.isArray(s.results)) return null
  if (!s.words.every(w => typeof w === 'string') || new Set(s.words).size !== s.words.length) return null
  if (typeof s.n !== 'number' || !Number.isInteger(s.n) || s.n < 1) return null
  const words = s.words as string[]
  const legs: Board[] = []
  for (let i = 0; i < RELAY_LEGS; i++) {
    const pair = s.pair && i === RELAY_LEGS - 1 ? pairs.find(p => p.start === words[i] && p.goal === words[i + 1]) : undefined
    if (s.pair && i === RELAY_LEGS - 1 && !pair) return null
    const par = pair ? pairPar(dict, level, pair) : legPar(dict, level, words[i], words[i + 1])
    if (par === null) return null
    legs.push({ level, start: words[i], goal: words[i + 1], par, ...(pair ? { tones: pair.tones, ...(pair.also?.length ? { also: pair.also } : {}) } : {}) })
  }
  const results = s.results as unknown[]
  if (results.length >= RELAY_LEGS) return null
  const ok = results.every((r, i): r is LegResult => {
    const x = r as Partial<LegResult> | null
    return !!x && typeof x.helped === 'boolean' && (x.retried === undefined || typeof x.retried === 'boolean') && typeof x.steps === 'number' && Number.isInteger(x.steps) && x.steps >= legs[i].par && x.steps < 1000
  })
  return ok ? { legs, results: (results as LegResult[]).map(r => ({ steps: r.steps, helped: r.helped, ...(r.retried ? { retried: true } : {}) })), n: s.n } : null
}

/** Exact steps left from each word to the goal (the network goes both ways, so this is a search from the goal). */
export const fromGoal = (dict: Dict, goal: string) => distances(dict, goal)

/**
 * One best next word toward the goal, for the last hint: a neighbour one step
 * closer, an everyday word if there is one (counting an opposite pair's
 * `also` words), else the first in A–Z order.
 * Null at the goal or if the goal can't be reached from here.
 */
export function nextWord(dict: Dict, toGoal: ReadonlyMap<string, number>, word: string, also?: readonly string[]): string | null {
  const d = toGoal.get(word)
  if (!d) return null
  const closer = dict.neighbours(word).filter(n => toGoal.get(n) === d - 1).sort()
  return closer.find(usualOn(dict, also)) ?? closer[0]
}

/** Which letter (0-based) the next best word changes. */
export const changedAt = (a: string, b: string) => [...b].findIndex((c, i) => c !== a[i])

/**
 * A few shortest ladders from start to goal, everyday words first, for the
 * after-solve reveal. Each is a real ladder of exactly par steps.
 */
export function shortestLadders(dict: Dict, start: string, goal: string, max = 3, also?: readonly string[]): string[][] {
  const toGoal = fromGoal(dict, goal), par = toGoal.get(start), usual = usualOn(dict, also)
  if (par === undefined) return []
  const out: string[][] = []
  const walk = (path: string[]) => {
    if (out.length >= max) return
    const w = path[path.length - 1], d = toGoal.get(w)!
    if (d === 0) { out.push(path); return }
    const next = dict.neighbours(w).filter(n => toGoal.get(n) === d - 1)
      .sort((a, b) => Number(usual(b)) - Number(usual(a)) || (a < b ? -1 : 1))
    for (const n of next) walk([...path, n])
  }
  walk([start])
  return out
}

/** Where a finished ladder lost steps against par (see `review`). */
export interface Review {
  /** Exact steps left to the goal from each word of the ladder. */
  left: number[]
  /** Steps each word cost over a shortest ladder: 0 one closer, 1 no closer, 2 one further away. The start costs 0. */
  cost: number[]
  /** The first word that cost anything, or null at par. */
  turn: number | null
  /** The turn matched a new letter of the goal, and still led away from it. */
  trap: boolean
}

/**
 * Looks back over a finished ladder. A step moves at most one closer to the
 * goal, so each word's cost is 1 + how much the distance left changed, and the
 * costs add up to exactly the steps over par. It only talks about words the
 * player used, so it shows where par slipped without giving a better word away.
 */
export function review(toGoal: ReadonlyMap<string, number>, path: readonly string[]): Review {
  const left = path.map(w => toGoal.get(w)!), goal = path[path.length - 1]
  const cost = left.map((d, i) => (i === 0 ? 0 : d - left[i - 1] + 1))
  const at = cost.findIndex(c => c > 0)
  return { left, cost, turn: at < 0 ? null : at, trap: at > 0 && hamming(path[at], goal) < hamming(path[at - 1], goal) }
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
  const ladders = shortestLadders(dict, board.start, board.goal, max, board.also)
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

/** The sky behind the ladder, bottom to top: one band for each leg of a relay (RELAY_LEGS of them). The page adds one more of night above the last. */
export const SKY_BANDS = ['grass', 'roofs', 'clouds', 'high', 'stars'] as const

/**
 * How far the sky behind the ladder has sunk, in bands: one per leg, and a
 * little more for each rung of this leg, never more than half a band, so a
 * leg's sky is never reached early. It takes only the leg and the rung count:
 * nothing about how near the goal you are, so it can't give a way away.
 */
export const skyDepth = (leg: number, steps: number) => leg + Math.min(Math.max(steps, 0), 8) * 0.06
