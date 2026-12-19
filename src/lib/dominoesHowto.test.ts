import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { DOMINOES_HOWTO, fromRows } from './dominoesHowto'
import { fits, judge, proof, squares, tiling } from './dominoes'

const covered = (placed: readonly (readonly [number, number])[]) => new Set(placed.flat())

describe('dominoes how to play', () => {
  it('has a few steps that follow the house rules', () => {
    expect(DOMINOES_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(DOMINOES_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of DOMINOES_HOWTO) expect(stepProblems(s)).toEqual([])
  })

  it('reads boards from rows', () => {
    expect(fromRows(['.#', '..'])).toEqual({ w: 2, h: 2, hole: [false, true, false, false] })
  })

  it('lays each domino by pressing one square and dragging to a free neighbour, and lifts one by tapping it', () => {
    for (const s of DOMINOES_HOWTO) {
      const b = fromRows(s.rows), shots = replay(s)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], c = shots[k]
        if (c.demo.placed === a.demo.placed) continue
        const before = covered(a.demo.placed)
        if (c.demo.placed.length === a.demo.placed.length + 1) {
          const [x, y] = c.demo.placed[c.demo.placed.length - 1]
          expect(c.demo.placed.slice(0, -1)).toEqual(a.demo.placed)
          expect(fits(b, x, y, i => !b.hole[i] && !before.has(i))).toBe(true)
          // The press was on the first square, with a tap; the hand has dragged to the second.
          expect(a.demo.pending).toBe(x)
          expect(a.hand).toBe(`s${x}`)
          expect(shots[k - 2].taps).toBeLessThan(a.taps)
          expect(c.hand).toBe(`s${y}`)
          expect(c.demo.pending).toBeNull()
        } else {
          expect(c.demo.placed.length).toBe(a.demo.placed.length - 1)
          const gone = a.demo.placed.find(d => !c.demo.placed.includes(d))!
          expect(c.taps).toBe(a.taps + 1)
          expect([`s${gone[0]}`, `s${gone[1]}`]).toContain(c.hand)
        }
      }
    }
  })

  it('wins only when every square is covered, and the second board really is covered', () => {
    for (const s of DOMINOES_HOWTO) {
      const b = fromRows(s.rows)
      for (const { demo } of replay(s)) if (demo.won) expect(covered(demo.placed).size).toBe(squares(b).length)
    }
    const s = DOMINOES_HOWTO[1], end = replay(s).at(-1)!.demo
    expect(end.won).toBe(true)
    expect(tiling(fromRows(s.rows))).not.toBeNull()
    expect(replay(DOMINOES_HOWTO[0]).some(x => x.demo.won)).toBe(false)
  })

  it('proves the T can\'t be done: marked whole, checked, and counted to the proof\'s size', () => {
    const s = DOMINOES_HOWTO[2], b = fromRows(s.rows), shots = replay(s)
    expect(proof(b)).not.toBeNull()
    const end = shots.at(-1)!.demo
    expect([...end.marked].sort()).toEqual(squares(b))
    const v = judge(b, end.marked)!
    expect(v.proves).toBe(true)
    expect(end.tally).toBe(Math.max(v.many.length, v.few.length))
    expect(end.proved).toBe(true)
    const pressed = (t: string) => shots.findIndex((x, k) => k > 0 && x.hand === t && x.taps > shots[k - 1].taps)
    const cant = pressed('cant'), whole = pressed('whole'), check = pressed('check')
    expect(0 < cant && cant < whole && whole < check).toBe(true)
    // Squares are marked only after "Can't be done", colours and the count only after Check.
    shots.forEach((x, k) => {
      if (x.demo.marked.length) expect(k).toBeGreaterThanOrEqual(whole)
      if (x.demo.colours || x.demo.tally) expect(k).toBeGreaterThanOrEqual(check)
      if (x.demo.proved) expect(x.demo.tally).toBe(end.tally)
    })
    // Every domino is lifted before the claim.
    expect(shots[cant].demo.placed).toEqual([])
  })

  it('ends every loop with the hand gone and nothing pressed', () => {
    for (const s of DOMINOES_HOWTO) {
      const end = replay(s).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.pending).toBeNull()
      expect(end.demo.marking).toBe(false)
    }
  })

  it('has still frames that the demo really reaches', () => {
    for (const s of DOMINOES_HOWTO) {
      const still = stillShot(s).demo
      expect(replay(s).some(x => JSON.stringify(x.demo) === JSON.stringify(still))).toBe(true)
    }
  })
})
