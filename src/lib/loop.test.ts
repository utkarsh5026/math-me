import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  broken, check, cluesOf, countSolutions, CROSS, crossings, dotEdges, edgeCount, edgeEnds, generate, hEdge, isLoopRegion, isVertical,
  LEVELS, levelKey, LINE, loopOf, nextStep, randomRegion, rings, sides, solvesByRules, SPEC, starsFor, UNKNOWN, vEdge, xpForBoard,
} from './loop'

// ---- Independent helpers: plain coordinate loops, never the code under test. ----

type Dot = [number, number]
/** Every edge as a pair of dots, in the order the module documents: across first, row by row, then down. */
function edgeList(w: number, h: number): [Dot, Dot][] {
  const out: [Dot, Dot][] = []
  for (let r = 0; r <= h; r++) for (let c = 0; c < w; c++) out.push([[r, c], [r, c + 1]])
  for (let r = 0; r < h; r++) for (let c = 0; c <= w; c++) out.push([[r, c], [r + 1, c]])
  return out
}
const same = (a: Dot, b: Dot) => a[0] === b[0] && a[1] === b[1]
/** The four edges round square (r,c), found by looking for their dots. */
function around(w: number, h: number, r: number, c: number): number[] {
  const E = edgeList(w, h)
  const want: [Dot, Dot][] = [[[r, c], [r, c + 1]], [[r + 1, c], [r + 1, c + 1]], [[r, c], [r + 1, c]], [[r, c + 1], [r + 1, c + 1]]]
  return want.map(([a, b]) => E.findIndex(([p, q]) => same(p, a) && same(q, b)))
}
/** True if the chosen edges make exactly one closed loop: every dot has 0 or 2, and walking round covers them all. */
function oneLoop(w: number, h: number, on: boolean[]): boolean {
  const E = edgeList(w, h)
  const used = E.filter((_, i) => on[i])
  if (used.length < 4) return false
  const key = (d: Dot) => d[0] * 100 + d[1]
  const deg = new Map<number, number>()
  for (const [a, b] of used) { deg.set(key(a), (deg.get(key(a)) ?? 0) + 1); deg.set(key(b), (deg.get(key(b)) ?? 0) + 1) }
  if ([...deg.values()].some(d => d !== 2)) return false
  const left = used.slice()
  let cur = left[0][1]
  const start = left[0][0]
  left.splice(0, 1)
  while (!same(cur, start)) {
    const k = left.findIndex(([a, b]) => same(a, cur) || same(b, cur))
    if (k < 0) return false
    const [a, b] = left[k]
    cur = same(a, cur) ? b : a
    left.splice(k, 1)
  }
  return left.length === 0
}
/** The edges between squares on different sides, with off-board as outside. */
function edgesOf(w: number, h: number, inside: boolean[]): boolean[] {
  const at = (r: number, c: number) => r >= 0 && r < h && c >= 0 && c < w && inside[r * w + c]
  return edgeList(w, h).map(([a, b]) => (a[0] === b[0]
    ? at(a[0] - 1, a[1]) !== at(a[0], a[1]) // across: squares above and below
    : at(a[0], a[1] - 1) !== at(a[0], a[1]))) // down: squares left and right
}
/** All answers, by trying every set of inside squares (every single loop is the edge of exactly one such set). */
/** Every inside region of a w×h board whose edge is one closed loop, with that loop. Worked out once per size. */
const SHAPES = new Map<string, { inside: boolean[]; on: boolean[] }[]>()
function loopShapes(w: number, h: number) {
  const key = `${w}x${h}`
  let list = SHAPES.get(key)
  if (!list) {
    list = []
    const n = w * h
    for (let mask = 1; mask < 1 << n; mask++) {
      const inside = Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1)
      const on = edgesOf(w, h, inside)
      if (oneLoop(w, h, on)) list.push({ inside, on })
    }
    SHAPES.set(key, list)
  }
  return list
}
function bruteAnswers(w: number, h: number, clues: (number | null)[]): boolean[][] {
  return loopShapes(w, h)
    .filter(({ on }) => clues.every((v, i) => v === null || around(w, h, Math.floor(i / w), i % w).filter(e => on[e]).length === v))
    .map(s => s.inside)
}
const marksFor = (loop: boolean[]) => Int8Array.from(loop, x => (x ? LINE : CROSS))

