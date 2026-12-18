import { gcd, MOVES, step, xpForBoard, type Move, type Pair } from './pour'
import { int, type Rng } from './rng'

/**
 * Pour's Café level (docs/hooks/pour.md, pour-1): two jugs, a tap and a sink
 * for a whole shift of customers. A jug holding exactly the front customer's
 * order serves them and is then empty. Water stays where you left it between
 * orders, so the question is what to leave in the jugs for the next customer.
 * No React here; the page is src/components/PourCafe.tsx.
 */

export type CafeLevel = 'Easy' | 'Normal' | 'Hard'
export const CAFE_LEVELS: readonly CafeLevel[] = ['Easy', 'Normal', 'Hard']

export interface Shift { caps: Pair; orders: number[] }
/** Pour's own moves, plus serving the front customer from jug `i`. */
export type CafeMove = Move | { k: 'serve'; i: number }
/** Where a shift stands: the two amounts and how many customers are served. */
export interface CafeState { s: Pair; served: number }

export const START: CafeState = { s: [0, 0], served: 0 }
export const isServe = (m: CafeMove): m is { k: 'serve'; i: number } => m.k === 'serve'

/**
 * One move of a shift, or null when it does nothing or isn't allowed. Fill,
 * empty and pour are Pour's own rules; a serve needs the jug to hold exactly
 * the front order, and empties it.
 */
export function cafeStep(sh: Shift, st: CafeState, m: CafeMove): CafeState | null {
  if (st.served >= sh.orders.length) return null
  if (isServe(m)) {
    if (st.s[m.i] !== sh.orders[st.served]) return null
    const s: Pair = [st.s[0], st.s[1]]
    s[m.i] = 0
    return { s, served: st.served + 1 }
  }
  const s = step(sh.caps, st.s, m)
  return s && { s, served: st.served }
}

/** What a move costs: serving is free, every other move is one. */
export const cost = (m: CafeMove) => (isServe(m) ? 0 : 1)

/**
 * The fewest moves for the rest of a shift from `from`, and one shortest
 * route. Serving is free: every order needs exactly one serve, so counting it
 * would add the same number to every score. A 0-1 breadth-first search over
 * (amounts, customers served): at most 14 × 14 × 6 states.
 */
export function solveShift(sh: Shift, from: CafeState = START): { par: number; path: CafeMove[] } | null {
  const key = (st: CafeState) => `${st.s[0]},${st.s[1]},${st.served}`
  const k0 = key(from)
  const dist = new Map([[k0, 0]]), prev = new Map<string, [string, CafeMove]>(), at = new Map([[k0, from]])
  // Free moves go on a stack that is always taken first, paid moves on a queue.
  const free: string[] = [], paid: string[] = [k0]
  for (let head = 0; free.length || head < paid.length;) {
    const k = free.length ? free.pop()! : paid[head++]
    const st = at.get(k)!, d = dist.get(k)!
    if (st.served === sh.orders.length) {
      const path: CafeMove[] = []
      for (let c = k; c !== k0;) { const [p, m] = prev.get(c)!; path.unshift(m); c = p }
      return { par: d, path }
    }
    for (const m of [{ k: 'serve', i: 0 }, { k: 'serve', i: 1 }, ...MOVES] as CafeMove[]) {
      const n = cafeStep(sh, st, m)
      if (!n) continue
      const nk = key(n), nd = d + cost(m)
      if ((dist.get(nk) ?? Infinity) <= nd) continue
      dist.set(nk, nd); prev.set(nk, [k, m]); at.set(nk, n)
      if (cost(m)) paid.push(nk); else free.push(nk)
    }
  }
  return null
}

/** Every pair of amounts holding `v` that is fewest moves away from `s`, and how many moves that is. */
export function nearest(caps: Pair, s: Pair, v: number): [number, Pair[]] {
  const seen = new Set([s.join()])
  let layer: Pair[] = [s]
  for (let d = 0; layer.length; d++) {
    const hits = layer.filter(x => x[0] === v || x[1] === v)
    if (hits.length) return [d, hits]
    const next: Pair[] = []
    for (const x of layer) for (const m of MOVES) { const n = step(caps, x, m); if (n && !seen.has(n.join())) { seen.add(n.join()); next.push(n) } }
    layer = next
  }
  return [Infinity, []]
}

