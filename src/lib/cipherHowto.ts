import type { Frame, HowToStep } from './howto'

/**
 * Cipher's How to play: three self-playing steps on one real Easy board
 * (tap a tile then its real letter, and watch every copy flip; a one-letter
 * word is A or I; name the last letters to crack it). Plain data, so
 * cipherHowto.test.ts can replay every demo against the real rules in
 * cipher.ts. The board that draws it is src/components/CipherHowTo.tsx.
 */

/** The demo's saying (an Easy one), the key it is coded with and the real letters given, as the board maker could deal it. */
export const DEMO_TEXT = 'A FRIEND IN NEED IS A FRIEND INDEED'
export const DEMO_KEY = 'QWERTYUIOPASDFGHJKLZXCVBNM'
export const DEMO_GIVEN = ['S', 'E', 'N'] as const
/** The saying in code with DEMO_KEY. Tiles are named by their place in this string (spaces count), as the board lays them out. */
export const DEMO_CODE = 'Q YKOTFR OF FTTR OL Q YKOTFR OFRTTR'
/** The tiles the hand taps: a D, the one-letter word, an R, an I and an F. */
export const TILE = { d: 7, a: 0, r: 3, i: 4, f: 2 } as const

/** The hand points at a tile of the saying or a key. */
export type CipherTarget = `tile${number}` | `key${string}`

export type CipherDemo = {
  /** The real letter named for each code letter so far. */
  guess: Record<string, string>
  /** The code letter picked, or null. */
  sel: string | null
  /** The code letter just named, whose copies flip. */
  stamp: string | null
  solved: boolean
  pi: 'think' | 'aha' | 'correct' | 'party'
}

export type CipherStep = HowToStep<CipherDemo, CipherTarget>

const GLIDE = 420
/** The given letters, in code: S, E and N are L, T and F. */
export const START: Record<string, string> = { L: 'S', T: 'E', F: 'N' }

/** Writes a demo the way a player plays: tap a tile, then the real letter. The test checks every move against the real rules. */
function script(from: Record<string, string>) {
  const frames: Frame<CipherDemo, CipherTarget>[] = []
  let now = { ...from }, sel: string | null = null
  const b = {
    pick(tile: number) {
      sel = DEMO_CODE[tile]
      frames.push({ hand: `tile${tile}`, ms: GLIDE }, { tap: true, set: { sel, pi: 'think' }, ms: 650 })
      return b
    },
    write(p: string, pi: CipherDemo['pi'] = 'correct') {
      now = { ...now, [sel!]: p }
      frames.push({ hand: `key${p}`, ms: GLIDE }, { tap: true, set: { guess: now, sel: null, stamp: sel, pi, solved: pi === 'party' }, ms: pi === 'party' ? 1600 : 950 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (guess: Record<string, string>): CipherDemo => ({ guess, sel: null, stamp: null, solved: false, pi: 'think' })

const AFTER_1 = { ...START, R: 'D' }
const AFTER_2 = { ...AFTER_1, Q: 'A' }
const DONE = { ...AFTER_2, K: 'R', O: 'I', Y: 'F' }

export const CIPHER_HOWTO: CipherStep[] = [
  {
    caption: 'Tap a letter, then the real one',
    sub: 'Every copy of it **flips** over at once.',
    start: at(START),
    frames: script(START).pick(TILE.d).write('D').rest(1400).frames,
    still: { guess: AFTER_1, stamp: 'R', pi: 'correct' },
  },
  {
    caption: 'A one-letter word is A or I',
    sub: 'Start with short words. **Hold** for a hint if you’re stuck.',
    start: at(AFTER_1),
    frames: script(AFTER_1).pick(TILE.a).write('A', 'aha').rest(1400).frames,
    still: { guess: AFTER_2, stamp: 'Q', pi: 'aha' },
  },
  {
    caption: 'Name every letter to crack it',
    sub: '**Green** letters are given and can’t change.',
    start: at(AFTER_2),
    frames: script(AFTER_2).pick(TILE.r).write('R').pick(TILE.i).write('I').pick(TILE.f).write('F', 'party').rest(1800).frames,
    still: { guess: DONE, solved: true, pi: 'party' },
  },
]
