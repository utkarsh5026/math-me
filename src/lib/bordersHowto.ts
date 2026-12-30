import type { Frame, HowToStep } from './howto'
import { canTrade, isWin, swap } from './borders'

/**
 * Borders' How to play: three self-playing steps on small 3 × 3 cakes. What
 * wins an area, winning the cake in par, and a cake with too few berries.
 * Plain data, so bordersHowto.test.ts can replay every demo against the real
 * rules in src/lib/borders.ts. BordersHowTo.tsx plays it on the real cake.
 */

/** The hand points at a square (c0 to c8) or at the Can't be done button. */
export type BordersTarget = `c${number}` | 'cant'
export interface BordersDemo {
  map: readonly number[]
  picked: number | null
  trades: number
  won: boolean
  /** "Can't be done" was tapped: the berries line up in groups. */
  proved: boolean
  pi: 'focus' | 'party' | 'aha'
}
export type BordersStep = HowToStep<BordersDemo, BordersTarget> & { votes: readonly boolean[]; button?: true; score?: true }

const GLIDE = 650, TAP = 550, FLY = 1100
const fruit = (s: string) => [...s].map(x => x === '1')

/** Writes a demo the way a player plays it: tap a square, then one in another area. Only a legal trade is written. */
export function bordersScript(votes: readonly boolean[], map: readonly number[]) {
  const start: BordersDemo = { map, picked: null, trades: 0, won: false, proved: false, pi: 'focus' }, frames: Frame<BordersDemo, BordersTarget>[] = []
  let d = start
  const push = (f: Frame<BordersDemo, BordersTarget>) => { frames.push(f); d = { ...d, ...f.set } }
  const s = {
    trade(a: number, b: number) {
      if (d.won || !canTrade(d.map, a, b)) throw new Error(`${a} and ${b} can't be traded`)
      push({ hand: `c${a}`, ms: GLIDE }); push({ tap: true, set: { picked: a }, ms: TAP })
      const next = swap(d.map, a, b), won = isWin(votes, next)
      push({ hand: `c${b}`, ms: GLIDE }); push({ tap: true, set: { map: next, picked: null, trades: d.trades + 1, won, pi: won ? 'party' : d.pi }, ms: FLY })
      return s
    },
    cant() { push({ hand: 'cant', ms: GLIDE }); push({ tap: true, set: { proved: true, pi: 'aha' }, ms: FLY }); return s },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const ROWS = [0, 0, 0, 1, 1, 1, 2, 2, 2]
const ONE = fruit('100100001'), TWO = fruit('100100101'), FEW = fruit('010001100')
const one = bordersScript(ONE, ROWS).trade(2, 3).rest(1500)
const two = bordersScript(TWO, [0, 1, 1, 0, 1, 2, 0, 2, 2]).trade(5, 4).trade(4, 6).rest(3400)
const few = bordersScript(FEW, ROWS).rest(900).cant().rest(3000)

export const BORDERS_HOWTO: readonly BordersStep[] = [
  { votes: ONE, start: one.start, frames: one.frames, caption: 'Most fruit wins the area', sub: 'Tap two squares to trade them. The fruit stays, the **cake** under it moves.', still: { map: swap(ROWS, 2, 3), trades: 1 } },
  { votes: TWO, score: true, start: two.start, frames: two.frames, caption: 'Win most areas with fewer berries', sub: 'The fewest trades is **par**. Match it for 3 stars.', still: { ...two.frames.reduce((d, f) => ({ ...d, ...f.set }), two.start) } },
  { votes: FEW, button: true, start: few.start, frames: few.frames, caption: "Too few berries? Can't be done", sub: 'Here 2 areas need **2 berries each**, and there are only 3.', still: { proved: true, pi: 'aha', hand: 'cant' } },
]
