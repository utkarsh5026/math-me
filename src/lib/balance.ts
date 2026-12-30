/**
 * Balance: find Pi's fake coin with a few weighings. Pi is the scales, a tray in each hand.
 *
 * One coin is fake: heavier, or (on harder levels) heavier or lighter. You put
 * the same number of coins on each tray and weigh. Each weighing
 * has three results (left down, even, right down), so w weighings can tell
 * apart at most 3^w cases. When the weighings run out, name the fake and say
 * whether it is heavy or light.
 *
 * Pi cheats fairly: it never picks the fake up front. Each possible fake is a
 * "case" (a coin and a direction). After every weighing Pi shows whichever
 * result keeps the most cases alive, so the only way to win is a plan that
 * works whatever happens. You win when exactly one case is left and you name
 * it.
 *
 * Every level is fair: an exact solver (below) proves each one can be won
 * against Pi, and the coach uses the same solver to find a safe weighing.
 */
import type { Rng } from './rng'

/** One way the fake could be: coin c, heavier (d = 1) or lighter (d = -1). */
export interface Hyp { c: number; d: 1 | -1 }
/** 1: the left tray goes down. -1: the right tray goes down. 0: even. */
export type Out = -1 | 0 | 1
export type Side = 'L' | 'R'
/** Where each coin is: on the left tray, the right tray, or waiting in line (null). */
export type Place = readonly (Side | null)[]

