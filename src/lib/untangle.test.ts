import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  bestKey, circleStart, clampPt, crosses, EDGE, flatLimit, generate, hidden, hops, isUntangled, LEVELS, levelKey, meet, moveDot,
  partProof, planar, proof, R, RULES, runsOver, SING, singHz, SIZE, starsForSolve, stretch, tangled, tangles, teamLimit, twoTeams, WRONG_CLAIM, xpForBoard,
  type Edge, type Pt,
} from './untangle'

// Independent checks, written without the module's helpers.

/** Segments cross at an inner point: solve for the two parameters with fractions, no orientation trick. */
function handCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
  if (den === 0) return false
  const tn = (c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)
  const un = (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)
  const inside = (n: number) => (den > 0 ? n > 0 && n < den : n < 0 && n > den)
  return inside(tn) && inside(un)
}
/** Distance from p to the segment ab, by sampling 2001 points along it (a rough but independent check). */
function sampledDist(p: Pt, a: Pt, b: Pt): number {
  let best = Infinity
  for (let k = 0; k <= 2000; k++) {
    const t = k / 2000
    best = Math.min(best, Math.hypot(a.x + t * (b.x - a.x) - p.x, a.y + t * (b.y - a.y) - p.y))
  }
  return best
}
/** Two-colouring by trying every split (small n only). */
function bruteTwoTeams(n: number, edges: readonly Edge[]): boolean {
  for (let m = 0; m < 1 << n; m++) if (edges.every(([u, v]) => ((m >> u) & 1) !== ((m >> v) & 1))) return true
  return false
}
const degrees = (n: number, edges: readonly Edge[]) => {
  const d = Array(n).fill(0)
  for (const [u, v] of edges) { d[u]++; d[v]++ }
  return d
}
function connected(n: number, edges: readonly Edge[]): boolean {
  const parent = Array.from({ length: n }, (_, i) => i)
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])))
  for (const [u, v] of edges) parent[find(u)] = find(v)
  return new Set(parent.map((_, i) => find(i))).size === 1
}

