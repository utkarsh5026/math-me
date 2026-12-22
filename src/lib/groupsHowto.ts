import type { Frame, HowToStep } from './howto'
import { checkBin, type Board, type RuleId } from './groups'

/**
 * Groups' How to play: four self-playing steps on three small fixed boards.
 * Drop words into the bin whose rule they fit (a bin checks itself at four);
 * a word that fits two rules goes where it is still needed (PEEP is a mirror
 * word with double letters); some bins go by meaning (BAT is an animal, BATH
 * only hides one); and a wrong four costs a heart, with "?" bins on
 * Hard. Plain data, so groupsHowto.test.ts can replay every demo against the
 * real rules in src/lib/groups.ts. The board that draws it is
 * src/components/GroupsHowTo.tsx.
 */

/** The hand points at a word tile (w-apple) or a bin (b0, b1). */
export type GroupsTarget = `w-${string}` | `b${number}`

export type DemoBin = {
  /** Which bin of the demo board this is (its rule is board.rules[bin] when named). */
  bin: number
  words: readonly string[]
  /** A right four is in: the bin is named and its letters light up. */
  done: boolean
}

export type GroupsDemo = {
  bins: readonly DemoBin[]
  pile: readonly string[]
  held: string | null
  /** The bin that just got a wrong four: it shakes and the words turn red. */
  bad: number | null
  hearts: number
  pi: 'focus' | 'correct' | 'oops' | 'party'
}

export type GroupsStep = HowToStep<GroupsDemo, GroupsTarget> & { board: Board }

const groups = (g: string[][], shown: number, rules: RuleId[] = ['double', 'mirror', 'number', 'animal']): Board =>
  ({ level: 'Easy', rules, groups: g, words: g.flat(), shown, traps: [] })

/** The demo boards: real 16-word boards that sort only one way (checked in the test). */
export const DEMO_EASY = groups([['apple', 'book', 'add', 'ladder'], ['level', 'noon', 'eye', 'radar'], ['bone', 'stone', 'often', 'money'], ['plant', 'giant', 'heel', 'chapel']], 4)
export const DEMO_TRAP = groups([['apple', 'book', 'add', 'ladder'], ['level', 'noon', 'eye', 'peep'], ['bone', 'stone', 'often', 'money'], ['plant', 'giant', 'heel', 'chapel']], 4)
/** BAT and BATH side by side: the game itself never deals a word inside another, but nothing shows meaning against spelling better. */
export const DEMO_MEANING = groups([['tiger', 'frog', 'duck', 'bat'], ['plant', 'giant', 'meant', 'bath'], ['apple', 'book', 'add', 'ladder'], ['bone', 'stone', 'often', 'money']], 4, ['creature', 'animal', 'double', 'number'])
export const DEMO_HARD = { ...DEMO_TRAP, shown: 0 }

const GLIDE = 600, TAP = 420, LAND = 700, SNAP = 1100, BOUNCE = 1300

/**
 * Writes a demo the way a player plays it: tap a word, tap a bin. When a bin
 * reaches four, the real check (checkBin) decides whether it snaps shut or
 * shakes and sends the words back, so a demo can't show a wrong group going in.
 */
