import { boardXp, starsFor } from './puzzle'
import type { Rng } from './rng'

export { starsFor }

/**
 * One Lie (Ulam's game, "liar's twenty questions"): Pi has a number from 1 to
 * N. Ask "is it one of these?" about any set of numbers; Pi says yes or no,
 * and may lie once (twice on the Two lies level).
 *
 * Every number has two lives. An answer hits each number it disagrees with.
 * After one hit the number can still be Pi's, but only if that answer was the
 * lie. After two it is out, because Pi can't lie twice.
 *
 * Only two counts matter: `a` numbers with both lives and `b` with one. With q
 * questions left there are 2^q strings of answers. A number in a still needs
 * q + 1 of them (the honest string, and one for each place the lie could go)
 * and a number in b needs 1, so a(q + 1) + b can't be more than 2^q. That is
 * the whole reason a board is impossible, and what the reveal draws.
 *
 * Pi never commits to a number. It gives whichever answer keeps you asking
 * longest (as in Pi cheats), so par, the exact minimax value, can't be beaten
 * by luck. Some number always fits what it said with at most one lie.
 */

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
/** The level past Hard, where Pi may lie twice and every number has three lives. */
export const TWO = 'Two lies'
export type Level = (typeof LEVELS)[number] | typeof TWO
export const ALL_LEVELS: readonly Level[] = [...LEVELS, TWO]

/**
 * How many numbers a board may have, the share of boards that can't be done
 * (one question short) and the share of the others with a question to spare,
 * and the XP bonus. Each range past Learn straddles a size where par steps up
 * (4 to 6, 8 to 10, 16 to 17), so the number of questions alone never gives
 * the answer away: you have to count. 3, 5 and 9 are left out: there the count
 * passes one question too early, so it couldn't show why a board is impossible.
 *
 * With two lies the count is one short at 3 to 6, 9 to 11, 17 and 18, so those
 * are left out. 19 and 20 come only as boards that can't be done and 7 and 8
 * only as boards that can, so 9 and 10 questions each turn up both ways.
 */
export const RULES: Record<Level, { sizes: readonly number[]; trapSizes?: readonly number[]; traps: number; spare: number; xp: number; lies: 1 | 2 }> = {
  Learn: { sizes: [4, 6], traps: 0, spare: 1, xp: 0, lies: 1 },
  Easy: { sizes: [4, 6, 7, 8], traps: 0.25, spare: 0.5, xp: 10, lies: 1 },
  Medium: { sizes: [8, 10, 12, 14, 15, 16], traps: 0.25, spare: 0.25, xp: 30, lies: 1 },
  Hard: { sizes: [14, 15, 16, 17, 18, 20, 22, 24, 26, 28], traps: 0.3, spare: 0, xp: 50, lies: 1 },
  [TWO]: { sizes: [7, 8, 12, 14, 15, 16], trapSizes: [12, 14, 15, 16, 19, 20], traps: 0.25, spare: 0, xp: 70, lies: 2 },
}

/**
 * How many strings of answers one number needs with q questions left: the
 * honest one, one for each place a lie could go, and with three lives one for
 * each pair of places two lies could go.
 */
const share = (lives: number, q: number) => (lives === 1 ? 1 : lives === 2 ? q + 1 : 1 + q + (q * (q - 1)) / 2)
/** Whether the count alone allows it: a numbers with two lives, b with one and c with three need this many strings, out of 2^q. */
export const roomFor = (a: number, b: number, q: number, c = 0) => ({ used: a * share(2, q) + b + c * share(3, q), room: 2 ** q })

