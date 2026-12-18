import { bestKey, par, pool, type Board, type Level } from './pour'
import { hashSeed, seeded } from './rng'
import type { Reward } from './game'

/**
 * Pour golf (docs/hooks/pour.md, pour-2): today's course is nine ordinary Pour
 * boards. Every move is a stroke, and each hole is scored against the board's
 * exact par, so the best a hole can score is Par and the best round is E
 * (even). Everyone gets the same course on the same day. The page is
 * src/components/PourGolf.tsx.
 */

export type Hole = { level: Level; board: Board; par: number }

/** Holes 1–3 Easy, 4–7 Medium, 8 Hard, and the Trio "signature hole" last. */
export const COURSE_PLAN: readonly Level[] = ['Easy', 'Easy', 'Easy', 'Medium', 'Medium', 'Medium', 'Medium', 'Hard', 'Trio']
export const HOLES = COURSE_PLAN.length

/** The course for a date (YYYY-MM-DD): a pure function of the date, solvable boards only, none twice. */
export function course(day: string): Hole[] {
  const rng = seeded(hashSeed(`pour-golf:${day}`)), used = new Set<string>(), out: Hole[] = []
  for (const level of COURSE_PLAN) {
    const { solvable } = pool(level)
    for (;;) {
      const board = solvable[Math.floor(rng() * solvable.length)]
      if (used.has(bestKey(board))) continue
      // A solvable board always has a par: the pool runs every board through the solver.
      used.add(bestKey(board)); out.push({ level, board, par: par(board)! }); break
    }
  }
  return out
}

export const coursePar = (holes: readonly Hole[]) => holes.reduce((a, h) => a + h.par, 0)

/** Strokes over par on one hole. Par is already the fewest moves there are, so it never goes below 0. */
export const holeScore = (strokes: number, p: number) => Math.max(0, strokes - p)

export function scoreLabel(over: number): string {
  return over === 0 ? 'Par' : over === 1 ? 'Bogey' : over === 2 ? 'Double bogey' : over === 3 ? 'Triple bogey' : `+${over}`
}

/** A round's total as golfers write it: E for even, else +n. */
export const totalLabel = (over: number) => (over === 0 ? 'E' : `+${over}`)

/** A card holds the strokes taken on each hole, null for a hole not played yet. */
export type Card = (number | null)[]

/** Strokes over par for the holes played so far. */
export const roundTotal = (holes: readonly Hole[], card: Card) =>
  card.reduce<number>((a, v, i) => a + (v === null ? 0 : holeScore(v, holes[i].par)), 0)

export const SQUARE = (over: number) => (over === 0 ? '🟩' : over === 1 ? '🟨' : over === 2 ? '🟧' : '🟥')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDate = (day: string) => { const [, m, d] = day.split('-').map(Number); return `${d} ${MONTHS[m - 1]}` }

/** The line Share copies: the date, the total and one square per hole. No jug sizes or targets, so it gives no board away. */
export function shareLine(day: string, holes: readonly Hole[], card: Card): string {
  const over = roundTotal(holes, card), strokes = card.reduce<number>((a, v) => a + (v ?? 0), 0)
  return `MathMe Pour Golf · ${shortDate(day)} · ${totalLabel(over)} (${strokes})\n${card.map((v, i) => (v === null ? '⬜' : SQUARE(holeScore(v, holes[i].par)))).join('')}`
}

/** The tag a hole's session is saved under. Not `pour:`, so a golf hole never counts as a plain board. */
export const holeKey = (day: string, i: number) => `golf:${day}:${i + 1}`

/**
 * What the page remembers, in its own storage key: today's round in progress
 * (`card`, holes played so far) and the day's scored card once the first
 * round is finished. Rounds after that are practice.
 */
export type Progress = { day: string; card: Card; scored: number[] | null; practice: boolean }

export const freshProgress = (day: string): Progress => ({ day, card: Array(HOLES).fill(null), scored: null, practice: false })

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1000

/** Reads saved progress. Anything malformed, or from another day, starts today's course fresh. */
export function parseProgress(raw: string | null, day: string): Progress {
  try {
    const p = JSON.parse(raw ?? 'null') as Partial<Progress> | null
    if (!p || p.day !== day || !Array.isArray(p.card) || p.card.length !== HOLES) return freshProgress(day)
    // Holes are played in order: a card is some strokes, then nulls.
    const n = p.card.findIndex(v => v === null), played = n === -1 ? HOLES : n
    if (!p.card.every((v, i) => (i < played ? isCount(v) : v === null))) return freshProgress(day)
    const scored = Array.isArray(p.scored) && p.scored.length === HOLES && p.scored.every(isCount) ? p.scored : null
    // A practice round only exists once the day's round is scored.
    return { day, card: p.card as Card, scored, practice: p.practice === true && scored !== null }
  } catch {
    return freshProgress(day)
  }
}

/** The next hole to play, or HOLES once the card is full. */
export const nextHole = (card: Card) => { const n = card.indexOf(null); return n === -1 ? HOLES : n }

/** Records a hole. The first full card of the day becomes the scored round. */
export function record(p: Progress, i: number, strokes: number): Progress {
  const card = p.card.map((v, k) => (k === i ? strokes : v))
  const full = card.every(v => v !== null)
  return { ...p, card, scored: p.scored ?? (full && !p.practice ? (card as number[]) : null) }
}

/** Whether a hole played now counts for XP and the day's score: only on the first round of the day. */
export const counts = (p: Progress) => !p.practice && p.scored === null

/** Start the course again: a practice round, the day's score kept. */
export const replay = (p: Progress): Progress => ({ ...p, card: Array(HOLES).fill(null), practice: true })

/** Adds up the rewards of the holes played this visit into one, for the round's end. */
export function mergeRewards(rs: readonly Reward[]): Reward | null {
  if (!rs.length) return null
  return {
    xpGained: rs.reduce((a, r) => a + r.xpGained, 0),
    before: rs[0].before,
    after: rs[rs.length - 1].after,
    leveledUp: rs.some(r => r.leveledUp),
    badges: rs.flatMap(r => r.badges),
    goalJustMet: rs.some(r => r.goalJustMet),
  }
}
