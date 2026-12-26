import { shuffle, type Rng } from '../lib/rng'
import { empty, nbrs, onSide, PI, race, winner, YOU, type Cell, type Who } from '../lib/hex'

/**
 * The rules behind the three new ways to play Hex (lab only): boards that
 * start with a few hexes down, a Pi that reads ahead, the rivals and their
 * bent rules, the tricks, and an exact solver for small or half-full boards.
 */

export const other = (w: Who): Who => (w === YOU ? PI : YOU)
/** The cell across the board's mirror line, where your board becomes Pi's. */
export const mirror = (n: number, i: number) => (i % n) * n + Math.floor(i / n)

/**
 * A board with `k` hexes a side already down. Pi's are yours seen in the
 * mirror, so nobody is ahead, and because you move first a winning plan always
 * exists for you (if Pi had one, you could borrow it).
 */
export function mirrored(n: number, k: number, rng: Rng): Cell[] {
  const cells = empty(n)
  // Off the mirror line, away from the far tips, and not touching each other: every start should ask its own question.
  const spots = shuffle(rng, cells.map((_, i) => i).filter(i => Math.floor(i / n) !== i % n))
  let left = k
  for (const i of spots) {
    if (!left) break
    const j = mirror(n, i)
    if (cells[i] || cells[j] || [...nbrs(n, i), ...nbrs(n, j)].some(x => cells[x])) continue
    cells[i] = YOU; cells[j] = PI; left--
  }
  return cells
}

/** Every hex joined to i through hexes of the same side, nearest first, with how many steps away each is. */
export function spread(n: number, cells: readonly Cell[], from: readonly number[]): Map<number, number> {
  const seen = new Map<number, number>(from.map(i => [i, 0])), q = [...from]
  for (let k = 0; k < q.length; k++) for (const j of nbrs(n, q[k])) if (cells[j] && cells[j] === cells[q[k]] && !seen.has(j)) { seen.set(j, seen.get(q[k])! + 1); q.push(j) }
  return seen
}

/** The cells a side holds hands with its start bank (end 0) or its far bank (end 1) through. */
export const banked = (n: number, cells: readonly Cell[], who: Who, end: 0 | 1): Set<number> =>
  new Set(spread(n, cells, cells.flatMap((v, i) => (v === who && onSide(n, i, who, end) ? [i] : []))).keys())

/** Holding nobody's hand: touches none of its own side and neither of its banks. */
export const alone = (n: number, cells: readonly Cell[], i: number) => {
  const who = cells[i]
  return who !== 0 && !onSide(n, i, who, 0) && !onSide(n, i, who, 1) && !nbrs(n, i).some(j => cells[j] === who)
}

/** Pairs of a side's hexes with two empty hexes between them: take one and the other still links them. */
export function bridges(n: number, cells: readonly Cell[], who: Who): { a: number; b: number; gaps: [number, number] }[] {
  const out: { a: number; b: number; gaps: [number, number] }[] = []
  cells.forEach((v, a) => {
    if (v !== who) return
    const mine = nbrs(n, a), group = spread(n, cells, [a])
    for (let b = a + 1; b < cells.length; b++) {
      if (cells[b] !== who || group.has(b)) continue
      const g = nbrs(n, b).filter(x => mine.includes(x) && cells[x] === 0)
      if (g.length === 2) out.push({ a, b, gaps: [g[0], g[1]] })
    }
  })
  return out
}

/* ---------- a Pi that reads ahead: plays the rest of the board out many times and keeps what tends to win ---------- */

type Node = { move: number; who: Who; n: number; w: number; rn: number; rw: number; kids: Node[] | null }
const node = (move: number, who: Who): Node => ({ move, who, n: 0, w: 0, rn: 0, rw: 0, kids: null })

/**
 * Think for `sims` play-outs, a few at a time so the screen never stutters.
 * The number of play-outs is fixed, so Pi is as strong on a slow phone as on a
 * fast one. Ends with the move and how often `who` won from here.
 */
