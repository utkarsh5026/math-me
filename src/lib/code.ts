import { shuffle, type Rng } from './rng'

/**
 * Code: find the secret code by asking the owls.
 *
 * The secret is 3 digits, each from 1 to 5 (▲ ■ ●), so there are 125 codes,
 * numbered 0 to 124. Each owl knows a topic, like "▲ compared with 3", whose
 * rules split the 125 codes into groups ("▲ < 3", "▲ = 3", "▲ > 3"). Exactly
 * one of those rules is the owl's real rule, and it stays hidden. Ask an owl
 * about a code and it says only yes (the code fits its rule) or no.
 *
 * Two promises make every board fair:
 * - The real rules together allow exactly one code.
 * - No owl is wasted: leave any one out and more than one code would fit.
 *
 * The player doesn't know the real rules, so a "world" is one way the rules
 * could be set that keeps both promises. Answers rule worlds out; the code is
 * found when every world left gives the same code.
 *
 * The ideas to discover:
 * - A yes-or-no answer can at best cut what's left in half, so a good
 *   question splits the codes evenly (binary search: at least log₂ of the
 *   codes, rounded up, answers).
 * - "No owl is wasted" is a clue in itself: it rules out any rule that the
 *   other owls already imply.
 *
 * Par is the fewest questions that find the code whatever the owls say: an
 * exact minimax over the worlds, by iterative deepening with memo.
 */

export const DIALS = ['▲', '■', '●'] as const

/** Code number to its digits, and back. */
export const digits = (t: number): [number, number, number] => [Math.floor(t / 25) + 1, (Math.floor(t / 5) % 5) + 1, (t % 5) + 1]
export const codeOf = (d: readonly number[]) => (d[0] - 1) * 25 + (d[1] - 1) * 5 + (d[2] - 1)

const D = DIALS
const ev = (x: number) => x % 2 === 0
const cmp = (x: number, y: number) => (x < y ? 0 : x === y ? 1 : 2)
const sum = (c: readonly number[]) => c[0] + c[1] + c[2]

export interface Family {
  id: string
  topic: string
  rules: readonly string[]
  /** Which rule this code fits. */
  of: (c: readonly number[]) => number
  /** Repeats, the 1s, the biggest digit and the sum compared with 9: only on Hard. */
  tricky?: boolean
  /** Plain rules (one dial, or two dials compared): the only ones on Easy. */
  plain?: boolean
}

/** Every topic an owl may have. Each one's rules split all 125 codes, with none left over. */
export const FAMILIES: readonly Family[] = [
  ...[0, 1, 2].map(i => ({ id: `v3${i}`, topic: `${D[i]} compared with 3`, rules: [`${D[i]} < 3`, `${D[i]} = 3`, `${D[i]} > 3`], of: (c: readonly number[]) => cmp(c[i], 3), plain: true })),
  ...[[0, 1], [1, 2], [0, 2]].map(([i, j]) => ({ id: `cmp${i}${j}`, topic: `${D[i]} compared with ${D[j]}`, rules: [`${D[i]} < ${D[j]}`, `${D[i]} = ${D[j]}`, `${D[i]} > ${D[j]}`], of: (c: readonly number[]) => cmp(c[i], c[j]), plain: true })),
  ...[0, 1, 2].map(i => ({ id: `par${i}`, topic: `${D[i]} even or odd`, rules: [`${D[i]} is even`, `${D[i]} is odd`], of: (c: readonly number[]) => (ev(c[i]) ? 0 : 1), plain: true })),
  { id: 'evens', topic: 'How many even digits', rules: ['No even digits', 'One even digit', 'Two even digits', 'Three even digits'], of: c => c.filter(ev).length },
  { id: 'sumpar', topic: 'The sum even or odd', rules: ['Sum is even', 'Sum is odd'], of: c => (ev(sum(c)) ? 0 : 1) },
  { id: 'sum9', topic: 'The sum compared with 9', rules: ['Sum < 9', 'Sum = 9', 'Sum > 9'], of: c => cmp(sum(c), 9), tricky: true },
  { id: 'rep', topic: 'Repeated digits', rules: ['All different', 'Exactly two match', 'All three match'], of: c => { const s = new Set(c).size; return s === 3 ? 0 : s === 2 ? 1 : 2 }, tricky: true },
  { id: 'ones', topic: 'How many 1s', rules: ['No 1s', 'One 1', 'Two or more 1s'], of: c => Math.min(2, c.filter(x => x === 1).length), tricky: true },
  { id: 'big', topic: 'Where the biggest digit is', rules: [`${D[0]} is biggest`, `${D[1]} is biggest`, `${D[2]} is biggest`, 'Biggest is shared'], of: c => { const m = Math.max(...c), w = [0, 1, 2].filter(i => c[i] === m); return w.length > 1 ? 3 : w[0] }, tricky: true },
]

