import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { mirrorCell, rcOf, tapResult } from './pattern'
import { MIRROR, PATTERN_HOWTO, SCATTER } from './patternHowto'

// The demos must never show something the real game wouldn't: every tap is
// checked with Pattern's own tapResult, and the mirror really is a mirror.

describe("Pattern's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(PATTERN_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(PATTERN_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of PATTERN_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('the demo patterns are real ones: distinct pads on the grid, and the mirror holds', () => {
    for (const p of [SCATTER, MIRROR]) {
      expect(new Set(p.cells).size).toBe(p.cells.length)
      expect(p.cells.every(x => x >= 0 && x < p.n * p.n)).toBe(true)
    }
    // Reflect by hand: column c goes to n-1-c.
    const set = new Set(MIRROR.cells)
    for (const x of MIRROR.cells) { const [r, c] = rcOf(x, MIRROR.n); expect(set.has(r * MIRROR.n + (MIRROR.n - 1 - c))).toBe(true) }
    expect(MIRROR.shape).toEqual({ k: 'mirror', axis: 'v' })
  })

  it('every new pad is one tap on that pad, legal by the game, and the last one clears', () => {
    for (const st of PATTERN_HOWTO) {
      const shots = replay(st), p = st.start.pat
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.found.length === a.demo.found.length) { expect(b.demo.found).toEqual(a.demo.found); continue }
        const x = b.demo.found.at(-1)!
        expect(b.demo.found).toEqual([...a.demo.found, x])
        expect(b.taps, st.caption).toBe(a.taps + 1)
        expect(b.hand).toBe(`pad${x}`)
        // Pads are only tapped once the pattern has gone dark.
        expect(a.demo.lit).toBe(false)
        expect(tapResult(p, a.demo.found, x)).toBe(b.demo.found.length === p.cells.length ? 'clear' : 'found')
      }
      for (const x of shots) if (x.demo.cheer) expect([...x.demo.found].sort()).toEqual([...p.cells].sort())
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('the first step lights the pattern with the Show me button and taps no pad', () => {
    const [first] = PATTERN_HOWTO, shots = replay(first)
    expect(first.button).toBe(true)
    const on = shots.findIndex(x => x.demo.lit)
    expect(shots[on].hand).toBe('show')
    expect(shots[on].taps).toBe(shots[on - 1].taps + 1)
    expect(shots.at(-1)!.demo.lit).toBe(false)
    expect(shots.every(x => x.demo.found.length === 0)).toBe(true)
  })

  it('the tapping step finds the pads out of tune order and clears', () => {
    const end = replay(PATTERN_HOWTO[1]).at(-1)!
    expect(end.demo.cheer).toBe(true)
    expect(end.demo.found).not.toEqual([...SCATTER.cells].sort((a, b) => (a % 4) - (b % 4) || a - b))
  })

  it('the mirror step finds one half, then the line appears, then the reflections', () => {
    const st = PATTERN_HOWTO[2], shots = replay(st)
    expect(st.start.pat).toBe(MIRROR)
    const drawn = shots.findIndex(x => x.demo.shape)
    const before = shots[drawn].demo.found
    expect(before).toHaveLength(MIRROR.cells.length / 2)
    expect(before.every(x => rcOf(x, MIRROR.n)[1] < MIRROR.n / 2)).toBe(true)
    const after = shots.at(-1)!.demo.found.slice(before.length)
    expect(after).toEqual(before.map(x => mirrorCell(x, MIRROR.n, 'v')))
    expect(shots.slice(0, drawn).every(x => !x.demo.shape)).toBe(true)
    expect(shots.at(-1)!.demo.cheer).toBe(true)
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of PATTERN_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => x.demo.lit === s.lit && x.demo.shape === s.shape && x.demo.found.join() === s.found.join()), st.caption).toBe(true)
    }
  })
})
