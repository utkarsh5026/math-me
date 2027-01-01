import { flood, HEARTS, isForced, nbrs, numbers, opening, type Board, type Ctx } from './mines'
import { seenOf, type Seen } from './minesDig'

/**
 * One board of Mines while it is played, by the rules in mines.ts. Every move
 * gives the new round and a `Tell`: what just happened, for whatever shows or
 * sounds it. So the rules always answer first, and the picture comes after.
 */
export interface Round {
  b: Board; nums: readonly number[]
  /** What is known of each cell: -1 hidden, 0 open, 1 a bomb that went off. */
  k: Int8Array; flags: readonly boolean[]; hearts: number
  /** Proved digs in a row, and the most there have been. */
  streak: number; best: number
  /** The bombs that went off, in order, and how many digs couldn't be proved. */
  booms: readonly number[]; guesses: number
  phase: 'play' | 'won' | 'lost'
}
export type Tell =
  /** Cells opened, in no order that means anything: `from` is the cell or the number that was tapped. */
  | { k: 'open'; from: number; cells: readonly number[]; streak: number; lucky: boolean; won: boolean }
  | { k: 'boom'; i: number; lost: boolean }
  /** `no`: a tap that does nothing. */
  | { k: 'flag' | 'unflag' | 'no'; i: number }
/** `chord`: a tap on a number with all its bombs marked opens the rest around it. */
export interface Move { do: 'dig' | 'flag' | 'chord'; i: number }
export interface Done { r: Round; tell: Tell }

/** A board as it is dealt, with its first area open. */
export const start = (b: Board): Round => ({ b, nums: numbers(b), k: opening(b), flags: b.mines.map(() => false), hearts: HEARTS, streak: 0, best: 0, booms: [], guesses: 0, phase: 'play' })
/** What the player can see of it, and nothing else. */
export const see = (r: Round): Seen => seenOf({ w: r.b.w, h: r.b.h, mines: r.b.mines, nums: r.nums, k: r.k, flags: r.flags, phase: r.phase })
export const ctxOfRound = (r: Round): Ctx => ({ w: r.b.w, h: r.b.h, nums: r.nums as number[], twist: r.b.twist, total: r.b.total })
/** Bombs not marked yet, by the player's own flags. */
export const bombsLeft = (r: Round) => r.b.total - r.flags.filter((f, i) => f && r.k[i] === -1).length - r.booms.length
const no = (r: Round, i: number): Done => ({ r, tell: { k: 'no', i } })

function open(r: Round, from: number, cells: readonly number[]): Done {
  const c = ctxOfRound(r), lucky = cells.some(j => !isForced(c, r.k, j, false)), k = new Int8Array(r.k), flags = r.flags.slice(), got = cells.flatMap(j => flood(r.b, k, j).map(([x]) => x))
  for (const x of got) flags[x] = false
  const won = r.b.mines.every((m, i) => m || k[i] === 0), streak = lucky ? 0 : r.streak + 1
  return {
    r: { ...r, k, flags: won ? r.b.mines.slice() : flags, streak, best: Math.max(r.best, streak), guesses: r.guesses + (lucky ? 1 : 0), phase: won ? 'won' : 'play' },
    tell: { k: 'open', from, cells: got, streak, lucky, won },
  }
}
function dig(r: Round, i: number): Done {
  if (r.k[i] !== -1 || r.flags[i]) return no(r, i)
  if (!r.b.mines[i]) return open(r, i, [i])
  const k = new Int8Array(r.k), hearts = r.hearts - 1, lost = hearts <= 0
  k[i] = 1
  return { r: { ...r, k, hearts, streak: 0, booms: [...r.booms, i], phase: lost ? 'lost' : 'play' }, tell: { k: 'boom', i, lost } }
}
function flag(r: Round, i: number): Done {
  if (r.k[i] !== -1) return no(r, i)
  const flags = r.flags.slice(); flags[i] = !flags[i]
  return { r: { ...r, flags }, tell: { k: flags[i] ? 'flag' : 'unflag', i } }
}
/** A flag in the wrong place means that a bomb goes off instead. */
function chord(r: Round, i: number): Done {
  if (!see(r).cells[i].chord) return no(r, i)
  const todo = nbrs(r.b.w, r.b.h)[i].filter(j => r.k[j] === -1 && !r.flags[j]), bad = todo.find(j => r.b.mines[j])
  return bad === undefined ? open(r, i, todo) : dig(r, bad)
}
export function play(r: Round, m: Move): Done {
  if (r.phase !== 'play') return no(r, m.i)
  return m.do === 'dig' ? dig(r, m.i) : m.do === 'flag' ? flag(r, m.i) : chord(r, m.i)
}
