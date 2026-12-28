import { shuffle, type Rng } from './rng'
import { empty, flipCell, nbrs, onSide, PI, race, YOU, type Cell, type Who } from './hex'

/**
 * What Hex's rivals need on top of the board in hex.ts: matches that start with
 * a few hexes down, who holds hands with whom, bridges, a rival that reads
 * ahead, and what each move did, so the pond can react to it. The rivals
 * themselves are in hexRivals.ts.
 */

export const other = (w: Who): Who => (w === YOU ? PI : YOU)

/**
 * A board with `k` hexes a side already down. Pi's are yours seen in the
 * mirror, so nobody is ahead, and because you move first a winning plan always
 * exists for you (if Pi had one, you could borrow it).
 */
export function mirrored(n: number, k: number, rng: Rng): Cell[] {
  const cells = empty(n)
  // Off the mirror line, and no pair touching another: every start should ask its own question.
  const spots = shuffle(rng, cells.map((_, i) => i).filter(i => Math.floor(i / n) !== i % n))
  let left = k
  for (const i of spots) {
    if (!left) break
    const j = flipCell(n, i)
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
/** Think all at once. */
export function thinkNow(n: number, cells: readonly Cell[], who: Who, sims: number, rng: Rng) {
  const t = think(n, cells, who, sims, rng)
  for (;;) { const r = t.next(); if (r.done) return r.value }
}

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