describe('board geometry', () => {
  it('numbers edges in the documented order and finds their dots', () => {
    for (const [w, h] of [[1, 1], [3, 2], [4, 4], [7, 5]]) {
      const E = edgeList(w, h)
      expect(edgeCount(w, h)).toBe(E.length)
      E.forEach(([a, b], e) => {
        expect(edgeEnds(w, h, e)).toEqual([a, b])
        expect(isVertical(w, h, e)).toBe(a[1] === b[1])
      })
      for (let r = 0; r <= h; r++) for (let c = 0; c < w; c++) expect(E[hEdge(w, r, c)]).toEqual([[r, c], [r, c + 1]])
      for (let r = 0; r < h; r++) for (let c = 0; c <= w; c++) expect(E[vEdge(w, h, r, c)]).toEqual([[r, c], [r + 1, c]])
    }
  })

  it('lists each square\'s four sides and each dot\'s edges', () => {
    for (const [w, h] of [[2, 2], [5, 3]]) {
      const E = edgeList(w, h)
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) expect(sides(w, h, r, c)).toEqual(around(w, h, r, c))
      for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) {
        const mine = E.flatMap(([a, b], i) => (same(a, [r, c]) || same(b, [r, c]) ? [i] : []))
        expect([...dotEdges(w, h, r, c)].sort((x, y) => x - y)).toEqual(mine)
        const corner = (r === 0 || r === h) && (c === 0 || c === w), side = r === 0 || r === h || c === 0 || c === w
        expect(mine.length).toBe(corner ? 2 : side ? 3 : 4)
      }
    }
  })

  it('turns inside squares into the loop round them and the numbers it gives', () => {
    const rng = seeded(3)
    for (let t = 0; t < 40; t++) {
      const w = 2 + (t % 5), h = 2 + ((t * 3) % 4)
      const inside = Array.from({ length: w * h }, () => rng() < 0.5)
      const on = edgesOf(w, h, inside)
      expect(loopOf(w, h, inside)).toEqual(on)
      expect(cluesOf(w, h, inside)).toEqual(inside.map((_, i) => around(w, h, Math.floor(i / w), i % w).filter(e => on[e]).length))
    }
  })

  it('says a set of squares is a loop shape exactly when its edge is one closed loop', () => {
    for (const [w, h] of [[3, 3], [4, 3], [4, 4]]) {
      const n = w * h
      for (let mask = 0; mask < 1 << n; mask++) {
        const inside = Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1)
        expect(isLoopRegion(w, h, inside)).toBe(oneLoop(w, h, edgesOf(w, h, inside)))
      }
    }
  })
})

// Slow CI runners with coverage need more than the default timeout, as in mines.test.ts.
describe('exact solver', { timeout: 60_000 }, () => {
  it('counts answers the same as trying every possibility, on many small boards', () => {
    const rng = seeded(11)
    for (let t = 0; t < 120; t++) {
      const [w, h] = [[3, 3], [4, 3], [3, 4], [4, 4], [2, 5]][t % 5]
      const n = w * h
      // Half the time numbers from a real loop with some taken away; half the time numbers at random.
      let clues: (number | null)[]
      if (t % 2 === 0) {
        const inside = randomRegion(w, h, rng)
        clues = cluesOf(w, h, inside).map(v => (rng() < 0.45 ? v : null))
      } else clues = Array.from({ length: n }, () => (rng() < 0.4 ? Math.floor(rng() * 4) : null))
      const all = bruteAnswers(w, h, clues)
      const got = countSolutions(w, h, clues, 1000)
      expect(got.count).toBe(all.length)
      if (all.length) expect(all.map(a => a.join())).toContain(got.first!.join())
      else expect(got.first).toBeNull()
      expect(countSolutions(w, h, clues, 2).count).toBe(Math.min(2, all.length))
    }
  })

  it('finds no answer for a board of zeros and exactly one for a single square with a 4', () => {
    expect(countSolutions(3, 3, Array(9).fill(0)).count).toBe(0)
    expect(countSolutions(1, 1, [4]).count).toBe(1)
    expect(countSolutions(2, 2, [4, 1, 1, 0]).count).toBe(1)
  })
})

