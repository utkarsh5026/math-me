import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { allMoves, apply, isSolved, loops, solvable, solve, swapsNeeded, swapsPerSlide } from './wrap'
import { arrowFor, N, WRAP_HOWTO } from './wrapHowto'

// The demos must never show a move the real game wouldn't allow: every change
// of tiles is replayed against Wrap's own rules and exact solver.

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((t, i) => t === b[i])

describe("Wrap's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(WRAP_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(WRAP_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of WRAP_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every change of tiles is exactly one legal slide, made by tapping the arrow the game takes for it', () => {
    for (const st of WRAP_HOWTO) {
      const shots = replay(st)
      let moves = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.tiles === a.demo.tiles) continue
        expect(b.taps, st.caption).toBe(a.taps + 1)
        const legal = allMoves(N).filter(m => arrowFor(m) === b.hand && same(apply(a.demo.tiles, N, m), b.demo.tiles))
        expect(legal, `${st.caption}: ${a.demo.tiles} -> ${b.demo.tiles}`).toHaveLength(1)
        expect(b.demo.slid).toEqual(legal[0])
        expect(b.demo.moves).toBe(++moves)
      }
    }
  })

  it('a speech bubble goes to the gumdrop that rode round the edge', () => {
    for (const st of WRAP_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k], m = b.demo.slid
        if (b.demo.tiles === a.demo.tiles || !b.demo.say || !m) continue
        const end = m.k > 0 ? N - 1 : 0, start = m.k > 0 ? 0 : N - 1
        const at = (t: readonly number[], i: number) => (m.axis === 'row' ? t[m.index * N + i] : t[i * N + m.index])
        expect(b.demo.say.tile).toBe(at(a.demo.tiles, end))
        expect(at(b.demo.tiles, start)).toBe(b.demo.say.tile)
      }
    }
  })

  it('every loop starts unsolved and unmoved, and ends with the hand gone and no one talking', () => {
    for (const st of WRAP_HOWTO) {
      expect(st.n).toBe(N)
      expect(isSolved(st.start.tiles)).toBe(false)
      expect(st.start.moves).toBe(0)
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.say).toBeNull()
    }
  })

  it('the first step shows both a row and a column sliding, each wrapping someone round', () => {
    const shots = replay(WRAP_HOWTO[0])
    const slides = shots.filter((x, k) => k > 0 && x.demo.tiles !== shots[k - 1].demo.tiles).map(x => x.demo.slid!)
    expect(new Set(slides.map(m => m.axis))).toEqual(new Set(['row', 'col']))
    expect(isSolved(shots.at(-1)!.demo.tiles)).toBe(false)
  })

  it('the goal step is solved in exactly par, and the stars and cheers come only once everyone is home', () => {
    const goal = WRAP_HOWTO[1]
    const par = solve(goal.start.tiles, N)!.par
    const shots = replay(goal)
    const end = shots.at(-1)!
    expect(end.demo.moves).toBe(par)
    expect(isSolved(end.demo.tiles)).toBe(true)
    for (const x of shots) {
      expect(x.demo.glow).toBe(isSolved(x.demo.tiles))
      expect(x.demo.gums === 'cheer').toBe(isSolved(x.demo.tiles))
      expect(x.demo.pi === 'cheer').toBe(isSolved(x.demo.tiles))
    }
  })

  it("the Can't-be-done step is truly impossible, for the reason it shows: an odd number of swaps", () => {
    const cant = WRAP_HOWTO[2]
    expect(cant.cant).toBe(true)
    const t = cant.start.tiles
    expect(solve(t, N)).toBeNull()
    expect(solvable(t, N)).toBe(false)
    expect(loops(t)).toEqual([[0, 1]]) // the reveal draws one loop of 2
    expect(swapsNeeded(t)).toBe(1)
    expect(swapsPerSlide(N) % 2).toBe(0) // "every 3×3 slide adds 2 swaps"
    expect(replay(cant).every(x => x.demo.moves === 0)).toBe(true)
    expect(replay(cant).at(-1)!.demo.cant).toBe('right')
  })

  it('each still frame shows a board the replay really reaches', () => {
    for (const st of WRAP_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => same(x.demo.tiles, s.tiles) && x.demo.moves === s.moves)).toBe(true)
    }
    expect(stillShot(WRAP_HOWTO[1]).demo.glow).toBe(true)
    expect(stillShot(WRAP_HOWTO[2]).demo.cant).toBe('right')
  })
})