/** Does owl topic `fam`, with real rule `rule`, say yes to code `t`? */
export const answer = (fam: number, rule: number, t: number) => FAMILIES[fam].of(digits(t)) === rule

/** Each topic's rules as sets of codes: 4 words of 32 bits, bit t for code t. */
const MASK = FAMILIES.map(f => f.rules.map((_, r) => {
  const m = [0, 0, 0, 0]
  for (let t = 0; t < 125; t++) if (f.of(digits(t)) === r) m[t >> 5] |= 1 << (t & 31)
  return m
}))
const ones = (x: number) => { let n = 0; for (; x; x &= x - 1) n++; return n }

/** How many codes fit all these (topic, rule) pairs, skipping position `skip`, and the last of them. */
function fit(fams: readonly number[], rules: readonly number[], skip = -1): { n: number; at: number } {
  let n = 0, at = -1
  for (let w = 0; w < 4; w++) {
    let x = -1
    for (let j = 0; j < fams.length; j++) if (j !== skip) x &= MASK[fams[j]][rules[j]][w]
    if (x) { n += ones(x); at = w * 32 + 31 - Math.clz32(x) }
  }
  return { n, at }
}

/** The codes that fit all these (topic, rule) pairs, skipping position `skip`. */
export function allowed(fams: readonly number[], rules: readonly number[], skip = -1): number[] {
  const out: number[] = []
  for (let t = 0; t < 125; t++) if (fams.every((f, j) => j === skip || answer(f, rules[j], t))) out.push(t)
  return out
}

/** Both promises: these rules allow exactly one code, and every owl is needed for that. */
export const fair = (fams: readonly number[], rules: readonly number[]) =>
  fit(fams, rules).n === 1 && fams.every((_, j) => fit(fams, rules, j).n > 1)

export interface World { rules: readonly number[]; code: number }

/** Every way the owls' rules could be set that keeps both promises. */
export function worldsOf(fams: readonly number[]): World[] {
  const out: World[] = [], pick: number[] = []
  const rec = (i: number) => {
    if (i === fams.length) {
      if (fair(fams, pick)) out.push({ rules: [...pick], code: fit(fams, pick).at })
      return
    }
    for (let r = 0; r < FAMILIES[fams[i]].rules.length; r++) { pick[i] = r; rec(i + 1) }
  }
  rec(0)
  return out
}

export interface Board {
  level: Level
  /** Each owl's topic, as an index into FAMILIES. */
  fams: readonly number[]
  /** Each owl's real rule. */
  truth: readonly number[]
  secret: number
  worlds: readonly World[]
  /** How many codes could be the secret before any question. */
  codes: number
  par: number
}

/** A question asked and its answer. */
export interface Asked { owl: number; code: number; yes: boolean }

/** The worlds that agree with every answer so far (as indexes into board.worlds). */
export const aliveWorlds = (b: Pick<Board, 'fams' | 'worlds'>, asked: readonly Asked[]) =>
  b.worlds.map((_, i) => i).filter(i => asked.every(a => answer(b.fams[a.owl], b.worlds[i].rules[a.owl], a.code) === a.yes))

/** The codes that could still be the secret. */
export const codesLeft = (b: Pick<Board, 'fams' | 'worlds'>, asked: readonly Asked[]) =>
  [...new Set(aliveWorlds(b, asked).map(i => b.worlds[i].code))].sort((x, y) => x - y)

/** The rules each owl could still have (as a set per owl). */
export const rulesLeft = (b: Pick<Board, 'fams' | 'worlds'>, asked: readonly Asked[]) => {
  const alive = aliveWorlds(b, asked)
  return b.fams.map((_, j) => new Set(alive.map(i => b.worlds[i].rules[j])))
}

/**
 * The exact search behind par and the hint. can(s, d): from the worlds `s`,
 * can d questions always narrow it down to one code, whatever the answers?
 */
