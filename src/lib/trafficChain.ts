import { bestMove, cells, type Board, type Car, type Move } from './traffic'

/**
 * Traffic's reveal after a lot (hook traffic-3): a route in par moves, and why
 * every move on it has to be there. "Your car waits on A, A waits on B."
 *
 * A move waits on an earlier one when that one took a car off a cell this one
 * drives over. Follow the waits back from the last move (yours, into the exit
 * or the bay) and they reach every move of a par route: a move nothing waited
 * on could be dropped, and the route would be shorter than par. So the chain
 * shows why no move here can be skipped. That no *other* route is shorter
 * comes from the search behind `left`, not from the chain.
 */

/** A route out in par moves, and how many of its first moves are the player's own. */
export interface Route { moves: Move[]; kept: number }

/**
 * A par route that stays with the player for as long as they stayed with par:
 * their moves up to the first one that left the best way, then best moves to
 * the end. Finish at par and the route is your own. Move `kept` of `hist`, if
 * there is one, is where the player's route left this one.
 */
export function parRoute(b: Board, hist: readonly Move[] = []): Route {
  const pos = b.pos.slice(), moves: Move[] = []
  for (const m of hist) {
    const was = pos[m.car]
    pos[m.car] = m.to
    if (b.left(pos) !== b.par - moves.length - 1) { pos[m.car] = was; break }
    moves.push({ ...m })
  }
  const kept = moves.length
  for (let m = bestMove(b, pos); m; m = bestMove(b, pos)) {
    moves.push({ car: m[0], from: pos[m[0]], to: m[1] })
    pos[m[0]] = m[1]
  }
  return { moves, kept }
}

/**
 * What each move did to the moves still needed: -1 one fewer, 0 the same (a
 * move spent for nothing), 1 one more (it has to be made up for as well). One
 * slide can't change it by more, because it can be slid back. So a route is
 * over par by the number of 0s plus twice the number of 1s.
 */
export function gains(b: Board, hist: readonly Move[]): number[] {
  const pos = b.pos.slice()
  let left = b.left(pos)
  return hist.map(m => {
    pos[m.car] = m.to
    const now = b.left(pos), d = now - left
    left = now
    return d
  })
}

/** The cells a slide drives onto: every one it covers on the way, less those it stood on. */
export function driven(c: Car, { from, to }: Move): number[] {
  const on = cells(c, from), out: number[] = [], step = Math.sign(to - from)
  for (let p = from; p !== to;) {
    p += step
    for (const x of cells(c, p)) if (!on.includes(x) && !out.includes(x)) out.push(x)
  }
  return out
}

/** One move of a route, tied to the others by their places in it. */
export interface Link extends Move {
  /** The earlier moves that took a car off a cell this one drives over. */
  waits: number[]
  /** The first later move that needs this one: it waits on it, or it's the same car going on. -1 for the last move. */
  frees: number
}

/** Ties a route's moves together: which earlier moves each one waits on. */
export function chain(cars: readonly Car[], moves: readonly Move[]): Link[] {
  /** The last move that took a car off each cell. */
  const off = new Map<number, number>()
  const links: Link[] = moves.map((m, k) => {
    const c = cars[m.car], waits: number[] = []
    for (const x of driven(c, m)) {
      const j = off.get(x)
      if (j !== undefined && moves[j].car !== m.car && !waits.includes(j)) waits.push(j)
    }
    const end = cells(c, m.to)
    for (const x of cells(c, m.from)) if (!end.includes(x)) off.set(x, k)
    return { ...m, waits: waits.sort((a, z) => a - z), frees: -1 }
  })
  links.forEach((l, j) => {
    const by = links.findIndex(k => k.waits.includes(j))
    l.frees = by >= 0 ? by : links.findIndex((k, i) => i > j && k.car === l.car)
  })
  return links
}

/**
 * The longest line of waiting in a route, from the last move back: your car,
 * the move it waits on, the move that one waits on, and so on. Now and then a
 * move only waits on its own car's move before, and the line goes through
 * that. Each entry is a place in `links`.
 */
export function longest(links: readonly Link[]): number[] {
  const best: number[][] = []
  links.forEach((l, k) => {
    let tail: number[] = []
    for (let j = 0; j < k; j++) if ((l.waits.includes(j) || links[j].frees === k) && best[j].length >= tail.length) tail = best[j]
    best.push([k, ...tail])
  })
  return best[best.length - 1] ?? []
}
