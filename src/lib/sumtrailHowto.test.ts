import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { seeded } from './rng'
import { fairTotals, fall, hits, isTrail, LADDER_START, ladderLift, N, pops, RANGE, reachable, solve, starsFor, step, trailSum } from './sumtrail'
import { DEMO_BOARD, DEMO_N, demoSum, MISS_BOARD, POP_BOARD, SUMTRAIL_HOWTO, SUMTRAIL_LADDER_HOWTO, type SumTrailDemo } from './sumtrailHowto'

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
    for (const b of [DEMO_BOARD, POP_BOARD]) {
      expect(b).toHaveLength(DEMO_N * DEMO_N)
      for (const v of b) { expect(v).toBeGreaterThanOrEqual(RANGE[0]); expect(v).toBeLessThanOrEqual(RANGE[1]) }
    }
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

  it('every lift clears a real hit, pops its real twins, stamps the stars the game gives, reveals a real longest trail and lets the board fall', () => {
    const stamps: number[] = [], popped: number[] = []
    for (const st of SUMTRAIL_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        // A lift is two frames: the burst (trail and twins leave), then the board after gravity.
        if (!b.demo.burst || a.demo.burst) {
          if (b.demo.clears === a.demo.clears) expect(b.demo.board).toEqual(a.demo.board) // only a clear changes the numbers
          continue
        }
        const c = a.demo.chain
        expect(b.taps).toBe(a.taps) // lifting isn't a tap
        expect(hits(a.demo.board, c, a.demo.target)).toBe(true)
        expect(b.demo.chain).toEqual([])
        expect(b.demo.burst).toMatchObject({ clear: c, pop: pops(a.demo.board, c, DEMO_N), board: a.demo.board })
        expect(b.demo.board).toEqual(a.demo.board)
        popped.push(b.demo.burst.pop.length)
        const stars = starsFor(c.length, a.demo.par)
        expect(b.demo.pi).toBe(stars === 3 ? 'cheer' : 'correct')
        const after = shots[k + 1].demo
        expect(after.clears).toBe(a.demo.clears + 1)
        expect(after.burst).toBeNull()
        expect(after.stamp).toEqual({ len: c.length, par: a.demo.par, stars })
        stamps.push(stars)
        // The reveal: the old board, the trail drawn, and a longest trail that really makes the old target.
        const r = after.reveal!
        expect(r).toMatchObject({ board: a.demo.board, target: a.demo.target, mine: c, par: a.demo.par })
        expect(isTrail(r.trail, DEMO_N)).toBe(true)
        expect(r.trail).toHaveLength(a.demo.par)
        expect(trailSum(r.board, r.trail)).toBe(r.target)
        // Gravity: every number left falls down its column as the game's fall says, keeping its id; new ones get new ids.
        const src = fall([...c, ...b.demo.burst.pop], DEMO_N)
        expect(after.src).toEqual(src)
        after.board.forEach((v, i) => {
          if (src[i] >= 0) {
            expect(v).toBe(a.demo.board[src[i]])
            expect(after.ids[i]).toBe(a.demo.ids[src[i]])
          } else {
            expect(a.demo.ids).not.toContain(after.ids[i])
            expect(v).toBeGreaterThanOrEqual(RANGE[0])
            expect(v).toBeLessThanOrEqual(RANGE[1])
          }
        })
        expect(new Set(after.ids).size).toBe(after.ids.length)
      }
    }
    expect(stamps).toEqual([3, 3, 3, 1]) // the par step shows a short trail; the others reach par
    expect(popped).toEqual([0, 0, 1, 0]) // only the pop step has a twin
  })

  it('the pop step pops a twin of a number in the line, touching the line', () => {
    const st = SUMTRAIL_HOWTO[2]
    const shots = replay(st)
    const burst = shots.find(s => s.demo.burst)!.demo.burst!
    expect(burst.pop).toHaveLength(1)
    const p = burst.pop[0]
    expect(burst.clear.some(c => st.start.board[c] === st.start.board[p])).toBe(true)
    expect(burst.clear.some(c => near(c, p))).toBe(true)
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

describe("the ladder's How to play", () => {
  const all = SUMTRAIL_LADDER_HOWTO.flatMap(st => replay(st))

  it('has a sensible number of steps, each following the house rules, and every loop starts clean', () => {
    expect(SUMTRAIL_LADDER_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SUMTRAIL_LADDER_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SUMTRAIL_LADDER_HOWTO) {
      expect(stepProblems(st), st.caption).toEqual([])
      expect(st.start.ladder).toBe(true)
      expect(st.start.ended).toBe(false)
      expect(st.start.chain).toEqual([])
      expect(replay(st).at(-1)!.hand).toBeNull()
    }
    for (const v of MISS_BOARD) { expect(v).toBeGreaterThanOrEqual(RANGE[0]); expect(v).toBeLessThanOrEqual(RANGE[1]) }
  })

  it('every target is reachable on its board, with the par the solver gives, and starts at 10', () => {
    expect(SUMTRAIL_LADDER_HOWTO[0].start.target).toBe(LADDER_START)
    for (const { demo } of all) {
      expect(reachable(demo.board, demo.target, DEMO_N), `${demo.target} on [${demo.board}]`).toBe(true)
      const sv = solve(seeded(1), demo.board, demo.target, DEMO_N)
      expect([sv.par, sv.parWays]).toEqual([demo.par, demo.parWays])
    }
  })

  it('each lift hits, pops the real twins, falls as the game does, and the next target is one higher', () => {
    const targets: number[] = [], popped: number[] = []
    for (const st of SUMTRAIL_LADDER_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (a.taps !== b.taps && a.demo.chain.length) {
          const r = step(a.demo.board, a.demo.chain, Number(b.hand!.slice(4)), a.demo.target, DEMO_N)
          expect(b.demo.chain).toEqual(r.kind === 'ignore' ? a.demo.chain : r.chain)
        }
        if (!b.demo.burst || a.demo.burst) continue
        expect(ladderLift(a.demo.board, a.demo.chain, a.demo.target)).toBe('up')
        expect(b.demo.burst.pop).toEqual(pops(a.demo.board, a.demo.chain, DEMO_N))
        popped.push(b.demo.burst.pop.length)
        const after = shots[k + 1].demo
        const src = fall([...a.demo.chain, ...b.demo.burst.pop], DEMO_N)
        expect(after.src).toEqual(src)
        after.board.forEach((v, i) => { if (src[i] >= 0) expect(v).toBe(a.demo.board[src[i]]) })
        expect(after.target).toBe(a.demo.target + 1)
        expect(after.stamp).toBeNull()
        expect(after.reveal).toBeNull()
        targets.push(a.demo.target)
      }
    }
    expect(targets).toEqual([10, 11])
    expect(popped).toEqual([0, 1])
    // The second step starts on the board the first step ends on.
    expect(replay(SUMTRAIL_LADDER_HOWTO[0]).at(-1)!.demo.board).toEqual(MISS_BOARD)
  })

  it('the miss is a real miss: a line of two or more that comes up short ends the round', () => {
    const shots = replay(SUMTRAIL_LADDER_HOWTO[1])
    const k = shots.findIndex(s => s.demo.ended)
    const before = shots[k - 1].demo
    expect(before.chain.length).toBeGreaterThanOrEqual(2)
    expect(ladderLift(before.board, before.chain, before.target)).toBe('miss')
    expect(trailSum(before.board, before.chain)).toBeLessThan(before.target)
    expect(shots[k].demo.chain).toEqual([])
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of SUMTRAIL_LADDER_HOWTO) {
      const { demo, hand } = stillShot(st)
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(demo) && (hand === null || s.hand === hand))
      expect(hit, st.caption).toBe(true)
    }
  })
})
