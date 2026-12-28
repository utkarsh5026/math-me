import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { accuse, broken, draws, fits, layout, oneDrag, type Bar } from './alibi'
import { ALIBI_HOWTO, DEMO } from './alibiHowto'

// The demos must never show a move the real game wouldn't allow: every drag
// moves one bar by a legal step, and the case closes only when the real rules
// say the accusation is right and the bars fit.

describe("Alibi's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(ALIBI_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(ALIBI_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of ALIBI_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('plays a fair party where Cy is the liar', () => {
    expect(DEMO.liar).toBe(2)
    expect(draws(layout(DEMO.truth)!, DEMO.truth)).toBe(true)
    expect(fits(DEMO, DEMO.start)).toBe(false)
  })

  it('every drag is one legal move, and only the right accusation on fitting bars closes the case', () => {
    let bars: Bar[] = DEMO.start, accusing = false, caught = false, taps = 0
    for (const st of ALIBI_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.bars).toEqual(bars)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps)) { expect(b.demo.bars).toEqual(a.demo.bars); continue }
        taps++
        const hand = b.hand!
        if (hand.startsWith('bar')) {
          expect(oneDrag(a.demo.bars, b.demo.bars)).toBe(true)
          // The hand is on the bar that moved.
          const moved = a.demo.bars.findIndex((x, j) => x[0] !== b.demo.bars[j][0] || x[1] !== b.demo.bars[j][1])
          expect(hand).toBe(`bar${moved}`)
          bars = b.demo.bars
        } else if (hand === 'open') {
          expect(accusing).toBe(false); accusing = true
        } else {
          expect(accusing).toBe(true); accusing = false
          const who = Number(hand.replace('accuse', ''))
          expect([DEMO.says, DEMO.denies]).toContain(who)
          caught = accuse(DEMO, bars, who) === 'solved'
        }
        expect(b.demo.accusing).toBe(accusing)
        expect(b.demo.caught).toBe(caught)
      }
    }
    expect(taps).toBe(11)
    expect(caught).toBe(true)
    expect(broken(DEMO, bars)).toBe(DEMO.liar)
  })

  it('each step starts where the one before left off, ends with the hand gone, and its still frame is a real moment', () => {
    for (let s = 1; s < ALIBI_HOWTO.length; s++) {
      const prev = replay(ALIBI_HOWTO[s - 1])
      expect(ALIBI_HOWTO[s].start.bars).toEqual(prev[prev.length - 1].demo.bars)
    }
    for (const st of ALIBI_HOWTO) {
      const shots = replay(st)
      expect(shots[shots.length - 1].hand).toBeNull()
      expect(shots[shots.length - 1].demo.accusing).toBe(false)
      const still = stillShot(st).demo
      expect(shots.some(sh => JSON.stringify(sh.demo.bars) === JSON.stringify(still.bars) && sh.demo.caught === still.caught)).toBe(true)
    }
  })
})
