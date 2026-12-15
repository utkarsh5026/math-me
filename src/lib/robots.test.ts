import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { addWall, apply, blockers, DIRS, emptyWalls, generate, innerWalls, LEVELS, levelKey, RULES, slide, solve, starsFor, stops, xpForBoard, type Board, wallAt } from './robots'

// Independent model: walls as a set of blocked edges between neighbouring cells (no bitmasks),
// robots stepped one cell at a time, and an iterative-deepening search over every move sequence.
const STEP: [number, number][] = [[-1, 0], [0, 1], [1, 0], [0, -1]]
const edge = (a: number, b: number) => `${Math.min(a, b)}|${Math.max(a, b)}`
/** The blocked edges a bitmask board describes, read one side at a time. */
function edges(n: number, walls: readonly number[]) {
  const out = new Set<string>()
  for (let c = 0; c < n * n; c++) STEP.forEach(([dr, dc], d) => {
    const r = Math.floor(c / n) + dr, k = (c % n) + dc
    if (walls[c] & (1 << d) && r >= 0 && r < n && k >= 0 && k < n) out.add(edge(c, r * n + k))
  })
  return out
}
function handSlide(n: number, blocked: Set<string>, pos: readonly number[], i: number, d: number) {
  let r = Math.floor(pos[i] / n), k = pos[i] % n
  for (;;) {
    const r2 = r + STEP[d][0], k2 = k + STEP[d][1], here = r * n + k, there = r2 * n + k2
    if (r2 < 0 || r2 >= n || k2 < 0 || k2 >= n || blocked.has(edge(here, there)) || pos.includes(there)) return here
    r = r2; k = k2
  }
}
/** Fewest moves for robot 0 to stop on the target, trying every sequence up to `max` moves. */
function brute(n: number, walls: readonly number[], start: readonly number[], target: number, max: number, heroOnly = false) {
  const blocked = edges(n, walls)
  const go = (pos: readonly number[], left: number): boolean => {
    if (pos[0] === target) return true
    if (!left) return false
    for (let i = 0; i < (heroOnly ? 1 : pos.length); i++) for (let d = 0; d < 4; d++) {
      const to = handSlide(n, blocked, pos, i, d)
      if (to === pos[i]) continue
      const np = pos.slice(); np[i] = to
      if (go(np, left - 1)) return true
    }
    return false
  }
  for (let depth = 0; depth <= max; depth++) if (go(start, depth)) return depth
  return null
}
/** A small random board: a few loose walls, robots and a target on distinct cells. */
function randomBoard(rng: () => number, n: number, robots: number) {
  const walls = emptyWalls(n)
  for (let p = 0; p < 3; p++) addWall(walls, n, Math.floor(rng() * n * n), Math.floor(rng() * 4))
  const cells: number[] = []
  while (cells.length < robots + 1) { const c = Math.floor(rng() * n * n); if (!cells.includes(c)) cells.push(c) }
  const target = cells.pop()!
  return { walls, robots: cells, target }
}
const replay = (b: Pick<Board, 'n' | 'walls' | 'robots'>, moves: Board['solution']) => moves.reduce<number[]>((p, m) => apply(b.n, b.walls, p, m), [...b.robots])