/**
 * One order at a time: serve each order by a shortest route from wherever you
 * are, never thinking about the next one; of all such ways, the best. When
 * this is more than par, planning ahead matters on this shift.
 */
export function oneAtATime(sh: Shift, s: Pair = [0, 0], i = 0): number {
  if (i === sh.orders.length) return 0
  const [d, hits] = nearest(sh.caps, s, sh.orders[i])
  let best = Infinity
  for (const h of hits) for (const j of [0, 1]) if (h[j] === sh.orders[i]) { const n: Pair = [h[0], h[1]]; n[j] = 0; best = Math.min(best, oneAtATime(sh, n, i + 1)) }
  return d + best
}

/** The bigger jug's size, how many customers, and par for each level. */
export const CAFE_RULES: Record<CafeLevel, { big: Pair; orders: number; par: Pair }> = {
  Easy: { big: [5, 7], orders: 3, par: [5, 12] },
  Normal: { big: [7, 11], orders: 4, par: [10, 20] },
  Hard: { big: [9, 13], orders: 5, par: [16, 30] },
}

export type Deal = { shift: Shift; par: number; path: CafeMove[]; greedy: number }

/**
 * A fresh shift: two jugs, a queue of orders that can all be made (multiples
 * of the gcd up to the bigger jug, never the same twice in a row), par in the
 * level's range, and planning matters (one order at a time takes more moves
 * than par). Planning only ever matters when some order is a jug's own size,
 * the order you can get for free on the way to another one, so those stay in.
 */
export function makeShift(level: CafeLevel, rng: Rng = Math.random, tries = 5000): Deal {
  const r = CAFE_RULES[level]
  for (let t = 0; t < tries; t++) {
    const b = int(rng, r.big[0], r.big[1]), a = int(rng, 2, b - 1), g = gcd(a, b)
    const vals: number[] = []
    for (let v = g; v <= b; v += g) vals.push(v)
    if (vals.length < 3) continue
    const orders: number[] = []
    while (orders.length < r.orders) { const pool = vals.filter(v => v !== orders.at(-1)); orders.push(pool[Math.floor(rng() * pool.length)]) }
    const shift: Shift = { caps: [a, b], orders }
    const sol = solveShift(shift)!
    if (sol.par < r.par[0] || sol.par > r.par[1]) continue
    const greedy = oneAtATime(shift)
    if (greedy > sol.par) return { shift, par: sol.par, path: sol.path, greedy }
  }
  throw new Error(`no ${level} shift in ${tries} tries`)
}

/**
 * Pi's shift order by order: how many moves Pi spent before each serve, and
 * what Pi left in the jugs right after it.
 */
export function piByOrder(sh: Shift, path: readonly CafeMove[]): { moves: number; left: Pair }[] {
  const out: { moves: number; left: Pair }[] = []
  let st = START, n = 0
  for (const m of path) {
    st = cafeStep(sh, st, m)!
    if (isServe(m)) { out.push({ moves: n, left: st.s }); n = 0 } else n++
  }
  return out
}

/** XP for a shift: the Hard bonus from Pour, plus the usual 3-star bonus. */
export const xpForShift = (stars: number) => xpForBoard('Hard', stars)

/** The key for best stars on this exact shift, and its session tag. Not `pour:…`, which Pour's badges read as a board. */
export const shiftKey = (sh: Shift) => `cafe:${sh.caps.join('-')}:${sh.orders.join('-')}`

/** Say a move in words, for Pi's hint. */
export function sayMove(sh: Shift, m: CafeMove): string {
  const j = (i: number) => `the ${sh.caps[i]} L jug`
  if (isServe(m)) return `serve from ${j(m.i)}`
  if (m.k === 'fill') return `fill ${j(m.i)}`
  if (m.k === 'empty') return `empty ${j(m.i)}`
  return `pour ${j(m.i)} into ${j(1 - m.i)}`
}