/** 0 to n, the middle first: even splits are the likeliest to work. */
const fromMiddle = (n: number) => Array.from({ length: n + 1 }, (_, i) => i).sort((x, y) => Math.abs(2 * x - n) - Math.abs(2 * y - n))
const memo = new Map<string, boolean>()
/** Can you always corner Pi in q more questions? Exact: every way to split the groups is tried. `c` numbers have three lives (two lies only). */
export function canCorner(a: number, b: number, q: number, c = 0): boolean {
  if (a + b + c <= 1) return true
  const { used, room } = roomFor(a, b, q, c)
  if (used > room) return false
  const k = `${a},${b},${c},${q}`
  const seen = memo.get(k)
  if (seen !== undefined) return seen
  const r = fromMiddle(c).some(z => fromMiddle(a).some(x => fromMiddle(b).some(y =>
    canCorner(x + c - z, a - x + y, q - 1, z) && canCorner(a - x + z, b - y + x, q - 1, c - z))))
  memo.set(k, r)
  return r
}
/** Par from here: the fewest questions that corner Pi whatever it says. */
export function need(a: number, b: number, c = 0): number {
  let q = 0
  while (!canCorner(a, b, q, c)) q++
  return q
}

/** The lives of the numbers still in play, in order, after a yes or no to "is it from place i to place j - 1?". */
function afterRun(s: string, i: number, j: number, yes: boolean): string {
  let out = ''
  for (let k = 0; k < s.length; k++) { const l = Number(s[k]) - ((k >= i && k < j) === yes ? 0 : 1); if (l) out += l }
  return out
}
const strings = (s: string, q: number) => [...s].reduce((t, l) => t + share(Number(l), q), 0)
const runMemo = new Map<string, boolean>()
/**
 * The same question when only runs of neighbours may be asked about. Now it
 * matters where the numbers sit, so the position is the string of their lives
 * in order ("2212"). It rarely changes par, and never on a fresh board of a
 * size the levels deal. A number that is out can sit inside any run, so it is
 * simply left out of the string.
 */
export function canCornerRun(s: string, q: number): boolean {
  if (s.length <= 1) return true
  if (strings(s, q) > 2 ** q) return false
  const back = [...s].reverse().join(''), k = `${back < s ? back : s},${q}`
  const seen = runMemo.get(k)
  if (seen !== undefined) return seen
  // Runs are only some of the questions, so what free questions can't do, runs can't either. That check is quick.
  const of = (l: string) => [...s].filter(x => x === l).length
  if (!canCorner(of('2'), of('1'), q, of('3'))) { runMemo.set(k, false); return false }
  const room = 2 ** (q - 1), tries: [number, string, string][] = []
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j <= s.length; j++) {
    const y = afterRun(s, i, j, true), n = afterRun(s, i, j, false), wy = strings(y, q - 1), wn = strings(n, q - 1)
    if (wy <= room && wn <= room && y !== s && n !== s) tries.push([Math.abs(wy - wn), y, n])
  }
  const r = tries.sort((x, y) => x[0] - y[0]).some(([, y, n]) => canCornerRun(y, q - 1) && canCornerRun(n, q - 1))
  runMemo.set(k, r)
  return r
}
/** Par from a position when only runs may be asked about. */
export function needRun(s: string): number {
  let q = 0
  while (!canCornerRun(s, q)) q++
  return q
}

/** One question and Pi's answer. */
export interface Ask { set: readonly number[]; yes: boolean }

/** Whether an answer disagrees with n being Pi's number. */
export const hits = (n: number, q: Ask) => q.set.includes(n) !== q.yes
/**
 * The rules of a board beyond N and q: how many times Pi may lie, and whether
 * only runs of neighbours may be asked about.
 */
export interface Twist { lies: 1 | 2; runs: boolean }
/** The game as it starts out: one lie, any numbers. */
export const PLAIN: Twist = { lies: 1, runs: false }

