import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { apply, applyAll, isSorted, movesFor, solve, type Move } from './curtain'
import { CURTAIN_HOWTO, type CurtainTarget } from './curtainHowto'

// The demos must never show a move the real game wouldn't allow: every change
// of the row is replayed against Curtain's own moves and solver.

/** Where the hand taps to make this move. */
const tapFor = (m: Move): CurtainTarget => (m.k === 'swap' ? `swap${m.i}` as CurtainTarget : m.k)
const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join()

describe("Curtain's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CURTAIN_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CURTAIN_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CURTAIN_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every change of the row is one real move, tapped where the game takes it, and lands on the tape', () => {
    for (const st of CURTAIN_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.moves).toEqual([])
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (same(a.demo.row, b.demo.row)) continue
        if (b.demo.trick.length > a.demo.trick.length) {
          // Pi's trick: one real move on the face-down cards, with no tap and nothing on your tape.
          const m = b.demo.trick.at(-1)!
          expect(b.demo.trick).toEqual([...a.demo.trick, m])
          expect(same(apply(a.demo.row, m), b.demo.row)).toBe(true)
          expect(movesFor(a.demo.row.length)).toContainEqual(m)
          expect(b.taps).toBe(a.taps)
          expect(b.demo.down && b.demo.stage).toBe(true)
          expect(b.demo.spot).toEqual(m)
          expect(b.demo.moves).toEqual(a.demo.moves)
          continue
        }
        expect(b.taps, st.caption).toBe(a.taps + 1)
        const legal = movesFor(a.demo.row.length).filter(m => tapFor(m) === b.hand && same(apply(a.demo.row, m), b.demo.row))
        expect(legal, `${st.caption}: ${a.demo.row} -> ${b.demo.row}`).toHaveLength(1)
        expect(b.demo.moves).toEqual([...a.demo.moves, legal[0]])
        // The board shows the control that was tapped.
        expect(legal[0].k === 'swap' ? st.handles : st.rowMoves).toBe(true)
      }
      const end = shots.at(-1)!
      expect(same(applyAll(applyAll(st.start.row, end.demo.trick), end.demo.moves), end.demo.row)).toBe(true)
      expect(end.hand).toBeNull()
    }
  })

  it("the first step hides the row with the Hide button, then Pi's trick moves it face down, and you make no move", () => {
    const [first] = CURTAIN_HOWTO, shots = replay(first)
    expect(first.hide).toBe(true)
    expect(shots[0].demo.down).toBe(false)
    const turn = shots.findIndex(x => x.demo.down)
    expect(shots[turn].hand).toBe('hide')
    expect(shots[turn].taps).toBe(shots[turn - 1].taps + 1)
    expect(shots.every(x => x.demo.moves.length === 0)).toBe(true)
    // The trick starts after the row is face down, ends with the lights up, and leaves the row the next step starts from.
    const firstTrick = shots.findIndex(x => x.demo.trick.length > 0)
    expect(firstTrick).toBeGreaterThan(turn)
    const end = shots.at(-1)!
    expect(end.demo.trick.length).toBeGreaterThan(0)
    expect(end.demo.stage).toBe(false)
    expect(end.demo.row).toEqual(CURTAIN_HOWTO[1].start.row)
    // The trick is never a wasted move: as many moves as it really takes.
    expect(solve(end.demo.row).length).toBeGreaterThan(0)
  })

  it('the swap step uses only swaps and the row step only the whole-row moves', () => {
    const moved = (i: number) => replay(CURTAIN_HOWTO[i]).at(-1)!.demo.moves.map(m => m.k)
    expect(moved(1).every(k => k === 'swap')).toBe(true)
    expect(moved(2).every(k => k !== 'swap')).toBe(true)
    expect(new Set(moved(2))).toEqual(new Set(['rev', 'left']))
  })

  it('the blind step starts face down, is solved in exactly par, and only turns mint once revealed sorted', () => {
    const blind = CURTAIN_HOWTO[3], shots = replay(blind)
    expect(blind.reveal).toBe(true)
    expect(blind.start.down).toBe(true)
    const end = shots.at(-1)!
    expect(end.demo.moves).toHaveLength(solve(blind.start.row).length)
    expect(isSorted(end.demo.row)).toBe(true)
    expect(end.demo.down).toBe(false)
    for (const x of shots) {
      if (x.demo.ok) { expect(isSorted(x.demo.row)).toBe(true); expect(x.demo.down).toBe(false) }
      if (x.demo.moves.length < end.demo.moves.length) expect(x.demo.down).toBe(true)
    }
    expect(end.demo.ok).toBe(true)
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of CURTAIN_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => same(x.demo.row, s.row) && x.demo.down === s.down && x.demo.moves.length === s.moves.length), st.caption).toBe(true)
    }
    expect(stillShot(CURTAIN_HOWTO[0]).demo.down).toBe(true)
    expect(stillShot(CURTAIN_HOWTO[3]).demo.ok).toBe(true)
  })
})
