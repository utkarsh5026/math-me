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

/**
 * XP for doing a solved board again: only what the new stars add over the best
 * so far, so replaying a board can't farm XP and never pays twice.
 */
export const retryXp = (levelBonus: number, bestStars: number, stars: number) =>
  Math.max(0, boardXp(levelBonus, stars) - boardXp(levelBonus, bestStars))

/** How close an over-par solve came, as a headline: "1 step off par!", "3 steps off par". Null at par. */
export function nearMiss(moves: number, par: number, unit: string): string | null {
  const off = moves - par
  return off <= 0 ? null : `${off} ${unit}${off === 1 ? '' : 's'} off par${off === 1 ? '!' : ''}`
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
    ? `It can be done: ${left} more ${unit}${left === 1 ? '' : 's'} from here. Max ${CAPPED_STARS} stars now.`
    : `It can be done from the start. Undo a few ${unit}s and look again. Max ${CAPPED_STARS} stars now.`
}
