import { boardXp, starsFor } from './puzzle'
import type { Rng } from './rng'

export { starsFor }

/**
 * One Lie (Ulam's game, "liar's twenty questions"): Pi has a number from 1 to
 * N. Ask "is it one of these?" about any set of numbers; Pi says yes or no,
 * and may lie once.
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
export type Level = (typeof LEVELS)[number]

/**
 * How many numbers a board may have, the share of boards that can't be done
 * (one question short) and the share of the others with a question to spare,
 * and the XP bonus. Each range past Learn straddles a size where par steps up
 * (4 to 6, 8 to 10, 16 to 17), so the number of questions alone never gives
 * the answer away: you have to count. 3, 5 and 9 are left out: there the count
 * passes one question too early, so it couldn't show why a board is impossible.
 */
export const RULES: Record<Level, { sizes: readonly number[]; traps: number; spare: number; xp: number }> = {
  Learn: { sizes: [4, 6], traps: 0, spare: 1, xp: 0 },
  Easy: { sizes: [4, 6, 7, 8], traps: 0.25, spare: 0.5, xp: 10 },
  Medium: { sizes: [8, 10, 12, 14, 15, 16], traps: 0.25, spare: 0.25, xp: 30 },
  Hard: { sizes: [14, 15, 16, 17, 18, 20, 22, 24, 26, 28], traps: 0.3, spare: 0, xp: 50 },
}

/** Whether the count alone allows it: a numbers with two lives and b with one need this many strings, out of 2^q. */
export const roomFor = (a: number, b: number, q: number) => ({ used: a * (q + 1) + b, room: 2 ** q })

const memo = new Map<string, boolean>()
/** Can you always corner Pi in q more questions? Exact: every way to split a and b is tried. */
export function canCorner(a: number, b: number, q: number): boolean {
  if (a + b <= 1) return true
  const { used, room } = roomFor(a, b, q)
  if (used > room) return false
  const k = `${a},${b},${q}`
  const seen = memo.get(k)
  if (seen !== undefined) return seen
  let r = false
  // Asking about x of a and y of b is the same question as asking about the rest, so half the splits are enough.
  for (let x = 0; x <= a >> 1 && !r; x++) for (let y = 0; y <= b && !r; y++) r = canCorner(x, a - x + y, q - 1) && canCorner(a - x, b - y + x, q - 1)
  memo.set(k, r)
  return r
}
/** Par from here: the fewest questions that corner Pi whatever it says. */
export function need(a: number, b: number): number {
  let q = 0
  while (!canCorner(a, b, q)) q++
  return q
}

/** One question and Pi's answer. */
export interface Ask { set: readonly number[]; yes: boolean }

/** Whether an answer disagrees with n being Pi's number. */
export const hits = (n: number, q: Ask) => q.set.includes(n) !== q.yes
/** Lives n has left: 2, 1 or 0. */
export const livesOf = (n: number, log: readonly Ask[]) => Math.max(0, 2 - log.filter(q => hits(n, q)).length)
/** 1 to N. */
export const upTo = (N: number) => Array.from({ length: N }, (_, i) => i + 1)
/** The numbers still in play. */
export const aliveIn = (N: number, log: readonly Ask[]) => upTo(N).filter(n => livesOf(n, log) > 0)
/** How many numbers have both lives, and how many have one. */
export function tally(N: number, log: readonly Ask[]): { a: number; b: number } {
  const ls = upTo(N).map(n => livesOf(n, log))
  return { a: ls.filter(l => l === 2).length, b: ls.filter(l => l === 1).length }
}

/** Asking about every number left (or none) tells you nothing: Pi would give the answer that hits nobody. */
export function wasted(N: number, log: readonly Ask[], set: readonly number[]): boolean {
  const alive = aliveIn(N, log), picked = alive.filter(n => set.includes(n)).length
  return picked === 0 || picked === alive.length
}

/** Pi's answer: the one that keeps you asking longest; if equal, the one that leaves more to tell apart; if still equal, either. */
export function answer(N: number, log: readonly Ask[], set: readonly number[], rng: Rng = Math.random): boolean {
  const y = tally(N, [...log, { set, yes: true }]), n = tally(N, [...log, { set, yes: false }])
  const qy = need(y.a, y.b), qn = need(n.a, n.b)
  if (qy !== qn) return qy > qn
  const uy = roomFor(y.a, y.b, qy).used, un = roomFor(n.a, n.b, qy).used
  return uy === un ? rng() < 0.5 : uy > un
}

/** Which answer was the lie, if `n` is Pi's number: its index, or -1 if every answer was true. */
export const lieAt = (n: number, log: readonly Ask[]) => log.findIndex(q => hits(n, q))

/** What each answer would do to the numbers in play: how many lose their shell, and how many pop. */
export function damage(N: number, log: readonly Ask[], set: readonly number[], yes: boolean): { crack: number; pop: number } {
  const hit = aliveIn(N, log).filter(n => hits(n, { set, yes }))
  return { crack: hit.filter(n => livesOf(n, log) === 2).length, pop: hit.filter(n => livesOf(n, log) === 1).length }
}

/**
 * A best question from here: one whose worse answer leaves the fewest questions.
 * Of those, the one closest to half of each group (what the second hint says to
 * do), then the one whose two answers are closest in damage.
 */
export function bestAsk(N: number, log: readonly Ask[]): number[] {
  const alive = aliveIn(N, log), full = alive.filter(n => livesOf(n, log) === 2), hurt = alive.filter(n => livesOf(n, log) === 1)
  const a = full.length, b = hurt.length
  let best: number[] = [], score = [Infinity, Infinity, Infinity]
  for (let x = 0; x <= a; x++) for (let y = 0; y <= b; y++) {
    if (x + y === 0 || x + y === a + b) continue
    const yes = [x, a - x + y] as const, no = [a - x, b - y + x] as const
    const q = Math.max(need(...yes), need(...no))
    const gap = Math.abs(roomFor(...yes, q).used - roomFor(...no, q).used)
    const now = [q, Math.abs(2 * x - a) + Math.abs(2 * y - b), gap], k = now.findIndex((v, i) => v !== score[i])
    if (now[k] < score[k]) { score = now; best = [...full.slice(0, x), ...hurt.slice(0, y)] }
  }
  return best
}

/** N numbers and q questions. `par` is null when Pi can always get away. */
export interface Board { level: Level; N: number; q: number; par: number | null }

export function makeBoard(level: Level, N: number, q: number): Board {
  const p = need(N, 0)
  return { level, N, q, par: p <= q ? p : null }
}
/** A random board for the level; `avoid` is the one just played. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { sizes, traps, spare } = RULES[level]
  for (;;) {
    const N = sizes[Math.floor(rng() * sizes.length)], par = need(N, 0)
    const q = rng() < traps ? par - 1 : rng() < spare ? par + 1 : par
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