describe('board maker', { timeout: 60_000 }, () => {
  it('grows random regions that are loop shapes of roughly the asked size', () => {
    const rng = seeded(5)
    for (let t = 0; t < 30; t++) {
      const inside = randomRegion(6, 6, rng, 0.5)
      expect(oneLoop(6, 6, edgesOf(6, 6, inside))).toBe(true)
      const k = inside.filter(Boolean).length
      expect(k).toBeGreaterThanOrEqual(6)
      expect(k).toBeLessThanOrEqual(18)
    }
  })

  it('makes boards with the level\'s size, numbers that match the answer, and only one answer', () => {
    for (const level of LEVELS) {
      for (let s = 1; s <= (level === 'Hard' ? 6 : 10); s++) {
        const b = generate(level, seeded(s * 101 + level.length))
        const { size, keep, logic } = SPEC[level]
        expect([b.w, b.h, b.level]).toEqual([size, size, level])
        expect(oneLoop(b.w, b.h, b.loop)).toBe(true)
        expect(edgesOf(b.w, b.h, b.inside)).toEqual(b.loop)
        const full = b.inside.map((_, i) => around(b.w, b.h, Math.floor(i / b.w), i % b.w).filter(e => b.loop[e]).length)
        b.clues.forEach((v, i) => { if (v !== null) expect(v).toBe(full[i]) })
        const shown = b.clues.filter(v => v !== null).length
        expect(shown).toBeGreaterThanOrEqual(Math.ceil(keep * size * size))
        if (size === 4) expect(bruteAnswers(4, 4, b.clues)).toHaveLength(1)
        else expect(countSolutions(b.w, b.h, b.clues, 2).count).toBe(1)
        if (logic !== 'any') expect(solvesByRules(b, logic === 'try')).toBe(true)
      }
    }
  })

  it('keeps easy boards fuller than hard ones', () => {
    const avg = (level: (typeof LEVELS)[number]) => {
      let t = 0
      for (let s = 1; s <= 5; s++) { const b = generate(level, seeded(s)); t += b.clues.filter(v => v !== null).length / (b.w * b.h) }
      return t / 5
    }
    expect(avg('Learn')).toBeGreaterThan(avg('Medium'))
    expect(avg('Easy')).toBeGreaterThan(avg('Hard'))
  })

  it('makes the same board from the same seed', () => {
    expect(generate('Medium', seeded(42))).toEqual(generate('Medium', seeded(42)))
    expect(generate('Easy', seeded(1)).clues).not.toEqual(generate('Easy', seeded(2)).clues)
  })

  it('works with the default random source', () => {
    const b = generate('Learn')
    expect(countSolutions(b.w, b.h, b.clues).count).toBe(1)
  })
})

describe('step-by-step rules', { timeout: 60_000 }, () => {
  it('only ever settles edges the way the answer has them, and names a real reason', () => {
    const kinds = new Set<string>()
    for (const level of LEVELS) for (let s = 1; s <= 6; s++) {
      const b = generate(level, seeded(s * 7 + 1))
      const marks = new Int8Array(edgeCount(b.w, b.h))
      for (let guard = 0; guard < 200; guard++) {
        const step = nextStep(b, marks, true)
        if (!step) break
        kinds.add(step.why.kind)
        expect(step.edges.length).toBeGreaterThan(0)
        for (const e of step.edges) {
          expect(marks[e]).toBe(UNKNOWN)
          expect(b.loop[e]).toBe(step.mark === LINE)
          marks[e] = step.mark
        }
        const why = step.why
        if (why.kind === 'full' || why.kind === 'needs') {
          expect(b.clues[why.cell]).not.toBeNull()
          expect(sides(b.w, b.h, Math.floor(why.cell / b.w), why.cell % b.w)).toEqual(expect.arrayContaining(step.edges))
        }
        if (why.kind === 'early' || why.kind === 'try') expect(step.edges).toEqual([why.edge])
      }
    }
    for (const k of ['full', 'needs', 'busy', 'dead', 'onward', 'try']) expect(kinds).toContain(k)
  })

  it('crosses an edge that would close a small loop too early', () => {
    // 3×1 board; lines round the first square except its right side. Closing it would leave the 1 on the right unhappy.
    const w = 3, h = 1, clues = [null, null, 1]
    const marks = new Int8Array(edgeCount(w, h))
    for (const e of [hEdge(w, 0, 0), hEdge(w, 1, 0), vEdge(w, h, 0, 0)]) marks[e] = LINE
    // Make the simple rules have nothing else to say first.
    let step = nextStep({ w, h, clues }, marks)
    while (step && step.why.kind !== 'early') { for (const e of step.edges) marks[e] = step.mark; step = nextStep({ w, h, clues }, marks) }
    expect(step?.why).toEqual({ kind: 'early', edge: vEdge(w, h, 0, 1) })
    expect(step?.mark).toBe(CROSS)
  })

  it('returns nothing once every edge is settled, and nothing on an empty board with no numbers', () => {
    const b = generate('Learn', seeded(9))
    expect(nextStep(b, marksFor(b.loop), true)).toBeNull()
    expect(nextStep({ w: 3, h: 3, clues: Array(9).fill(null) }, new Int8Array(edgeCount(3, 3)))).toBeNull()
  })

  it('spots a broken number, a crowded dot, a dead end and a loop closed too soon', () => {
    const w = 2, h = 2
    const none = Array(4).fill(null)
    const m = () => new Int8Array(edgeCount(w, h))
    const a = m(); a[hEdge(w, 0, 0)] = LINE
    expect(broken({ w, h, clues: [0, null, null, null] }, a)).toEqual({ cell: 0, dot: null })
    const b = m(); for (const e of sides(w, h, 0, 0)) b[e] = CROSS
    expect(broken({ w, h, clues: [1, null, null, null] }, b)).toEqual({ cell: 0, dot: null })
    const c = m(); for (const e of dotEdges(w, h, 1, 1).slice(0, 3)) c[e] = LINE
    expect(broken({ w, h, clues: none }, c)).toEqual({ cell: null, dot: 4 })
    const d = m(); d[hEdge(w, 0, 0)] = LINE; for (const e of dotEdges(w, h, 0, 1)) if (d[e] === UNKNOWN) d[e] = CROSS
    expect(broken({ w, h, clues: none }, d)).toEqual({ cell: null, dot: 1 })
    const e = m(); for (const x of sides(w, h, 0, 0)) e[x] = LINE
    expect(broken({ w, h, clues: [null, null, null, 1] }, e)).toEqual({ cell: null, dot: null })
    expect(broken({ w, h, clues: [4, null, null, null] }, e)).toBeNull()
    expect(broken({ w, h, clues: none }, m())).toBeNull()
  })
})