export function groupsScript(board: Board, start: GroupsDemo) {
  let d = start
  const frames: Frame<GroupsDemo, GroupsTarget>[] = []
  const push = (f: Frame<GroupsDemo, GroupsTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Pick up a word from the pile. */
    pick(w: string) {
      if (!d.pile.includes(w)) throw new Error(`${w} isn't in the pile`)
      push({ hand: `w-${w}`, ms: GLIDE }); push({ tap: true, set: { held: w }, ms: TAP }); return s
    },
    /** Drop the held word into demo bin k. */
    drop(k: number) {
      const b = d.bins[k], w = d.held
      if (!w || b.done || b.words.length >= 4) throw new Error(`can't drop into bin ${k}`)
      const words = [...b.words, w]
      const bins = (nb: DemoBin) => d.bins.map((x, i) => (i === k ? nb : x))
      push({ hand: `b${k}`, ms: GLIDE })
      push({ tap: true, set: { held: null, pile: d.pile.filter(x => x !== w), bins: bins({ ...b, words }) }, ms: words.length < 4 ? LAND : TAP })
      if (words.length === 4) {
        const sorted = d.bins.filter(x => x.done).map(x => board.groups.findIndex(g => g.includes(x.words[0])))
        const c = checkBin(board, b.bin, words, sorted)
        if (c.ok) {
          const nb = bins({ ...b, words, done: true })
          push({ set: { bins: nb, pi: nb.every(x => x.done) ? 'party' : 'correct' }, ms: SNAP })
        } else {
          push({ set: { bad: k, hearts: d.hearts - 1, pi: 'oops' }, ms: BOUNCE })
          push({ set: { bad: null, pile: [...d.pile, ...words], bins: bins({ ...b, words: [] }), pi: 'focus' }, ms: LAND })
        }
      }
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const base = { held: null, bad: null, hearts: 3, pi: 'focus' } as const
/** Step 1: double letters and mirror words, each one word short. */
export const START_EASY: GroupsDemo = { ...base, pile: ['radar', 'ladder'], bins: [{ bin: 0, words: ['apple', 'book', 'add'], done: false }, { bin: 1, words: ['level', 'noon', 'eye'], done: false }] }
/** Step 2: the same, but PEEP (double letters and a mirror word) and LADDER are left. */
export const START_TRAP: GroupsDemo = { ...START_EASY, pile: ['peep', 'ladder'] }
/** Step 3: "Is an animal" and "Hides an animal", each one word short. */
export const START_MEANING: GroupsDemo = { ...base, pile: ['bath', 'bat'], bins: [{ bin: 0, words: ['tiger', 'frog', 'duck'], done: false }, { bin: 1, words: ['plant', 'giant', 'meant'], done: false }] }
/** Step 4: a "?" bin holding three words that hide a number. */
export const START_HARD: GroupsDemo = { ...base, pile: ['plant', 'money'], bins: [{ bin: 2, words: ['bone', 'stone', 'often'], done: false }] }

const step1 = groupsScript(DEMO_EASY, START_EASY).pick('ladder').drop(0).pick('radar').drop(1).rest(1400)
const step2 = groupsScript(DEMO_TRAP, START_TRAP).pick('ladder').drop(0).pick('peep').drop(1).rest(1400)
const step3 = groupsScript(DEMO_MEANING, START_MEANING).pick('bat').drop(0).pick('bath').drop(1).rest(1400)
const step4 = groupsScript(DEMO_HARD, START_HARD).pick('plant').drop(0).rest(1200)

export const GROUPS_HOWTO: GroupsStep[] = [
  {
    caption: 'Tap a word, then its rule’s bin',
    sub: 'A bin checks itself at **four** words. Right ones light up the letters.',
    board: DEMO_EASY, start: step1.start, frames: step1.frames,
    still: { pile: ['radar'], bins: [{ bin: 0, words: ['apple', 'book', 'add', 'ladder'], done: true }, START_EASY.bins[1]], pi: 'correct', hand: 'w-radar' },
  },
  {
    caption: 'Some words fit two rules',
    sub: '**PEEP** has double letters too, but only the _mirror_ bin still needs a word.',
    board: DEMO_TRAP, start: step2.start, frames: step2.frames,
    still: { pile: [], bins: [{ bin: 0, words: ['apple', 'book', 'add', 'ladder'], done: true }, { bin: 1, words: ['level', 'noon', 'eye', 'peep'], done: true }], pi: 'party', hand: 'b1' },
  },
  {
    caption: 'Some bins go by meaning',
    sub: 'On **Medium** and **Hard**: **BAT** _is_ an animal, **BATH** only _hides_ one.',
    board: DEMO_MEANING, start: step3.start, frames: step3.frames,
    still: { pile: ['bath'], bins: [{ bin: 0, words: ['tiger', 'frog', 'duck', 'bat'], done: true }, START_MEANING.bins[1]], pi: 'correct', hand: 'w-bath' },
  },
  {
    caption: 'A wrong four costs a heart',
    sub: 'On **Hard** every bin is a **?**: you find the rules too.',
    board: DEMO_HARD, start: step4.start, frames: step4.frames,
    still: { bins: [{ bin: 2, words: ['bone', 'stone', 'often', 'plant'], done: false }], pile: ['money'], bad: 0, hearts: 2, pi: 'oops', hand: 'b0' },
  },
]
