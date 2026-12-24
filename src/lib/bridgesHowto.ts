import type { Frame, HowToStep } from './howto'
import { netOf, press, solved, type Isle } from './bridges'

/**
 * Bridges' How to play: four self-playing steps (one bridge, two side by side,
 * no crossing with one drag going on round a corner, link them all). Plain data, so bridgesHowto.test.ts can replay
 * every drag against the real rules. The board that draws it is
 * src/components/BridgesHowTo.tsx.
 */

/** The hand points at islands, numbered as listed. */
export type BridgesTarget = `i${number}`
export type BridgesDemo = {
  /** Bridges in each gap, and the island each was laid from. */
  v: readonly number[]
  from: readonly number[]
  /** A drag in progress: from this island, and to that one once the finger is there. */
  held: number | null
  over: number | null
  /** The gap in the way of a refused drag. */
  blocked: number | null
  won: boolean
  pi: 'idle' | 'oops' | 'cheer' | 'party'
}
export type BridgesStep = HowToStep<BridgesDemo, BridgesTarget> & { board: { w: number; h: number; isles: readonly Isle[] } }

const GLIDE = 650, PRESS = 350, PULL = 550, LAND = 700, TURN = 250

export const isleT = (i: number): BridgesTarget => `i${i}`

/** Writes a demo the way a player plays: every move is a drag from one island to the next. */
function script(isles: readonly Isle[], begin: readonly number[] = []) {
  const net = netOf(isles)
  let v: readonly number[] = net.gaps.map((_, k) => begin[k] ?? 0), from = net.gaps.map(g => g[0])
  const start: BridgesDemo = { v, from, held: null, over: null, blocked: null, won: false, pi: 'idle' }
  const frames: Frame<BridgesDemo, BridgesTarget>[] = []
  const s = {
    drag(a: number, z: number, pi: BridgesDemo['pi'] = 'idle') {
      const k = net.gaps.findIndex(g => g.includes(a) && g.includes(z)), p = press(net, v, k)
      frames.push({ hand: isleT(a), ms: GLIDE }, { tap: true, set: { held: a, blocked: null, pi: 'idle' }, ms: PRESS }, { hand: isleT(z), set: { over: z }, ms: PULL })
      const drop = { held: null, over: null }
      if (p.ok) {
        v = p.v; from = from.map((x, o) => (o === k ? a : x))
        const won = solved(net, v)
        frames.push({ set: { ...drop, v, from, won, pi: won ? 'party' : pi }, ms: LAND })
      } else if (p.why === 'cross') frames.push({ set: { ...drop, blocked: p.gap, pi: 'oops' }, ms: LAND })
      return s
    },
    /** One drag that goes on through several islands, laying a bridge on reaching each. */
    run(...path: number[]) {
      frames.push({ hand: isleT(path[0]), ms: GLIDE }, { tap: true, set: { held: path[0], blocked: null, pi: 'idle' }, ms: PRESS })
      path.slice(1).forEach((z, n) => {
        const a = path[n], k = net.gaps.findIndex(g => g.includes(a) && g.includes(z)), p = press(net, v, k)
        if (p.ok) { v = p.v; from = from.map((x, o) => (o === k ? a : x)) }
        const last = n === path.length - 2, won = solved(net, v)
        frames.push({ hand: isleT(z), set: { over: z }, ms: PULL }, { set: { v, from, over: null, held: last ? null : z, won, pi: won ? 'party' : 'idle' }, ms: last ? LAND : TURN })
      })
      return s
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return s },
    start, frames,
    /** The board as it stands now, for the still picture. */
    now: (more: Partial<BridgesDemo> = {}) => ({ v, from, won: solved(net, v), ...more }),
  }
  return s
}

const ONE: Isle[] = [[0, 0, 1], [0, 3, 1]]
const TWO: Isle[] = [[0, 0, 2], [0, 3, 2]]
/** A ring of corners round a plus: top, top right, left, right, bottom, bottom right. The straight way down is blocked by the bridge across. */
const ROUND: Isle[] = [[0, 2, 1], [0, 4, 2], [2, 0, 1], [2, 4, 3], [4, 2, 1], [4, 4, 2]]
/** Two pairs, waiting for the bridge that joins them. */
const ROW: Isle[] = [[0, 0, 1], [0, 2, 2], [2, 2, 2], [2, 4, 1]]

const one = script(ONE).drag(0, 1).rest(1800)
const two = script(TWO).drag(0, 1).drag(0, 1).rest(1800)
const round = script(ROUND).drag(2, 3).drag(0, 4)
const blocked = round.now({ blocked: netOf(ROUND).gaps.findIndex(([a, z]) => a === 2 && z === 3), pi: 'oops' })
round.run(0, 1, 3).rest(1500)
const link = script(ROW, [1, 0, 1]).drag(1, 2).rest(3000)

export const BRIDGES_HOWTO: BridgesStep[] = [
  {
    board: { w: 4, h: 1, isles: ONE },
    caption: 'Drag to build a bridge',
    sub: 'Only straight across or down.',
    start: one.start, frames: one.frames, still: one.now({ pi: 'party' }),
  },
  {
    board: { w: 4, h: 1, isles: TWO },
    caption: 'Drag again for two',
    sub: 'The number is how many bridges touch it.',
    start: two.start, frames: two.frames, still: two.now({ pi: 'party' }),
  },
  {
    board: { w: 5, h: 5, isles: ROUND },
    caption: "Bridges can't cross",
    sub: 'Go another way round. One drag can keep going.',
    start: round.start, frames: round.frames, still: { ...blocked, hand: isleT(4) },
  },
  {
    board: { w: 5, h: 3, isles: ROW },
    caption: 'Link every island',
    sub: 'One group, nobody left out.',
    start: link.start, frames: link.frames, still: link.now({ pi: 'party' }),
  },
]
