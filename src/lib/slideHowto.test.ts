import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { doneRows, isSolved, lineToGap, slide, solvedBoard, SUMS } from './slide'
import { SLIDE_HOWTO, type SlideTarget } from './slideHowto'

// The demos must never show a slide the real game wouldn't make: every change
// of board is replayed against Slide's own rules.

const [LINE, GOAL, MATHS] = SLIDE_HOWTO
const key = (b: readonly number[]) => b.join(',')

/** Fewest moves from `start` to solved, counting one per tile moved, as the game does (Dijkstra; fine for 2×2). */
function fewest(start: readonly number[], n: number): number | null {
  const dist = new Map([[key(start), 0]]), todo: [number, number[]][] = [[0, [...start]]]
  while (todo.length) {
    todo.sort((p, q) => p[0] - q[0])
    const [d, b] = todo.shift()!
    if (d > dist.get(key(b))!) continue
    if (isSolved(b)) return d
    for (let pos = 0; pos < b.length; pos++) {
      const r = slide(b, n, pos)
      if (r && d + r.moved < (dist.get(key(r.board)) ?? Infinity)) { dist.set(key(r.board), d + r.moved); todo.push([d + r.moved, r.board]) }
    }
  }
  return null
}

/** Number of pairs of tiles out of order, read row by row with the gap left out. */
const inversions = (b: readonly number[]) => {
  const t = b.filter(Boolean)
  let k = 0
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i] > t[j]) k++
  return k
}

describe("Slide's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(SLIDE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SLIDE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SLIDE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses boards the real game never deals, and every one can be solved', () => {
    for (const st of SLIDE_HOWTO) {
      const b = st.start.board
      expect([...b].sort((p, q) => p - q)).toEqual([...solvedBoard(st.n)].sort((p, q) => p - q))
      expect(isSolved(b)).toBe(false)
      // Real boards are 3×3 to 5×5 with the gap bottom-right.
      expect(st.n < 3 || b.indexOf(0) !== b.length - 1, st.caption).toBe(true)
    }
    // 3 is an odd width, so a board can be solved exactly when its inversions are even.
    expect(LINE.n % 2).toBe(1)
    expect(inversions(LINE.start.board) % 2).toBe(0)
    for (const st of [GOAL, MATHS]) expect(fewest(st.start.board, st.n)).not.toBeNull()
  })

  it('every change of board is one legal slide, made by tapping the tile the game moves, counting one move per tile', () => {
    for (const st of SLIDE_HOWTO) {
      const shots = replay(st)
      let moves = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) { expect(b.demo.board).toBe(a.demo.board); continue }
        // Every tap is on a tile in line with the gap, so every tap moves something.
        const v = Number(b.hand!.slice(1)), pos = a.demo.board.indexOf(v)
        expect(v, st.caption).toBeGreaterThan(0)
        const r = slide(a.demo.board, st.n, pos), line = lineToGap(a.demo.board, st.n, pos)
        expect(r, `${st.caption}: tap ${v}`).not.toBeNull()
        expect(key(b.demo.board), `${st.caption}: tap ${v}`).toBe(key(r!.board))
        expect(b.demo.moved).toEqual(line!.cells.map(p => a.demo.board[p]))
        moves += r!.moved
        expect(b.demo.moves).toBe(moves)
      }
    }
  })

  it('every loop starts fresh and ends with the hand gone', () => {
    for (const st of SLIDE_HOWTO) {
      expect(st.start).toMatchObject({ moves: 0, moved: [], won: false, pi: 'focus' })
      expect(replay(st).at(-1)!.hand).toBeNull()
    }
  })

  it('the first step shows a single slide and a whole line, and finishes no row', () => {
    const shots = replay(LINE)
    const lengths = shots.filter((x, k) => k > 0 && x.taps > shots[k - 1].taps).map(x => x.demo.moved.length)
    expect(lengths).toContain(1)
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(2)
    // The game cheers a row that clicks into place; this demo draws no cheer, so none may.
    const before = doneRows(LINE.start.board, LINE.n)
    for (const x of shots) { expect(doneRows(x.demo.board, LINE.n)).toEqual(before); expect(x.demo.won).toBe(false) }
  })

  it('the 2×2 boards finish in the fewest moves, and the solve shows only when the board is in order', () => {
    for (const st of [GOAL, MATHS]) {
      const shots = replay(st), end = shots.at(-1)!.demo
      expect(st.n).toBe(2)
      expect(isSolved(end.board)).toBe(true)
      expect(end.moves).toBe(fewest(st.start.board, st.n))
      for (const x of shots) {
        expect(x.demo.won).toBe(isSolved(x.demo.board))
        expect(x.demo.pi === 'party').toBe(x.demo.won)
      }
    }
    expect(GOAL.sums).toBeUndefined()
  })

  it("the Maths step's tiles show real sums for their values, as the game picks them", () => {
    const sums = MATHS.sums!
    expect(sums).toHaveLength(MATHS.n * MATHS.n)
    for (let v = 1; v < sums.length; v++) expect(SUMS[v]).toContain(sums[v])
    expect(sums[3]).toBe('√9') // the sub line reads "√9 is tile 3"
  })

  it('each still frame is a board the replay reaches', () => {
    for (const st of SLIDE_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(x => key(x.demo.board) === key(still.demo.board) && x.demo.moves === still.demo.moves && key(x.demo.moved) === key(still.demo.moved)
        && x.demo.won === still.demo.won && (still.hand === null || x.hand === still.hand)), st.caption).toBe(true)
    }
    expect(stillShot(LINE).demo.moved.length).toBe(2)
    expect(stillShot(LINE).hand).toBe('t2' satisfies SlideTarget)
    expect(stillShot(GOAL).demo.won).toBe(true)
    expect(stillShot(MATHS).demo.won).toBe(true)
  })
})
