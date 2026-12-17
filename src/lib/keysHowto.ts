import type { Frame, HowToStep } from './howto'
import { fresh, spend, tryPair } from './keys'

/**
 * Keys' How to play: three self-playing steps on the roadmap's little vault
 * (keys 3, 5, 7 and 9; locks 8, 10 and 12): remember the numbers, open a lock
 * with two keys that add up, and plan, because 12 = 3 + 9 would leave 10
 * without its 3. Plain data, so keysHowto.test.ts can replay every demo
 * against the real rules. The board that draws it is
 * src/components/KeysHowTo.tsx.
 */

/** The hand points at a key (k0, k1, ...), a lock (l0, l1, ...) or the "I've got them" button. */
export type KeysTarget = `k${number}` | `l${number}` | 'got'

export type KeysDemo = {
  /** The keys show their numbers (the study moment). */
  up: boolean
  /** Uses left on each key. */
  uses: readonly number[]
  /** Locks still shut, by index. */
  shut: readonly number[]
  /** The lock being opened, or null once all are open. */
  sel: number | null
  /** The keys tapped so far for this lock. */
  picks: readonly number[]
  /** The two picks add up to the lock: their numbers flash and it opens. */
  ok: boolean
  pi: 'memorize' | 'focus' | 'correct' | 'party'
}

export type KeysStep = HowToStep<KeysDemo, KeysTarget>

export const DEMO_KEYS = [3, 5, 7, 9] as const
export const DEMO_LOCKS = [8, 10, 12] as const

const GLIDE = 600, TAP = 450, OPEN = 1100, SETTLE = 900

const keyAt = (i: number): KeysTarget => `k${i}`
const lockAt = (l: number): KeysTarget => `l${l}`

/**
 * Writes a demo the way a player plays it: tap a lock to switch to it, tap
 * two keys. A pair only opens a lock if the real rule says it does, so a demo
 * can't show a lock opening to a pair that doesn't add up, or a worn-out key.
 */
export function keysScript(start: KeysDemo) {
  let d = start
  const frames: Frame<KeysDemo, KeysTarget>[] = []
  const push = (f: Frame<KeysDemo, KeysTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap "I've got them": the keys flip face down. */
    got() { push({ hand: 'got', ms: GLIDE }); push({ tap: true, set: { up: false, pi: 'focus' }, ms: SETTLE }); return s },
    /** Switch to another shut lock. */
    lock(l: number) {
      if (!d.shut.includes(l) || d.sel === l) throw new Error(`lock ${l} can't be picked`)
      push({ hand: lockAt(l), ms: GLIDE }); push({ tap: true, set: { sel: l }, ms: TAP }); return s
    },
    /** Tap keys i and j on the chosen lock, which must open. */
    open(i: number, j: number) {
      const l = d.sel
      if (l === null || d.uses[i] === 0 || d.uses[j] === 0 || tryPair(DEMO_KEYS, DEMO_LOCKS[l], [i, j]) !== 'open') throw new Error(`keys ${i} and ${j} don't open lock ${l}`)
      push({ hand: keyAt(i), ms: GLIDE }); push({ tap: true, set: { picks: [i] }, ms: TAP })
      push({ hand: keyAt(j), ms: GLIDE }); push({ tap: true, set: { picks: [i, j], ok: true, pi: 'correct' }, ms: OPEN })
      const shut = d.shut.filter(x => x !== l)
      push({ set: { uses: spend(d.uses, [Math.min(i, j), Math.max(i, j)]), shut, sel: shut[0] ?? null, picks: [], ok: false, pi: shut.length ? 'focus' : 'party' }, ms: SETTLE })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const STUDY: KeysDemo = { up: true, uses: fresh(DEMO_KEYS), shut: [0, 1, 2], sel: 0, picks: [], ok: false, pi: 'memorize' }
const step1 = keysScript(STUDY).rest(1800).got().rest(1200)
const step2 = keysScript({ ...STUDY, up: false, pi: 'focus' }).open(0, 1).rest(1200)
/** Where step 2 leaves off: 8 is open, and the 3 and the 5 have one use left. */
export const AFTER_EIGHT: KeysDemo = { ...STUDY, up: false, pi: 'focus', uses: [1, 1, 2, 2], shut: [1, 2], sel: 1 }
const step3 = keysScript(AFTER_EIGHT).lock(2).open(1, 2).open(0, 2).rest(1500)

export const KEYS_HOWTO: KeysStep[] = [
  {
    caption: 'Remember each key’s number',
    sub: 'Then the keys flip face down. Only their **pictures** stay.',
    start: step1.start, frames: step1.frames,
    still: { up: true, pi: 'memorize', hand: 'got' },
  },
  {
    caption: 'Two keys that add up open a lock',
    sub: '**3 + 5 = 8**. A wrong pair says _too high_ or _too low_ and costs a heart.',
    start: step2.start, frames: step2.frames,
    still: { picks: [0, 1], ok: true, pi: 'correct', hand: 'k1' },
  },
  {
    caption: 'Each key works twice, so plan',
    sub: 'Open 12 with **5 + 7**, not 3 + 9: 10 needs the last use of **3**.',
    start: step3.start, frames: step3.frames,
    still: { uses: [1, 0, 1, 2], shut: [1], sel: 1, hand: 'k0' },
  },
]
