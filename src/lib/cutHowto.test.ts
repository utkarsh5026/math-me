import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { CUT_HOWTO, HOWTO_DRAWING as d } from './cutHowto'
import { all, canMove, cut, has, other, type Who } from './cut'

describe('cut how to play', () => {
  it('has a few steps that follow the house rules', () => {
    expect(CUT_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CUT_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of CUT_HOWTO) expect(stepProblems(s)).toEqual([])
  })

  it('plays only real cuts, taking turns with you first: yours by tap, Pi\'s after lighting its stick', () => {
    for (const s of CUT_HOWTO) {
      const shots = replay(s)
      let turn: Who = 'you'
      expect(shots[0].demo.mask & ~all(d)).toBe(0)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (a.demo.mask === b.demo.mask) { expect(b.taps).toBe(a.taps); continue }
        // Exactly one stick of the mover's was cut, and everything the real rules drop fell with it.
        const cuts = d.sticks.flatMap((t, i) => (has(a.demo.mask, i) && t.who === turn && cut(d, a.demo.mask, i) === b.demo.mask ? [i] : []))
        expect(cuts).toHaveLength(1)
        const i = cuts[0]
        expect(b.demo.gone).toBe(a.demo.mask & ~b.demo.mask)
        if (turn === 'you') {
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`s${i}`)
        } else {
          expect(b.taps).toBe(a.taps)
          expect(a.demo.aiming).toBe(i)
        }
        turn = other(turn)
        // The win shows exactly when Pi has to move and has no stick left.
        expect(b.demo.won).toBe(turn === 'pi' && !canMove(d, b.demo.mask, 'pi'))
      }
    }
  })

  it('shows a low cut dropping Pi\'s sticks with yours', () => {
    const shots = replay(CUT_HOWTO[1])
    const fall = shots.find(x => x.demo.gone && x.taps === 1)!.demo
    expect(d.sticks.filter((t, i) => has(fall.gone, i) && t.who === 'pi')).toHaveLength(2)
  })

  it('ends the last step with Pi out of sticks', () => {
    expect(replay(CUT_HOWTO[2]).at(-1)!.demo.won).toBe(true)
    expect(CUT_HOWTO.slice(0, 2).every(s => !replay(s).at(-1)!.demo.won)).toBe(true)
  })

  it('has still frames that are moments of the demo', () => {
    for (const s of CUT_HOWTO) {
      const st = stillShot(s), shots = replay(s)
      expect(shots.some(x => x.demo.mask === st.demo.mask && x.demo.won === st.demo.won)).toBe(true)
    }
  })

  it('ends each loop with the hand hidden and nothing lit', () => {
    for (const s of CUT_HOWTO) {
      const end = replay(s).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.aiming).toBeNull()
    }
  })
})
