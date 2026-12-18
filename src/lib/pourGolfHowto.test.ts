import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { hasTarget, into, MOVES, par, step, type Move } from './pour'
import { holeScore, HOLES } from './pourGolf'
import { GOLF_HOWTO, GOLF_START, type GolfTarget } from './pourGolfHowto'

// The demos must never show a move Pour wouldn't allow, and every stroke count
// and score they show is checked against the board's real par.

/** Where the hand has to tap to make this move with jug `m.i` already picked up. */
const tapFor = (m: Move): GolfTarget => (m.k === 'fill' ? 'faucet' : m.k === 'empty' ? 'sink' : (`jug${into(m)}` as GolfTarget))
const holes = GOLF_HOWTO.filter(st => st.kind === 'hole')

describe("Pour golf's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GOLF_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GOLF_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GOLF_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every move in a hole demo is a legal Pour move, tapped the way the game takes it, and costs one stroke', () => {
    for (const st of holes) {
      const shots = replay(st)
      let strokes = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (b.s === a.s) { expect(b.strokes).toBe(strokes); continue }
        expect(shots[k].taps, st.caption).toBe(shots[k - 1].taps + 1)
        expect(a.lifted, st.caption).not.toBeNull()
        const legal = MOVES.filter(m => m.i === a.lifted && tapFor(m) === shots[k].hand && String(step(st.caps, a.s, m)) === String(b.s))
        expect(legal, `${st.caption}: ${a.s} -> ${b.s}`).toHaveLength(1)
        if (legal[0].k === 'pour') expect(b.pour).toBe(legal[0].i)
        expect(b.strokes).toBe(++strokes)
        expect(b.lifted).toBeNull()
      }
    }
  })

  it('a hole is holed exactly when a jug holds the target, and never before', () => {
    for (const st of holes) {
      const shots = replay(st)
      for (const x of shots) if (x.demo.holed) expect(hasTarget(x.demo.s, st.target)).toBe(true)
      expect(shots.at(-1)!.demo.holed).toBe(true)
      // Holed as soon as the pour that makes it settles: no stroke after the target.
      const first = shots.findIndex(x => hasTarget(x.demo.s, st.target))
      expect(shots.slice(first).every(x => x.demo.strokes === shots[first].demo.strokes)).toBe(true)
    }
  })

  it('the first hole is played at par and the second goes one over: a bogey', () => {
    const [atPar, bogey] = holes.map(st => ({ st, end: replay(st).at(-1)!.demo }))
    expect(holeScore(atPar.end.strokes, par([...atPar.st.caps, atPar.st.target])!)).toBe(0)
    expect(holeScore(bogey.end.strokes, par([...bogey.st.caps, bogey.st.target])!)).toBe(1)
  })

  it("the last step fills the card's ninth hole, then a tap shows the total", () => {
    const st = GOLF_HOWTO.find(s => s.kind === 'course')!, shots = replay(st)
    expect(st.start.card).toHaveLength(HOLES - 1)
    const end = shots.at(-1)!
    expect(end.demo.card).toHaveLength(HOLES)
    expect(end.demo.done).toBe(true)
    const tap = shots.findIndex(x => x.taps === 1)
    expect(shots[tap].hand).toBe('next')
    expect(shots[tap].demo.done).toBe(true)
    expect(shots[tap - 1].demo.done).toBe(false)
    expect(shots[tap - 1].demo.card).toHaveLength(HOLES)
  })

  it('every loop starts from the start, ends with the hand gone and nothing mid-move', () => {
    for (const st of GOLF_HOWTO) {
      expect({ ...st.start, card: [] }).toEqual(GOLF_START)
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect([end.demo.lifted, end.demo.pour]).toEqual([null, null])
    }
  })

  it('each still frame shows a moment the demo really reaches', () => {
    for (const st of GOLF_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(x => String(x.demo.s) === String(still.demo.s) && x.demo.strokes === still.demo.strokes
        && x.demo.lifted === still.demo.lifted && x.demo.holed === still.demo.holed && x.demo.done === still.demo.done
        && String(x.demo.card) === String(still.demo.card) && x.hand === still.hand)).toBe(true)
    }
  })
})
