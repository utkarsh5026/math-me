import type { Frame, HowToStep } from './howto'
import { heapOf, isCold, isEmpty, piMove } from './nim'

/**
 * Nim's How to play: two self-playing steps on three small heaps. Tap a candy
 * to take it and every candy above it, then Pi takes its turn; and whoever
 * takes the last candy wins. The demos show the rules only, never why a move
 * is good: the 8-4-2-1 idea belongs to the locked "How to think about it"
 * card. Plain data, so nimHowto.test.ts can replay every demo against the
 * real rules in src/lib/nim.ts. The board that draws it is
 * src/components/NimHowTo.tsx, where the real table plays each tap and gives
 * Pi's answer itself; the times below leave it room, which nimShow.test.ts checks.
 */

/** The hand points at a candy: h1c2 is heap 1's candy 2, counted from the bottom. */
export type NimTarget = `h${number}c${number}`

export type Who = 'you' | 'pi'

export type NimDemo = {
  /** How many candies are left in each heap. A heap keeps its bottom candies, so heap h holds the candies h-0 to h-(size - 1). */
  heaps: readonly number[]
  /** The candies (`heap-index`) in each bowl. */
  bowls: { readonly you: readonly string[]; readonly pi: readonly string[] }
  /** The candies that just landed, so they arrive one after another. */
  batch: readonly string[]
  /** Candies lit up and about to be taken: heap `heap` from candy `from` up, by `who`. */
  taking: { heap: number; from: number; who: Who } | null
  turn: Who
  /** You took the last candy. */
  won: boolean
  pi: 'idle' | 'worried' | 'think' | 'dizzy'
  /** Pi's speech line, as the game words it. */
  said: string
}

export type NimStep = HowToStep<NimDemo, NimTarget>

const GLIDE = 650, LIFT = 380, LAND = 900, THINK = 550, AIM = 550
/** Pi freezes and thinks for longer in front of heaps it can't win. */
const STUCK = 1900

/** The candies a take moves: heap `heap` from candy `from` to the top. */
export const takenIds = (heap: number, from: number, size: number) => Array.from({ length: size - from }, (_, k) => `${heap}-${from + k}`)

/**
 * Writes a duel the way it plays: you tap a candy (it and every candy above
 * it light up, then fly to your bowl), and Pi answers with the move the real
 * Pi plays (src/lib/nim.ts piMove). A demo can't take from an empty spot,
 * move out of turn, or give Pi a move it wouldn't make.
 */
export function nimScript(start: NimDemo) {
  let d = start
  const frames: Frame<NimDemo, NimTarget>[] = []
  const push = (f: Frame<NimDemo, NimTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** You tap heap `heap`'s candy `from`: you take it and every candy above it. */
    you(heap: number, from: number) {
      if (d.turn !== 'you' || d.won || d.taking || !(from >= 0 && from < (d.heaps[heap] ?? 0))) throw new Error(`you can't take heap ${heap} from ${from}`)
      push({ hand: `h${heap}c${from}`, ms: GLIDE })
      push({ tap: true, set: { taking: { heap, from, who: 'you' } }, ms: LIFT })
      const gone = takenIds(heap, from, d.heaps[heap]), heaps = d.heaps.map((v, i) => (i === heap ? from : v))
      const won = isEmpty(heaps)
      push({
        hand: null,
        set: {
          heaps, bowls: { ...d.bowls, you: [...d.bowls.you, ...gone] }, batch: gone, taking: null, won, turn: won ? 'you' : 'pi',
          // The game's own reactions: Pi is dizzy when you win, worried when your take leaves every 8-4-2-1 column even.
          pi: won ? 'dizzy' : isCold(heaps) ? 'worried' : d.pi, said: won ? 'You took the last candy!' : d.said,
        },
        ms: LAND,
      })
      return s
    },
    /** Pi thinks, lights up its take, and takes it. */
    pi() {
      const to = d.turn === 'pi' && !d.won ? piMove(d.heaps, 0) : null
      if (!to) throw new Error("it isn't Pi's turn")
      const heap = heapOf(d.heaps, to), from = to[heap], n = d.heaps[heap] - from
      push({ set: { pi: 'think', said: 'Pi is thinking…' }, ms: isCold(d.heaps) ? STUCK : THINK })
      push({ set: { taking: { heap, from, who: 'pi' }, said: `Pi takes ${n} from heap ${heap + 1}.` }, ms: AIM })
      const gone = takenIds(heap, from, d.heaps[heap])
      push({
        set: {
          heaps: to, bowls: { ...d.bowls, pi: [...d.bowls.pi, ...gone] }, batch: gone, taking: null, turn: 'you',
          pi: isCold(to) ? 'idle' : 'worried', said: isCold(to) ? 'Your move.' : 'Pi looks worried. Your move.',
        },
        ms: LAND,
      })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

export const duel = (heaps: readonly number[], said: string): NimDemo =>
  ({ heaps, bowls: { you: [], pi: [] }, batch: [], taking: null, turn: 'you', won: false, pi: 'idle', said })

/** Step 1: you take 3 from the middle heap by tapping its third candy up, then Pi takes 2 from the last heap. */
export const MOVE_START = [1, 5, 5] as const
const step1 = nimScript(duel(MOVE_START, 'Your move.')).you(1, 2).pi().rest(1400)

/** Step 2: one candy per heap. You take one, Pi takes one, and you take the last. */
export const LAST_START = [1, 1, 1] as const
const step2 = nimScript(duel(LAST_START, 'Your move.')).you(0, 0).pi().you(2, 0).rest(2600)

export const NIM_HOWTO: NimStep[] = [
  {
    caption: 'Take any number from one heap',
    sub: 'Tap a candy: you take it and **every candy above it**. Then Pi goes.',
    start: step1.start, frames: step1.frames,
    still: { taking: { heap: 1, from: 2, who: 'you' }, hand: 'h1c2' },
  },
  {
    caption: 'Take the last candy to win',
    sub: 'If **Pi** takes the last one, Pi wins.',
    start: step2.start, frames: step2.frames,
    still: { heaps: [0, 0, 0], bowls: { you: ['0-0', '2-0'], pi: ['1-0'] }, won: true, pi: 'dizzy', said: 'You took the last candy!' },
  },
]
