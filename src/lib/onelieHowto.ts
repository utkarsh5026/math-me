import type { Frame, HowToStep } from './howto'
import type { Ask } from './onelie'

/**
 * One Lie's How to play: four self-playing steps (ask and watch the shells
 * crack, a second hit pops, corner Pi and unmask the lie, a board that can't
 * be done). The first three are one real game on 4 numbers, played at par.
 * Plain data, so onelieHowto.test.ts can replay every demo against the real
 * rules. The board that draws it is src/components/OneLieHowTo.tsx.
 */

/** The hand points at a number (n1, n2, ...), Ask Pi, or Can't be done. */
export type OneLieTarget = `n${number}` | 'ask' | 'cant'

export type OneLieDemo = {
  log: readonly Ask[]
  /** The numbers picked for the next question. */
  sel: readonly number[]
  /** Pi's card is turned over and the lie, if any, is shown. */
  shown: boolean
  /** The reveal: the strings of answers run out. */
  room: boolean
  pi: 'focus' | 'think' | 'smug' | 'nervous' | 'giggle' | 'dizzy'
  say: string
}
export type OneLieStep = HowToStep<OneLieDemo, OneLieTarget> & { N: number; q: number }

/** The demo game: 4 numbers, 5 questions, par. Pi's third answer turns out to be the lie. */
export const GAME: readonly Ask[] = [
  { set: [1, 2], yes: true },
  { set: [1, 3], yes: false },
  { set: [2], yes: false },
  { set: [1], yes: false },
  { set: [2], yes: true },
]
const say = (yes: boolean) => (yes ? 'Yes!' : 'No!')
const start = (k: number, line: string): OneLieDemo => ({ log: GAME.slice(0, k), sel: [], shown: false, room: false, pi: 'focus', say: line })

/** The frames that ask question k: pick its numbers one tap at a time, then tap Ask Pi. */
function ask(k: number, wait = 1500): Frame<OneLieDemo, OneLieTarget>[] {
  const { set, yes } = GAME[k]
  return [
    ...set.flatMap((n, i): Frame<OneLieDemo, OneLieTarget>[] => [
      { hand: `n${n}`, ms: 500 },
      { tap: true, set: { sel: set.slice(0, i + 1), say: 'Is it one of these?' }, ms: 350 },
    ]),
    { hand: 'ask', ms: 500 },
    { tap: true, set: { pi: 'think', say: 'Hmm…' }, ms: 600 },
    { hand: null, set: { log: GAME.slice(0, k + 1), sel: [], pi: 'smug', say: say(yes) }, ms: wait },
  ]
}

export const ONELIE_HOWTO: OneLieStep[] = [
  {
    N: 4, q: 5,
    caption: "Ask: is it one of these?",
    sub: "Pi's answer cracks every number it **doesn't fit**.",
    start: start(0, 'I have a number. I may lie once!'), frames: ask(0, 1800),
    still: { log: GAME.slice(0, 1), pi: 'smug', say: 'Yes!' },
  },
  {
    N: 4, q: 5,
    caption: "Two hits and it's out",
    sub: "One hit could be Pi's lie. Pi **can't lie twice**.",
    start: start(1, 'Ask me another!'), frames: ask(1, 1800),
    still: { log: GAME.slice(0, 2), pi: 'smug', say: 'No!' },
  },
  {
    N: 4, q: 5,
    caption: 'Leave one number standing',
    sub: 'Do it before your questions run out. Then see **where Pi lied**.',
    start: start(3, 'Is it hot in here?'),
    frames: [...ask(3, 1100), ...ask(4, 900), { set: { shown: true, pi: 'giggle', say: "It's 2! I lied on question 3." }, ms: 2200 }],
    still: { log: GAME, shown: true, pi: 'giggle', say: "It's 2! I lied on question 3." },
  },
  {
    N: 8, q: 5,
    caption: 'Too few questions? Say so',
    sub: "Some boards **can't be done**. Count to be sure: a wrong claim caps your stars at 2.",
    start: { log: [], sel: [], shown: false, room: false, pi: 'smug', say: '8 numbers, 5 questions!' },
    frames: [
      { hand: 'cant', ms: 1100 },
      { tap: true, set: { room: true, pi: 'dizzy', say: 'You saw through it!' }, ms: 600 },
      { hand: null, ms: 2600 },
    ],
    still: { room: true, pi: 'dizzy', say: 'You saw through it!' },
  },
]
