import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { into, MOVES } from './pour'
import { cafeStep, solveShift, type CafeMove } from './pourCafe'
import { CAFE_HOWTO, CAFE_START, type CafeTarget } from './pourCafeHowto'

// The demos must never show a move the real Café wouldn't allow: every change
// of amounts or of the queue is replayed against the Café's own rules.

/** Where the hand has to tap to make this move with jug `m.i` already picked up. */
const tapFor = (m: CafeMove): CafeTarget =>
  m.k === 'serve' ? 'guest' : m.k === 'fill' ? 'faucet' : m.k === 'empty' ? 'sink' : `jug${into(m)}` as CafeTarget
const ALL: CafeMove[] = [...MOVES, { k: 'serve', i: 0 }, { k: 'serve', i: 1 }]

describe("the Café's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CAFE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CAFE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CAFE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every move in every demo is a legal Café move, tapped the way the game takes it', () => {
    for (const st of CAFE_HOWTO) {
      const shots = replay(st), sh = { caps: st.caps, orders: st.orders }
      let moves = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (b.s === a.s && b.served === a.served) continue
        expect(shots[k].taps, st.caption).toBe(shots[k - 1].taps + 1)
        expect(a.lifted, st.caption).not.toBeNull()
        const legal = ALL.filter(m => m.i === a.lifted && tapFor(m) === shots[k].hand
          && JSON.stringify(cafeStep(sh, { s: a.s, served: a.served }, m)) === JSON.stringify({ s: b.s, served: b.served }))
        expect(legal, `${st.caption}: ${a.s}/${a.served} -> ${b.s}/${b.served}`).toHaveLength(1)
        const m = legal[0]
        if (m.k === 'serve') {
          expect(b.serving).toBe(m.i)
          expect(b.happy).toBe(a.served) // the customer at the front sips
          expect(b.moves).toBe(moves) // serving is free
        } else {
          if (m.k === 'pour') expect(b.pour).toBe(m.i)
          expect(b.moves).toBe(++moves)
        }
        expect(b.lifted).toBeNull()
      }
    }
  })

  it('a jug is only picked up by tapping it', () => {
    for (const st of CAFE_HOWTO) {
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

  it('every loop starts empty and ends with every customer served, the hand gone and nothing mid-move', () => {
    for (const st of CAFE_HOWTO) {
      expect(st.start).toEqual(CAFE_START)
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.served).toBe(st.orders.length)
      expect([end.demo.lifted, end.demo.pour, end.demo.serving, end.demo.happy]).toEqual([null, null, null, null])
    }
  })

  it('the shift step is played in exactly par, and the stars come only when every customer is served', () => {
    const shift = CAFE_HOWTO[1], shots = replay(shift)
    const par = solveShift({ caps: shift.caps, orders: shift.orders })!.par
    expect(shots.at(-1)!.demo.moves).toBe(par)
    for (const x of shots) expect(x.demo.glow).toBe(x.demo.served === shift.orders.length)
    // Water left over after one serve goes to the next customer: a serve with the other jug still holding water.
    expect(shots.some((x, k) => k > 0 && x.demo.served > shots[k - 1].demo.served && x.demo.s.some(v => v > 0))).toBe(true)
  })

  it('each still frame shows a board the demo really reaches', () => {
    for (const st of CAFE_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(x => String(x.demo.s) === String(still.demo.s) && x.demo.moves === still.demo.moves
        && x.demo.lifted === still.demo.lifted && x.hand === still.hand)).toBe(true)
    }
  })
})