describe('untangle: the crossing rule', () => {
  it('agrees with a hand-solved crossing test on random segments', () => {
    const rng = seeded(1)
    const pt = () => ({ x: Math.floor(rng() * 60), y: Math.floor(rng() * 60) })
    for (let k = 0; k < 4000; k++) {
      const a = pt(), b = pt(), c = pt(), d = pt()
      expect(crosses(a, b, c, d)).toBe(handCross(a, b, c, d))
    }
  })

  it('does not count lines that only touch at an end or run side by side', () => {
    expect(crosses({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(true)
    expect(crosses({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 0 })).toBe(false)
    expect(crosses({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }, { x: 15, y: 0 })).toBe(false)
    expect(crosses({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(false)
  })

  it('finds where two lines meet', () => {
    expect(meet({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toEqual({ x: 5, y: 5 })
  })

  it('says a line runs over a dot exactly when it passes closer than a dot radius', () => {
    const rng = seeded(2)
    for (let k = 0; k < 600; k++) {
      const a = { x: Math.floor(rng() * 400), y: Math.floor(rng() * 400) }
      const b = { x: Math.floor(rng() * 400), y: Math.floor(rng() * 400) }
      const p = { x: Math.floor(rng() * 400), y: Math.floor(rng() * 400) }
      const d = sampledDist(p, a, b)
      // Sampling can miss by a fraction of a unit, so skip the knife-edge cases.
      if (Math.abs(d - R) < 1) continue
      expect(runsOver(p, a, b)).toBe(d < R)
    }
    expect(runsOver({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 5 })).toBe(true)
  })

  it('counts crossings and dots run over, and who is upset', () => {
    // A square with both diagonals: one crossing. Dot 4 sits on the line 0–1.
    const pos = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 500 }, { x: 100, y: 500 }, { x: 300, y: 110 }]
    const edges: Edge[] = [[0, 2], [1, 3], [0, 1], [4, 1]]
    const t = tangles(edges, pos)
    expect(t.pairs).toEqual([[0, 1]])
    expect(t.over).toEqual([[4, 2]])
    expect(t.count).toBe(2)
    expect([...t.bad].sort()).toEqual([0, 1, 2])
    expect([...t.upset].sort()).toEqual([0, 1, 2, 3, 4])
    expect(isUntangled([[0, 1], [1, 2], [2, 3], [3, 0]], pos.slice(0, 4))).toBe(true)
    expect(isUntangled([[0, 1], [1, 2], [2, 3], [3, 0]], pos)).toBe(false)
  })
})

describe('untangle: why some networks cannot be untangled', () => {
  const k5: Edge[] = []
  for (let u = 0; u < 5; u++) for (let v = u + 1; v < 5; v++) k5.push([u, v])
  const k33: Edge[] = []
  for (let u = 0; u < 3; u++) for (let v = 3; v < 6; v++) k33.push([u, v])

  it('knows the limits', () => {
    expect(flatLimit(5)).toBe(9)
    expect(teamLimit(6)).toBe(8)
  })

  it('splits into two teams exactly when trying every split can', () => {
    const rng = seeded(3)
    for (let k = 0; k < 300; k++) {
      const n = 3 + Math.floor(rng() * 6), edges: Edge[] = []
      for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) if (rng() < 0.3) edges.push([u, v])
      const t = twoTeams(n, edges)
      expect(t !== null).toBe(bruteTwoTeams(n, edges))
      if (t) for (const [u, v] of edges) expect(t[u]).not.toBe(t[v])
    }
  })

  it('proves the two classic networks, and nothing for a small one', () => {
    expect(proof(5, k5)).toEqual({ kind: 'flat', lines: 10, limit: 9 })
    const p = proof(6, k33)
    expect(p?.kind).toBe('teams')
    expect(p && [p.lines, p.limit]).toEqual([9, 8])
    expect(proof(4, [[0, 1], [1, 2], [2, 3], [3, 0]])).toBeNull()
    expect(proof(2, [[0, 1]])).toBeNull()
  })

  it('builds networks that always have a counting proof, every dot joined in', () => {
    const rng = seeded(4)
    for (let k = 0; k < 200; k++) {
      const n = 6 + Math.floor(rng() * 7), edges = tangled(n, rng)
      const keys = edges.map(([u, v]) => `${u}-${v}`)
      expect(new Set(keys).size).toBe(edges.length)
      for (const [u, v] of edges) expect(u).toBeLessThan(v)
      expect(degrees(n, edges).every(d => d >= 2)).toBe(true)
      const p = proof(n, edges)
      expect(p).not.toBeNull()
      if (p?.kind === 'flat') expect(edges.length).toBeGreaterThan(3 * n - 6)
      if (p?.kind === 'teams') { expect(bruteTwoTeams(n, edges)).toBe(true); expect(edges.length).toBeGreaterThan(2 * n - 4) }
    }
  })
})

describe('untangle: boards', () => {
  it('builds networks that can be done with a drawing that has no tangles', () => {
    const rng = seeded(5)
    for (const level of LEVELS) for (let k = 0; k < 25; k++) {
      const { n, lines, r } = RULES[level]
      const { edges, solution } = planar(n, lines, rng, r)
      expect(edges.length).toBeGreaterThanOrEqual(lines[0])
      expect(edges.length).toBeLessThanOrEqual(lines[1])
      expect(connected(n, edges)).toBe(true)
      expect(degrees(n, edges).every(d => d >= 2)).toBe(true)
      // Checked with the hand-solved test and the sampled distance, not the module's own.
      for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
        const [u, v] = edges[i], [s, t] = edges[j]
        if (u !== s && u !== t && v !== s && v !== t) expect(handCross(solution[u], solution[v], solution[s], solution[t])).toBe(false)
      }
      for (const [u, v] of edges) solution.forEach((p, w) => { if (w !== u && w !== v) expect(sampledDist(p, solution[u], solution[v])).toBeGreaterThan(r) })
    }
  })

  it('deals every level tangled, on the board, and fair', () => {
    for (const level of LEVELS) for (let k = 0; k < 30; k++) {
      const b = generate(level, seeded(100 + k))
      expect(b.level).toBe(level)
      expect(b.start).toHaveLength(b.n)
      for (const p of b.start) { expect(p.x).toBeGreaterThanOrEqual(EDGE); expect(p.x).toBeLessThanOrEqual(SIZE - EDGE); expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true) }
      expect(tangles(b.edges, b.start, RULES[level].r).count).toBeGreaterThan(0)
      // Exactly one of: a drawing that proves it can be done, or a count that proves it can't.
      expect((b.solution === null) !== (b.proof === null)).toBe(true)
      if (b.solution) expect(isUntangled(b.edges, b.solution, RULES[level].r)).toBe(true)
    }
  })

  it('reaches the level minimum of tangles on most boards', () => {
    for (const level of LEVELS) {
      let met = 0
      for (let k = 0; k < 40; k++) { const b = generate(level, seeded(300 + k), false); if (tangles(b.edges, b.start, RULES[level].r).count >= RULES[level].minTangles) met++ }
      expect(met).toBeGreaterThanOrEqual(36)
    }
  })

  it('can force either kind of board, and is the same for the same seed', () => {
    expect(generate('Easy', seeded(9), true).proof).not.toBeNull()
    expect(generate('Easy', seeded(9), false).solution).not.toBeNull()
    expect(generate('Hard', seeded(11))).toEqual(generate('Hard', seeded(11)))
  })

  it('puts the dots evenly on a circle', () => {
    const pos = circleStart(8, seeded(12))
    for (const p of pos) expect(Math.round(Math.hypot(p.x - 500, p.y - 500))).toBeGreaterThanOrEqual(379)
    expect(new Set(pos.map(p => `${p.x},${p.y}`)).size).toBe(8)
  })
})

describe('untangle: the big levels', () => {
  const BIG = ['Expert', 'Master'] as const

  it('have smaller dots, and a dot counts as run over by its own size', () => {
    expect(RULES.Expert.r).toBeLessThan(R)
    expect(RULES.Master.r).toBeLessThan(RULES.Expert.r)
    const p = { x: 500, y: 540 }, a = { x: 100, y: 500 }, b = { x: 900, y: 500 }
    expect(runsOver(p, a, b)).toBe(true)
    expect(runsOver(p, a, b, RULES.Expert.r)).toBe(false)
  })

  it('hide a knot in a network with an ordinary number of lines, which counting the whole board does not give away', () => {
    const rng = seeded(21), kinds = new Set<string>()
    for (const level of BIG) for (let k = 0; k < 150; k++) {
      const { n, lines, core } = RULES[level]
      const { edges, dots } = hidden(n, lines, core!, rng)
      expect(edges.length).toBeGreaterThanOrEqual(lines[0])
      expect(edges.length).toBeLessThanOrEqual(lines[1])
      expect(new Set(edges.map(([u, v]) => `${u}-${v}`)).size).toBe(edges.length)
      for (const [u, v] of edges) { expect(u).toBeLessThan(v); expect(v).toBeLessThan(n) }
      expect(connected(n, edges)).toBe(true)
      expect(degrees(n, edges).every(d => d >= 2)).toBe(true)
      expect(edges.length).toBeLessThanOrEqual(flatLimit(n))
      // The knot, counted by hand: more lines between those dots than a flat drawing of them holds.
      expect(new Set(dots).size).toBe(dots.length)
      expect(dots.length).toBeGreaterThanOrEqual(core![0])
      expect(dots.length).toBeLessThanOrEqual(core![1])
      const mine = edges.flatMap(([u, v], i) => (dots.includes(u) && dots.includes(v) ? [i] : []))
      const p = partProof(n, edges, dots)!
      kinds.add(p.kind)
      expect(p.part).toEqual({ dots, at: mine })
      expect(p.lines).toBe(mine.length)
      expect(p.limit).toBe(p.kind === 'flat' ? 3 * dots.length - 6 : 2 * dots.length - 4)
      expect(p.lines).toBeGreaterThan(p.limit)
      if (p.kind === 'teams') {
        p.teams.forEach((t, v) => expect(t >= 0).toBe(dots.includes(v)))
        for (const i of mine) expect(p.teams[edges[i][0]]).not.toBe(p.teams[edges[i][1]])
      }
    }
    expect(kinds.size).toBe(2)
  })

  it('deal both kinds of board with line counts from the same range, all of it used by each', () => {
    for (const level of BIG) for (const cant of [true, false]) {
      const seen = new Set<number>()
      for (let k = 0; k < 150; k++) seen.add(generate(level, seeded(700 + k), cant).edges.length)
      const [lo, hi] = RULES[level].lines
      expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i))
    }
  })

  it('find no knot in dots that have room for their lines', () => {
    expect(partProof(5, [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4]], [0, 1, 2])).toBeNull()
  })

  it('are never pictures', () => {
    for (const level of BIG) for (let k = 0; k < 30; k++) expect(generate(level, seeded(900 + k)).picture).toBeNull()
  })
})

describe('untangle: moving, scoring and keys', () => {
  it('keeps a moved dot on the board on a whole point, leaving the input alone', () => {
    expect(clampPt({ x: -40, y: 2000.6 })).toEqual({ x: EDGE, y: SIZE - EDGE })
    const pos = [{ x: 100, y: 100 }, { x: 200, y: 200 }]
    expect(moveDot(pos, 1, { x: 333.4, y: 444.6 })).toEqual([{ x: 100, y: 100 }, { x: 333, y: 445 }])
    expect(pos[1]).toEqual({ x: 200, y: 200 })
  })

  it('counts hops from a dot for the win wave', () => {
    expect(hops(5, [[0, 1], [1, 2], [2, 3]], 0)).toEqual([0, 1, 2, 3, 0])
  })

  it('gives 3 stars, or 2 after a wrong claim, and XP by level', () => {
    expect(starsForSolve(false)).toBe(3)
    expect(starsForSolve(true)).toBe(2)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Hard', 2)).toBe(100)
    expect(xpForBoard('Expert', 3)).toBe(170)
    expect(xpForBoard('Master', 3)).toBe(230)
    expect(WRONG_CLAIM).toMatch(/Max 2 stars/)
    expect(levelKey('Easy')).toBe('untangle:Easy')
    expect(bestKey('Hard')).toBe('untangle:time:Hard')
  })
})

describe('untangle: bands that sing', () => {
  it('measures a dot by the average length of its own bands', () => {
    const pos = [{ x: 0, y: 0 }, { x: 300, y: 400 }, { x: 100, y: 0 }, { x: 900, y: 900 }]
    const edges: Edge[] = [[0, 1], [0, 2], [1, 2]]
    expect(stretch(edges, pos, 0)).toBe(300)
    expect(stretch(edges, pos, 3)).toBe(0)
  })

  it('climbs from G3 to G5, always higher for a longer stretch, and holds still past either end', () => {
    expect(singHz(SING.short)).toBe(196)
    expect(singHz(SING.long)).toBe(784)
    expect(singHz((SING.short + SING.long) / 2)).toBeCloseTo(392)
    for (let l = SING.short; l < SING.long; l += 25) expect(singHz(l + 25)).toBeGreaterThan(singHz(l))
    expect(singHz(0)).toBe(196)
    expect(singHz(2000)).toBe(784)
  })
})
