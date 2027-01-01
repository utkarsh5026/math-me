import { nbrs } from './mines'

/**
 * What a picture of Mines may know, and when each lid goes.
 *
 * `seenOf` is the only way from a board to a picture. It hands over what the
 * player can see and nothing else: no bomb that hasn't shown itself, and a
 * number only where its cell is open. A show that is given a `Seen` has nothing
 * to give away, whatever it animates.
 */
export type CellState = 'closed' | 'flag' | 'open' | 'boom' | 'mine' | 'candy'
export interface SeenCell {
  s: CellState
  /** The number, on an open cell only. */
  n: number | null
  /** An open number with all its bombs marked, and whether tapping it opens something. */
  done: boolean; chord: boolean
}
export interface Seen { w: number; h: number; cells: readonly SeenCell[]; over: 'won' | 'lost' | null }

export interface Shown { w: number; h: number; mines: readonly boolean[]; nums: readonly number[]; k: ArrayLike<number>; flags: readonly boolean[]; phase: 'play' | 'won' | 'lost' }

export function seenOf({ w, h, mines, nums, k, flags, phase }: Shown): Seen {
  const N = nbrs(w, h)
  const cells = Array.from({ length: w * h }, (_, i): SeenCell => {
    if (k[i] === 0) {
      const done = nums[i] > 0 && N[i].filter(j => flags[j] || k[j] === 1).length === nums[i]
      return { s: 'open', n: nums[i], done, chord: phase === 'play' && done && N[i].some(j => k[j] === -1 && !flags[j]) }
    }
    // Bombs show themselves only once the board is over, or when one has gone off.
    const s: CellState = k[i] === 1 ? 'boom' : phase === 'won' && mines[i] ? 'candy' : flags[i] ? 'flag' : phase === 'lost' && mines[i] ? 'mine' : 'closed'
    return { s, n: null, done: false, chord: false }
  })
  return { w, h, cells, over: phase === 'play' ? null : phase }
}

/** However many cells open at once, the last lid is gone and the last number can be read by then, in seconds. */
export const DIG_MAX = 0.5
/** One lid, from its first crack until it is gone: on its own, and as one of several. */
export const LID = 0.42, LID_FAST = 0.3
/** Lids are done a frame or two early, so that the promise above holds on a real screen. */
const GAP = 0.045, ALL = 0.47

export interface Dig { i: number; /** When its lid cracks, in seconds from the tap. */ at: number; /** How long its lid takes. */ dur: number }

/**
 * The order and the times in which lids go, like a zip. Opening one cell
 * spreads outwards from it; a finished number goes round like a clock. It is
 * worked out from places alone, so the order says nothing that the open cells
 * don't.
 */
export function zip(w: number, from: number, cells: readonly number[]): Dig[] {
  const fx = from % w, fy = Math.floor(from / w)
  const key = (i: number) => {
    const dx = (i % w) - fx, dy = Math.floor(i / w) - fy, turn = Math.atan2(dx, -dy)
    return Math.max(Math.abs(dx), Math.abs(dy)) * 10 + (turn < 0 ? turn + Math.PI * 2 : turn)
  }
  const row = [...cells].sort((a, b) => key(a) - key(b)), dur = row.length > 1 ? LID_FAST : LID
  const gap = row.length > 1 ? Math.min(GAP, (ALL - dur) / (row.length - 1)) : 0
  return row.map((i, k) => ({ i, at: k * gap, dur }))
}

/**
 * How a dig rings. A streak of proved digs climbs the scale and its crumbs
 * grow, for up to ten. A lucky guess is a plain pop: no ring and no crumbs. The
 * page already says in words that it was a guess, so the sound tells nothing new.
 */
export interface Ring { note: number; size: number }
export const ringOf = (streak: number, lucky: boolean): Ring | null => (lucky ? null : { note: Math.min(Math.max(streak, 1), 10) - 1, size: Math.min(Math.max(streak - 1, 0), 9) / 9 })
