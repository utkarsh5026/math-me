import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { gcdOf, hasTarget, into, movesFor, pairCan, solve, step, type Move } from './pour'
import { POUR_HOWTO, type PourTarget } from './pourHowto'

// The demos must never show a move the real game wouldn't allow: every change
// of amounts is replayed against Pour's own rules and solver.

/** Where the hand has to tap to make this move with the jug `m.i` already picked up. */
const tapFor = (m: Move): PourTarget => (m.k === 'fill' ? 'faucet' : m.k === 'empty' ? 'sink' : `jug${into(m)}` as PourTarget)
const empty = (caps: readonly number[]) => caps.map(() => 0)

describe("Pour's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(POUR_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(POUR_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of POUR_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every move in every demo is a legal Pour move, tapped the way the game takes it', () => {
    for (const st of POUR_HOWTO) {
      const shots = replay(st)
      let moves = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.s === a.demo.s) continue
        // The amounts changed: it was a tap, on a picked-up jug, and exactly one real move explains it.
        expect(b.taps, st.caption).toBe(a.taps + 1)
        expect(a.demo.lifted, st.caption).not.toBeNull()
        const legal = movesFor(st.caps.length).filter(m => m.i === a.demo.lifted && tapFor(m) === b.hand && String(step(st.caps, a.demo.s, m)) === String(b.demo.s))
        expect(legal, `${st.caption}: ${a.demo.s} -> ${b.demo.s}`).toHaveLength(1)
        // A pour tips the jug it came from toward the jug it went into.
        if (legal[0].k === 'pour') { expect(b.demo.pour).toBe(legal[0].i); expect(b.demo.to).toBe(into(legal[0])) }
        expect(b.demo.lifted).toBeNull()
        expect(b.demo.moves).toBe(++moves)
      }
    }
  })

  it('a jug is only picked up by tapping it', () => {
    for (const st of POUR_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.lifted !== null && b.demo.lifted !== a.demo.lifted) {
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`jug${b.demo.lifted}`)
        }
      }
    }
  })

  it('every loop starts on empty jugs and ends with the hand gone and nothing picked up', () => {
    for (const st of POUR_HOWTO) {
      expect(st.start.s).toEqual(empty(st.caps))
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.lifted).toBeNull()
      expect(end.demo.pour).toBeNull()
      expect(end.demo.to).toBeNull()
    }
  })

  it('the first step shows all three kinds of move, with the sink on screen', () => {
    const [first] = POUR_HOWTO
    expect(first.sink).toBe(true)
    const tapped = new Set(replay(first).map(x => x.hand))
    for (const t of ['faucet', 'sink', 'jug0', 'jug1'] as const) expect(tapped.has(t)).toBe(true)
  })

  it('the goal step is solved in exactly par, and the glow comes on only when the target is made', () => {
    const goal = POUR_HOWTO[1]
    const par = solve(goal.caps, empty(goal.caps), goal.target!)!.length
    const shots = replay(goal)
    const end = shots.at(-1)!
    expect(end.demo.moves).toBe(par)
    expect(hasTarget(end.demo.s, goal.target!)).toBe(true)
    for (const x of shots) expect(x.demo.glow).toBe(hasTarget(x.demo.s, goal.target!))
  })

  it("the Can't-be-done step is truly impossible, for the reason it shows: the gcd", () => {
    const cant = POUR_HOWTO[2]
    expect(cant.cant).toBe(true)
    expect(solve(cant.caps, empty(cant.caps), cant.target!)).toBeNull()
    expect(cant.target! % gcdOf(cant.caps)).not.toBe(0)
    expect(gcdOf(cant.caps)).toBe(2) // the reveal says "only even amounts"
    expect(replay(cant).at(-1)!.demo.cant).toBe('right')
  })

  it('each still frame shows a reachable board that explains its step', () => {
    for (const st of POUR_HOWTO) {
      const s = stillShot(st).demo.s
      expect(s).toHaveLength(st.caps.length)
      s.forEach((v, i) => expect(v).toBeLessThanOrEqual(st.caps[i]))
      expect(replay(st).some(x => String(x.demo.s) === String(s))).toBe(true)
    }
    expect(stillShot(POUR_HOWTO[1]).demo.glow).toBe(true)
    expect(stillShot(POUR_HOWTO[2]).demo.cant).toBe('right')
  })

  it('the Trio step is a real Trio board: three jugs, no pair can do it, solved in par with a pour that skips a jug', () => {
    const trio = POUR_HOWTO[3]
    expect(trio.caps).toHaveLength(3)
    const [a, b, c] = trio.caps, t = trio.target!
    expect([pairCan(a, b, t), pairCan(a, c, t), pairCan(b, c, t)]).toEqual([false, false, false])
    const shots = replay(trio), end = shots.at(-1)!
    expect(end.demo.moves).toBe(solve(trio.caps, empty(trio.caps), t)!.length)
    expect(hasTarget(end.demo.s, t)).toBe(true)
    for (const x of shots) expect(x.demo.glow).toBe(hasTarget(x.demo.s, t))
    // "Any jug into any other": some pour goes past the jug in the middle.
    expect(shots.some(x => x.demo.pour !== null && Math.abs(x.demo.pour - x.demo.to!) === 2)).toBe(true)
  })
})
