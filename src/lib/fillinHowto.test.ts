import { describe, expect, it } from 'vitest'
import { answerOf, boardFromRows, clashes, countSolutions, fair, fits, gapsFor, isSolved, sureMove } from './fillin'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { DEMO_ROWS, FILLIN_HOWTO, GAP } from './fillinHowto'

// The demos must never show a move the real game wouldn't allow: the board is
// a fair one, every drop lands where the card fits, and every bounce is a real
// clash with a crossing letter.

const board = boardFromRows('easy', DEMO_ROWS)

describe("Fill-in's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(FILLIN_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(FILLIN_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of FILLIN_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows a fair board, with the gap ids it names', () => {
    expect(fair(board)).toBe(true)
    expect(countSolutions(board)).toBe(1)
    for (const [w, id] of Object.entries(GAP)) expect(answerOf(board, board.slots[id])).toBe(w)
    // The first demo starts with the sure move a player would find first.
    expect(sureMove(board, {})).toEqual({ id: GAP.dates, word: 'dates', why: 'gap' })
  })

  it('a card is picked by tapping it, from the words not yet placed', () => {
    for (const st of FILLIN_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!b.demo.card || b.demo.card === a.demo.card) continue
        expect(b.hand).toBe(`card${b.demo.card}`)
        expect(b.taps).toBe(a.taps + 1)
        expect(board.words).toContain(b.demo.card)
        expect(Object.values(a.demo.placed)).not.toContain(b.demo.card)
      }
    }
  })

  it('every tap on a gap does what the game does', () => {
    let drops = 0, bounces = 0
    for (const st of FILLIN_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps && b.hand?.startsWith('gap'))) continue
        const id = Number(b.hand.slice(3)), w = a.demo.card!
        expect(w).toBeTruthy()
        if (b.demo.shake > a.demo.shake) {
          bounces++
          expect(fits(board, a.demo.placed, w, id)).toBe(false)
          expect(b.demo.clash).toEqual(clashes(board, a.demo.placed, w, id))
          expect(b.demo.placed).toEqual(a.demo.placed)
          expect(b.demo.card).toBe(w)
        } else {
          drops++
          expect(gapsFor(board, a.demo.placed, w)).toContain(id)
          expect(b.demo.placed).toEqual({ ...a.demo.placed, [id]: w })
          expect(b.demo.card).toBeNull()
          expect(b.demo.last).toBe(id)
          // The demo only ever teaches the true answer.
          expect(answerOf(board, board.slots[id])).toBe(w)
          expect(b.demo.pi).toBe(isSolved(board, b.demo.placed) ? 'party' : 'correct')
        }
      }
    }
    expect(drops).toBe(4)
    expect(bounces).toBe(1)
  })

  it('each step starts where the one before ends, and the last one fills the grid', () => {
    for (let i = 1; i < FILLIN_HOWTO.length; i++) {
      const end = replay(FILLIN_HOWTO[i - 1]).at(-1)!.demo.placed
      expect(FILLIN_HOWTO[i].start.placed).toEqual(end)
    }
    expect(isSolved(board, replay(FILLIN_HOWTO.at(-1)!).at(-1)!.demo.placed)).toBe(true)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of FILLIN_HOWTO) {
      const still = stillShot(st).demo
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still))
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop ends with the hand gone and no card held', () => {
    for (const st of FILLIN_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.card).toBeNull()
    }
  })
})
