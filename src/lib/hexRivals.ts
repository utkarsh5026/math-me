import { shuffle, type Rng } from './rng'
import { empty, nbrs, PI, race, winner, YOU, type Cell, type Who } from './hex'
import { alone, mirrored, other, think } from './hexThink'

/**
 * Hex's road: six rivals in a row, each bending one rule, on three hearts. Who
 * they are, how they play, the tricks you win from them, and how far along the
 * road you are. The pond they are played on is src/components/HexPond.tsx, the
 * page src/pages/Hex.tsx.
 *
 * What a rival does on a special turn is never a surprise: Swipe's mark and
 * the twins' count are shown a turn ahead, so they can be answered.
 */

export type RivalId = 'pip' | 'dash' | 'swipe' | 'twins' | 'hoot' | 'pi'
export type Rival = {
  id: RivalId; name: string; n: number; sims: number; wild: number
  /** The bent rule, in one line. */
  rule: string
  hello: string; win: string; lose: string
  /** Their special happens every so many of their turns. */
  every?: number
  /** Dash looks up from his running, and blocks, once you need this many hexes or fewer. */
  wary?: number
}
export const RIVALS: readonly Rival[] = [
  { id: 'pip', name: 'Pip', n: 5, sims: 200, wild: 0.25, rule: 'No tricks, but quick to block.', hello: 'Um, hi! Is it my turn yet?', win: 'I did it? I did it!', lose: 'Wow. Can you teach me that?' },
  { id: 'dash', name: 'Dash', n: 6, sims: 300, wild: 0, wary: 3, rule: 'Starts two hexes ahead. Only blocks once you’re close.', hello: "I'm nearly there already!", win: 'Too slow!', lose: 'Hey! You were in my way!' },
  { id: 'swipe', name: 'Swipe', n: 6, sims: 800, wild: 0, every: 3, rule: "Every third turn she steals a hex that's holding nobody's hand.", hello: 'Ooh, shiny. Is anyone looking after that one?', win: 'Finders keepers!', lose: 'You hold on too tight.' },
  { id: 'twins', name: 'Tic & Toc', n: 6, sims: 200, wild: 0.15, every: 4, rule: 'Every fourth turn they play two.', hello: 'Me first! No, me first!', win: 'We won! No, we won!', lose: 'That was your fault. No, yours!' },
  { id: 'hoot', name: 'Hoot', n: 7, sims: 1400, wild: 0, rule: 'No tricks. She reads far ahead.', hello: 'I have read this game before.', win: 'As I expected.', lose: 'Hoo. That one was not in the book.' },
  { id: 'pi', name: 'Pi', n: 7, sims: 800, wild: 0, rule: 'Every trick you use, Pi gets to use once too.', hello: 'Go on, show me your best trick.', win: 'I learned that from you!', lose: 'The whole pond is yours!' },
]

export type Trick = 'double' | 'shove' | 'paint'
export const TRICKS: Record<Trick, { name: string; line: string }> = {
  double: { name: 'Double', line: 'Play two hexes that don’t touch each other.' },
  shove: { name: 'Shove', line: 'Push a rival next to you one step back.' },
  paint: { name: 'Paint', line: 'Turn a lonely rival hex yellow.' },
}

/** Every shove `who` could make: a rival hex touching one of theirs, pushed straight away from it onto open water. */
export function shoves(n: number, cells: readonly Cell[], who: Who): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  cells.forEach((v, a) => {
    if (v !== who) return
    for (const x of nbrs(n, a)) {
      if (cells[x] !== other(who)) continue
      const r = 2 * Math.floor(x / n) - Math.floor(a / n), c = 2 * (x % n) - (a % n)
      if (r >= 0 && r < n && c >= 0 && c < n && !cells[r * n + c]) out.push({ from: x, to: r * n + c })
    }
  })
  return out
}
/** Where the next hex of a Double can go: anywhere open that doesn't touch the ones already played this turn. Two that touch would win most matches by themselves. */
export const apart = (n: number, cells: readonly Cell[], laid: readonly number[]) => cells.flatMap((v, i) => (v || nbrs(n, i).some(j => laid.includes(j)) ? [] : [i]))
/** The other side's hexes a painter could turn. */
export const paintable = (n: number, cells: readonly Cell[], who: Who) => cells.flatMap((v, i) => (v === other(who) && alone(n, cells, i) ? [i] : []))

