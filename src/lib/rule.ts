import { boardXp, type Stars } from './puzzle'
import type { Rng } from './rng'

/**
 * Rule (the 2-4-6 task): a hidden rule decides which trios of digits pass.
 * Test any trio, then prove you found the rule by judging six tricky trios.
 *
 * Digits run from 1 to 9, so there are only 729 trios and everything here is
 * exact: every rule in the book is compared with every other on every trio.
 * That gives par (the fewest tests that rule out every other rule) and a proof
 * that nobody holding a different rule from the book can pass.
 */

export type Trio = readonly [number, number, number]
export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
export const levelKey = (l: Level) => `rule:${l}`

/** All 729 trios in order; `at` gives a trio's place in it. */
export const TRIOS: readonly Trio[] = Array.from({ length: 729 }, (_, i) => [Math.floor(i / 81) + 1, (Math.floor(i / 9) % 9) + 1, (i % 9) + 1] as const)
export const at = (t: Trio) => (t[0] - 1) * 81 + (t[1] - 1) * 9 + t[2] - 1
export const show = (t: Trio) => t.join('-')

export interface Rule {
  id: string
  /** What the sign over the door says once it's found. */
  name: string
  /** A trio that passes, shown in the rule book. */
  eg: Trio
  /** The first level it can turn up on. */
  from: Level
  test: (a: number, b: number, c: number) => boolean
}

const even = (n: number) => n % 2 === 0

/** The rule book. A level uses its own rules and every earlier level's. */
export const RULES: readonly Rule[] = [
  { id: 'up', name: 'Going up', eg: [2, 5, 9], from: 'Easy', test: (a, b, c) => a < b && b < c },
  { id: 'down', name: 'Going down', eg: [8, 4, 1], from: 'Easy', test: (a, b, c) => a > b && b > c },
  { id: 'allEven', name: 'All even', eg: [8, 2, 6], from: 'Easy', test: (a, b, c) => even(a) && even(b) && even(c) },
  { id: 'allOdd', name: 'All odd', eg: [5, 9, 1], from: 'Easy', test: (a, b, c) => !even(a) && !even(b) && !even(c) },
  { id: 'step2', name: 'Up by 2 each time', eg: [3, 5, 7], from: 'Easy', test: (a, b, c) => b === a + 2 && c === b + 2 },
  { id: 'diff', name: 'All different', eg: [7, 1, 4], from: 'Easy', test: (a, b, c) => a !== b && b !== c && a !== c },
  { id: 'over10', name: 'Adds up to more than 10', eg: [6, 6, 3], from: 'Easy', test: (a, b, c) => a + b + c > 10 },
  { id: 'small', name: 'No number over 6', eg: [6, 1, 5], from: 'Easy', test: (a, b, c) => Math.max(a, b, c) <= 6 },
  { id: 'pair', name: 'Has a matching pair', eg: [4, 9, 4], from: 'Easy', test: (a, b, c) => a === b || b === c || a === c },

  { id: 'sumEven', name: 'Adds up to an even number', eg: [3, 4, 5], from: 'Medium', test: (a, b, c) => even(a + b + c) },
  { id: 'sumOdd', name: 'Adds up to an odd number', eg: [2, 6, 1], from: 'Medium', test: (a, b, c) => !even(a + b + c) },
  { id: 'ends', name: 'Last is bigger than first', eg: [3, 1, 7], from: 'Medium', test: (a, _b, c) => c > a },
  { id: 'gaps', name: 'Same step both times', eg: [9, 6, 3], from: 'Medium', test: (a, b, c) => b - a === c - b },
  { id: 'peak', name: 'Middle is the biggest', eg: [2, 8, 5], from: 'Medium', test: (a, b, c) => b > a && b > c },
  { id: 'dip', name: 'Middle is the smallest', eg: [6, 1, 3], from: 'Medium', test: (a, b, c) => b < a && b < c },
  { id: 'someEven', name: 'At least one even', eg: [7, 4, 9], from: 'Medium', test: (a, b, c) => even(a) || even(b) || even(c) },
  { id: 'under15', name: 'Adds up to less than 15', eg: [9, 1, 2], from: 'Medium', test: (a, b, c) => a + b + c < 15 },

  { id: 'third', name: 'First two add up to the last', eg: [3, 5, 8], from: 'Hard', test: (a, b, c) => a + b === c },
  { id: 'noDown', name: 'Never goes down', eg: [3, 3, 8], from: 'Hard', test: (a, b, c) => a <= b && b <= c },
  { id: 'by3', name: 'Adds up to a multiple of 3', eg: [7, 1, 4], from: 'Hard', test: (a, b, c) => (a + b + c) % 3 === 0 },
  { id: 'same', name: 'All even or all odd', eg: [9, 3, 5], from: 'Hard', test: (a, b, c) => even(a) === even(b) && even(b) === even(c) },
  { id: 'firstEven', name: 'Starts with an even number', eg: [4, 7, 1], from: 'Hard', test: a => even(a) },
  { id: 'upEven', name: 'Going up, and all even', eg: [2, 6, 8], from: 'Hard', test: (a, b, c) => a < b && b < c && even(a) && even(b) && even(c) },
  { id: 'upOrDown', name: 'Going up or going down', eg: [9, 6, 2], from: 'Hard', test: (a, b, c) => (a < b && b < c) || (a > b && b > c) },
  { id: 'close', name: 'Biggest minus smallest is 4 or less', eg: [7, 3, 6], from: 'Hard', test: (a, b, c) => Math.max(a, b, c) - Math.min(a, b, c) <= 4 },
]

