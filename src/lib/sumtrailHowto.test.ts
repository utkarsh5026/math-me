import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { seeded } from './rng'
import { fairTotals, hits, isTrail, N, RANGE, solve, starsFor, step, trailSum } from './sumtrail'
import { DEMO_BOARD, DEMO_N, demoSum, SUMTRAIL_HOWTO, type SumTrailDemo } from './sumtrailHowto'

// The demos must never show a move the real game wouldn't allow: every number
// the hand reaches goes through the game's drawing rule, every lift is checked
// against the game's own hit rule and stars, every target is one the game
// could deal (no single number or touching pair makes it), and every par shown
// is checked against an independent brute force.

// Independent brute force: row/column arithmetic, every trail of two or more cells.
const near = (a: number, b: number) =>
  a !== b && Math.abs(Math.floor(a / DEMO_N) - Math.floor(b / DEMO_N)) <= 1 && Math.abs((a % DEMO_N) - (b % DEMO_N)) <= 1
function trailsMaking(board: number[], target: number): number[][] {
  const out: number[][] = []
  const path: number[] = []
  const walk = (total: number) => {
    if (path.length >= 2 && total === target) { out.push([...path]); return }
    if (total >= target) return
    for (let j = 0; j < board.length; j++) if (!path.includes(j) && near(path[path.length - 1], j)) { path.push(j); walk(total + board[j]); path.pop() }
  }
  board.forEach((v, i) => { path.push(i); walk(v); path.pop() })
  return out
}
function parOf(board: number[], target: number) {
  const ts = trailsMaking(board, target)
  const par = Math.max(0, ...ts.map(t => t.length))
  return { par, parWays: new Set(ts.filter(t => t.length === par).map(t => [...t].sort((a, b) => a - b).join())).size }
}
const fair = (d: SumTrailDemo) => {
  const ts = trailsMaking(d.board, d.target)
  expect(ts.length, `${d.target} on [${d.board}]`).toBeGreaterThan(0)
  expect(ts.every(t => t.length >= 3), `a pair makes ${d.target}`).toBe(true)
  expect(d.board).not.toContain(d.target)
  expect(fairTotals(d.board, 60, DEMO_N).has(d.target)).toBe(true)
  expect({ par: d.par, parWays: d.parWays }).toEqual(parOf(d.board, d.target))
}

describe("Sum Trail's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(SUMTRAIL_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SUMTRAIL_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SUMTRAIL_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a board smaller than the real one, with numbers the game deals', () => {
    expect(DEMO_N).toBeLessThan(N)
    expect(DEMO_BOARD).toHaveLength(DEMO_N * DEMO_N)
    for (const v of DEMO_BOARD) { expect(v).toBeGreaterThanOrEqual(RANGE[0]); expect(v).toBeLessThanOrEqual(RANGE[1]) }
  })

  it('every target shown is fair, and its par and count of longest trails are exact', () => {
    for (const st of SUMTRAIL_HOWTO) for (const s of replay(st)) fair(s.demo)
  })

  it('agrees with the game solver on every target shown', () => {
    for (const st of SUMTRAIL_HOWTO) for (const { demo } of replay(st)) {
      const s = solve(seeded(1), demo.board, demo.target, DEMO_N)
      expect([s.par, s.parWays]).toEqual([demo.par, demo.parWays])
    }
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
    expect(presses).toBeGreaterThan(3)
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

  it('every lift clears a real hit, stamps the stars the game gives, reveals a real longest trail and refills only its cells', () => {
    const stamps: number[] = []
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.clears === a.demo.clears) {
          expect(b.demo.board).toEqual(a.demo.board) // only a clear changes the numbers
          continue
        }
        const c = a.demo.chain
        expect(b.taps).toBe(a.taps) // lifting isn't a tap
        expect(b.demo.clears).toBe(a.demo.clears + 1)
        expect(hits(a.demo.board, c, a.demo.target)).toBe(true)
        expect(b.demo.chain).toEqual([])
        const stars = starsFor(c.length, a.demo.par)
        expect(b.demo.stamp).toEqual({ len: c.length, par: a.demo.par, stars })
        expect(b.demo.pi).toBe(stars === 3 ? 'cheer' : 'correct')
        stamps.push(stars)
        // The reveal: the old board, the trail drawn, and a longest trail that really makes the old target.
        const r = b.demo.reveal!
        expect(r).toMatchObject({ board: a.demo.board, target: a.demo.target, mine: c, par: a.demo.par })
        expect(isTrail(r.trail, DEMO_N)).toBe(true)
        expect(r.trail).toHaveLength(a.demo.par)
        expect(trailSum(r.board, r.trail)).toBe(r.target)
        b.demo.board.forEach((v, i) => {
          if (c.includes(i)) {
            expect(b.demo.ids[i]).not.toBe(a.demo.ids[i])
            expect(v).toBeGreaterThanOrEqual(RANGE[0])
            expect(v).toBeLessThanOrEqual(RANGE[1])
          } else {
            expect(v).toBe(a.demo.board[i])
            expect(b.demo.ids[i]).toBe(a.demo.ids[i])
          }
        })
        expect(new Set(b.demo.ids).size).toBe(b.demo.ids.length)
      }
    }
    expect(stamps).toEqual([3, 3, 1, 3]) // the par step shows a short trail; the others reach par
  })

  it('the last step is a target with only one longest trail, and the hand finds it', () => {
    const last = SUMTRAIL_HOWTO.at(-1)!
    expect(last.start.parWays).toBe(1)
    const shots = replay(last)
    const lift = shots.findIndex((s, k) => k > 0 && s.demo.clears > shots[k - 1].demo.clears)
    expect(shots[lift - 1].demo.chain).toHaveLength(last.start.par)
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
      expect(st.start.stamp).toBeNull()
      expect(st.start.reveal).toBeNull()
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.chain).toEqual([])
      expect(end.demo.over).toBe(false)
    }
  })
})
