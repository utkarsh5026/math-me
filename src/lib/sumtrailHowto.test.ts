import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { hits, N, RANGE, step, trailSum, xpForTrail } from './sumtrail'
import { DEMO_BOARD, DEMO_N, demoSum, SUMTRAIL_HOWTO, type SumTrailDemo } from './sumtrailHowto'

// The demos must never show a move the real game wouldn't allow: every number
// the hand reaches goes through the game's drawing rule, every lift is checked
// against the game's own hit rule and XP, and every target the demo shows can
// really be made on its board, with no single number giving it away.

// Independent brute force: row/column arithmetic, every trail of two or more cells.
const near = (a: number, b: number) =>
  a !== b && Math.abs(Math.floor(a / DEMO_N) - Math.floor(b / DEMO_N)) <= 1 && Math.abs((a % DEMO_N) - (b % DEMO_N)) <= 1
function canMake(board: number[], target: number): boolean {
  const used = new Set<number>()
  const walk = (cell: number, len: number, total: number): boolean => {
    if (len >= 2 && total === target) return true
    if (total >= target) return false
    used.add(cell)
    for (let j = 0; j < board.length; j++) if (!used.has(j) && near(cell, j) && walk(j, len + 1, total + board[j])) { used.delete(cell); return true }
    used.delete(cell)
    return false
  }
  return board.some((v, i) => walk(i, 1, v))
}
const fair = (d: SumTrailDemo) => {
  expect(canMake(d.board, d.target), `${d.target} on [${d.board}]`).toBe(true)
  expect(d.board).not.toContain(d.target)
}

describe("Sum Trail's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(SUMTRAIL_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SUMTRAIL_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SUMTRAIL_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a board smaller than the real one, with numbers the easiest level deals', () => {
    expect(DEMO_N).toBeLessThan(N)
    expect(DEMO_BOARD).toHaveLength(DEMO_N * DEMO_N)
    for (const v of DEMO_BOARD) { expect(v).toBeGreaterThanOrEqual(RANGE.small[0]); expect(v).toBeLessThanOrEqual(RANGE.small[1]) }
  })

  it('every target shown can be made, and no single number equals it', () => {
    for (const st of SUMTRAIL_HOWTO) for (const s of replay(st)) fair(s.demo)
  })

  it('every number the hand reaches goes through the drawing rule', () => {
    let presses = 0, undos = 0, snaps = 0
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) continue
        const i = Number(b.hand!.slice(4))
        expect(b.hand).toBe(`cell${i}`)
        if (a.demo.chain.length === 0) { presses++; expect(b.demo.chain).toEqual([i]); continue }
        const r = step(a.demo.board, a.demo.chain, i, a.demo.target, DEMO_N)
        expect(r.kind).not.toBe('ignore')
        if (r.kind === 'ignore') continue
        expect(b.demo.chain).toEqual(r.chain)
        expect(b.demo.over).toBe(r.kind === 'over')
        if (r.kind === 'undo') undos++
        if (r.kind === 'over') {
          snaps++
          expect(demoSum(b.demo)).toBe(trailSum(b.demo.board, b.demo.chain))
          expect(demoSum(b.demo)).toBeGreaterThan(b.demo.target)
          expect(b.demo.shake).toBe(a.demo.shake + 1)
          expect(b.demo.pi).toBe('oops')
        }
      }
    }
    expect(presses).toBeGreaterThan(2)
    expect(undos).toBe(1)
    expect(snaps).toBe(1)
  })

  it('a snapped line goes away without clearing anything', () => {
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!a.demo.over) continue
        expect(b.taps).toBe(a.taps)
        expect(b.demo.chain).toEqual([])
        expect(b.demo.over).toBe(false)
        expect(b.demo.board).toEqual(a.demo.board)
        expect(b.demo.clears).toBe(a.demo.clears)
      }
    }
  })

  it('every lift clears a real hit, refills only its cells and pays what the game pays', () => {
    let clears = 0
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      let run = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.over) run = 0
        if (b.demo.clears === a.demo.clears) {
          expect(b.demo.board).toEqual(a.demo.board) // only a clear changes the numbers
          continue
        }
        clears++
        run++
        const c = a.demo.chain
        expect(b.taps).toBe(a.taps) // lifting isn't a tap
        expect(b.demo.clears).toBe(a.demo.clears + 1)
        expect(hits(a.demo.board, c, a.demo.target)).toBe(true)
        expect(b.demo.chain).toEqual([])
        expect(b.demo.gain).toBe(xpForTrail(c.length, run))
        expect(b.demo.pi).toBe(c.length >= 4 ? 'aha' : 'correct')
        b.demo.board.forEach((v, i) => {
          if (c.includes(i)) {
            expect(b.demo.ids[i]).not.toBe(a.demo.ids[i])
            expect(v).toBeGreaterThanOrEqual(RANGE.small[0])
            expect(v).toBeLessThanOrEqual(RANGE.small[1])
          } else {
            expect(v).toBe(a.demo.board[i])
            expect(b.demo.ids[i]).toBe(a.demo.ids[i])
          }
        })
        expect(new Set(b.demo.ids).size).toBe(b.demo.ids.length)
      }
    }
    expect(clears).toBe(SUMTRAIL_HOWTO.length)
  })

  it('cheers only for a clear', () => {
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if ((b.demo.pi === 'correct' || b.demo.pi === 'aha') && b.demo.pi !== a.demo.pi) expect(b.demo.clears).toBe(a.demo.clears + 1)
      }
    }
  })

  it('the scoring step clears a trail of four, worth 20 XP', () => {
    const end = replay(SUMTRAIL_HOWTO[2]).at(-1)!
    expect(end.demo.gain).toBe(20)
    expect(end.demo.gain).toBe(xpForTrail(4, 1))
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of SUMTRAIL_HOWTO) {
      const { demo, hand } = stillShot(st)
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(demo) && (hand === null || s.hand === hand))
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop starts clean and ends with the hand gone and nothing drawn', () => {
    for (const st of SUMTRAIL_HOWTO) {
      expect(st.start.chain).toEqual([])
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.chain).toEqual([])
      expect(end.demo.over).toBe(false)
    }
  })
})
