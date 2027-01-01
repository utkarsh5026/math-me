import { flood, generate, HEARTS, isForced, nbrs, numbers, opening, solve, type Board, type Ctx, type Level, type Twist } from '../../lib/mines'
import { seenOf, type Seen } from '../../lib/minesDig'
import { seeded } from '../../lib/rng'

/**
 * Lab only: one board of Mines played by the game's own rules (src/lib/mines.ts),
 * with nothing saved. Every move gives the new round and what there is to show.
 */
export interface Round { b: Board; nums: readonly number[]; k: Int8Array; flags: boolean[]; hearts: number; streak: number; pops: number; guesses: number; phase: 'play' | 'won' | 'lost' }
export type Tell =
  | { k: 'open'; from: number; cells: number[]; streak: number; lucky: boolean; won: boolean }
  | { k: 'boom'; i: number; lost: boolean }
  | { k: 'flag' | 'unflag' | 'no'; i: number }
export interface Move { do: 'dig' | 'flag' | 'chord'; i: number }
export type Done = { r: Round; tell: Tell }

export const start = (b: Board): Round => ({ b, nums: numbers(b), k: opening(b), flags: b.mines.map(() => false), hearts: HEARTS, streak: 0, pops: 0, guesses: 0, phase: 'play' })
export const see = (r: Round): Seen => seenOf({ w: r.b.w, h: r.b.h, mines: r.b.mines, nums: r.nums, k: r.k, flags: r.flags, phase: r.phase })
export const bombsLeft = (r: Round) => r.b.total - r.flags.filter((f, i) => f && r.k[i] === -1).length - r.pops
const ctx = (r: Round): Ctx => ({ w: r.b.w, h: r.b.h, nums: r.nums, twist: r.b.twist, total: r.b.total })
const no = (r: Round, i: number): Done => ({ r, tell: { k: 'no', i } })

function open(r: Round, from: number, cells: readonly number[]): Done {
  const k = new Int8Array(r.k), flags = r.flags.slice(), lucky = cells.some(j => !isForced(ctx(r), r.k, j, false)), got = cells.flatMap(j => flood(r.b, k, j).map(([x]) => x))
  for (const x of got) flags[x] = false
  const won = r.b.mines.every((m, i) => m || k[i] === 0), streak = lucky ? 0 : r.streak + 1
  return { r: { ...r, k, flags: won ? r.b.mines.slice() : flags, streak, guesses: r.guesses + (lucky ? 1 : 0), phase: won ? 'won' : 'play' }, tell: { k: 'open', from, cells: got, streak, lucky, won } }
}
function dig(r: Round, i: number): Done {
  if (r.k[i] !== -1 || r.flags[i]) return no(r, i)
  if (!r.b.mines[i]) return open(r, i, [i])
  const k = new Int8Array(r.k), hearts = r.hearts - 1; k[i] = 1
  return { r: { ...r, k, hearts, streak: 0, pops: r.pops + 1, phase: hearts ? 'play' : 'lost' }, tell: { k: 'boom', i, lost: !hearts } }
}
function flag(r: Round, i: number): Done {
  if (r.k[i] !== -1) return no(r, i)
  const flags = r.flags.slice(); flags[i] = !flags[i]
  return { r: { ...r, flags }, tell: { k: flags[i] ? 'flag' : 'unflag', i } }
}
/** A tap on a finished number opens what is left around it. With a flag in the wrong place, a bomb goes off instead. */
function chord(r: Round, i: number): Done {
  if (r.k[i] !== 0 || !see(r).cells[i].chord) return no(r, i)
  const todo = nbrs(r.b.w, r.b.h)[i].filter(j => r.k[j] === -1 && !r.flags[j]), bad = todo.find(j => r.b.mines[j])
  return bad === undefined ? open(r, i, todo) : dig(r, bad)
}
export function play(r: Round, m: Move): Done {
  if (r.phase !== 'play') return no(r, m.i)
  return m.do === 'dig' ? dig(r, m.i) : m.do === 'flag' ? flag(r, m.i) : chord(r, m.i)
}

// ---------- the big moments, for the lab's buttons ----------

export type MomentName = 'one' | 'eight' | 'zip' | 'flag' | 'bomb' | 'lucky' | 'last'
export interface Moment { round: Round; move: Move }
/** Plays a board by its own proof, one dig or flag at a time, and stops at the first place that fits. */
function search(b: Board, fits: (r: Round) => Move | null): Moment | null {
  let r = start(b)
  for (const s of solve(b)!) for (const i of s.cells) {
    const move = fits(r)
    if (move) return { round: r, move }
    if (r.k[i] === -1) r = play(r, { do: s.mine ? 'flag' : 'dig', i }).r
  }
  return null
}
const hidden = (r: Round) => [...r.k.keys()].filter(i => r.k[i] === -1 && !r.flags[i])
const grow = (r: Round, i: number) => flood(r.b, new Int8Array(r.k), i).length
const FITS: Record<MomentName, (r: Round) => Move | null> = {
  one: r => { const i = hidden(r).find(j => !r.b.mines[j] && grow(r, j) === 1 && isForced(ctx(r), r.k, j, false)); return i === undefined ? null : { do: 'dig', i } },
  eight: r => { const i = hidden(r).find(j => !r.b.mines[j] && grow(r, j) === 8 && isForced(ctx(r), r.k, j, false)); return i === undefined ? null : { do: 'dig', i } },
  zip: r => { const i = see(r).cells.findIndex((c, j) => c.chord && nbrs(r.b.w, r.b.h)[j].filter(x => r.k[x] === -1 && !r.flags[x]).length >= 5); return i < 0 ? null : { do: 'chord', i } },
  flag: r => { const i = hidden(r).find(j => r.b.mines[j] && isForced(ctx(r), r.k, j, true)); return i === undefined ? null : { do: 'flag', i } },
  bomb: r => { const i = r.streak > 1 ? hidden(r).find(j => r.b.mines[j] && j % r.b.w > 0 && j % r.b.w < r.b.w - 1) : undefined; return i === undefined ? null : { do: 'dig', i } },
  lucky: r => { const i = hidden(r).find(j => !r.b.mines[j] && grow(r, j) === 1 && !isForced(ctx(r), r.k, j, false)); return i === undefined ? null : { do: 'dig', i } },
  last: r => { const safe = hidden(r).filter(j => !r.b.mines[j]); return safe.length === 1 && r.flags.filter(Boolean).length > 3 ? { do: 'dig', i: safe[0] } : null },
}
export function moment(name: MomentName, seed = 1): Moment {
  const level: Level = name === 'last' || name === 'eight' ? 'Medium' : 'Easy', twist: Twist = 'classic'
  for (let s = seed; ; s++) { const m = search(generate(level, twist, seeded(s * 7919)), FITS[name]); if (m) return m }
}
/** A streak to listen to: a whole board, dug by its own proof, from the second proved dig on. */
export function streakOf(seed = 1): { round: Round; moves: Move[] } {
  for (let s = seed; ; s++) {
    const b = generate('Medium', 'classic', seeded(s * 104729)), moves: Move[] = []
    let r = start(b)
    for (const st of solve(b)!) for (const i of st.cells) if (r.k[i] === -1) { const m: Move = { do: st.mine ? 'flag' : 'dig', i }; moves.push(m); r = play(r, m).r }
    if (moves.filter(m => m.do === 'dig').length >= 10) return { round: start(b), moves }
  }
}