describe('robots: walls and sliding', () => {
  it('walls the border and stores every wall on both cells', () => {
    const n = 4, w = emptyWalls(n)
    expect(w).toEqual([9, 1, 1, 3, 8, 0, 0, 2, 8, 0, 0, 2, 12, 4, 4, 6])
    addWall(w, n, 5, 1) // right of cell 5 is left of cell 6
    expect([w[5], w[6]]).toEqual([2, 8])
    addWall(w, n, 3, 0) // a border side has no neighbour to mark
    expect(w[3]).toBe(3)
    for (const d of [0, 1, 2, 3]) expect(DIRS[(d + 2) % 4].bit).toBe(DIRS[d].opp) // each side's opposite is the facing side
  })

  it('slides to the edge, stops at a wall from either side, and stops before a robot', () => {
    const n = 4, w = emptyWalls(n)
    expect(slide(n, w, [5, 99], 0, 0)).toBe(1)
    expect(slide(n, w, [5, 7], 0, 1)).toBe(6)
    expect(slide(n, w, [5, 6], 0, 1)).toBe(5) // already against a robot: no move
    expect(slide(n, w, [0], 0, 3)).toBe(0) // already against the border
    addWall(w, n, 5, 1)
    expect(slide(n, w, [4], 0, 1)).toBe(5)
    expect(slide(n, w, [7], 0, 3)).toBe(6)
  })

  it('matches the step-by-step model on random boards, for every robot and direction', () => {
    const rng = seeded(3)
    for (let t = 0; t < 300; t++) {
      const n = 4 + (t % 3), b = randomBoard(rng, n, 3), blocked = edges(n, b.walls)
      for (let i = 0; i < 3; i++) for (let d = 0; d < 4; d++) expect(slide(n, b.walls, b.robots, i, d)).toBe(handSlide(n, blocked, b.robots, i, d))
    }
  })

  it('lists only the moves that go somewhere, and applies a move to one robot', () => {
    const n = 4, w = emptyWalls(n)
    expect(stops(n, w, [0, 3], 0)).toEqual([{ dir: 1, to: 2 }, { dir: 2, to: 12 }])
    expect(apply(n, w, [0, 3], { robot: 0, dir: 2 })).toEqual([12, 3])
  })

  it('names the cells beside the target where a robot would stop Zip, skipping walled sides', () => {
    const n = 5, w = emptyWalls(n)
    expect(blockers(n, w, 12)).toEqual([7, 13, 17, 11])
    expect(blockers(n, w, 0)).toEqual([1, 5])
    addWall(w, n, 12, 1)
    expect(blockers(n, w, 12)).toEqual([7, 17, 11])
  })
})

describe('robots: the solver', () => {
  it('finds the fewest moves, matching a search over every move sequence, and the moves work', () => {
    const rng = seeded(7)
    let solved = 0
    for (let t = 0; t < 300; t++) {
      const n = 4 + (t % 2), b = randomBoard(rng, n, 2 + (t % 2))
      const s = solve(n, b.walls, b.robots, b.target, false, 6), want = brute(n, b.walls, b.robots, b.target, 6)
      expect(s?.par ?? null).toBe(want)
      if (s) { solved++; expect(s.moves).toHaveLength(s.par); expect(replay({ n, ...b }, s.moves)[0]).toBe(b.target) }
    }
    expect(solved).toBeGreaterThan(150)
  })

  it('moves only Zip when asked, matching the same search', () => {
    const rng = seeded(8)
    for (let t = 0; t < 200; t++) {
      const n = 5, b = randomBoard(rng, n, 3), s = solve(n, b.walls, b.robots, b.target, true, 6)
      expect(s?.par ?? null).toBe(brute(n, b.walls, b.robots, b.target, 6, true))
      s?.moves.forEach(m => expect(m.robot).toBe(0))
    }
  })

  it('needs no moves when Zip is already home, and finds nothing where Zip can never stop', () => {
    const w = emptyWalls(3)
    expect(solve(3, w, [4], 4)).toEqual({ par: 0, moves: [] })
    expect(solve(3, w, [0], 4)).toBeNull() // the open middle of 3 × 3 stops nothing
    expect(solve(3, w, [0, 2], 4, false, 1)).toBeNull() // possible, but not in 1 move
    expect(solve(3, w, [0, 2], 4, false, 6)?.par ?? null).toBe(brute(3, w, [0, 2], 4, 6))
  })
})

