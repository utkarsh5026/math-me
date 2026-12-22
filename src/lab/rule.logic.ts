/**
 * Prototype logic for Rule (2-4-6). It moves to src/lib/rule.ts, with tests,
 * once a look is picked. Three digits from 1 to 9, so there are only 729 trios
 * and everything here is exact: every rule is compared on every trio.
 */
export type Trio = readonly [number, number, number]
export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']

/** All 729 trios, in order; a trio's place is its index everywhere below. */
export const TRIOS: readonly Trio[] = Array.from({ length: 729 }, (_, i) => [Math.floor(i / 81) + 1, (Math.floor(i / 9) % 9) + 1, (i % 9) + 1] as const)
export const at = (t: Trio) => (t[0] - 1) * 81 + (t[1] - 1) * 9 + t[2] - 1

export type Rule = { id: string; name: string; test: (a: number, b: number, c: number) => boolean; from: Level }

const even = (n: number) => n % 2 === 0
/** The grammar. `from` is the first level a rule appears in; later levels keep the earlier rules. */
export const RULES: readonly Rule[] = [
  { id: 'up', name: 'Going up', from: 'Easy', test: (a, b, c) => a < b && b < c },
  { id: 'down', name: 'Going down', from: 'Easy', test: (a, b, c) => a > b && b > c },
  { id: 'allEven', name: 'All even', from: 'Easy', test: (a, b, c) => even(a) && even(b) && even(c) },
  { id: 'allOdd', name: 'All odd', from: 'Easy', test: (a, b, c) => !even(a) && !even(b) && !even(c) },
  { id: 'step2', name: 'Up by 2 each time', from: 'Easy', test: (a, b, c) => b === a + 2 && c === b + 2 },
  { id: 'diff', name: 'All different', from: 'Easy', test: (a, b, c) => a !== b && b !== c && a !== c },
  { id: 'over10', name: 'Adds up to more than 10', from: 'Easy', test: (a, b, c) => a + b + c > 10 },
  { id: 'small', name: 'No number over 6', from: 'Easy', test: (a, b, c) => Math.max(a, b, c) <= 6 },
  { id: 'pair', name: 'Has a matching pair', from: 'Easy', test: (a, b, c) => a === b || b === c || a === c },

  { id: 'sumEven', name: 'Adds up to an even number', from: 'Medium', test: (a, b, c) => even(a + b + c) },
  { id: 'sumOdd', name: 'Adds up to an odd number', from: 'Medium', test: (a, b, c) => !even(a + b + c) },
  { id: 'ends', name: 'Last is bigger than first', from: 'Medium', test: (a, _b, c) => c > a },
  { id: 'gaps', name: 'Same step both times', from: 'Medium', test: (a, b, c) => b - a === c - b },
  { id: 'peak', name: 'Middle is the biggest', from: 'Medium', test: (a, b, c) => b > a && b > c },
  { id: 'dip', name: 'Middle is the smallest', from: 'Medium', test: (a, b, c) => b < a && b < c },
  { id: 'someEven', name: 'At least one even', from: 'Medium', test: (a, b, c) => even(a) || even(b) || even(c) },
  { id: 'under15', name: 'Adds up to less than 15', from: 'Medium', test: (a, b, c) => a + b + c < 15 },

  { id: 'third', name: 'First two add up to the last', from: 'Hard', test: (a, b, c) => a + b === c },
  { id: 'noDown', name: 'Never goes down', from: 'Hard', test: (a, b, c) => a <= b && b <= c },
  { id: 'by3', name: 'Adds up to a multiple of 3', from: 'Hard', test: (a, b, c) => (a + b + c) % 3 === 0 },
  { id: 'same', name: 'All even or all odd', from: 'Hard', test: (a, b, c) => even(a) === even(b) && even(b) === even(c) },
  { id: 'firstEven', name: 'Starts with an even number', from: 'Hard', test: a => even(a) },
  { id: 'upEven', name: 'Going up, and all even', from: 'Hard', test: (a, b, c) => a < b && b < c && even(a) && even(b) && even(c) },
  { id: 'upOrDown', name: 'Going up or going down', from: 'Hard', test: (a, b, c) => (a < b && b < c) || (a > b && b > c) },
  { id: 'close', name: 'Biggest minus smallest is 4 or less', from: 'Hard', test: (a, b, c) => Math.max(a, b, c) - Math.min(a, b, c) <= 4 },
]
export const RULE = new Map(RULES.map(r => [r.id, r]))
/** Every rule's answer on every trio. */
export const SAYS = new Map(RULES.map(r => [r.id, Uint8Array.from(TRIOS, t => +r.test(...t))]))
export const passes = (id: string, t: Trio) => SAYS.get(id)![at(t)] === 1