describe('checking the player\'s lines', () => {
  it('knows a right answer, and walks round it', () => {
    const b = generate('Easy', seeded(4))
    const ck = check(b, marksFor(b.loop))
    expect(ck.closed).toBe(true)
    expect(ck.solved).toBe(true)
    expect(ck.path).toHaveLength(b.loop.filter(Boolean).length)
    // Each step of the path is one edge long.
    ck.path.forEach((p, i) => { const q = ck.path[(i + 1) % ck.path.length]; expect(Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])).toBe(1) })
  })

  it('counts lines per square and per dot, and tells a wrong loop from a right one', () => {
    const w = 2, h = 2, clues = [2, null, null, 2]
    const sq = new Int8Array(edgeCount(w, h))
    for (const e of sides(w, h, 0, 0)) sq[e] = LINE
    const ck = check({ w, h, clues }, sq)
    expect(ck.count).toEqual([4, 1, 1, 0])
    expect(ck.deg).toEqual([2, 2, 0, 2, 2, 0, 0, 0, 0])
    expect(ck.closed).toBe(true)
    expect(ck.solved).toBe(false)
    sq[sides(w, h, 0, 0)[1]] = UNKNOWN
    expect(check({ w, h, clues }, sq)).toMatchObject({ closed: false, solved: false, path: [] })
    // Two separate loops are not one loop.
    const two = new Int8Array(edgeCount(3, 1))
    for (const e of [...sides(3, 1, 0, 0), ...sides(3, 1, 0, 2)]) two[e] = LINE
    expect(check({ w: 3, h: 1, clues: [null, null, null] }, two).closed).toBe(false)
  })

  it('counts crossings to the right edge: odd exactly for inside squares', () => {
    for (let s = 1; s <= 5; s++) {
      const b = generate('Medium', seeded(s))
      const marks = marksFor(b.loop)
      for (let r = 0; r < b.h; r++) for (let c = 0; c < b.w; c++) expect(crossings(b.w, b.h, marks, r, c).length % 2 === 1).toBe(b.inside[r * b.w + c])
    }
  })

  it('numbers inside squares by how far they are from the loop', () => {
    const w = 5, h = 5
    const inside = Array.from({ length: 25 }, (_, i) => { const r = Math.floor(i / 5), c = i % 5; return r >= 1 && r <= 3 && c >= 1 && c <= 3 })
    const d = rings(w, h, inside)
    expect(d[12]).toBe(1)
    expect(d[6]).toBe(0)
    expect(d[0]).toBe(-1)
    expect(rings(2, 1, [true, true])).toEqual([0, 0])
  })
})

describe('scoring', () => {
  it('takes a star for each wrong loop, never below one, and caps at two after the answer hint', () => {
    expect([0, 1, 2, 5].map(n => starsFor(n, false))).toEqual([3, 2, 1, 1])
    expect([0, 1, 2].map(n => starsFor(n, true))).toEqual([2, 2, 1])
  })

  it('gives more XP on harder levels and for three stars', () => {
    expect(xpForBoard('Learn', 1)).toBe(30)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Hard', 3)).toBe(110)
    expect(LEVELS.map(l => xpForBoard(l, 2))).toEqual([30, 40, 60, 90])
    expect(levelKey('Medium')).toBe('loop:Medium')
  })
})