const BY_ID = new Map(RULES.map(r => [r.id, r]))
export const ruleOf = (id: string): Rule => BY_ID.get(id)!
/** Every rule's answer on every trio. */
const SAYS = new Map(RULES.map(r => [r.id, TRIOS.map(t => r.test(...t))]))
export const passes = (id: string, t: Trio) => SAYS.get(id)![at(t)]

/** The ids of the rules a level can hide. */
export const book = (l: Level) => RULES.filter(r => LEVELS.indexOf(r.from) <= LEVELS.indexOf(l)).map(r => r.id)

/** The rules in `ids` that give the same answers as `rule` on every one of `trios`. */
export const standing = (ids: readonly string[], rule: string, trios: readonly Trio[]) =>
  ids.filter(id => trios.every(t => passes(id, t) === passes(rule, t)))

/** For each trio, which of `foes` answer it differently from `rule`, as bits. */
function clashes(rule: string, foes: readonly string[]): number[] {
  const mine = SAYS.get(rule)!, theirs = foes.map(f => SAYS.get(f)!)
  return TRIOS.map((_, i) => theirs.reduce((m, s, k) => (s[i] !== mine[i] ? m | (1 << k) : m), 0))
}

/**
 * Fewest tests that leave only `rule` standing out of `ids`, and one way to do
 * it. An exact set cover, one test at a time: trios that rule out the same
 * rivals count once, and any that rule out less than another are dropped.
 */
export function bestTests(rule: string, ids: readonly string[]): Trio[] {
  const foes = ids.filter(o => o !== rule), full = (1 << foes.length) - 1
  const kinds = new Map<number, Trio>()
  clashes(rule, foes).forEach((m, i) => { if (m && !kinds.has(m)) kinds.set(m, TRIOS[i]) })
  const all = [...kinds.keys()], best = all.filter(m => !all.some(o => o !== m && (o & m) === m))
  let layer = new Map<number, number[]>([[0, []]])
  while (!layer.has(full)) {
    const next = new Map<number, number[]>()
    for (const [have, used] of layer) for (const m of best) if (!next.has(have | m)) next.set(have | m, [...used, m])
    layer = next
  }
  return layer.get(full)!.map(m => kinds.get(m)!)
}

export interface Board {
  level: Level
  /** The hidden rule's id. */
  rule: string
  /** The trio you're shown first; it always passes. */
  open: Trio
  /** The level's rules that `open` passes too, the hidden one included. */
  suspects: string[]
  /** One smallest set of tests that settles it; par is how many. */
  best: Trio[]
  par: number
}

/** Fewest rules of the level's book (the hidden one included) that the first trio must leave possible. */
export const MIN_SUSPECTS = 4

/** A board from a rule and a first trio that passes it. */
export function boardFrom(level: Level, rule: string, open: Trio): Board {
  const suspects = standing(book(level), rule, [open]), best = bestTests(rule, suspects)
  return { level, rule, open, suspects, best, par: best.length }
}