export function* think(n: number, cells: readonly Cell[], who: Who, sims: number, rng: Rng): Generator<undefined, { move: number; win: number }> {
  const N = n * n, near = Array.from({ length: N }, (_, i) => nbrs(n, i))
  const root = node(-1, other(who)), b = new Uint8Array(N), seen = new Uint8Array(N), stack = new Int16Array(N)
  const youWon = () => {
    seen.fill(0); let top = 0
    for (let c = 0; c < n; c++) if (b[c] === YOU) { seen[c] = 1; stack[top++] = c }
    while (top) {
      const i = stack[--top]
      if (i >= N - n) return true
      for (const j of near[i]) if (!seen[j] && b[j] === YOU) { seen[j] = 1; stack[top++] = j }
    }
    return false
  }
  const open = new Int16Array(N)
  for (let s = 0; s < sims; s++) {
    if (s % 60 === 59) yield
    for (let i = 0; i < N; i++) b[i] = cells[i]
    let at = root, turn = who
    const path = [root]
    while (at.kids || at.n > 0 || at === root) {
      if (!at.kids) { at.kids = []; for (let i = 0; i < N; i++) if (!b[i]) at.kids.push(node(i, turn)) }
      if (!at.kids.length) break
      let best = at.kids[0], score = -1
      const ln = Math.log(at.n + 1)
      for (const k of at.kids) {
        const beta = Math.sqrt(300 / (3 * k.n + 300))
        const v = (1 - beta) * (k.n ? k.w / k.n : 0.5) + beta * (k.rn ? k.rw / k.rn : 0.5) + 0.25 * Math.sqrt(ln / (k.n + 1)) + rng() * 1e-4
        if (v > score) { score = v; best = k }
      }
      b[best.move] = turn; turn = other(turn); path.push(best); at = best
      if (at.n === 0) break
    }
    let m = 0
    for (let i = 0; i < N; i++) if (!b[i]) open[m++] = i
    while (m) { const k = Math.floor(rng() * m); b[open[k]] = turn; turn = other(turn); open[k] = open[--m] }
    const won: Who = youWon() ? YOU : PI
    for (const p of path) {
      p.n++; if (p.who === won) p.w++
      if (p.kids) for (const k of p.kids) if (b[k.move] === k.who) { k.rn++; if (k.who === won) k.rw++ }
    }
  }
  const best = root.kids!.reduce((a, k) => (k.n > a.n ? k : a))
  return { move: best.move, win: best.w / Math.max(1, best.n) }
}
/** Think all at once (tests, and boards worked out ahead of time). */
export function thinkNow(n: number, cells: readonly Cell[], who: Who, sims: number, rng: Rng) {
  const t = think(n, cells, who, sims, rng)
  for (;;) { const r = t.next(); if (r.done) return r.value }
}

/* ---------- the exact solver ---------- */

/**
 * A side that is already home however the other plays: its hexes and banks are
 * joined by touching or by bridges, and no two bridges share a gap. Returns
 * the gaps it relies on, or null.
 */
