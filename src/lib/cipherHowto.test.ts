import { describe, expect, it } from 'vitest'
import words from '../data/words.json'
import type { WordData } from './words'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { boardFrom, byPattern, encode, everyday, isSolved, place, RULES, SAYINGS, startGuess, uniqueWith } from './cipher'
import { CIPHER_HOWTO, DEMO_CODE, DEMO_GIVEN, DEMO_KEY, DEMO_TEXT, START, TILE } from './cipherHowto'

// The demos must never show a move the real game wouldn't allow: the board is
// one the game could deal, every tap picks the letter under the hand, and
// every letter written lands where the real rules put it.

const saying = SAYINGS.find(s => s.text === DEMO_TEXT)!
const board = boardFrom(saying, DEMO_KEY, DEMO_GIVEN)

describe("Cipher's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CIPHER_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CIPHER_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CIPHER_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows a fair Easy board the game could deal', () => {
    expect(saying.level).toBe('easy')
    expect(DEMO_GIVEN).toHaveLength(RULES.easy.given)
    for (const c of saying.key) expect(DEMO_GIVEN).toContain(c)
    expect(uniqueWith(DEMO_TEXT, [...DEMO_GIVEN], byPattern(everyday(words as WordData)))).toBe(true)
    expect(encode(DEMO_TEXT, DEMO_KEY)).toBe(DEMO_CODE)
    for (let i = 0; i < 26; i++) expect(DEMO_KEY[i]).not.toBe(String.fromCharCode(65 + i))
    expect(START).toEqual(startGuess(board))
    // The tiles the hand taps hold the letters the script says.
    expect(Object.fromEntries(Object.entries(TILE).map(([p, i]) => [p, board.truth[DEMO_CODE[i]]]))).toEqual({ d: 'D', a: 'A', r: 'R', i: 'I', f: 'F' })
  })

  it('every tap on a tile picks the letter under the hand', () => {
    let picks = 0
    for (const st of CIPHER_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps && b.hand?.startsWith('tile'))) continue
        picks++
        expect(b.demo.sel).toBe(DEMO_CODE[Number(b.hand.slice(4))])
      }
    }
    expect(picks).toBe(5)
  })

  it('every letter written lands where the real rules put it, and only the last one cracks it', () => {
    let writes = 0
    for (const st of CIPHER_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.guess).toEqual(st.start.guess)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps && b.hand?.startsWith('key'))) continue
        writes++
        const p = b.hand.slice(3)
        expect(a.demo.sel).not.toBeNull()
        expect(b.demo.guess).toEqual(place(a.demo.guess, a.demo.sel!, p, board.given))
        expect(b.demo.stamp).toBe(a.demo.sel)
        expect(b.demo.solved).toBe(isSolved(board, b.demo.guess))
      }
    }
    expect(writes).toBe(5)
    const last = replay(CIPHER_HOWTO[CIPHER_HOWTO.length - 1])
    expect(isSolved(board, last[last.length - 1].demo.guess)).toBe(true)
  })

  it('each step starts where the one before left off, and its still frame is a real moment', () => {
    for (let s = 1; s < CIPHER_HOWTO.length; s++) {
      const prev = replay(CIPHER_HOWTO[s - 1])
      expect(CIPHER_HOWTO[s].start.guess).toEqual(prev[prev.length - 1].demo.guess)
    }
    for (const st of CIPHER_HOWTO) {
      const still = stillShot(st).demo
      expect(replay(st).some(sh => JSON.stringify(sh.demo.guess) === JSON.stringify(still.guess))).toBe(true)
      expect(still.solved).toBe(isSolved(board, still.guess))
    }
  })
})