describe('robots: boards', () => {
  for (const level of LEVELS) {
    it(`${level} boards have the level's size, robots and par, and need a helper`, () => {
      const r = RULES[level], rng = seeded(level.length * 13)
      for (let t = 0; t < 40; t++) {
        const b = generate(level, rng)
        expect(b.level).toBe(level)
        expect(b.n).toBe(r.n)
        expect(b.walls).toHaveLength(r.n * r.n)
        expect(b.robots).toHaveLength(r.robots)
        expect(new Set([...b.robots, b.target]).size).toBe(r.robots + 1)
        // Border closed, walls the same from both sides.
        const blocked = edges(b.n, b.walls)
        for (let c = 0; c < b.n * b.n; c++) STEP.forEach(([dr, dc], d) => {
          const rr = Math.floor(c / b.n) + dr, k = (c % b.n) + dc, out = rr < 0 || rr >= b.n || k < 0 || k >= b.n
          expect(!!(b.walls[c] & (1 << d))).toBe(out || blocked.has(edge(c, rr * b.n + k)))
        })
        expect(b.par).toBeGreaterThanOrEqual(r.par[0])
        expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(b.par).toBe(solve(b.n, b.walls, b.robots, b.target)!.par)
        expect(b.solution).toHaveLength(b.par)
        expect(replay(b, b.solution)[0]).toBe(b.target)
        expect(b.solution.some(m => m.robot !== 0)).toBe(true)
        expect(solve(b.n, b.walls, b.robots, b.target, true, b.par)).toBeNull()
      }
    })
  }

  it('checks Easy par, and that Zip alone falls short, against the full search', () => {
    const rng = seeded(21)
    for (let t = 0; t < 40; t++) {
      const b = generate('Easy', rng)
      expect(brute(b.n, b.walls, b.robots, b.target, 6)).toBe(b.par)
      expect(brute(b.n, b.walls, b.robots, b.target, b.par, true)).toBeNull()
    }
  })

  it('gives the same board for the same seed, and never the one it was asked to avoid', () => {
    expect(generate('Medium', seeded(5))).toEqual(generate('Medium', seeded(5)))
    const first = generate('Easy', seeded(3)), again = generate('Easy', seeded(3), first)
    expect([again.target, ...again.robots, ...again.walls]).not.toEqual([first.target, ...first.robots, ...first.walls])
  })
})

describe('robots: scoring', () => {
  it('gives 3 stars at par, 2 within two moves, 1 beyond, and at most 2 after the next-move hint', () => {
    expect([starsFor(4, 4, false), starsFor(3, 4, false), starsFor(6, 4, false), starsFor(7, 4, false)]).toEqual([3, 3, 2, 1])
    expect([starsFor(4, 4, true), starsFor(7, 4, true)]).toEqual([2, 1])
  })

  it('gives more XP on harder levels and for 3 stars, and tags levels', () => {
    expect([xpForBoard('Easy', 2), xpForBoard('Medium', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 100, 120])
    expect(levelKey('Hard')).toBe('robots:Hard')
  })
})

describe('robots: walls for drawing', () => {
  it('lists each inner wall once, from the cell on its left or above, and never the border', () => {
    const w = emptyWalls(4)
    addWall(w, 4, 5, 1); addWall(w, 4, 5, 2); addWall(w, 4, 10, 0); addWall(w, 4, 3, 1)
    expect(innerWalls(4, w)).toEqual([{ cell: 5, side: 'r' }, { cell: 5, side: 'd' }, { cell: 6, side: 'd' }])
    expect(innerWalls(4, emptyWalls(4))).toEqual([])
  })

  it('names the wall on any side of a cell the same way from both cells it separates', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = 3 + (seed % 4), rng = seeded(seed), w = emptyWalls(n)
      for (let k = 0; k < n; k++) addWall(w, n, Math.floor(rng() * n * n), Math.floor(rng() * 4))
      const listed = innerWalls(n, w).map(x => `${x.cell}${x.side}`).sort()
      const seen = new Set<string>()
      for (let c = 0; c < n * n; c++) for (let d = 0; d < 4; d++) {
        const a = wallAt(n, w, c, d), r = Math.floor(c / n) + DIRS[d].dr, k = (c % n) + DIRS[d].dc
        const inside = r >= 0 && r < n && k >= 0 && k < n
        expect(a !== null).toBe(inside && !!(w[c] & DIRS[d].bit))
        if (a) {
          expect(wallAt(n, w, r * n + k, DIRS[d].opp === 1 ? 0 : DIRS[d].opp === 2 ? 1 : DIRS[d].opp === 4 ? 2 : 3)).toEqual(a)
          seen.add(`${a.cell}${a.side}`)
        }
      }
      expect([...seen].sort()).toEqual(listed)
    }
  })
})
