import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { degrees, groups, MAX, netOf, solve, solved } from './bridges'
import { BRIDGES_HOWTO, isleT, type BridgesStep } from './bridgesHowto'

/** Replays a step, checking that every change is one drag the game would take, and lists what each drag did. */
function walk(st: BridgesStep) {
  const net = netOf(st.board.isles), shots = replay(st), moves: ('one' | 'two' | 'blocked')[] = []
  let runs = 0
  for (let n = 1; n < shots.length; n++) {
    const a = shots[n - 1].demo, z = shots[n].demo, tapped = shots[n].taps - shots[n - 1].taps
    if (a.held === null && z.held !== null) { expect(tapped).toBe(1); expect(shots[n].hand).toBe(isleT(z.held)) } else expect(tapped).toBe(0)
    if (z.over !== null) expect(shots[n].hand).toBe(isleT(z.over))
    const changed = z.v.flatMap((x, k) => (x !== a.v[k] ? [k] : []))
    expect(z.won, st.caption).toBe(solved(net, z.v))
    expect(z.pi === 'party').toBe(z.won)
    // Nothing ever breaks a rule: at most two side by side, no crossing, no number passed.
    expect(z.v.every((x, k) => x <= MAX && (!x || net.cross[k].every(o => !z.v[o])))).toBe(true)
    expect(degrees(net, z.v).every((d, i) => d <= st.board.isles[i][2])).toBe(true)
    if (a.held === null || z.held === a.held) { expect(changed).toEqual([]); continue }
    // The finger lifts, or goes on from the island it has reached: one gap between the two gets one more bridge, or something is in the way.
    const k = net.gaps.findIndex(g => g.includes(a.held!) && g.includes(a.over!))
    if (z.held !== null) { expect(z.held).toBe(a.over); runs++ }
    expect(k, 'only neighbours can be joined').toBeGreaterThanOrEqual(0)
    if (changed.length) {
      expect(changed).toEqual([k])
      expect(z.v[k]).toBe(a.v[k] + 1)
      expect(z.from[k]).toBe(a.held)
      moves.push(z.v[k] === 2 ? 'two' : 'one')
    } else {
      expect(net.cross[k]).toContain(z.blocked)
      expect(z.v[z.blocked!]).toBeGreaterThan(0)
      expect(z.pi).toBe('oops')
      moves.push('blocked')
    }
  }
  return { net, shots, moves, runs }
}

describe("Bridges' How to play", () => {
  it('follows the house rules, on tiny boards with one answer each', () => {
    expect(BRIDGES_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(BRIDGES_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of BRIDGES_HOWTO) {
      expect(stepProblems(st), st.caption).toEqual([])
      expect(solve(netOf(st.board.isles)).count, st.caption).toBe(1)
      expect(st.board.isles.length).toBeLessThan(7)
      expect(st.board.isles.every(([r, c]) => r < st.board.h && c < st.board.w)).toBe(true)
    }
  })

  it('every drag is one legal move, and shows what its caption says', () => {
    expect(BRIDGES_HOWTO.map(st => walk(st).moves)).toEqual([['one'], ['one', 'two'], ['one', 'blocked', 'one', 'one'], ['one']])
  })

  it('one drag goes on through several islands', () => {
    expect(BRIDGES_HOWTO.map(st => walk(st).runs)).toEqual([0, 0, 1, 0])
  })

  it('the last bridge joins two groups into one', () => {
    const { net, shots } = walk(BRIDGES_HOWTO[3])
    expect(new Set(groups(net, shots[0].demo.v)).size).toBe(2)
    expect(shots.at(-1)!.demo.won).toBe(true)
  })

  it('starts and ends with nothing held and the hand gone', () => {
    for (const st of BRIDGES_HOWTO) for (const s of [replay(st)[0], replay(st).at(-1)!]) {
      expect(s.hand).toBeNull()
      expect([s.demo.held, s.demo.over]).toEqual([null, null])
    }
  })

  it('each still is a moment the demo really reaches', () => {
    for (const st of BRIDGES_HOWTO) {
      const still = stillShot(st)
      const seen = replay(st).map(x => ({ demo: x.demo, hand: still.hand && x.hand }))
      expect(seen, st.caption).toContainEqual({ demo: still.demo, hand: still.hand })
    }
  })
})
