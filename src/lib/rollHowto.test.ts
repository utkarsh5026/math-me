import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE, type Shot } from './howto'
import { atGoal, checks, distance, far, ID, mul, ORIENTATIONS, parityAllows, roll, sameOrientation, solve, top, transpose, turnParity, type Pos } from './roll'
import { die, ROLL_HOWTO, type RollDemo, type RollTarget } from './rollHowto'

// The demos must never show a roll the real game wouldn't make: every move of
// the die is replayed against Roll's own rules, solver and parity rule.

const [MOVES, GOAL, CANT] = ROLL_HOWTO
const samePos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y && sameOrientation(a.R, b.R)
/** The square the hand presses to roll the die from `p` (the landing square). */
const square = (n: number, p: Pos): RollTarget => `c${p.y * n + p.x}`

describe("Roll's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(ROLL_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(ROLL_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of ROLL_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses tiny boards, smaller than any real level, with the die upright and no walls', () => {
    for (const st of ROLL_HOWTO) {
      expect(st.board.n).toBe(3)
      expect(st.board.walls).toEqual([])
      expect(samePos(st.board.start, { x: 0, y: 0, R: ID })).toBe(true)
      expect(st.board.par).toBe(solve(st.board, st.board.start)?.length ?? null)
    }
  })

  it('every move in every demo is one legal roll: press the square it lands on, then let go', () => {
    for (const st of ROLL_HOWTO) {
      const shots = replay(st), n = st.board.n
      let moves = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.preview !== a.demo.preview && b.demo.preview !== null) {
          // A press: a tap on the square next to the die where the real roll would land.
          const lands = roll(st.board, a.demo.at, b.demo.preview)
          expect(lands, st.caption).not.toBeNull()
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(square(n, lands!))
          expect(b.demo.at).toBe(a.demo.at)
        }
        if (b.demo.at !== a.demo.at) {
          // Letting go rolls the die exactly where the press showed, as one move.
          expect(a.demo.preview, st.caption).not.toBeNull()
          expect(samePos(b.demo.at, roll(st.board, a.demo.at, a.demo.preview!)!), `${st.caption}: roll ${a.demo.preview}`).toBe(true)
          expect(b.taps).toBe(a.taps)
          expect(b.hand).toBe(a.hand)
          expect(b.demo.preview).toBeNull()
          expect(b.demo.moves).toBe(++moves)
        } else {
          expect(b.demo.moves).toBe(a.demo.moves)
        }
        // A press is only ever let go by rolling: the ghost die never just vanishes.
        if (a.demo.preview !== null && b.demo.preview === null) expect(b.demo.at).not.toBe(a.demo.at)
      }
    }
  })

  it('every loop starts on the board’s start and ends with the hand gone and nothing pressed', () => {
    for (const st of ROLL_HOWTO) {
      expect(samePos(st.start.at, st.board.start)).toBe(true)
      expect(st.start).toMatchObject({ preview: null, moves: 0, won: false, cant: 'idle' })
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.preview).toBeNull()
      // The die jumps back to start for the next loop. One square away, the stage would draw that jump as a roll.
      expect(distance(end.demo.at, st.board.start)).not.toBe(1)
    }
  })

  it('the first step rolls three ways, a new number comes up each time, and the board could be solved', () => {
    const shots = replay(MOVES)
    const rolled = shots.filter((x, k) => k > 0 && x.demo.at !== shots[k - 1].demo.at)
    expect(new Set(shots.map(x => x.demo.preview).filter(Boolean)).size).toBe(3)
    const tops = [MOVES.start.at, ...rolled.map(x => x.demo.at)].map(p => top(p.R))
    tops.slice(1).forEach((t, i) => expect(t).not.toBe(tops[i]))
    expect(MOVES.board.par).not.toBeNull()
    expect(shots.some(x => x.demo.won || atGoal(x.demo.at, MOVES.board.goal))).toBe(false)
  })

  it('the goal step lands home in exactly par, and the cheer comes only when all three ticks are on', () => {
    const shots = replay(GOAL), end = shots.at(-1)!.demo
    expect(GOAL.par).toBe(true)
    expect(end.moves).toBe(solve(GOAL.board, GOAL.board.start)!.length)
    expect(end.moves).toBe(GOAL.board.par)
    expect(checks(end.at, GOAL.board.goal)).toEqual({ square: true, top: true, far: true })
    for (const x of shots) {
      expect(x.demo.won).toBe(atGoal(x.demo.at, GOAL.board.goal))
      expect(x.demo.pi === 'cheer').toBe(x.demo.won)
    }
    // Both numbers matter: the goal isn't just the die rolled straight there.
    expect(top(GOAL.board.goal.R)).not.toBe(1)
  })

  it('no other step ever wins or cheers', () => {
    for (const st of [MOVES, CANT]) for (const x of replay(st)) { expect(x.demo.won).toBe(false); expect(x.demo.pi).not.toBe('cheer') }
  })

  it("the Can't-be-done step is truly impossible, for the reason its reveal shows", () => {
    const b = CANT.board
    expect(CANT.cant).toBe(true)
    expect(b.par).toBeNull()
    expect(solve(b, b.start)).toBeNull()
    expect(parityAllows(b.start, b.goal)).toBe(false)
    // Like a real impossible board, the goal is at least two squares away.
    expect(distance(b.start, b.goal)).toBeGreaterThanOrEqual(2)
    // The reveal's two counts: one odd, one even.
    expect(distance(b.start, b.goal) % 2).toBe(1)
    expect(turnParity(mul(b.goal.R, transpose(b.start.R)))).toBe(0)
    // The claim comes after an even number of rolls, so both counts still hold from where the die stands.
    const shots = replay(CANT)
    const claim = shots.findIndex(x => x.demo.cant === 'right')
    const before = shots[claim - 1]
    expect(before.demo.moves % 2).toBe(0)
    expect(distance(before.demo.at, b.goal) % 2).toBe(distance(b.start, b.goal) % 2)
    expect(turnParity(mul(b.goal.R, transpose(before.demo.at.R)))).toBe(turnParity(mul(b.goal.R, transpose(b.start.R))))
    expect(shots[claim].hand).toBe('cant')
    expect(shots[claim].taps).toBe(before.taps + 1)
    expect(shots.at(-1)!.demo).toMatchObject({ cant: 'right', pi: 'aha' })
    for (const st of [MOVES, GOAL]) expect(replay(st).every(x => x.demo.cant === 'idle')).toBe(true)
  })

  it('each still frame is a moment the replay reaches, and explains its step', () => {
    const key = (s: Shot<RollDemo, RollTarget>) => JSON.stringify({ ...s.demo, at: [s.demo.at.x, s.demo.at.y, s.demo.at.R], hand: s.hand })
    for (const st of ROLL_HOWTO) {
      const still = stillShot(st), shots = replay(st)
      expect(shots.some(x => key({ ...x, hand: still.hand ?? x.hand }) === key(still)), st.caption).toBe(true)
    }
    expect(stillShot(MOVES).demo.preview).not.toBeNull()
    expect(stillShot(GOAL).demo.won).toBe(true)
    expect(stillShot(CANT).demo.cant).toBe('right')
  })

  it('places a die by its top and far numbers, and refuses a die that cannot exist', () => {
    expect(samePos(die(0, 0, 1, 5), { x: 0, y: 0, R: ID })).toBe(true)
    expect(() => die(0, 0, 1, 6)).toThrow()
    for (const R of ORIENTATIONS) expect(sameOrientation(die(0, 0, top(R), far(R)).R, R)).toBe(true)
  })
})
