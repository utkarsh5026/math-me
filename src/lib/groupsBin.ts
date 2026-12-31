/**
 * Groups' bins are hungry creatures (docs/feel/games-2-lift.md#groups). This
 * file says how one looks at a given moment and how long it chews. It never
 * says whether a four is right: that is checkBin in src/lib/groups.ts, and the
 * page only hands its answer over when the chewing is done.
 */

/** How long a full bin chews before it says right or wrong. The same for both, so chewing gives nothing away. */
export const CHEW_MS = 1000
/** The chew with reduced motion: shorter, still the same for right and wrong. */
export const CHEW_MS_STILL = 350
/** How long a wrong four stays in the bin's mouth before it is spat back to the pile. */
export const SPIT_MS = 450

export type BinMood =
  /** Empty or one word in, lid shut, blinking now and then. */
  | 'idle'
  /** Two or three words in: it licks its lips and eyes the other bins. */
  | 'wait'
  /** You're holding a word and it has room: the lid lifts. The same for any word. */
  | 'open'
  /** It holds four and is chewing on them. */
  | 'chew'
  /** A right four: a gulp, then a big grin. */
  | 'yum'
  /** A wrong four: tongue out, and the words are spat back. */
  | 'yuck'

/**
 * A bin's mood from what is plain to see: how many words it holds, whether a
 * word is in your hand and it has room, whether it is chewing, and the answer
 * once the chewing is over (`bad`, `solved`). Nothing about the words
 * themselves goes in, so before the answer every four looks the same.
 */
export function binMood(s: { words: number; open: boolean; chewing: boolean; bad: boolean; solved: boolean }): BinMood {
  if (s.solved) return 'yum'
  if (s.bad) return 'yuck'
  if (s.chewing) return 'chew'
  if (s.open && s.words < 4) return 'open'
  return s.words >= 2 ? 'wait' : 'idle'
}

/** How long a bin chews, which depends only on reduced motion. */
export const chewFor = (reduced: boolean) => reduced ? CHEW_MS_STILL : CHEW_MS

/** Which way a bin's eyes slide when it eyes the others' words: bins on the left look right, bins on the right look left. */
export const lookOf = (bin: number) => bin % 2 === 0 ? 1 : -1