export const shoved = (cells: readonly Cell[], s: { from: number; to: number }): Cell[] => { const c = cells.slice(); c[s.to] = c[s.from]; c[s.from] = 0; return c }
export const put = (cells: readonly Cell[], i: number, who: Who): Cell[] => { const c = cells.slice(); c[i] = who; return c }

/** How the race stands for `who`: how many fewer hexes they need than the other side. */
export const lead = (n: number, cells: readonly Cell[], who: Who) => Math.min(20, race(n, cells, other(who)).need) - Math.min(20, race(n, cells, who).need)

/** Where a match against this rival starts. */
export function opening(r: Rival, rng: Rng): Cell[] {
  if (r.id === 'dash') {
    // Two on the way across, on different rows, with a gap to run through between them.
    const c = empty(r.n), row = 1 + Math.floor(rng() * 3), up = rng() < 0.5
    c[row * r.n + (up ? 1 : 0)] = PI
    c[(row + (up ? 1 : -1)) * r.n + (up ? 3 : 4)] = PI
    return c
  }
  return mirrored(r.n, r.n === 7 ? 2 : 1, rng)
}

/** What a rival does with a turn. `kind` says how it looks. */
export type Act = { kind: 'place' | 'steal' | 'paint'; at: number } | { kind: 'shove'; from: number; to: number }

/** Swipe picks her mark: the lonely hex that hurts most to lose. */
export function markFor(n: number, cells: readonly Cell[]): number | null {
  const xs = paintable(n, cells, PI)
  if (!xs.length) return null
  return xs.map(i => ({ i, s: lead(n, put(cells, i, PI), PI) })).sort((a, b) => b.s - a.s)[0].i
}

/**
 * A rival's whole turn, thought out a little at a time. `turn` counts their
 * turns from 1, `mark` is the hex Swipe has her eye on, `copied` the tricks Pi
 * has picked up from you and not used yet.
 */
export function* rivalTurn(r: Rival, cells: readonly Cell[], turn: number, mark: number | null, copied: readonly Trick[], rng: Rng): Generator<undefined, { acts: Act[]; spent?: Trick }> {
  const n = r.n
  const one = function* (c: readonly Cell[]): Generator<undefined, { move: number; win: number }> {
    const mine = race(n, c, PI)
    if (mine.need === 1) return { move: mine.route.find(i => !c[i])!, win: 1 }
    if (r.id === 'dash' && race(n, c, YOU).need > r.wary!) {
      const free = mine.route.filter(i => !c[i])
      return { move: free[Math.floor(rng() * free.length)], win: 0 }
    }
    if (rng() < r.wild) { const open = c.flatMap((v, i) => (v ? [] : [i])); return { move: open[Math.floor(rng() * open.length)], win: 0.5 } }
    return yield* think(n, c, PI, r.sims, rng)
  }
  if (r.id === 'swipe' && turn % r.every! === 0 && mark !== null && cells[mark] === YOU && alone(n, cells, mark)) return { acts: [{ kind: 'steal', at: mark }] }
  const first = yield* one(cells)
  const next = put(cells, first.move, PI)
  if (winner(n, next) === PI) return { acts: [{ kind: 'place', at: first.move }] }
  if (r.id === 'twins' && turn % r.every! === 0 && next.includes(0)) return { acts: [{ kind: 'place', at: first.move }, { kind: 'place', at: (yield* one(next)).move }] }
  if (r.id === 'pi' && copied.length && first.win < 0.5) {
    // Behind, with a trick in hand: use whichever leaves Pi furthest ahead in the race.
    const now = lead(n, next, PI)
    const tries: { acts: Act[]; spent: Trick; s: number }[] = []
    if (copied.includes('paint')) paintable(n, cells, PI).forEach(at => tries.push({ acts: [{ kind: 'paint', at }], spent: 'paint', s: lead(n, put(cells, at, PI), PI) }))
    if (copied.includes('shove')) shoves(n, cells, PI).forEach(s => tries.push({ acts: [{ kind: 'shove', ...s }], spent: 'shove', s: lead(n, shoved(cells, s), PI) }))
    const room = copied.includes('double') ? apart(n, next, [first.move]) : []
    if (room.length) {
      const b = yield* one(next), gain = (i: number) => lead(n, put(next, i, PI), PI)
      const at = room.includes(b.move) ? b.move : room.reduce((a, i) => (gain(i) > gain(a) ? i : a))
      tries.push({ acts: [{ kind: 'place', at: first.move }, { kind: 'place', at }], spent: 'double', s: gain(at) })
    }
    // A shove or a paint comes with a normal move after it, the same as yours does.
    const best = tries.sort((a, b) => b.s - a.s)[0]
    if (best && best.s > now) {
      if (best.spent === 'double') return best
      const after = best.spent === 'shove' ? shoved(cells, best.acts[0] as { from: number; to: number }) : put(cells, (best.acts[0] as { at: number }).at, PI)
      if (winner(n, after)) return best
      return { acts: [...best.acts, { kind: 'place', at: (yield* one(after)).move }], spent: best.spent }
    }
  }
  return { acts: [{ kind: 'place', at: first.move }] }
}