export const book = (l: Level) => RULES.filter(r => LEVELS.indexOf(r.from) <= LEVELS.indexOf(l)).map(r => r.id)
/** The rules in `ids` that agree with every test so far. */
export const standing = (ids: readonly string[], rule: string, tests: readonly Trio[]) => ids.filter(id => tests.every(t => passes(id, t) === passes(rule, t)))

/** Fewest trios that, once answered, leave only `rule` standing: an exact set cover over the 729 trios. */
export function parFor(rule: string, others: readonly string[]): Trio[] {
  const foes = others.filter(o => o !== rule), full = (1 << foes.length) - 1
  if (!full) return []
  // The trios that rule out the same rivals are interchangeable, so keep one of each kind.
  const kinds = new Map<number, Trio>()
  for (let i = 0; i < 729; i++) {
    let m = 0
    foes.forEach((f, k) => { if (SAYS.get(f)![i] !== SAYS.get(rule)![i]) m |= 1 << k })
    if (m && !kinds.has(m)) kinds.set(m, TRIOS[i])
  }
  const best = [...kinds.keys()].filter(m => ![...kinds.keys()].some(o => o !== m && (o & m) === m))
  let layer = new Map<number, number[]>([[0, []]])
  const seen = new Set([0])
  for (;;) {
    const next = new Map<number, number[]>()
    for (const [have, used] of layer) for (const m of best) {
      const now = have | m
      if (now === full) return [...used, m].map(x => kinds.get(x)!)
      if (!seen.has(now)) { seen.add(now); next.set(now, [...used, m]) }
    }
    if (!next.size) throw new Error(`two rules answer every trio alike: ${rule}`)
    layer = next
  }
}

export type Board = { level: Level; rule: string; open: Trio; suspects: string[]; par: number; best: Trio[] }

/** A hidden rule and a first trio that passes it. The first trio is one that lots of other rules like too. */
export function makeBoard(level: Level, rng: () => number = Math.random, not?: string): Board {
  const ids = book(level), pick = <T,>(a: readonly T[]) => a[Math.floor(rng() * a.length)]
  for (;;) {
    const rule = pick(ids.filter(i => i !== not))
    const yes = TRIOS.filter(t => passes(rule, t))
    const scored = Array.from({ length: 24 }, () => pick(yes)).map(t => ({ t, n: ids.filter(i => passes(i, t)).length })).sort((a, b) => b.n - a.n)
    const open = scored[0].t
    const suspects = standing(ids, rule, [open])
    if (suspects.length < 4) continue
    const best = parFor(rule, suspects)
    // Past Easy, one lucky trio must not be able to settle it.
    if (level !== 'Easy' && best.length < 2) continue
    return { level, rule, open, suspects, par: best.length, best }
  }
}

/** Three stars allow this many tests over par: par is worked out knowing the rule, and halving the suspects each time never needs more. */
export const SPARE = 3
export const PROOF = 6
/**
 * The six trios that prove it. None were tested; two to four of them pass; and
 * every other rule in the book gets at least one of them wrong, with rules your
 * tests left standing tripped up as often as possible.
 */
export function makeProof(b: Board, tests: readonly Trio[], rng: () => number = Math.random): Trio[] {
  const ids = book(b.level).filter(i => i !== b.rule), open = new Set(standing(ids, b.rule, [b.open, ...tests]))
  const used = new Set([b.open, ...tests].map(at))
  const free = TRIOS.filter(t => !used.has(at(t)))
  const wrong = (t: Trio) => ids.filter(i => passes(i, t) !== passes(b.rule, t))
  let best: Trio[] = [], bestScore = -1
  for (let go = 0; go < 60; go++) {
    const nYes = 2 + Math.floor(rng() * 3), set: Trio[] = [], trips = new Map<string, number>()
    for (let k = 0; k < PROOF; k++) {
      const wantYes = k < nYes
      const pool = Array.from({ length: 40 }, () => free[Math.floor(rng() * free.length)]).concat(rng() < 0.5 ? TRIOS.filter(t => !used.has(at(t)) && passes(b.rule, t) === wantYes).slice(0, 200) : [])
        .filter(t => passes(b.rule, t) === wantYes && !set.some(s => at(s) === at(t)))
      if (!pool.length) continue
      const gain = (t: Trio) => wrong(t).reduce((s, i) => s + (open.has(i) ? 3 : 1) / (1 + 2 * (trips.get(i) ?? 0)), 0) + rng() * 0.5
      const t = pool.map(x => ({ x, g: gain(x) })).sort((p, q) => q.g - p.g)[0].x
      set.push(t); wrong(t).forEach(i => trips.set(i, (trips.get(i) ?? 0) + 1))
    }
    const covered = ids.filter(i => trips.get(i)).length
    const score = set.length < PROOF ? 0 : covered * 100 + [...open].reduce((s, i) => s + Math.min(3, trips.get(i) ?? 0), 0)
    if (score > bestScore) { bestScore = score; best = set }
  }
  return best.map(t => ({ t, k: rng() })).sort((p, q) => p.k - q.k).map(x => x.t)
}
