import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { KINDS, MOVES, playOut, RULES, solve, stepTo, turn, WAIT, walk } from './chaser'
import { CHASER_HOWTO, chaserScript, HOWTOS, N, OPEN, TRAP, TRAP_START, type ChaserDemo } from './chaserHowto'

// The demos must never show a move the real game wouldn't make: every tap is
// replayed through Chaser's own turn(), and the par shown is the solver's.

/** Every step of every monster's sheet. */
const ALL = Object.values(HOWTOS).flat()

const at = (you: number, pi: number): ChaserDemo => ({ you, pi, path: [pi], moves: 0, bump: null, won: false, mood: 'smug', beat: 0 })

describe("Chaser's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(HOWTOS.pi).toBe(CHASER_HOWTO)
    for (const k of KINDS) {
      expect(HOWTOS[k].length).toBeGreaterThanOrEqual(STEP_RANGE[0])
      expect(HOWTOS[k].length).toBeLessThanOrEqual(STEP_RANGE[1])
      for (const st of HOWTOS[k]) expect(st.maze.kind ?? 'pi').toBe(k)
    }
    for (const st of ALL) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses trays no bigger than the smallest real level', () => {
    for (const st of ALL) {
      expect(st.maze.n).toBe(N)
      expect(st.maze.n).toBeLessThanOrEqual(RULES.Learn.n)
      expect(st.maze.walls).toHaveLength(N * N)
    }
  })

  it('every tap is one real move: the hand taps the cell you step to, and Pi goes where the rules send it', () => {
    for (const st of ALL) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        expect(b.taps - a.taps).toBeLessThanOrEqual(1)
        if (b.taps === a.taps) {
          // Nothing moves without a tap.
          expect([b.demo.you, b.demo.pi, b.demo.moves]).toEqual([a.demo.you, a.demo.pi, a.demo.moves])
          continue
        }
        const move = MOVES.find(m => (m === WAIT ? a.demo.you : stepTo(N, a.demo.you, m)) === Number(b.hand!.slice(1)))
        expect(move, st.caption).toBeDefined()
        const t = turn(st.maze, a.demo.you, a.demo.pi, move!, a.demo.beat)
        expect(['play', 'won']).toContain(t.out)
        expect(b.demo).toMatchObject({ you: t.you, pi: t.pi, path: t.path, moves: a.demo.moves + 1, bump: t.bumps[0] ?? null, won: t.out === 'won', beat: t.beat })
        expect(b.demo.mood).toBe(t.out === 'won' ? 'impressed' : t.bumps.length ? 'oops' : 'smug')
        expect(a.demo.won).toBe(false)
      }
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('step 1 shows Pi hopping sideways first, then down', () => {
    const last = replay(CHASER_HOWTO[0]).at(-1)!.demo
    expect(last.path).toEqual([0, 1, 5])
    expect(last.moves).toBe(1)
  })

  it('on the trap tray, walking straight down is caught, and the demo route is the shortest', () => {
    const m = TRAP, { you, pi } = TRAP_START
    expect(turn(m, you, pi, 2).out).toBe('caught')
    expect(walk(m, you, m.exit)).toBe(2)
    const sol = solve(m, you, pi)!
    const demo = [...CHASER_HOWTO[1].frames, ...CHASER_HOWTO[2].frames].filter(f => f.tap).length
    expect(sol.par).toBe(4)
    expect(demo).toBe(sol.par)
    expect(CHASER_HOWTO[2].par).toBe(sol.par)
    // Pi gets stuck on the stick on both of the first two moves.
    const turns = playOut(m, you, pi, [1, 2, 3, 2])!
    expect(turns.map(t => t.bumps.length > 0)).toEqual([true, true, false, false])
    expect(turns.at(-1)!.out).toBe('won')
  })

  it('step 3 carries on from where step 2 stopped, and ends escaped', () => {
    const end2 = replay(CHASER_HOWTO[1]).at(-1)!.demo, s3 = CHASER_HOWTO[2]
    expect([s3.start.you, s3.start.pi, s3.start.moves]).toEqual([end2.you, end2.pi, end2.moves])
    expect(replay(s3).at(-1)!.demo.won).toBe(true)
  })

  it("each new monster's sheet shows its move, then an escape in par", () => {
    const did = (k: (typeof KINDS)[number], i: number) => replay(HOWTOS[k][i]).filter((x, j, a) => j && x.taps > a[j - 1].taps).map(x => x.demo)
    // Gobb rolls the whole bottom row and passes you; Boing leaps and Floss floats over the stick between 8 and 9.
    expect(did('gobb', 0)[0].path).toEqual([12, 15])
    expect(did('boing', 0)[0].path).toEqual([8, 10, 10])
    expect(did('floss', 0)[0].path).toEqual([8, 9])
    for (const k of ['boing', 'floss'] as const) expect(HOWTOS[k][0].maze.walls[8] & 2).toBe(2)
    // Gumbo: one hop, two, three (into a stick), a nap; its second step carries on from its first.
    expect(did('gumbo', 0).map(d => d.path.length - 1)).toEqual([1, 2, 3])
    expect(did('gumbo', 1)[0].path).toHaveLength(1)
    for (const k of KINDS.slice(1)) {
      const st = HOWTOS[k][1], from = k === 'gumbo' ? HOWTOS[k][0].start : st.start
      expect(solve(st.maze, from.you, from.pi, from.beat)!.par, k).toBe(st.par)
      expect(did(k, 1).at(-1), k).toMatchObject({ moves: st.par, won: true })
    }
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of ALL) {
      const still = stillShot(st), shots = replay(st)
      const fields = Object.keys(st.still).filter(k => k !== 'hand') as (keyof ChaserDemo)[]
      expect(shots.some(s => fields.every(f => JSON.stringify(s.demo[f]) === JSON.stringify(still.demo[f])) && s.hand === st.still.hand), st.caption).toBe(true)
    }
  })

  it('a wait taps your own square, and Pi still hops', () => {
    const s = chaserScript(OPEN, at(14, 0)).move(WAIT)
    expect(s.frames[0].hand).toBe('c14')
    expect(s.frames[1].set).toMatchObject({ you: 14, pi: 2, path: [0, 1, 2], moves: 1 })
  })

  it('the script refuses a move into a wall, into Pi or out of a finished board', () => {
    expect(() => chaserScript(OPEN, at(0, 15)).move(0)).toThrow()
    expect(() => chaserScript(OPEN, at(1, 0)).move(3)).toThrow()
    expect(() => chaserScript(TRAP, at(8, 1)).move(2).move(0)).toThrow()
  })
})
