import { describe, expect, it } from 'vitest'
import short from '../data/words.json'
import long from '../data/words-long.json'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { boardFor, check, isSeven, makeHiveDict } from './hive'
import type { WordData } from './words'
import { DEMO_CENTRE, DEMO_LETTERS, DEMO_RING, HIVE_HOWTO } from './hiveHowto'

// The demos must never show a move the real game wouldn't allow: the board is
// a real one, every letter is tapped on the flower, and every Enter is checked
// against Hive's own rules and the real word lists.

const board = boardFor(makeHiveDict(short as WordData, long as WordData), 'easy', DEMO_LETTERS, DEMO_CENTRE)

describe("Hive's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(HIVE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(HIVE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of HIVE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows a real board: the ring is the six outer letters', () => {
    expect([...DEMO_RING, DEMO_CENTRE].sort().join('')).toBe(DEMO_LETTERS)
    expect(board.common.some(isSeven)).toBe(true)
  })

  it('each letter is typed by tapping it on the flower', () => {
    for (const st of HIVE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.word.length !== a.demo.word.length + 1) continue
        const c = b.demo.word.at(-1)!
        expect(b.demo.word.slice(0, -1)).toBe(a.demo.word)
        expect(DEMO_LETTERS).toContain(c)
        expect(b.hand).toBe(`petal${c}`)
        expect(b.taps).toBe(a.taps + 1)
      }
    }
  })

  it('every Enter does what the game does with that word', () => {
    let made = 0, bounced = 0
    for (const st of HIVE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(a.demo.word && !b.demo.word)) continue
        expect(a.hand).toBe('enter')
        expect(b.taps).toBe(a.taps + 1)
        const r = check(board, a.demo.found, a.demo.word)
        if (b.demo.found.length > a.demo.found.length) {
          made++
          expect(r, a.demo.word).toBe('common')
          expect(b.demo.found).toEqual([...a.demo.found, a.demo.word])
          expect(b.demo.msg).toBe(isSeven(a.demo.word) ? 'seven' : 'good')
        } else {
          bounced++
          expect(r, a.demo.word).toBe('centre')
          expect(b.demo.msg).toBe('centre')
          expect(b.demo.shake).toBe(a.demo.shake + 1)
        }
      }
    }
    expect(made).toBeGreaterThan(1)
    expect(bounced).toBeGreaterThan(0)
  })

  it('words a step starts with were really found on this board', () => {
    for (const st of HIVE_HOWTO) for (const w of st.start.found) expect(check(board, [], w)).toBe('common')
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of HIVE_HOWTO) {
      const still = stillShot(st).demo
      const hit = replay(st).some(s => s.demo.found.join() === still.found.join() && s.demo.shake === still.shake && s.demo.msg === still.msg && s.demo.pi === still.pi)
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop ends with the hand gone and nothing typed', () => {
    for (const st of HIVE_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.word).toBe('')
    }
  })
})
