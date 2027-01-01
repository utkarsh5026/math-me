import { flood, generate, isForced, nbrs, solve, type Board, type Level, type Twist } from '../lib/mines'
import { play, see, start, ctxOfRound as ctx, type Move, type Round } from '../lib/minesRound'
import { seeded } from '../lib/rng'

/** Real boards of Mines, stopped just before one of its big moments, for tests. */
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