export function solver(b: Pick<Board, 'fams' | 'worlds'>) {
  const { fams, worlds: ws } = b
  const yes = fams.map((f, j) => Array.from({ length: 125 }, (_, t) => ws.map(w => answer(f, w.rules[j], t))))
  const memo = new Map<string, boolean>()
  const splits = (s: readonly number[]) => {
    const seen = new Set<string>(), out: { owl: number; code: number; a: number[]; b: number[] }[] = []
    for (let j = 0; j < fams.length; j++) for (let t = 0; t < 125; t++) {
      const a: number[] = [], n: number[] = []
      for (const i of s) (yes[j][t][i] ? a : n).push(i)
      if (!a.length || !n.length) continue
      const k = a.join()
      if (seen.has(k)) continue
      seen.add(k); out.push({ owl: j, code: t, a, b: n })
    }
    return out
  }
  const can = (s: readonly number[], d: number): boolean => {
    if (s.every(i => ws[i].code === ws[s[0]].code)) return true
    if (d === 0) return false
    const key = `${s.join()}|${d}`
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    const ok = splits(s).some(q => can(q.a, d - 1) && can(q.b, d - 1))
    memo.set(key, ok)
    return ok
  }
  /** Fewest questions from `s`. A world set always has an answer within 9, as each question splits it. */
  const parOf = (s: readonly number[]) => { let d = 0; while (!can(s, d)) d++; return d }
  /** A question whose worst answer still finishes fastest from `s` (the first such, by owl then code), or null if the code is already known. */
  const best = (s: readonly number[]) => {
    const p = parOf(s)
    if (p === 0) return null
    const q = splits(s).find(x => can(x.a, p - 1) && can(x.b, p - 1))!
    return { owl: q.owl, code: q.code, left: p }
  }
  return { can, parOf, best }
}

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Each level is a clear step up:
 * - Easy: 4 owls with plain rules (one dial, or two dials compared), par 2–3.
 * - Medium: 5 owls, adding how many digits are even and whether the sum is odd, par 4.
 * - Hard: 5 owls with at least one tricky topic (repeats, the 1s, the biggest
 *   digit, the sum compared with 9), par 5, and more codes to start from.
 */
export const RULES: Record<Level, { owls: number; par: readonly [number, number]; codes: readonly [number, number]; pool: (f: Family) => boolean; tricky: number }> = {
  Easy: { owls: 4, par: [2, 3], codes: [4, 8], pool: f => !!f.plain, tricky: 0 },
  Medium: { owls: 5, par: [4, 4], codes: [10, 16], pool: f => !f.tricky, tricky: 0 },
  Hard: { owls: 5, par: [5, 5], codes: [12, 125], pool: () => true, tricky: 1 },
}

const same = (a: Board, b: Board) => a.secret === b.secret && a.fams.join() === b.fams.join()

/**
 * A random board for the level that keeps both promises, with par and the
 * starting number of codes in the level's range. It isn't the `avoid` board.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const R = RULES[level]
  const pool = FAMILIES.map((f, i) => (R.pool(f) ? i : -1)).filter(i => i >= 0)
  for (let tries = 0; tries < 100000; tries++) {
    const fams = shuffle(rng, pool).slice(0, R.owls).sort((x, y) => x - y)
    if (fams.filter(f => FAMILIES[f].tricky).length < R.tricky) continue
    const secret = Math.floor(rng() * 125), truth = fams.map(f => FAMILIES[f].of(digits(secret)))
    if (!fair(fams, truth)) continue
    const worlds = worldsOf(fams), codes = new Set(worlds.map(w => w.code)).size
    if (codes < R.codes[0] || codes > R.codes[1]) continue
    const all = worlds.map((_, i) => i), { can } = solver({ fams, worlds })
    if (!can(all, R.par[1]) || can(all, R.par[0] - 1)) continue
    let par = R.par[0]
    while (!can(all, par)) par++
    const b: Board = { level, fams, truth, secret, worlds, codes, par }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/** The first owl whose real rule says no to this code (for a wrong guess), or -1 if it's the secret. */
export const whoSaysNo = (b: Board, t: number) => b.fams.findIndex((f, j) => !answer(f, b.truth[j], t))

/** For the end screen: how many codes would fit the real rules with each owl left out. */
export const withoutEach = (b: Board) => b.fams.map((_, j) => allowed(b.fams, b.truth, j).length)

/** 3 stars at par, 2 within two questions, 1 otherwise. The second hint or a wrong guess caps it at 2. */
export function starsFor(asked: number, par: number, capped: boolean): 1 | 2 | 3 {
  const s = asked <= par ? 3 : asked <= par + 2 ? 2 : 1
  return (capped ? Math.min(s, 2) : s) as 1 | 2 | 3
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
/** XP for a board: harder levels are worth more, plus 20 for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => 30 + LEVEL_XP[level] + (stars === 3 ? 20 : 0)

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `code:${level}`