/** The board after one act of theirs. */
export const play = (cells: readonly Cell[], a: Act): Cell[] => (a.kind === 'shove' ? shoved(cells, a) : put(cells, a.at, PI))

/* ---------- the road ---------- */

export const HEARTS = 3
export type Gift = Trick | 'heart'
/** Where you are: the next rival, hearts, tricks won, and what the run has cost so far. */
export type Road = { at: number; hearts: number; bag: Trick[]; played: number; ms: number }
export const newRoad = (): Road => ({ at: 0, hearts: HEARTS, bag: [], played: 0, ms: 0 })
/** All six beaten. */
export const crowned = (r: Road) => r.at >= RIVALS.length
export const over = (r: Road) => r.hearts <= 0
const ALL: readonly Trick[] = ['double', 'shove', 'paint']

/** Two things to choose from after a win: tricks you don't have, a heart if you've lost one, then a second go of a trick. */
export function gifts(r: Road, rng: Rng): Gift[] {
  const pool: Gift[] = ALL.filter(t => !r.bag.includes(t))
  if (r.hearts < HEARTS) pool.push('heart')
  const more = shuffle(rng, ALL.filter(t => r.bag.includes(t)))
  while (pool.length < 2) pool.push(more.pop()!)
  return shuffle(rng, pool).slice(0, 2)
}
export const beat = (r: Road, ms: number): Road => ({ ...r, at: r.at + 1, played: r.played + 1, ms: r.ms + ms })
export const stumble = (r: Road, ms: number): Road => ({ ...r, hearts: r.hearts - 1, played: r.played + 1, ms: r.ms + ms })
export const take = (r: Road, g: Gift): Road => (g === 'heart' ? { ...r, hearts: Math.min(HEARTS, r.hearts + 1) } : { ...r, bag: [...r.bag, g] })

/** Read a saved road back, so leaving halfway loses nothing. Anything broken, finished or not started is no road. */
export function parseRoad(raw: string | null): Road | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Road | null
    const whole = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi
    if (!v || !whole(v.at, 0, RIVALS.length - 1) || !whole(v.hearts, 1, HEARTS) || !whole(v.played, 1, 1e4) || !(v.ms >= 0)) return null
    if (!Array.isArray(v.bag) || v.bag.length > v.at || !v.bag.every(t => ALL.includes(t))) return null
    return { at: v.at, hearts: v.hearts, bag: [...v.bag], played: v.played, ms: v.ms }
  } catch { return null }
}

/** Best: the most rivals beaten on one road, and the most hearts left at the end of a whole one. */
export const ROAD_KEY = 'hex:road'
export const CROWN_KEY = 'hex:crown'
/** Session tag for a road, by how many were beaten, to tell it from the old boards' `hex:<step>`. */
export const roadTag = (beaten: number) => `hex:road:${beaten}`

/** XP for a road: each rival is worth more than the last (20 for Pip up to 70 for Pi), and a whole road adds 20 a heart left. Meeting Pip and losing still pays 5. */
export function xpForRoad(r: Road): number {
  let xp = 0
  for (let k = 0; k < r.at; k++) xp += 20 + 10 * k
  return Math.max(5, xp + (crowned(r) ? 20 * r.hearts : 0))
}