export const OUTS: readonly Out[] = [1, 0, -1]
/** What Pi says the trays did. */
export const OUT_TEXT: Record<Out, string> = { 1: 'The left tray went down.', 0: 'It stayed even.', [-1]: 'The right tray went down.' } as Record<Out, string>

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * How many suspect coins, how many extra coins known to be real, how many
 * weighings, and whether the fake may be lighter as well as heavier.
 * Easy: 9 coins, heavy, 2 weighings (9 cases, exactly 3²).
 * Medium: the classic 12 coins, heavy or light, 3 weighings (24 cases).
 * Hard: 13 coins, heavy or light, 3 weighings, plus one coin known to be
 * real (26 cases; without the real coin 13 can't be done).
 */
export const LEVEL: Record<Level, { suspects: number; spare: number; weighs: number; either: boolean }> = {
  Easy: { suspects: 9, spare: 0, weighs: 2, either: false },
  Medium: { suspects: 12, spare: 0, weighs: 3, either: true },
  Hard: { suspects: 13, spare: 1, weighs: 3, either: true },
}

/** All the coins on the table: the suspects, then the known-real spares. */
export const coinCount = (level: Level) => LEVEL[level].suspects + LEVEL[level].spare

/** Every case at the start: each suspect heavy, and light too when the level allows it. */
export function startHyps(level: Level): Hyp[] {
  const { suspects, either } = LEVEL[level]
  return Array.from({ length: suspects }, (_, c) => (either ? [{ c, d: 1 as const }, { c, d: -1 as const }] : [{ c, d: 1 as const }])).flat()
}

/** Which way the trays go if this case is the truth. */
export const outOf = (h: Hyp, place: Place): Out => (place[h.c] === 'L' ? h.d : place[h.c] === 'R' ? (-h.d as Out) : 0)

/** The cases split by the result they would give. */
export function splitOf(hyps: readonly Hyp[], place: Place): Record<Out, Hyp[]> {
  const g = { 1: [], 0: [], [-1]: [] } as unknown as Record<Out, Hyp[]>
  hyps.forEach(h => g[outOf(h, place)].push(h))
  return g
}

/** The left and right coins of a placement. */
export const sides = (place: Place) => ({
  L: place.flatMap((s, c) => (s === 'L' ? [c] : [])),
  R: place.flatMap((s, c) => (s === 'R' ? [c] : [])),
})

/** A weighing needs the same number of coins on each tray, at least one. */
export function canWeigh(place: Place) {
  const { L, R } = sides(place)
  return L.length > 0 && L.length === R.length
}

/** Pi's result: the one that keeps the most cases, a random one of them on a tie. */
export function piPick(hyps: readonly Hyp[], place: Place, rng: Rng = Math.random): Out {
  const g = splitOf(hyps, place)
  const most = Math.max(...OUTS.map(o => g[o].length))
  const ties = OUTS.filter(o => g[o].length === most)
  return ties[Math.floor(rng() * ties.length)]
}

/** The coins that could still be fake. */
export const suspectsOf = (hyps: readonly Hyp[]) => [...new Set(hyps.map(h => h.c))].sort((a, b) => a - b)

/** What is still possible for one coin. */
export const statusOf = (hyps: readonly Hyp[], c: number) => ({ heavy: hyps.some(h => h.c === c && h.d === 1), light: hyps.some(h => h.c === c && h.d === -1) })

/**
 * Naming the fake: right only when it is the one case left. Otherwise Pi
 * reveals another case the weighings didn't rule out (null if none).
 */
export function accuse(hyps: readonly Hyp[], c: number, d: 1 | -1): { ok: boolean; other: Hyp | null } {
  const ok = hyps.length > 0 && hyps.every(h => h.c === c && h.d === d)
  return { ok, other: ok ? null : hyps.find(h => !(h.c === c && h.d === d)) ?? null }
}

// ---------------------------------------------------------------------------
// The exact solver.
//
// Only what kind of coin matters, not which one, so a position is four
// counts: u coins could be heavy or light, h only heavy, l only light, and g
// are known to be real. That makes 2u + h + l cases. A weighing puts some of
// each kind on each end (real coins only even out the counts).
// ---------------------------------------------------------------------------

/** A position by kinds of coin. */
export interface Kinds { u: number; h: number; l: number; g: number }

export const casesOf = (k: Kinds) => 2 * k.u + k.h + k.l

/** The kinds of coin in a position with `total` coins on the table. */
export function kindsOf(hyps: readonly Hyp[], total: number): Kinds {
  const k = { u: 0, h: 0, l: 0, g: 0 }
  for (let c = 0; c < total; c++) {
    const s = statusOf(hyps, c)
    if (s.heavy && s.light) k.u++
    else if (s.heavy) k.h++
    else if (s.light) k.l++
    else k.g++
  }
  return k
}

/** One end of a weighing, by kinds. */
type End = Kinds

/** Where a weighing by kinds leads for each result. */
export function afterKinds(k: Kinds, L: End, R: End): Record<Out, Kinds> {
  const all = k.u + k.h + k.l + k.g
  const left = { u: 0, h: L.u + L.h, l: R.u + R.l, g: 0 }
  const right = { u: 0, h: R.u + R.h, l: L.u + L.l, g: 0 }
  const even = { u: k.u - L.u - R.u, h: k.h - L.h - R.h, l: k.l - L.l - R.l, g: 0 }
  const fill = (x: Kinds) => ({ ...x, g: all - x.u - x.h - x.l })
  return { 1: fill(left), 0: fill(even), [-1]: fill(right) } as unknown as Record<Out, Kinds>
}

/** Every weighing worth trying by kinds, fewest coins first. Real coins only make up a difference. */
function* weighings(k: Kinds): Generator<[End, End]> {
  const found: [End, End][] = []
  for (let uL = 0; uL <= k.u; uL++) for (let uR = 0; uR <= k.u - uL; uR++)
    for (let hL = 0; hL <= k.h; hL++) for (let hR = 0; hR <= k.h - hL; hR++)
      for (let lL = 0; lL <= k.l; lL++) for (let lR = 0; lR <= k.l - lL; lR++) {
        const a = uL + hL + lL, b = uR + hR + lR
        if (a + b === 0 || Math.abs(a - b) > k.g) continue
        found.push([{ u: uL, h: hL, l: lL, g: Math.max(0, b - a) }, { u: uR, h: hR, l: lR, g: Math.max(0, a - b) }])
      }
  found.sort((x, y) => (x[0].u + x[0].h + x[0].l + x[0].g) - (y[0].u + y[0].h + y[0].l + y[0].g))
  yield* found
}

const memo = new Map<string, boolean>()
/** You never need more real coins than suspects, so extra real coins don't change the answer. */
const keyOf = (k: Kinds, w: number) => `${k.u},${k.h},${k.l},${Math.min(k.g, k.u + k.h + k.l)},${w}`

/** Can you be sure to win from here with w weighings left, whatever Pi shows? */
export function solvable(k: Kinds, w: number): boolean {
  const n = casesOf(k)
  if (n <= 1) return true
  if (w <= 0 || n > 3 ** w) return false
  const key = keyOf(k, w)
  const known = memo.get(key)
  if (known !== undefined) return known
  let ok = false
  for (const [L, R] of weighings(k)) {
    const next = afterKinds(k, L, R)
    if (OUTS.every(o => solvable(next[o], w - 1))) { ok = true; break }
  }
  memo.set(key, ok)
  return ok
}

/** A weighing by kinds that keeps you sure to win, or null if there is none. */
export function safeWeighing(k: Kinds, w: number): [End, End] | null {
  if (casesOf(k) <= 1 || w <= 0) return null
  for (const [L, R] of weighings(k)) {
    const next = afterKinds(k, L, R)
    if (OUTS.every(o => solvable(next[o], w - 1))) return [L, R]
  }
  return null
}

/** Is this placement of real coins safe (every result still winnable)? */
export function isSafe(hyps: readonly Hyp[], place: Place, w: number): boolean {
  if (!canWeigh(place)) return false
  const g = splitOf(hyps, place)
  return OUTS.every(o => solvable(kindsOf(g[o], place.length), w - 1))
}

/**
 * The coach's weighing on real coins: a safe weighing by kinds, filled with
 * the lowest-numbered coins of each kind. Null when no weighing is safe.
 */
export function coachPlace(hyps: readonly Hyp[], total: number, w: number): Place | null {
  const plan = safeWeighing(kindsOf(hyps, total), w)
  if (!plan) return null
  const kind = (c: number): keyof Kinds => {
    const s = statusOf(hyps, c)
    return s.heavy && s.light ? 'u' : s.heavy ? 'h' : s.light ? 'l' : 'g'
  }
  const left = { ...plan[0] }, right = { ...plan[1] }
  const out: (Side | null)[] = Array(total).fill(null)
  for (let c = 0; c < total; c++) {
    const k = kind(c)
    if (left[k] > 0) { left[k]--; out[c] = 'L' } else if (right[k] > 0) { right[k]--; out[c] = 'R' }
  }
  return out
}

/** The most cases w weighings can tell apart. */
export const capacity = (w: number) => 3 ** w

const LEVEL_XP: Record<Level, number> = { Easy: 20, Medium: 40, Hard: 70 }
/** XP for catching the fake: harder levels are worth more, plus 20 without Pi's coaching. */
export const xpForWin = (level: Level, coached: boolean) => 30 + LEVEL_XP[level] + (coached ? 0 : 20)

/** Best win streak against Pi, saved per level. */
export const bestKey = (level: Level) => `balance:${level}`

// ---------------------------------------------------------------------------
// Pi narrates the dodge (hooks balance-2).
//
// After each weighing Pi says a line about the result it chose, so the
// adversary feels like a schemer. Lines are picked by the result only; they
// never change what Pi picks or what the player learns. A line only says what
// the trays did (or, for an even result, that the fake is off the trays,
// which is always true), never which coin is fake.
// ---------------------------------------------------------------------------

/** The face Pi makes with a line: a Mascot reaction or base mood. */
export type PiLineMood = 'giggle' | 'smug' | 'cheer' | 'deflated' | 'shrug' | 'oops'
export interface PiLine { text: string; mood: PiLineMood }

/** Pi's lines for each result it picks. */
export const PI_LINES: Record<Out, readonly PiLine[]> = {
  1: [
    { text: 'Ha! Down goes the left.', mood: 'giggle' },
    { text: 'Thunk! I pick the left.', mood: 'smug' },
    { text: 'Left tray sinks. Surprised?', mood: 'giggle' },
    { text: 'Down on the left. Sneaky me.', mood: 'smug' },
    { text: 'The left dips. All part of my plan.', mood: 'cheer' },
    { text: 'Whoops, the left got heavy. Hee hee.', mood: 'giggle' },
  ],
  [-1]: [
    { text: 'Ha! Down goes the right.', mood: 'giggle' },
    { text: 'Thunk! I pick the right.', mood: 'smug' },
    { text: 'Right tray sinks. Surprised?', mood: 'giggle' },
    { text: 'Down on the right. Sneaky me.', mood: 'smug' },
    { text: 'The right dips. All part of my plan.', mood: 'cheer' },
    { text: 'Whoops, the right got heavy. Hee hee.', mood: 'giggle' },
  ],
  0: [
    { text: 'Perfectly even. It was never on my trays!', mood: 'giggle' },
    { text: 'Balanced! Every coin up there was real.', mood: 'smug' },
    { text: 'No tilt for you. Ha!', mood: 'giggle' },
    { text: 'Level as a table. The fake is off the trays.', mood: 'smug' },
    { text: 'Even! Did you really think it was up there?', mood: 'cheer' },
    { text: 'Not a wobble. It never got on!', mood: 'giggle' },
  ],
} as Record<Out, readonly PiLine[]>

/** What Pi says when every result leaves one case: the player has it pinned. */
export const PI_CORNERED: readonly PiLine[] = [
  { text: 'Hmph. Every path was a trap.', mood: 'deflated' },
  { text: "Rats. Nowhere left to hide.", mood: 'oops' },
  { text: "Oh no. You've cornered me.", mood: 'deflated' },
  { text: 'Fine, fine. That was the best I had.', mood: 'shrug' },
]

/**
 * Pi's line after a weighing. `cornered` when the result leaves one case or
 * none. `used` is what Pi has said this round, oldest first: a line it hasn't
 * used yet is picked when there is one, and never the line it said last.
 */
export function piLine(out: Out, cornered: boolean, used: readonly string[] = [], rng: Rng = Math.random): PiLine {
  const pool = cornered ? PI_CORNERED : PI_LINES[out]
  const fresh = pool.filter(l => !used.includes(l.text))
  const last = used[used.length - 1]
  const from = fresh.length ? fresh : pool.filter(l => l.text !== last)
  return from[Math.floor(rng() * from.length)]
}

// ---------------------------------------------------------------------------
// Your plan as a tree (hooks balance-3).
//
// After a win, the whole plan: from the start, the player's own weighing at
// each step of the path they played, and the coach's weighing everywhere
// else, until one case or none is left. A branch no plan can win from (only
// possible under a weighing of the player's that wasn't safe) ends there,
// marked `lost`: Pi could have beaten the player on that branch.
// ---------------------------------------------------------------------------

/** One weighing the player made, and the result Pi showed. */
export interface Play { place: Place; out: Out }

/** A node of the plan: the cases still alive and, unless it is an ending, the weighing made there. */
export interface PlanNode {
  /** The path from the start: 'n', then L, E or R for each result (left down, even, right down). */
  id: string
  hyps: Hyp[]
  /** How many weighings were made to get here. */
  depth: number
  /** The weighing made here, or null at an ending. */
  place: Place | null
  /** On the path the player actually played. */
  mine: boolean
  /** An ending with more than one case left: Pi could have won here. */
  lost: boolean
  kids: Record<Out, PlanNode> | null
}

const STEP: Record<Out, string> = { 1: 'L', 0: 'E', [-1]: 'R' } as Record<Out, string>

/** The plan tree for a game played with `plays` on `level`. */
export function planTree(level: Level, plays: readonly Play[]): PlanNode {
  const total = coinCount(level)
  const grow = (hyps: Hyp[], w: number, depth: number, mine: boolean, id: string): PlanNode => {
    const end = (lost: boolean): PlanNode => ({ id, hyps, depth, place: null, mine, lost, kids: null })
    if (hyps.length <= 1) return end(false)
    const play = mine ? plays[depth] : undefined
    const place = play ? play.place : w > 0 ? coachPlace(hyps, total, w) : null
    if (!place) return end(true)
    const g = splitOf(hyps, place)
    const kids = {} as Record<Out, PlanNode>
    for (const o of OUTS) kids[o] = grow(g[o], w - 1, depth + 1, !!play && play.out === o, id + STEP[o])
    return { id, hyps, depth, place, mine, lost: false, kids }
  }
  return grow(startHyps(level), LEVEL[level].weighs, 0, true, 'n')
}

/** Every ending of a plan, left to right. */
export const planEnds = (n: PlanNode): PlanNode[] => (n.kids ? OUTS.flatMap(o => planEnds(n.kids![o])) : [n])
