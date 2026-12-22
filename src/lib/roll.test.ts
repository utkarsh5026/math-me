import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { approaches,
  atGoal, checks, connected, DIR_WORD, DIRS, distance, far, faceAt, generate, ID, isFree, LEVELS, levelKey, mul, ORIENTATIONS, parityAllows,
  PIPS, roll, RULES, SIDE, solve, starsFor, top, transpose, TURN, turnParity, UP, xpForBoard, type Board, type Dir, type Mat, type Pos,
} from './roll'

// Independent model: a die is the six numbers on its faces, [top, bottom, north, south, east, west],
// and a roll moves those numbers round by hand. No matrices, no parity: tests compare against this.
type Faces = readonly [number, number, number, number, number, number]
const T = 0, B = 1, N = 2, S = 3, E = 4, W = 5
const UPRIGHT: Faces = [1, 6, 5, 2, 3, 4]
function tip(f: Faces, d: Dir): Faces {
  const g = [...f] as [number, number, number, number, number, number]
  // Rolling east: the top goes east, east goes down, the bottom goes west, west comes up. And so on.
  const ring: Record<Dir, number[]> = { E: [T, E, B, W], W: [T, W, B, E], N: [T, N, B, S], S: [T, S, B, N] }
  const [a, b, c, e] = ring[d]
  g[b] = f[a]; g[c] = f[b]; g[e] = f[c]; g[a] = f[e]
  return g
}
const facesOf = (R: Mat): Faces => [faceAt(R, UP), faceAt(R, [0, 0, -1]), faceAt(R, SIDE.N), faceAt(R, SIDE.S), faceAt(R, SIDE.E), faceAt(R, SIDE.W)]
const STEPS: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }

/** Fewest rolls from (x, y, faces) to every reachable state on an n×n board, by a plain BFS on the face model. */
function bruteDistances(n: number, walls: readonly number[], x: number, y: number, f: Faces) {
  const key = (x: number, y: number, f: Faces) => `${x},${y},${f[T]},${f[N]}` // top and far fix the die
  const dist = new Map([[key(x, y, f), 0]])
  const queue: [number, number, Faces][] = [[x, y, f]]
  for (let q = 0; q < queue.length; q++) {
    const [cx, cy, cf] = queue[q], dd = dist.get(key(cx, cy, cf))!
    for (const d of DIRS) {
      const nx = cx + STEPS[d][0], ny = cy + STEPS[d][1]
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || walls.includes(ny * n + nx)) continue
      const nf = tip(cf, d), k = key(nx, ny, nf)
      if (!dist.has(k)) { dist.set(k, dd + 1); queue.push([nx, ny, nf]) }
    }
  }
  return { get: (x: number, y: number, R: Mat) => dist.get(key(x, y, facesOf(R))) ?? null }
}
const replay = (b: Pick<Board, 'n' | 'walls'>, from: Pos, path: readonly Dir[]) => path.reduce<Pos>((s, d) => roll(b, s, d)!, from)
const open = (n: number) => ({ n, walls: [] as number[] })

describe('roll: the die', () => {
  it('has 24 orientations, each a true die: six different faces, opposite sides adding to 7', () => {
    expect(ORIENTATIONS).toHaveLength(24)
    const seen = new Set(ORIENTATIONS.map(R => facesOf(R).join()))
    expect(seen.size).toBe(24)
    for (const R of ORIENTATIONS) {
      const f = facesOf(R)
      expect(new Set(f).size).toBe(6)
      expect([f[T] + f[B], f[N] + f[S], f[E] + f[W]]).toEqual([7, 7, 7])
      expect(R.flat().every(c => Number.isInteger(c) && Math.abs(c) <= 1)).toBe(true)
      expect(mul(R, transpose(R))).toEqual(ID)
    }
  })

  it('starts upright with 1 on top and 5 facing the far edge', () => {
    expect(facesOf(ID)).toEqual(UPRIGHT)
    expect([top(ID), far(ID)]).toEqual([1, 5])
  })

  it('rolls exactly like a real die, in every orientation and direction', () => {
    for (const R of ORIENTATIONS) for (const d of DIRS) expect(facesOf(mul(TURN[d], R))).toEqual(tip(facesOf(R), d))
    expect(top(mul(TURN.E, ID))).toBe(4) // tip upright to the right: the west face (4) comes up
  })

  it('flips the turn parity with every roll, and a roll back undoes it', () => {
    const back: Record<Dir, Dir> = { N: 'S', S: 'N', E: 'W', W: 'E' }
    for (const R of ORIENTATIONS) for (const d of DIRS) {
      expect(turnParity(mul(TURN[d], R))).toBe(1 - turnParity(R))
      expect(mul(TURN[back[d]], mul(TURN[d], R))).toEqual(R)
    }
    expect(turnParity(ID)).toBe(0)
    expect(ORIENTATIONS.filter(R => turnParity(R) === 0)).toHaveLength(12)
  })

  it('refuses a direction that is not one of the six face directions', () => {
    expect(() => faceAt(ID, [1, 1, 0])).toThrow()
  })
})