/** Lives n has left: one more than Pi's lies at the start, down to 0. */
export const livesOf = (n: number, log: readonly Ask[], lies = 1) => Math.max(0, lies + 1 - log.filter(q => hits(n, q)).length)
/** 1 to N. */
export const upTo = (N: number) => Array.from({ length: N }, (_, i) => i + 1)
/** The numbers still in play. */
export const aliveIn = (N: number, log: readonly Ask[], lies = 1) => upTo(N).filter(n => livesOf(n, log, lies) > 0)
/** How many numbers have two lives, how many have one, and with two lies how many have three. */
export function tally(N: number, log: readonly Ask[], lies = 1): { a: number; b: number; c?: number } {
  const ls = upTo(N).map(n => livesOf(n, log, lies)), of = (k: number) => ls.filter(l => l === k).length
  return { a: of(2), b: of(1), ...(lies === 2 ? { c: of(3) } : {}) }
}
/** Par from here, under the board's rules: the fewest questions that still corner Pi whatever it says. */
export function toGo(N: number, log: readonly Ask[], t: Twist = PLAIN): number {
  if (t.runs) return needRun(aliveIn(N, log, t.lies).map(n => livesOf(n, log, t.lies)).join(''))
  const { a, b, c } = tally(N, log, t.lies)
  return need(a, b, c)
}

/** Asking about every number left (or none) tells you nothing: Pi would give the answer that hits nobody. */
export function wasted(N: number, log: readonly Ask[], set: readonly number[], lies = 1): boolean {
  const alive = aliveIn(N, log, lies), picked = alive.filter(n => set.includes(n)).length
  return picked === 0 || picked === alive.length
}

/** Pi's answer: the one that keeps you asking longest; if equal, the one that leaves more to tell apart; if still equal, either. */
export function answer(N: number, log: readonly Ask[], set: readonly number[], rng: Rng = Math.random, t: Twist = PLAIN): boolean {
  const after = (yes: boolean) => {
    const l = [...log, { set, yes }], { a, b, c } = tally(N, l, t.lies), q = toGo(N, l, t)
    return { q, used: roomFor(a, b, q, c).used }
  }
  const y = after(true), n = after(false)
  if (y.q !== n.q) return y.q > n.q
  return y.used === n.used ? rng() < 0.5 : y.used > n.used
}

/** Which answer was the lie, if `n` is Pi's number: its index, or -1 if every answer was true. */
export const lieAt = (n: number, log: readonly Ask[]) => log.findIndex(q => hits(n, q))
/** Every answer that was a lie, if `n` is Pi's number. */
export const liesAt = (n: number, log: readonly Ask[]) => log.flatMap((q, i) => (hits(n, q) ? [i] : []))

/** What each answer would do to the numbers in play: how many lose a shell, and how many pop. */
export function damage(N: number, log: readonly Ask[], set: readonly number[], yes: boolean, lies = 1): { crack: number; pop: number } {
  const hit = aliveIn(N, log, lies).filter(n => hits(n, { set, yes })), pop = hit.filter(n => livesOf(n, log, lies) === 1).length
  return { crack: hit.length - pop, pop }
}

/**
 * A best question from here: one whose worse answer leaves the fewest questions.
 * Of those, the one closest to half of each group (what the second hint says to
 * do), then the one whose two answers are closest in damage.
 */
export function bestAsk(N: number, log: readonly Ask[], t: Twist = PLAIN): number[] {
  const alive = aliveIn(N, log, t.lies), group = (l: number) => alive.filter(n => livesOf(n, log, t.lies) === l)
  const groups = [group(3), group(2), group(1)], left = toGo(N, log, t) - 1
  let sets: number[][]
  if (t.runs) sets = alive.flatMap((lo, i) => alive.slice(i).map(hi => upTo(hi).slice(lo - 1)))
  else sets = groups.reduce<number[][]>((all, g) => all.flatMap(s => Array.from({ length: g.length + 1 }, (_, k) => [...s, ...g.slice(0, k)])), [[]])
  const odd = (set: readonly number[]) => groups.reduce((sum, g) => sum + Math.abs(2 * g.filter(n => set.includes(n)).length - g.length), 0)
  const gap = (set: readonly number[]) => {
    const [y, n] = [true, false].map(yes => { const { a, b, c } = tally(N, [...log, { set, yes }], t.lies); return roomFor(a, b, left, c).used })
    return Math.abs(y - n)
  }
  // Evenest first, so the first one that keeps par is the best of them.
  return sets.filter(set => !wasted(N, log, set, t.lies)).map(set => ({ set, odd: odd(set), gap: gap(set) })).sort((x, y) => x.odd - y.odd || x.gap - y.gap)
    .find(({ set }) => [true, false].every(yes => toGo(N, [...log, { set, yes }], t) <= left))!.set
}

