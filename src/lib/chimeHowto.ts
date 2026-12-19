import type { Frame, HowToStep } from './howto'
import { noteAt, type Groove } from './chime'

/**
 * Chime's How to play: three self-playing steps on the real wheel (Pi plays
 * the groove, you tap it back and every right note locks in, and a tap where
 * there is no note is a slip). Plain data, so chimeHowto.test.ts can replay
 * every tap against Chime's real judge. The board that draws it is
 * src/components/ChimeHowTo.tsx.
 */

export type ChimeTarget = 'play' | `bell${number}`

export type ChimeDemo = {
  groove: Groove
  /** Where the wheel's hand points, in steps; null before it starts. */
  step: number | null
  /** Pi's pegs showing on the wheel while it plays (note indices). */
  pegs: number[]
  /** Notes you have locked (note indices). */
  locked: number[]
  /** The bell that just rang, and the bell that just slipped. */
  ring: number | null
  slip: number | null
  /** Every note locked: the groove plays whole. */
  full: boolean
  /** 0 while Pi plays, then your loop 1 to 3. */
  loop: number
  pi: 'idle' | 'memorize' | 'focus' | 'party' | 'oops'
}

export type ChimeStep = HowToStep<ChimeDemo, ChimeTarget> & {
  /** The board shows the Play button. */
  button?: true
}

/** The demo groove: three bells on the four beats, a Learn groove. */
export const DEMO: Groove = { level: 'Learn', bells: 3, bpm: 88, notes: [{ step: 0, bell: 0 }, { step: 2, bell: 1 }, { step: 4, bell: 0 }, { step: 6, bell: 2 }] }
/** One step of the demo, about one real step at Learn's 88 BPM. */
export const STEP = 340

const base = (extra: Partial<ChimeDemo>): ChimeDemo => ({ groove: DEMO, step: null, pegs: [], locked: [], ring: null, slip: null, full: false, loop: 0, pi: 'focus', ...extra })

/** Pi plays one pass: the hand walks the eight steps, and each note's peg appears as its bell rings. */
function listen(): Frame<ChimeDemo, ChimeTarget>[] {
  const out: Frame<ChimeDemo, ChimeTarget>[] = []
  const pegs: number[] = []
  for (let s = 0; s < 8; s++) {
    const i = noteAt(DEMO, s)
    if (i >= 0) pegs.push(i)
    out.push({ set: { step: s, pegs: [...pegs], ring: i >= 0 ? DEMO.notes[i].bell : null }, ms: STEP })
  }
  out.push({ set: { step: null, pegs: [], ring: null, pi: 'focus' }, ms: 700 })
  return out
}

/**
 * One of your loops: the hand walks the eight steps; on `taps` steps the ghost
 * taps the bell given (glide to it the step before). A tap on a note with its
 * bell locks it; any other tap is a slip.
 */
function play(loop: number, taps: Record<number, number>, start: number[] = []): Frame<ChimeDemo, ChimeTarget>[] {
  const out: Frame<ChimeDemo, ChimeTarget>[] = []
  let locked = [...start]
  for (let s = 0; s < 8; s++) {
    const next = taps[s + 1]
    const glide: { hand?: ChimeTarget } = next !== undefined ? { hand: `bell${next}` } : {}
    const b = taps[s]
    if (b === undefined) {
      const i = noteAt(DEMO, s)
      out.push({ ...glide, set: { step: s, loop, ring: i >= 0 && locked.includes(i) ? DEMO.notes[i].bell : null, slip: null }, ms: STEP })
      continue
    }
    const i = noteAt(DEMO, s)
    if (i >= 0 && DEMO.notes[i].bell === b) {
      locked = [...locked, i]
      const done = locked.length === DEMO.notes.length
      out.push({ tap: true, set: { step: s, loop, locked, ring: b, slip: null, ...(done ? { full: true, pi: 'party' } : { pi: 'focus' }) }, ms: STEP })
    } else {
      out.push({ tap: true, set: { step: s, loop, ring: null, slip: b, pi: 'oops' }, ms: STEP })
    }
    if (glide.hand) out.push({ ...glide, ms: 40 })
  }
  return out
}

export const CHIME_HOWTO: ChimeStep[] = [
  {
    button: true,
    caption: "Listen to Pi's groove",
    sub: 'Pi rings it **twice** while the hand goes round. The bold marks are the big beats.',
    start: base({ pi: 'idle' }),
    frames: [{ hand: 'play', ms: 600 }, { tap: true, set: { pi: 'memorize' }, ms: 400 }, { hand: null, ms: 200 }, ...listen()],
    still: { step: 4, pegs: [0, 1, 2], ring: 0, pi: 'memorize', hand: 'play' },
  },
  {
    caption: 'Tap each bell on its beat',
    sub: 'A right note **locks in** and plays along. You get three loops to lock them all.',
    start: base({ loop: 1 }),
    frames: [{ hand: 'bell0', ms: 600 }, ...play(1, { 0: 0, 2: 1, 4: 0, 6: 2 }), { hand: null, set: { step: null, ring: null }, ms: 1400 }],
    still: { step: 4, loop: 1, locked: [0, 1, 2], ring: 0, hand: 'bell2' },
  },
  {
    caption: "No note there? That's a slip",
    sub: 'So is the wrong bell, or a tap _off the beat_. More than two slips costs a star.',
    start: base({ loop: 2, locked: [0, 1] }),
    frames: [...play(2, { 3: 1, 4: 0 }, [0, 1]), { hand: null, set: { step: null, ring: null, slip: null }, ms: 1000 }],
    still: { step: 3, loop: 2, locked: [0, 1], slip: 1, pi: 'oops', hand: 'bell1' },
  },
]
