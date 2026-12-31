import type { Frame, HowToStep } from './howto'
import { isOver, tap, type Run } from './dots'

/**
 * Dots' How to play: three self-playing steps with three colours, one fewer
 * than the easiest level, so the whole deck is seven cards and the table
 * four: tap cards to stack their colours (two of a colour cancel, and a tap
 * takes a card back), make every colour even to clear a group, and clear the
 * whole deck against the clock. On the board a colour is a firefly, and two of
 * a kind leave the lantern together. Plain data, so dotsHowto.test.ts can replay
 * every demo against the real rules in src/lib/dots.ts. The board that draws
 * it is src/components/DotsHowTo.tsx.
 */

/** The hand points at the card in a table slot: c0, c1, ... */
export type DotsTarget = `c${number}`

export type DotsDemo = {
  /** The cards on the table by slot, null once a slot is empty. */
  table: readonly (number | null)[]
  /** Cards still to deal, in order. */
  deck: readonly number[]
  /** The picked slots, in the order they were picked. */
  sel: readonly number[]
  groups: number
  /** Colours that cancelled with the last pick: those fireflies leave together. */
  pops: readonly number[]
  /** "Deck empty! Everything left is one group." */
  banner: boolean
  /** The clock, in whole seconds. */
  secs: number
  pi: 'focus' | 'correct' | 'aha' | 'party'
}

export type DotsStep = HowToStep<DotsDemo, DotsTarget>

/** Colours on the demo cards. */
export const DEMO_K = 3

/**
 * The demo as a run of the real game. The run is a Learn one, whose four
 * colours stand in for three: no demo card has the fourth, so every rule
 * (and every colour that cancels) is the same.
 */
export const asRun = (d: DotsDemo): Run => ({ level: 'Learn', deck: [...d.deck], table: [...d.table], sel: [...d.sel], groups: d.groups, combo: 0, best: 0, hints: 0, step: 0 })

const GLIDE = 600, TAP = 650, CLEAR = 600, DEAL = 900, BANNER = 2400

/**
 * Writes a demo the way a player plays it: tap the card in a slot. What the
 * tap does (pick, take back, or clear a group and deal new cards) comes from
 * the real `tap`, so a demo can't show a group that isn't one. The clock runs
 * from the first tap (or from the start, mid-game) until the deck is clear.
 */
export function dotsScript(start: DotsDemo, running = false) {
  let d = start, t = 0, on = running
  const frames: Frame<DotsDemo, DotsTarget>[] = []
  const push = (f: Frame<DotsDemo, DotsTarget>) => {
    const g = on ? { ...f, set: { ...f.set, secs: start.secs + Math.floor(t / 1000) } } : f
    frames.push(g)
    if (g.set) d = { ...d, ...g.set }
    if (on) t += f.ms
  }
  const s = {
    pick(slot: number) {
      const res = tap(asRun(d), slot)
      if (res.kind === 'none') throw new Error(`slot ${slot} is empty`)
      push({ hand: `c${slot}`, ms: GLIDE })
      on = true
      if (res.kind !== 'clear') { push({ tap: true, set: { sel: res.run.sel, pops: res.cancelled }, ms: TAP }); return s }
      // A group: the last pair leaves, then the cards go and new ones drop into their slots.
      push({ tap: true, set: { sel: [...d.sel, slot], pops: res.cancelled }, ms: CLEAR })
      const r = res.run, over = isOver(r)
      push({ hand: null, set: { table: r.table, deck: r.deck, sel: [], groups: r.groups, pops: [], pi: over ? 'party' : 'correct' }, ms: res.deckEmptied ? 400 : DEAL })
      if (over) on = false
      if (res.deckEmptied) push({ set: { banner: true, pi: 'aha' }, ms: BANNER })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const R = 0b001, O = 0b010, Y = 0b100
/** A fresh three-colour game: four cards out, three in the deck. Only slots 0, 1 and 3 make a group. */
export const FRESH: DotsDemo = { table: [R | O, O | Y, R | O | Y, R | Y], deck: [R, O, Y], sel: [], groups: 0, pops: [], banner: false, secs: 0, pi: 'focus' }
/** Where step 2 leaves off: the first group gone, the deck dealt out, five seconds on the clock. */
export const AFTER_FIRST: DotsDemo = { table: [R, O, R | O | Y, Y], deck: [], sel: [], groups: 1, pops: [], banner: false, secs: 5, pi: 'focus' }

const step1 = dotsScript(FRESH).pick(0).pick(1).pick(1).pick(0).rest(1200)
const step2 = dotsScript(FRESH).pick(0).pick(1).pick(3).rest(600)
const step3 = dotsScript(AFTER_FIRST, true).pick(2).pick(0).pick(1).pick(3).rest(2200)

export const DOTS_HOWTO: DotsStep[] = [
  {
    caption: 'Tap a card: its fireflies fly up',
    sub: 'Two of a colour **leave together**. Tap a card again to take it back.',
    start: step1.start, frames: step1.frames,
    still: { sel: [0, 1], secs: 1, hand: 'c1' },
  },
  {
    caption: 'Let everybody out in pairs',
    sub: 'Then the cards go too. There is _always_ a group that does it.',
    start: step2.start, frames: step2.frames,
    still: { sel: [0, 1, 3], secs: 2, hand: 'c3' },
  },
  {
    caption: 'Clear the whole deck, fast',
    sub: 'Your **time** is your score. Each hint adds **5s**.',
    start: step3.start, frames: step3.frames,
    still: { table: [null, null, null, null], groups: 2, secs: 9, pi: 'party' },
  },
]