/** One question of a finished game: Pi's answer and the other one, each as the numbers and questions it left. */
export interface Road { yes: boolean; asked: number; took: Left; other: Left; cost: boolean }
export interface Left { numbers: number; toGo: number }
/**
 * The road Pi took. `cost` marks a question that could leave as many questions
 * to go as there were before it, so it used one up for nothing. Pi always gives
 * the harder answer, so those plus par make exactly the questions asked.
 */
export function roads(N: number, log: readonly Ask[], t: Twist = PLAIN): Road[] {
  const at = (l: readonly Ask[]): Left => ({ numbers: aliveIn(N, l, t.lies).length, toGo: toGo(N, l, t) })
  return log.map(({ set, yes }, i) => {
    const past = log.slice(0, i), alive = aliveIn(N, past, t.lies)
    const took = at([...past, { set, yes }]), other = at([...past, { set, yes: !yes }])
    return { yes, asked: alive.filter(n => set.includes(n)).length, took, other, cost: took.toGo >= toGo(N, past, t) }
  })
}

/** N numbers and q questions. `par` is null when Pi can always get away. */
export interface Board { level: Level; N: number; q: number; par: number | null }

/** Par for a fresh board. Asking about runs only takes no more questions, at every size a level deals (onelie.test.ts checks each one). */
export const parFor = (level: Level, N: number) => (RULES[level].lies === 2 ? need(0, 0, N) : need(N, 0))
export function makeBoard(level: Level, N: number, q: number): Board {
  const p = parFor(level, N)
  return { level, N, q, par: p <= q ? p : null }
}
/** A random board for the level; `avoid` is the one just played. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { sizes, trapSizes = sizes, traps, spare } = RULES[level]
  for (;;) {
    const trap = rng() < traps, from = trap ? trapSizes : sizes
    const N = from[Math.floor(rng() * from.length)], par = parFor(level, N)
    const q = trap ? par - 1 : rng() < spare ? par + 1 : par
    if (avoid?.N === N && avoid.q === q) continue
    return makeBoard(level, N, q)
  }
}

/** XP for a board: the shared puzzle rule with the level's bonus. */
export const xpForBoard = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)
/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `onelie:${level}`

/**
 * What Pi says with an answer. The lines never hint at whether it is the lie:
 * they depend only on yes or no, on what the player can already see, and on
 * the turn.
 */
export const LINES = {
  yes: ['Yes! Would I lie?', 'Yep. Trust me!', 'Yes. Cross my heart!', 'Yes yes yes.', 'Yes! Probably.'],
  no: ['Nope! Would I lie?', 'No. Honest face!', 'Nah. Cold!', 'No no no.', 'No! Probably.'],
  yesHot: ['Yes… is it hot in here?', 'Y-yes. Stop staring!', 'Yes! Now go away!'],
  noHot: ['No… is it hot in here?', 'N-no. Stop staring!', 'No! Now go away!'],
} as const
/** Few enough numbers left that Pi starts to sweat. */
export const HOT = 3
export function lineFor(yes: boolean, alive: number, turn: number): string {
  const ls = alive <= HOT ? (yes ? LINES.yesHot : LINES.noHot) : yes ? LINES.yes : LINES.no
  return ls[turn % ls.length]
}
/** Pi's answers to being poked. */
export const POKES = ['Hee! No peeking!', 'My card. Mine!', 'I only lie once. Maybe.', 'Boop!', 'Ask me something!'] as const
/** What Pi says to the k-th poke, true to how often it may lie. */
export const pokeLine = (k: number, lies = 1) => POKES[k % POKES.length].replace('once', lies === 2 ? 'twice' : 'once')
