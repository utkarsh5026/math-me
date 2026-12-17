import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE, type Shot } from './howto'
import { check, countSolutions, CROSS, edgeCount, edgeEnds, LINE, sides, UNKNOWN } from './loop'
import { between, cycle, dotT, edgeT, LOOP_HOWTO, type LoopDemo, type LoopStep, type LoopTarget } from './loopHowto'

// The demos must never show a move the real game wouldn't make: every drag
// step lays or lifts rope between two neighbouring dots, every tap cycles a
// gap as the game does, and the jar fills only on a real answer.

type S = Shot<LoopDemo, LoopTarget>
const dotOf = (w: number, [r, c]: [number, number]) => r * (w + 1) + c

/** Walks a step's replay, checking every change as it goes, and returns the moves it saw. */
function walk(st: LoopStep) {
  const b = st.board, shots: S[] = replay(st)
  const moves: { e: number; by: 'drag' | 'tap'; to: number }[] = []
  for (let n = 1; n < shots.length; n++) {
    const a = shots[n - 1].demo, z = shots[n].demo, s = shots[n]
    const tapped = s.taps !== shots[n - 1].taps
    if (tapped) expect(s.taps, st.caption).toBe(shots[n - 1].taps + 1)
    // A press starts only with a tap on the dot under the hand.
    if (z.held !== null && a.held === null) {
      expect(tapped, `${st.caption}: a press is a tap`).toBe(true)
      expect(s.hand).toBe(dotT(z.held))
    }
    const changed = z.marks.flatMap((v, e) => (v !== a.marks[e] ? [e] : []))
    expect(changed.length, `${st.caption}: one gap at a time`).toBeLessThanOrEqual(1)
    if (changed.length) {
      expect(a.won, `${st.caption}: no moves after the win`).toBe(false)
      const e = changed[0], was = a.marks[e], now = z.marks[e]
      if (a.held !== null) {
        // A drag step: the finger moves to a neighbouring dot, and the gap between flips rope on or off.
        expect(z.held).not.toBeNull()
        expect(s.hand).toBe(dotT(z.held!))
        expect(between(b, a.held, z.held!), st.caption).toBe(e)
        const ends = edgeEnds(b.w, b.h, e).map(d => dotOf(b.w, d)).sort((x, y) => x - y)
        expect(ends).toEqual([a.held, z.held!].sort((x, y) => x - y))
        expect(now).toBe(was === LINE ? UNKNOWN : LINE)
        expect(tapped).toBe(false)
        moves.push({ e, by: 'drag', to: now })
      } else {
        // A tap on a gap: rope, then ✕, then empty.
        expect(tapped, `${st.caption}: a gap changes only when tapped`).toBe(true)
        expect(s.hand).toBe(edgeT(e))
        expect(now).toBe(cycle(was))
        moves.push({ e, by: 'tap', to: now })
      }
    }
    // The finger only ever moves to the next dot along.
    if (a.held !== null && z.held !== null && z.held !== a.held) expect(changed.length).toBe(1)
    // The jar fills, and Pi parties, exactly when the board is really solved.
    expect(z.won, st.caption).toBe(check(b, z.marks).solved)
    if (z.pi === 'party') expect(z.won).toBe(true)
  }
  return { shots, moves }
}

const sweet = (st: LoopStep, marks: readonly number[], i: number) => {
  const r = Math.floor(i / st.board.w), c = i % st.board.w
  return sides(st.board.w, st.board.h, r, c).filter(e => marks[e] === LINE).length
}

describe("Loop's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(LOOP_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(LOOP_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of LOOP_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses tiny boards with one answer each, and starts every demo empty', () => {
    for (const st of LOOP_HOWTO) {
      const { w, h, clues } = st.board
      expect(w * h).toBeLessThanOrEqual(4)
      expect(countSolutions(w, h, clues).count, st.caption).toBe(1)
      expect(st.start.marks).toHaveLength(edgeCount(w, h))
      expect(st.start.marks.every(v => v === UNKNOWN)).toBe(true)
      expect(st.start.held).toBeNull()
      expect(st.start.won).toBe(false)
    }
  })

  it('every change is one legal move, made by the gesture the game takes for it', () => {
    for (const st of LOOP_HOWTO) expect(walk(st).moves.length, st.caption).toBeGreaterThan(0)
  })

  it('knows its neighbours: gaps only between dots next to each other', () => {
    const b = LOOP_HOWTO[0].board
    expect(between(b, 0, 1)).toBe(0)
    expect(between(b, 4, 1)).toBe(7)
    expect(between(b, 0, 4)).toBe(-1)
    expect(between(b, 2, 3)).toBe(-1)
    expect([0, 1, 2].map(cycle)).toEqual([1, 2, 0])
  })

  it('every loop ends with the hand gone and the finger lifted', () => {
    for (const st of LOOP_HOWTO) {
      const end = walk(st).shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.held).toBeNull()
    }
  })

  it('the first step draws and takes rope back up, without closing a loop', () => {
    const { shots, moves } = walk(LOOP_HOWTO[0])
    expect(moves.every(m => m.by === 'drag')).toBe(true)
    expect(moves.some(m => m.to === UNKNOWN)).toBe(true)
    expect(check(LOOP_HOWTO[0].board, shots.at(-1)!.demo.marks).closed).toBe(false)
  })

  it('the number step makes a sweet happy, then too full, then happy again', () => {
    const st = LOOP_HOWTO[1]
    const counts = walk(st).shots.map(s => sweet(st, s.demo.marks, 0))
    const v = st.board.clues[0]!
    const first = counts.indexOf(v), over = counts.indexOf(v + 1)
    expect(first).toBeGreaterThan(0)
    expect(over).toBeGreaterThan(first)
    expect(counts.at(-1)).toBe(v)
    expect(walk(st).shots.at(-1)!.demo.won).toBe(false)
  })

  it('the ✕ step crosses the gaps round the 0, by tapping each one twice', () => {
    const st = LOOP_HOWTO[2]
    const zero = st.board.clues.indexOf(0)
    expect(zero).toBeGreaterThanOrEqual(0)
    const { shots, moves } = walk(st)
    expect(moves.every(m => m.by === 'tap')).toBe(true)
    const end = shots.at(-1)!.demo.marks
    const crossed = end.flatMap((v, e) => (v === CROSS ? [e] : []))
    expect(crossed.length).toBeGreaterThan(0)
    const round = sides(st.board.w, st.board.h, Math.floor(zero / st.board.w), zero % st.board.w)
    for (const e of crossed) expect(round).toContain(e)
    expect(end.some(v => v === LINE)).toBe(false)
  })

  it('the last step closes the only answer and fills the jar', () => {
    const st = LOOP_HOWTO[3]
    const { shots } = walk(st)
    const end = shots.at(-1)!.demo
    expect(end.won).toBe(true)
    expect(end.pi).toBe('party')
    expect(countSolutions(st.board.w, st.board.h, st.board.clues).first).not.toBeNull()
    // Every step before the last one is still open.
    expect(shots.filter(s => s.demo.won).length).toBeLessThan(shots.length)
  })

  it('each still frame is a moment the demo really reaches', () => {
    for (const st of LOOP_HOWTO) {
      const still = stillShot(st)
      const same = (x: S) => x.hand === still.hand && JSON.stringify(x.demo) === JSON.stringify(still.demo)
      expect(replay(st).some(same), st.caption).toBe(true)
    }
  })
})
