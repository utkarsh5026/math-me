import type { Frame, HowToStep } from './howto'
import { heapOf, isCold, isEmpty, piMove } from './nim'

/**
 * Nim's How to play: two self-playing steps on three small heaps. Tap a macaron
 * to take it and every macaron above it, then Ip takes its turn; and whoever
 * takes the last macaron wins. The demos show the rules only, never why a move
 * is good: the 8-4-2-1 idea belongs to the locked "How to think about it"
 * card. Plain data, so nimHowto.test.ts can replay every demo against the
 * real rules in src/lib/nim.ts. The board that draws it is
 * src/components/NimHowTo.tsx.
 */

/** The hand points at a macaron: h1c2 is heap 1's macaron 2, counted from the bottom. */
export type NimTarget = `h${number}c${number}`

export type Who = 'you' | 'pi'

export type NimDemo = {
  /** How many macarons are left in each heap. A heap keeps its bottom macarons, so heap h holds the macarons h-0 to h-(size - 1). */
  heaps: readonly number[]
  /** The macarons (`heap-index`) in each bowl. */
  bowls: { readonly you: readonly string[]; readonly pi: readonly string[] }
  /** The macarons that just landed, so they arrive one after another. */
  batch: readonly string[]
  /** Macarons lit up and about to be taken: heap `heap` from macaron `from` up, by `who`. */
  taking: { heap: number; from: number; who: Who } | null
  turn: Who
  /** You took the last macaron. */
  won: boolean
  pi: 'idle' | 'worried' | 'think' | 'dizzy'
  /** Ip's speech line, as the game words it. */
  said: string
}

export type NimStep = HowToStep<NimDemo, NimTarget>

const GLIDE = 650, LIFT = 380, LAND = 900, THINK = 700, AIM = 600

/** The macarons a take moves: heap `heap` from macaron `from` to the top. */
export const takenIds = (heap: number, from: number, size: number) => Array.from({ length: size - from }, (_, k) => `${heap}-${from + k}`)

/**
 * Writes a duel the way it plays: you tap a macaron (it and every macaron above
 * it light up, then fly to your bowl), and Ip answers with the move the real
 * Ip plays (src/lib/nim.ts piMove). A demo can't take from an empty spot,
 * move out of turn, or give Ip a move it wouldn't make.
 */
export function nimScript(start: NimDemo) {
  let d = start
  const frames: Frame<NimDemo, NimTarget>[] = []
  const push = (f: Frame<NimDemo, NimTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** You tap heap `heap`'s macaron `from`: you take it and every macaron above it. */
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
          // The game's own reactions: Ip is dizzy when you win, worried when your take leaves every 8-4-2-1 column even.
          pi: won ? 'dizzy' : isCold(heaps) ? 'worried' : d.pi, said: won ? 'You took the last macaron!' : d.said,
        },
        ms: LAND,
      })
      return s
    },
    /** Ip thinks, lights up its take, and takes it. */
    pi() {
      const to = d.turn === 'pi' && !d.won ? piMove(d.heaps, 0) : null
      if (!to) throw new Error("it isn't Ip's turn")
      const heap = heapOf(d.heaps, to), from = to[heap], n = d.heaps[heap] - from
      push({ set: { pi: 'think', said: 'Ip is thinking…' }, ms: THINK })
      push({ set: { taking: { heap, from, who: 'pi' }, said: `Ip takes ${n} from heap ${heap + 1}.` }, ms: AIM })
      const gone = takenIds(heap, from, d.heaps[heap])
      push({
        set: {
          heaps: to, bowls: { ...d.bowls, pi: [...d.bowls.pi, ...gone] }, batch: gone, taking: null, turn: 'you',
          pi: isCold(to) ? 'idle' : 'worried', said: isCold(to) ? 'Your move.' : 'Ip looks worried. Your move.',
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

/** Step 1: you take 3 from the middle heap by tapping its third macaron up, then Ip takes 2 from the last heap. */
export const MOVE_START = [1, 5, 5] as const
const step1 = nimScript(duel(MOVE_START, 'Your move.')).you(1, 2).pi().rest(1400)

/** Step 2: one macaron per heap. You take one, Ip takes one, and you take the last. */
export const LAST_START = [1, 1, 1] as const
const step2 = nimScript(duel(LAST_START, 'Your move.')).you(0, 0).pi().you(2, 0).rest(2200)

export const NIM_HOWTO: NimStep[] = [
  {
    caption: 'Take any number from one heap',
    sub: 'Tap a macaron: you take it and **every macaron above it**. Then Ip goes.',
    start: step1.start, frames: step1.frames,
    still: { taking: { heap: 1, from: 2, who: 'you' }, hand: 'h1c2' },
  },
  {
    caption: 'Take the last macaron to win',
    sub: 'If **Ip** takes the last one, Ip wins.',
    start: step2.start, frames: step2.frames,
    still: { heaps: [0, 0, 0], bowls: { you: ['0-0', '2-0'], pi: ['1-0'] }, won: true, pi: 'dizzy', said: 'You took the last macaron!' },
  },
]
