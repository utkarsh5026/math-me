import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { DIRS, emptyWalls, RULES, slide, solve, stops, trace } from './robots'
import { GOAL_START, GOAL_TARGET, N, PAST_START, PAST_TARGET, ROBOTS_HOWTO, robotsScript, type RobotsDemo } from './robotsHowto'

// The demos must never show a move the real game wouldn't allow: every slide
// is replayed against Robots' own rules and solver.

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i])
const at = (pos: readonly number[]): RobotsDemo => ({ pos, sel: 0, moves: 0, cells: 0, won: false, pi: 'focus' })

describe("Robots' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(ROBOTS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(ROBOTS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of ROBOTS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses boards smaller than the easiest real level', () => {
    for (const st of ROBOTS_HOWTO) {
      expect(st.n).toBe(N)
      expect(st.n).toBeLessThan(RULES.Easy.n)
      expect(st.walls).toHaveLength(st.n * st.n)
    }
  })

  it('every slide is one legal move of the picked robot, made by tapping its glowing spot', () => {
    for (const st of ROBOTS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k], tapped = b.taps === a.taps + 1
        expect(b.taps - a.taps).toBeLessThanOrEqual(1)
        expect(b.demo.pos).toHaveLength(a.demo.pos.length)
        const moved = b.demo.pos.map((p, i) => (p !== a.demo.pos[i] ? i : -1)).filter(i => i >= 0)
        if (moved.length) {
          // Only the picked robot moves, to a cell where the real rules stop it, and the hand tapped that spot.
          expect(moved, st.caption).toEqual([a.demo.sel])
          const i = moved[0], to = b.demo.pos[i]
          const legal = [0, 1, 2, 3].filter(d => slide(st.n, st.walls, a.demo.pos, i, d) === to && to !== a.demo.pos[i])
          expect(legal, `${st.caption}: robot ${i} to ${to}`).toHaveLength(1)
          expect(stops(st.n, st.walls, a.demo.pos, i).map(s => s.to)).toContain(to)
          expect(tapped).toBe(true)
          expect(b.hand).toBe(`c${to}`)
          expect(b.demo.moves).toBe(a.demo.moves + 1)
          // The slide's length is the cells it really crossed.
          expect(b.demo.cells).toBe(trace(st.n, st.walls, a.demo.pos, i, legal[0]).path.length - 1)
          expect(a.demo.won).toBe(false)
        } else {
          expect(b.demo.moves).toBe(a.demo.moves)
        }
        // A robot is picked only by tapping it.
        if (b.demo.sel !== a.demo.sel || (tapped && !moved.length)) {
          expect(tapped).toBe(true)
          expect(b.hand).toBe(`r${b.demo.sel}`)
          expect(moved).toEqual([])
        }
        // The cheer comes on only when Zip is really on the star.
        expect(b.demo.won).toBe(st.target !== null && b.demo.pos[0] === st.target)
        expect(b.demo.pi === 'party').toBe(b.demo.won)
      }
    }
  })

  it('every loop starts with Zip picked and nothing moved, and ends with the hand gone', () => {
    for (const st of ROBOTS_HOWTO) {
      expect(st.start.sel).toBe(0)
      expect(st.start.moves).toBe(0)
      expect(st.start.won).toBe(false)
      expect(new Set(st.start.pos).size).toBe(st.start.pos.length)
      if (st.target !== null) expect(st.start.pos).not.toContain(st.target)
      expect(replay(st).at(-1)!.hand).toBeNull()
    }
  })

  it('the first step picks two robots and shows a stop against a robot and a stop against a wall', () => {
    const [first] = ROBOTS_HOWTO
    const shots = replay(first)
    expect(new Set(shots.filter((x, k) => k && x.taps > shots[k - 1].taps && x.hand?.startsWith('r')).map(x => x.hand))).toEqual(new Set(['r0', 'r1']))
    const slides = shots.flatMap((b, k) => {
      const a = shots[k - 1]
      if (!a) return []
      const i = b.demo.pos.findIndex((p, j) => p !== a.demo.pos[j])
      if (i < 0) return []
      const d = [0, 1, 2, 3].find(d => slide(first.n, first.walls, a.demo.pos, i, d) === b.demo.pos[i])!
      const to = b.demo.pos[i], D = DIRS[d], next = to + D.dr * first.n + D.dc
      return [{ wall: (first.walls[to] & D.bit) !== 0, robot: !(first.walls[to] & D.bit) && b.demo.pos.includes(next) }]
    })
    expect(slides).toEqual([{ wall: false, robot: true }, { wall: true, robot: false }])
  })

  it('the goal step is solved in exactly par, by Zip alone', () => {
    const goal = ROBOTS_HOWTO[1]
    expect(goal.score).toBe(true)
    expect(goal.start.pos).toEqual(GOAL_START)
    const par = solve(goal.n, goal.walls, GOAL_START, GOAL_TARGET)!.par
    const end = replay(goal).at(-1)!.demo
    expect(end.won).toBe(true)
    expect(end.pos[0]).toBe(GOAL_TARGET)
    expect(end.moves).toBe(par)
    expect(par).toBe(2)
  })

  it('the open-space step really slides Zip over the star without stopping, on a board that can be solved', () => {
    const past = ROBOTS_HOWTO[2]
    expect(past.start.pos).toEqual(PAST_START)
    const shots = replay(past), end = shots.at(-1)!.demo
    // One slide: Zip passes the star and stops beyond it.
    expect(end.moves).toBe(1)
    expect(end.won).toBe(false)
    expect(end.pos[0]).not.toBe(PAST_TARGET)
    const d = [0, 1, 2, 3].find(d => slide(past.n, past.walls, PAST_START, 0, d) === end.pos[0])!
    expect(trace(past.n, past.walls, PAST_START, 0, d).path.map(s => s.cell)).toContain(PAST_TARGET)
    // Zip can never stop on the star by itself (it's in open space), but with Bop's help it can.
    expect(solve(past.n, past.walls, PAST_START, PAST_TARGET, true)).toBeNull()
    expect(solve(past.n, past.walls, PAST_START, PAST_TARGET)).not.toBeNull()
  })

  it('each still frame is a board the replay reaches', () => {
    for (const st of ROBOTS_HOWTO) {
      const s = stillShot(st)
      const seen = replay(st).some(x => same(x.demo.pos, s.demo.pos) && x.demo.sel === s.demo.sel && x.demo.moves === s.demo.moves && x.demo.won === s.demo.won && (s.hand === null || x.hand === s.hand))
      expect(seen, st.caption).toBe(true)
    }
    expect(stillShot(ROBOTS_HOWTO[1]).demo.won).toBe(true)
  })

  it("won't write a demo that breaks the rules", () => {
    const open = emptyWalls(N)
    // Stopping in open space, a robot that isn't there, or a move after Zip is home.
    expect(() => robotsScript(N, open, null, at([0, 3])).slide(1)).toThrow()
    expect(() => robotsScript(N, open, null, at([0, 3])).pick(2)).toThrow()
    expect(() => robotsScript(N, open, 2, at([0, 3])).slide(2).slide(12)).toThrow()
  })
})