describe('roll: moving on the board', () => {
  it('stops at the edge and at walls', () => {
    const b = { n: 3, walls: [4] }
    const corner: Pos = { x: 0, y: 0, R: ID }
    expect(roll(b, corner, 'N')).toBeNull()
    expect(roll(b, corner, 'W')).toBeNull()
    expect(roll(b, { x: 1, y: 0, R: ID }, 'S')).toBeNull() // square 4 is the wall in the middle
    expect(roll(b, corner, 'E')).toMatchObject({ x: 1, y: 0 })
    expect([isFree(b, 1, 1), isFree(b, 2, 2), isFree(b, 3, 0), isFree(b, -1, 0)]).toEqual([false, true, false, false])
  })

  it('reports each goal check separately', () => {
    const goal: Pos = { x: 1, y: 1, R: ID }
    expect(checks({ x: 1, y: 1, R: ID }, goal)).toEqual({ square: true, top: true, far: true })
    expect(checks({ x: 0, y: 1, R: mul(TURN.E, ID) }, goal)).toEqual({ square: false, top: false, far: true })
    expect(atGoal({ x: 1, y: 1, R: mul(TURN.E, ID) }, goal)).toBe(false)
  })

  it('finds walls that cut the board in two', () => {
    expect(connected(3, [])).toBe(true)
    expect(connected(3, [1, 3])).toBe(false) // the top-left corner is shut in
    expect(connected(3, [3, 4, 5])).toBe(false) // a wall across the middle row
    expect(connected(4, [5, 10])).toBe(true)
  })
})

describe('roll: solver and the parity rule, against brute force', () => {
  it('on a tiny 2×2 board the parity rule is still necessary, though some goals that pass it are walled in by the edges', () => {
    const start: Pos = { x: 0, y: 0, R: ID }, brute = bruteDistances(2, [], 0, 0, facesOf(ID))
    let passes = 0, reached = 0
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (const R of ORIENTATIONS) {
      const ok = parityAllows(start, { x, y, R }), want = brute.get(x, y, R)
      if (!ok) expect(want).toBeNull()
      if (ok) passes++
      if (want !== null) reached++
    }
    expect(passes).toBe(48)
    expect(reached).toBeLessThan(48) // which is why the game never uses boards this small
  })

  for (const n of [3, 4]) {
    it(`on an open ${n}×${n} board, every goal is reachable exactly when the parities agree, and par is the true minimum`, () => {
      const starts: Pos[] = [{ x: 0, y: 0, R: ID }, { x: n - 1, y: 1, R: ORIENTATIONS[7] }]
      for (const start of starts) {
        const brute = bruteDistances(n, [], start.x, start.y, facesOf(start.R))
        let reachable = 0
        for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (const R of ORIENTATIONS) {
          const goal: Pos = { x, y, R }, want = brute.get(x, y, R)
          expect(parityAllows(start, goal)).toBe(want !== null)
          if (n === 4 && (x + y) % 3) continue // the BFS per goal is the slow part; a third of the 4×4 goals is plenty
          const path = solve({ ...open(n), goal }, start)
          expect(path?.length ?? null).toBe(want)
          if (path) { expect(atGoal(replay(open(n), start, path), goal)).toBe(true); reachable++ }
        }
        if (n === 3) expect(reachable).toBe(9 * 24 / 2) // exactly half of all (square, orientation) goals
      }
    })
  }

  it('with walls, a goal whose parities disagree is never reachable, and par still matches brute force', () => {
    const rng = seeded(11)
    for (let t = 0; t < 40; t++) {
      const b = generate('Hard', rng)
      const brute = bruteDistances(b.n, b.walls, b.start.x, b.start.y, facesOf(b.start.R))
      for (const R of ORIENTATIONS.slice(0, 6)) {
        const goal = { ...b.goal, R }, want = brute.get(goal.x, goal.y, R)
        if (!parityAllows(b.start, goal)) expect(want).toBeNull()
        expect(solve({ ...b, goal }, b.start)?.length ?? null).toBe(want)
      }
    }
  })

  it('returns an empty route when the die already sits on the goal', () => {
    const p: Pos = { x: 2, y: 1, R: ORIENTATIONS[5] }
    expect(solve({ ...open(3), goal: p }, p)).toEqual([])
  })
})