export function safeLink(n: number, cells: readonly Cell[], who: Who, near: readonly number[][] = cells.map((_, i) => nbrs(n, i))): Set<number> | null {
  const N = n * n, used = new Set<number>(), seen = new Set<number>()
  let tries = 0
  const flood = (i: number, into: number[]) => { if (seen.has(i)) return; seen.add(i); into.push(i); for (const j of near[i]) if (cells[j] === who) flood(j, into) }
  const home = (i: number) => onSide(n, i, who, 1)
  const row = (i: number) => (who === YOU ? Math.floor(i / n) : i % n)
  const from = (group: number[]): boolean => {
    if (++tries > 400) return false
    if (group.some(home)) return true
    const hops: { to: number; gaps: [number, number] }[] = []
    for (const a of group) {
      if (row(a) === n - 2) { const g = near[a].filter(x => row(x) === n - 1); if (g.length === 2 && g.every(x => !cells[x] && !used.has(x))) hops.unshift({ to: -1, gaps: [g[0], g[1]] }) }
      for (let k = 0; k < near[a].length; k++) for (let m = k + 1; m < near[a].length; m++) {
        const x = near[a][k], y = near[a][m]
        if (cells[x] || cells[y] || used.has(x) || used.has(y)) continue
        for (const b of near[x]) if (b !== a && cells[b] === who && !seen.has(b) && near[y].includes(b)) hops.push({ to: b, gaps: [x, y] })
      }
    }
    for (const h of hops) {
      if (h.to >= 0 && seen.has(h.to)) continue
      used.add(h.gaps[0]); used.add(h.gaps[1])
      if (h.to < 0) return true
      const next: number[] = []; flood(h.to, next)
      if (from(next)) return true
      next.forEach(i => seen.delete(i)); used.delete(h.gaps[0]); used.delete(h.gaps[1])
    }
    return false
  }
  // Start from the near bank: hexes on it, or one row off it with both bank cells free.
  for (let i = 0; i < N; i++) {
    if (cells[i] !== who) continue
    if (row(i) === 0) { used.clear(); seen.clear(); const g: number[] = []; flood(i, g); if (from(g)) return new Set(used) }
    else if (row(i) === 1) {
      const g = near[i].filter(x => row(x) === 0)
      if (g.length !== 2 || cells[g[0]] || cells[g[1]]) continue
      used.clear(); seen.clear(); used.add(g[0]); used.add(g[1]); const grp: number[] = []; flood(i, grp); if (from(grp)) return new Set(used)
    }
  }
  return null
}

/**
 * Who wins with best play, and a reason: the empty hexes the winner's plan
 * needs. If a try fails, the answer to it lives in some set of hexes, so only
 * tries inside every such set are worth making (must-play). Gives up (null)
 * after `budget` positions.
 */
export function solve(n: number, start: readonly Cell[], turn: Who, budget = 60000, memo = new Map<string, { win: Who; need: Set<number> }>()): { win: Who; need: Set<number> } | null {
  const N = n * n, cells = start.slice(), near = cells.map((_, i) => nbrs(n, i)); let used = 0
  const go = (who: Who): { win: Who; need: Set<number> } | null => {
    const key = cells.join('') + who, had = memo.get(key)
    if (had) return had
    if (++used > budget) return null
    const keep = (win: Who, need: Set<number>) => { const r = { win, need }; memo.set(key, r); return r }
    const me = race(n, cells, who), them = race(n, cells, other(who))
    if (me.need === 0) return keep(who, new Set())
    if (them.need === 0) return keep(other(who), new Set())
    if (me.need === 1) return keep(who, new Set(me.route.filter(i => cells[i] === 0)))
    const held = safeLink(n, cells, who, near)
    if (held) return keep(who, held)
    const lost = them.need > 1 && safeLink(n, cells, other(who), near)
    if (lost) return keep(other(who), lost)
    let must = new Set<number>()
    for (let i = 0; i < N; i++) if (cells[i] === 0) must.add(i)
    const all = new Set<number>()
    // One hex from losing: the losing hex is the only thing worth playing.
    if (them.need === 1) { const x = them.route.find(i => cells[i] === 0)!; must = new Set([x]); all.add(x) }
    // Try the hexes both sides want first, then the middle: cheap to work out, and usually right.
    const mid = (n - 1) / 2, val = (i: number) => (me.route.includes(i) ? 4 : 0) + (them.route.includes(i) ? 5 : 0) - Math.abs(Math.floor(i / n) - mid) * 0.3 - Math.abs((i % n) - mid) * 0.3
    const order = [...must].map(i => ({ i, v: val(i) })).sort((a, b) => b.v - a.v).map(x => x.i)
    for (const i of order) {
      if (!must.has(i)) continue
      cells[i] = who
      const r = go(other(who))
      cells[i] = 0
      if (!r) return null
      if (r.win === who) return keep(who, new Set([...r.need, i]))
      must = new Set([...must].filter(x => r.need.has(x)))
      r.need.forEach(x => all.add(x))
    }
    return keep(other(who), all)
  }
  return go(turn)
}