/**
 * A hidden rule and a first trio that passes it. The first trio is the
 * trickiest of a handful: the highest par, then the one most other rules like
 * too, as 2-4-6 is in the classic puzzle. Every rule in the level's book can
 * come up; `not` keeps the same one from coming twice in a row.
 */
export function makeBoard(level: Level, rng: Rng = Math.random, not?: string): Board {
  const pick = <T>(a: readonly T[]) => a[Math.floor(rng() * a.length)]
  const rule = pick(book(level).filter(i => i !== not)), yes = TRIOS.filter(t => passes(rule, t))
  const tricky = (b: Board) => b.par * 100 + b.suspects.length
  let top: Board | null = null
  for (let k = 0; k < 14 || top!.suspects.length < MIN_SUSPECTS; k++) {
    const b = boardFrom(level, rule, pick(yes))
    if (!top || top.suspects.length < MIN_SUSPECTS || (b.suspects.length >= MIN_SUSPECTS && tricky(b) > tricky(top))) top = b
  }
  return top!
}

/** How many trios you judge to prove it, and the fewest and most of them that pass. */
export const PROOF = 6
export const PROOF_YES = [2, 4] as const

/**
 * The trios that prove it. Two to four of the six pass, and every other rule in
 * the book gets at least one wrong, so only the real rule (or one that acts
 * just like it) judges all six right. Rules your tests left standing are
 * tripped up most, so whatever you didn't check is what you get asked. Trios
 * you've seen come back only when a narrow rule has too few fresh ones.
 */
export function makeProof(b: Board, seen: readonly Trio[], rng: Rng = Math.random): Trio[] {
  const foes = book(b.level).filter(i => i !== b.rule)
  const old = new Set([b.open, ...seen].map(at))
  const still = new Set(standing(foes, b.rule, [b.open, ...seen]))
  const weight = foes.map(f => (still.has(f) ? 4 : 1))
  const hits = clashes(b.rule, foes)
  /** Trios with one answer, the fresh ones alone if there are enough to fill that side. */
  const side = (yes: boolean) => {
    const all = TRIOS.map((_, i) => i).filter(i => passes(b.rule, TRIOS[i]) === yes), fresh = all.filter(i => !old.has(i))
    return fresh.length >= PROOF_YES[1] ? fresh : all
  }
  const pools = [side(true), side(false)]
  for (;;) {
    const nYes = PROOF_YES[0] + Math.floor(rng() * (PROOF_YES[1] - PROOF_YES[0] + 1))
    const trips = foes.map(() => 0), out: number[] = []
    for (let k = 0; k < PROOF; k++) {
      let best = -1, top = -1
      for (const i of pools[k < nYes ? 0 : 1]) {
        if (out.includes(i)) continue
        let s = rng() * 1.5
        for (let f = 0; f < foes.length; f++) if (hits[i] & (1 << f)) s += weight[f] / (1 + 3 * trips[f])
        if (s > top) { top = s; best = i }
      }
      out.push(best)
      foes.forEach((_, f) => { if (hits[best] & (1 << f)) trips[f]++ })
    }
    if (trips.every(n => n > 0)) return out.map(i => ({ t: TRIOS[i], k: rng() })).sort((p, q) => p.k - q.k).map(x => x.t)
  }
}

/** Which rules each test ruled out that nothing before it had, in the order the tests were run. */
export function knockouts(b: Board, tests: readonly Trio[]): string[][] {
  let left = b.suspects
  return tests.map(t => {
    const next = standing(left, b.rule, [t]), out = left.filter(i => !next.includes(i))
    left = next
    return out
  })
}

/**
 * Three stars allow this many tests over par. Par is worked out knowing the
 * rule; without knowing it, a player whose every test splits the rules still
 * standing as evenly as it can never needs more (rule.test.ts checks it).
 */
export const SPARE = 3
/** A star off for going past par + SPARE tests, and one for each wrong call at the door; a found rule is always worth one. */
export const starsFor = (tests: number, par: number, slips: number): Stars =>
  Math.max(1, 3 - (tests > par + SPARE ? 1 : 0) - slips) as Stars

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 10, Hard: 25 }
export const xpForBoard = (l: Level, stars: number) => boardXp(LEVEL_XP[l], stars)

/** How many tests in a row have passed, counting back from the last. */
export const yesRun = (rule: string, tests: readonly Trio[]) => {
  const k = [...tests].reverse().findIndex(t => !passes(rule, t))
  return k === -1 ? tests.length : k
}