describe('roll: boards', () => {
  for (const level of LEVELS) {
    it(`${level} boards follow the level's rules and are always fair`, () => {
      const r = RULES[level], rng = seeded(level.length * 101)
      let impossible = 0
      for (let t = 0; t < 120; t++) {
        const b = generate(level, rng)
        expect(b.level).toBe(level)
        expect(b.n).toBe(r.n)
        expect(b.walls).toHaveLength(r.walls)
        expect(new Set(b.walls).size).toBe(r.walls)
        expect(connected(b.n, b.walls)).toBe(true)
        expect(isFree(b, b.start.x, b.start.y) && isFree(b, b.goal.x, b.goal.y)).toBe(true)
        expect(b.start.x === b.goal.x && b.start.y === b.goal.y).toBe(false)
        if (level === 'Learn') expect(b.start.R).toEqual(ID)
        const brute = bruteDistances(b.n, b.walls, b.start.x, b.start.y, facesOf(b.start.R))
        const want = brute.get(b.goal.x, b.goal.y, b.goal.R)
        expect(b.par).toBe(want)
        if (b.par === null) {
          impossible++
          expect(parityAllows(b.start, b.goal)).toBe(false) // impossible only for the reason the reveal shows
          expect(distance(b.start, b.goal)).toBeGreaterThanOrEqual(2)
        } else {
          expect(b.par).toBeGreaterThanOrEqual(r.par[0])
          expect(b.par).toBeLessThanOrEqual(r.par[1])
        }
      }
      if (r.impossible === 0) expect(impossible).toBe(0)
      else { expect(impossible).toBeGreaterThan(10); expect(impossible).toBeLessThan(55) }
    })
  }

  it('gives the same board for the same seed', () => {
    expect(generate('Easy', seeded(5))).toEqual(generate('Easy', seeded(5)))
    expect(generate('Hard', seeded(9))).toEqual(generate('Hard', seeded(9)))
  })

  it('never deals the board it was asked to avoid', () => {
    const first = generate('Learn', seeded(3))
    // The same seed would deal `first` again; with avoid it must find another.
    const again = generate('Learn', seeded(3), first)
    expect(again).not.toEqual(first)
  })
})

describe('roll: scoring', () => {
  it('gives 3 stars at par, 2 within two rolls, 1 beyond, and 3 for a proved impossible board', () => {
    expect([starsFor(5, 5, false), starsFor(7, 5, false), starsFor(8, 5, false), starsFor(0, null, false)]).toEqual([3, 2, 1, 3])
    expect([starsFor(5, 5, true), starsFor(8, 5, true), starsFor(0, null, true)]).toEqual([2, 1, 2])
  })

  it('gives more XP on harder levels and for 3 stars', () => {
    expect([xpForBoard('Learn', 2), xpForBoard('Easy', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 100, 120])
  })

  it('names levels, directions and pips', () => {
    expect(levelKey('Hard')).toBe('roll:Hard')
    expect(Object.values(DIR_WORD)).toEqual(['up', 'right', 'down', 'left'])
    for (const f of [1, 2, 3, 4, 5, 6]) expect(PIPS[f]).toHaveLength(f)
  })
})

describe('approaches (the "where to look" hint)', () => {
  it('lists every free square beside the goal, with the top number the last roll needs', () => {
    const rng = seeded(77)
    for (const level of LEVELS) for (let k = 0; k < 25; k++) {
      const b = generate(level, rng), got = approaches(b)
      const beside = DIRS.filter(d => isFree(b, b.goal.x - { N: 0, E: 1, S: 0, W: -1 }[d], b.goal.y - { N: -1, E: 0, S: 1, W: 0 }[d]))
      expect(got.map(a => a.dir)).toEqual(beside)
      for (const a of got) {
        // Only one way up lands right from there, and it has that number on top.
        const right = ORIENTATIONS.filter(R => { const p = roll(b, { x: a.x, y: a.y, R }, a.dir); return p && atGoal(p, b.goal) })
        expect(right.map(top)).toEqual([a.top])
      }
    }
  })
})