/** Every move that still wins for `who`, or null if the board is too big to be sure. */
export function winningMoves(n: number, cells: readonly Cell[], who: Who, budget = 60000): number[] | null {
  const memo = new Map<string, { win: Who; need: Set<number> }>(), out: number[] = []
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]) continue
    const next = cells.slice(); next[i] = who
    const r = solve(n, next, other(who), budget, memo)
    if (!r) return null
    if (r.win === who) out.push(i)
  }
  return out
}

export { empty, nbrs, onSide, PI, race, winner, YOU, type Cell, type Rng, type Who }

/* ---------- what a move did, so the board can react to it ---------- */

export type News = {
  /** How many hold hands together now, and how many separate groups this hex brought together. */
  size: number; links: number
  /** It made a bridge: two ways to join, so it can't be cut. */
  bridge: boolean
  /** It lengthened the other side's shortest way; `saved` if they were one hex from winning. */
  cut: boolean; saved: boolean
  /** The mover is one hex from winning, or has won. */
  close: boolean; won: boolean
}
export function news(n: number, before: readonly Cell[], after: readonly Cell[], at: number, who: Who): News {
  const o = other(who), opp0 = race(n, before, o).need, opp1 = race(n, after, o).need, mine = race(n, after, who).need
  let links = 0; const seen = new Set<number>()
  for (const j of nbrs(n, at)) if (before[j] === who && !seen.has(j)) { links++; spread(n, before, [j]).forEach((_, k) => seen.add(k)) }
  return {
    size: spread(n, after, [at]).size, links, bridge: bridges(n, after, who).some(b => b.a === at || b.b === at),
    cut: opp1 > opp0, saved: opp0 === 1 && opp1 > 1, close: mine === 1, won: mine === 0,
  }
}

/**
 * Where a lost match was still yours: the last of your turns (`turns` holds the
 * board at each) from which you could win. `sure` when the solver proved it;
 * on a big open board Pi's own reading has to do, and then the win is only
 * likely. `keys` counts the hexes that kept a sure win, when every one could
 * be worked out. Works a little at a time; null if there was no such turn.
 */
export function* turningPoint(n: number, turns: readonly (readonly Cell[])[], rng: Rng, budget = 1500): Generator<undefined, { turn: number; sure: boolean; keys: number | null } | null> {
  for (let k = turns.length - 1; k >= 0; k--) {
    const r = solve(n, turns[k], YOU, budget)
    yield
    if (!r) { if ((yield* think(n, turns[k], YOU, 1500, rng)).win >= 0.6) return { turn: k, sure: false, keys: null }; continue }
    if (r.win !== YOU) continue
    let keys: number | null = 0
    for (let i = 0; i < n * n && keys !== null; i++) {
      if (turns[k][i]) continue
      const next = turns[k].slice(); next[i] = YOU
      const w = solve(n, next, PI, budget)
      yield
      if (!w) keys = null; else if (w.win === YOU) keys++
    }
    return { turn: k, sure: true, keys }
  }
  return null
}

/** A losing side's best try: the reply that leaves you the fewest hexes that still win. */
export function stubborn(n: number, cells: readonly Cell[], rng: Rng): number {
  const tries = cells.flatMap((v, i) => (v ? [] : [i])).map(i => {
    const c = cells.slice(); c[i] = PI
    if (winner(n, c) === PI) return { i, k: -1, s: 0 }
    const w = winningMoves(n, c, YOU, 1500)
    return { i, k: w ? w.length : 99, s: race(n, c, PI).need * 2 - race(n, c, YOU).need + rng() * 0.5 }
  })
  return tries.sort((a, b) => a.k - b.k || a.s - b.s)[0].i
}
