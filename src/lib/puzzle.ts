/**
 * The shared puzzle kit: one rule for "how good was that solve", used by every
 * puzzle scored against an exact par (Pour, Roll, Pancakes, Robots, Dollar,
 * Code). Each puzzle keeps its own board logic and only says how many moves it
 * took, what par was and whether the player had help.
 */

export type Stars = 1 | 2 | 3

/** How far over par still earns 2 stars. */
export const STAR_MARGIN = 2
/** The most stars a board can give once the player had help or made a wrong "Can't be done" claim. */
export const CAPPED_STARS = 2

/**
 * Stars for a finished board: 3 at par (or better), 2 within STAR_MARGIN of
 * par, 1 otherwise. `par` is null on an impossible board, where a correct
 * "Can't be done" is the perfect answer. `capped` (a hint that gives away a
 * move, or a wrong "Can't be done") caps the result at 2.
 */
export function starsFor(moves: number, par: number | null, capped: boolean): Stars {
  const s = par === null ? 3 : moves <= par ? 3 : moves <= par + STAR_MARGIN ? 2 : 1
  return (capped ? Math.min(s, CAPPED_STARS) : s) as Stars
}

/**
 * The hint ladder every par-scored puzzle climbs, one step at a time and only
 * after a try: 1 a way of looking at the board, 2 where to look, 3 a single
 * move. The first two are free, so they must never give a move away, or show
 * by what they say that a board can't be done. The third caps the stars.
 */
export const HINT_STEPS = 3
/** Whether the hints taken so far include one that gave a move away. */
export const gaveMove = (step: number) => step >= HINT_STEPS

/** The hint button's words: `unit` is what the player has to do once before hints open ("roll", "flip"). */
export function hintLabel(step: number, ready: boolean, unit: string): string {
  if (!ready && step === 0) return `Hints after 1 ${unit}`
  if (step >= HINT_STEPS) return 'No hints left'
  return step === HINT_STEPS - 1 ? `Hold: hint ${HINT_STEPS} (max ${CAPPED_STARS} stars)` : `Hint ${step + 1}`
}

/** XP for a board: 30 for any clear, plus the level's bonus, plus 20 for 3 stars. */
export const boardXp = (levelBonus: number, stars: number) => 30 + levelBonus + (stars === 3 ? 20 : 0)

const plural = (unit: string) => (unit.endsWith('s') ? `${unit}es` : `${unit}s`)

/** How a finish over par reads: "1 move off par!", or null at par. Past STAR_MARGIN it's no longer close, so it says so without the cheer. */
export function nearMiss(moves: number, par: number, unit: string): { off: number; line: string } | null {
  const off = moves - par
  if (off <= 0) return null
  return { off, line: `${off} ${off === 1 ? unit : plural(unit)} off par${off <= STAR_MARGIN ? '!' : ''}` }
}

/** XP for a retry of a board that has already paid `paid`: only what this result adds, so replaying a board can't farm XP. */
export const retryXp = (paid: number, xp: number) => Math.max(0, xp - paid)

export interface ParResult {
  moves: number
  /** Null on a board that can't be done: there is nothing to retry. */
  par: number | null
  stars: number
  unit: string
  /** The player has seen the whole solution of this board, now or on an earlier try: a retry can't beat CAPPED_STARS. */
  seen: boolean
  /** The most stars from earlier tries at this same board, or null on the first. */
  before: number | null
}

/**
 * What the results screen says about par. Over par it is the near miss; three
 * stars on a retry is "Nailed it!". Fields left out mean the puzzle's own words
 * stand. `canRetry` is whether another go at this board could earn more stars.
 */
export function parVerdict({ moves, par, stars, unit, seen, before }: ParResult): { headline?: string; sub?: string; nailed: boolean; canRetry: boolean } {
  if (par === null) return { nailed: false, canRetry: false }
  if (stars === 3) return before === null ? { nailed: false, canRetry: false } : { headline: 'Nailed it!', sub: `Par is ${par}, and this time you matched it.`, nailed: true, canRetry: false }
  const canRetry = Math.max(stars, before ?? 0) < (seen ? CAPPED_STARS : 3), miss = nearMiss(moves, par, unit)
  if (miss) return { headline: miss.line, sub: `You took ${moves}. Par is ${par}.`, nailed: false, canRetry }
  return { ...(canRetry ? { sub: 'On par, with help. Can you do it on your own?' } : {}), nailed: false, canRetry }
}

/** A level's par range in words: "4", "3–6" or "8+" (no upper bound). */
export function parRange([lo, hi]: readonly [number, number]): string {
  return hi === Infinity ? `${lo}+` : lo === hi ? `${lo}` : `${lo}–${hi}`
}

/**
 * What Pi says after a wrong "Can't be done", the same in every puzzle: the
 * board carries on, stars are capped, and Pi says how far the goal still is.
 * `left` is the exact number of moves from where the player stands (null if
 * the goal is out of reach from here, though it was reachable from the start).
 */
export function wrongClaimMsg(left: number | null, unit: string): string {
  return left !== null
    ? `It can be done: ${left} more ${left === 1 ? unit : plural(unit)} from here. Max ${CAPPED_STARS} stars now.`
    : `It can be done from the start. Undo a few ${plural(unit)} and look again. Max ${CAPPED_STARS} stars now.`
}
