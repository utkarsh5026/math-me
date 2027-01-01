import type { Frame, HowToStep } from './howto'
import { addLetter, CLUES, solve, start, tapWord, type Play } from './cryptic'

/**
 * Cryptic's How to play: three self-playing steps on a real clue from the bank,
 * "Notes played on rock (5)". Tap the meaning (rock), then the signal (played,
 * a Mix) and the letters (Notes), then tap the letters into STONE. Plain data,
 * written by playing the real rules in cryptic.ts, so crypticHowto.test.ts can
 * replay it. The board that draws it is src/components/CrypticHowTo.tsx.
 */

export const DEMO = CLUES[0]
/** Word tiles by their place in the clue, and the letter tiles (NOTES) in the order that spells STONE. */
export const WORD = { rock: 3, played: 1, notes: 0 } as const
export const SPELL = [4, 2, 1, 0, 3] as const

export type CrypticTarget = `word${number}` | `letter${number}`
export type CrypticDemo = { play: Play; pi: 'think' | 'correct' | 'aha' | 'party'; running: boolean }
export type CrypticStep = HowToStep<CrypticDemo, CrypticTarget>

const GLIDE = 420

/** Plays the clue the way a player would, through the real rules, writing frames as it goes. */
function script(from: Play) {
  const frames: Frame<CrypticDemo, CrypticTarget>[] = []
  let p = from
  const b = {
    word(i: number, pi: CrypticDemo['pi'] = 'correct') {
      p = (tapWord(DEMO, p, i) as { ok: true; play: Play }).play
      frames.push({ hand: `word${i}`, ms: GLIDE }, { tap: true, set: { play: p, pi }, ms: 1000 })
      return b
    },
    letter(i: number) {
      const r = addLetter(DEMO, p, i)!
      p = r.word === DEMO.answer ? solve(r.play) : r.play
      const won = p.phase === 'done'
      frames.push({ hand: `letter${i}`, ms: 300 }, { tap: true, set: { play: p, pi: won ? 'party' : 'think', running: won }, ms: won ? 1700 : 380 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    get play() { return p },
    frames,
  }
  return b
}

const at = (play: Play): CrypticDemo => ({ play, pi: 'think', running: false })
const s1 = script(start()).word(WORD.rock).rest(1200)
const s2 = script(s1.play).word(WORD.played, 'aha').word(WORD.notes).rest(1200)
const s3 = script(s2.play)
for (const i of SPELL) s3.letter(i)
s3.rest(1400)

export const CRYPTIC_HOWTO: CrypticStep[] = [
  {
    caption: 'One end means the answer',
    sub: 'Tap it, and it drops into **Means**.',
    start: at(start()),
    frames: s1.frames,
    still: { play: s1.play, pi: 'correct' },
  },
  {
    caption: 'The signal says what to do',
    sub: '**Played** pulls the lever to **Mix**. Then tap the letters it works on.',
    start: at(s1.play),
    frames: s2.frames,
    still: { play: s2.play, pi: 'correct' },
  },
  {
    caption: 'Do it to the letters',
    sub: 'Then the drum mixes **NOTES** into **STONE**. It fits **rock** too, so the light goes on.',
    start: at(s2.play),
    frames: s3.frames,
    still: { play: s3.play, pi: 'party', running: true },
  },
]
