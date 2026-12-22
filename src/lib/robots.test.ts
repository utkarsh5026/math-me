import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { lookAt, addWall, apply, blockers, DEBUT, debut, DIRS, emptyWalls, generate, innerWalls, LEVELS, levelKey, nextStage, pieceKey, pieceOpen, pieceProgress, PIECES, unlockedPieces, RULES, slide, solve, starsFor, stops, trace, xpForBoard, type Board, type Piece, type PieceKind, wallAt } from './robots'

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

// Independent model for pieces: row/column stepping, pieces looked up in plain maps,
// doors as a set of forbidden one-way steps, and "goes round forever" as more steps
// than there are (cell, direction) states.
function handPieceSlide(n: number, blocked: Set<string>, pieces: readonly Piece[], pos: readonly number[], i: number, d: number) {
  const bump = new Map<number, string>(), twin = new Map<number, number>(), pads = new Set<number>(), noGo = new Set<string>()
  for (const p of pieces) {
    if (p.kind === 'bumper') bump.set(p.cell, p.slant)
    else if (p.kind === 'pad') pads.add(p.cell)
    else if (p.kind === 'portal') { twin.set(p.a, p.b); twin.set(p.b, p.a) }
    else { const [dr, dc] = STEP[p.dir], next = (Math.floor(p.cell / n) + dr) * n + (p.cell % n) + dc; noGo.add(`${next}>${p.cell}`) }
  }
  const others = pos.filter((_, j) => j !== i)
  // '/' swaps up with right and down with left; '\' swaps up with left and down with right.
  const turn = (slant: string, [dr, dc]: [number, number]): [number, number] => (slant === '/' ? [-dc, -dr] : [dc, dr])
  let r = Math.floor(pos[i] / n), k = pos[i] % n, [dr, dc] = STEP[d]
  for (let steps = 0; steps <= 4 * n * n; steps++) {
    const r2 = r + dr, k2 = k + dc, here = r * n + k, there = r2 * n + k2
    if (r2 < 0 || r2 >= n || k2 < 0 || k2 >= n || blocked.has(edge(here, there)) || noGo.has(`${here}>${there}`) || others.includes(there)) return here
    r = r2; k = k2
    if (pads.has(there)) return there
    const s = bump.get(there)
    if (s) [dr, dc] = turn(s, [dr, dc])
    const t = twin.get(there)
    if (t !== undefined) { if (others.includes(t)) return there; r = Math.floor(t / n); k = t % n }
  }
  return pos[i]
}
function bruteP(n: number, walls: readonly number[], pieces: readonly Piece[], start: readonly number[], target: number, max: number) {
  const blocked = edges(n, walls)
  const go = (pos: readonly number[], left: number): boolean => {
    if (pos[0] === target) return true
    if (!left) return false
    for (let i = 0; i < pos.length; i++) for (let d = 0; d < 4; d++) {
      const to = handPieceSlide(n, blocked, pieces, pos, i, d)
      if (to === pos[i]) continue
      const np = pos.slice(); np[i] = to
      if (go(np, left - 1)) return true
    }
    return false
  }
  for (let depth = 0; depth <= max; depth++) if (go(start, depth)) return depth
  return null
}
/** Random pieces of every kind on a random small board (they may overlap robots or each other's cells' neighbours). */
function randomPieces(rng: () => number, n: number, taken: number[]): Piece[] {
  const ri = (k: number) => Math.floor(rng() * k), used = new Set(taken), out: Piece[] = []
  const free = () => { for (;;) { const c = ri(n * n); if (!used.has(c)) { used.add(c); return c } } }
  for (let p = 0; p < 1 + ri(3); p++) {
    const kind = PIECES[ri(4)]
    if (kind === 'bumper') out.push({ kind, cell: free(), slant: rng() < 0.5 ? '/' : '\\' })
    else if (kind === 'pad') out.push({ kind, cell: free() })
    else if (kind === 'portal') out.push({ kind, a: free(), b: free() })
    else {
      const cell = ri(n * n), dir = ri(4), r = Math.floor(cell / n) + STEP[dir][0], c = (cell % n) + STEP[dir][1]
      if (r >= 0 && r < n && c >= 0 && c < n && !out.some(q => q.kind === 'door' && (q.cell === cell || q.cell === r * n + c))) out.push({ kind, cell, dir })
    }
  }
  return out
}
const kinds = (ps: readonly Piece[]) => [...new Set(ps.map(p => p.kind))]

describe('robots: pieces', () => {
  const n = 4, w = emptyWalls(4)
  it('turns at a bumper the way it slants, and stops on it if the way out is blocked', () => {
    expect(slide(n, w, [14], 0, 0, [{ kind: 'bumper', cell: 6, slant: '/' }])).toBe(7) // up, then right
    expect(slide(n, w, [14], 0, 0, [{ kind: 'bumper', cell: 6, slant: '\\' }])).toBe(4) // up, then left
    expect(slide(n, w, [4], 0, 1, [{ kind: 'bumper', cell: 6, slant: '/' }])).toBe(2) // right, then up
    expect(slide(n, w, [14, 7], 0, 0, [{ kind: 'bumper', cell: 6, slant: '/' }])).toBe(6) // turned right into Bop: stops on the bumper
    expect(slide(n, w, [6], 0, 0, [{ kind: 'bumper', cell: 6, slant: '/' }])).toBe(2) // starting on it: no turn
  })

  it('lets robots through a door only the way its arrow points', () => {
    const door: Piece[] = [{ kind: 'door', cell: 6, dir: 0 }] // between 6 and 2, through upwards
    expect(slide(n, w, [14], 0, 0, door)).toBe(2)
    expect(slide(n, w, [2], 0, 2, door)).toBe(2) // against the arrow: a wall, no move
    expect(slide(n, w, [1], 0, 1, door)).toBe(3) // sideways past it: no effect
    expect(trace(n, w, [2], 0, 2, door).path).toEqual([{ cell: 2, door: 0, shut: true }])
    expect(trace(n, w, [14], 0, 0, door).path).toEqual([{ cell: 14 }, { cell: 10 }, { cell: 6, door: 0 }, { cell: 2 }])
  })

  it('sends a robot out of the twin portal, unless a robot sits on the twin', () => {
    const portal: Piece[] = [{ kind: 'portal', a: 6, b: 9 }]
    expect(slide(n, w, [14], 0, 0, portal)).toBe(1) // up into 6, out of 9, on up to 1
    expect(slide(n, w, [14, 9], 0, 0, portal)).toBe(6)
    expect(slide(n, w, [6], 0, 0, portal)).toBe(2) // starting on it: no jump
    expect(trace(n, w, [14], 0, 0, portal).path.map(s => s.cell)).toEqual([14, 10, 6, 9, 5, 1])
  })

  it('stops a robot on a sticky pad, and lets it leave', () => {
    expect(slide(n, w, [14], 0, 0, [{ kind: 'pad', cell: 6 }])).toBe(6)
    expect(slide(n, w, [6], 0, 0, [{ kind: 'pad', cell: 6 }])).toBe(2)
  })

  it('treats a slide that would go round forever as no move', () => {
    const loop: Piece[] = [{ kind: 'bumper', cell: 5, slant: '/' }, { kind: 'bumper', cell: 9, slant: '\\' }, { kind: 'bumper', cell: 10, slant: '/' }, { kind: 'bumper', cell: 6, slant: '\\' }]
    expect(slide(n, w, [6], 0, 3, loop)).toBe(6)
    expect(stops(n, w, [6], 0, loop).map(s => s.dir)).not.toContain(3)
  })

  it('matches the step-by-step model on random boards with every kind of piece', () => {
    const rng = seeded(11)
    for (let t = 0; t < 600; t++) {
      const n = 4 + (t % 3), b = randomBoard(rng, n, 3), pieces = randomPieces(rng, n, [...b.robots]), blocked = edges(n, b.walls)
      for (let i = 0; i < 3; i++) for (let d = 0; d < 4; d++) {
        const tr = trace(n, b.walls, b.robots, i, d, pieces)
        expect(tr.to).toBe(handPieceSlide(n, blocked, pieces, b.robots, i, d))
        expect(slide(n, b.walls, b.robots, i, d, pieces)).toBe(tr.to)
        // The path starts at the robot, ends where it stops, and steps one cell at a time except through a portal.
        expect(tr.path[0].cell).toBe(b.robots[i]); expect(tr.path[tr.path.length - 1].cell).toBe(tr.to)
        tr.path.forEach((s, k) => {
          if (!k || s.event === 'warp-out') return
          const a = tr.path[k - 1].cell
          expect(Math.abs(Math.floor(a / n) - Math.floor(s.cell / n)) + Math.abs((a % n) - (s.cell % n))).toBe(1)
        })
      }
    }
  })

  it('finds the fewest moves with pieces, matching a search over every move sequence', () => {
    const rng = seeded(12)
    let solved = 0
    for (let t = 0; t < 200; t++) {
      const n = 4, b = randomBoard(rng, n, 2), pieces = randomPieces(rng, n, [...b.robots, b.target])
      const s = solve(n, b.walls, b.robots, b.target, false, 5, pieces)
      expect(s?.par ?? null).toBe(bruteP(n, b.walls, pieces, b.robots, b.target, 5))
      if (s) { solved++; expect(s.moves.reduce<number[]>((p, m) => apply(n, b.walls, p, m, pieces), [...b.robots])[0]).toBe(b.target) }
    }
    expect(solved).toBeGreaterThan(80)
  })
})

describe('robots: debut boards', () => {
  for (const kind of PIECES) for (const stage of [0, 1, 2]) {
    it(`${kind} board ${stage + 1} uses only ${kind}s, needs them, and has exact par`, () => {
      const r = DEBUT[stage], rng = seeded(stage * 7 + kind.length)
      for (let t = 0; t < 12; t++) {
        const b = debut(kind, stage, rng)
        expect(b.debut).toEqual({ kind, stage })
        expect([b.n, b.robots.length]).toEqual([r.n, r.robots])
        expect(innerWalls(b.n, b.walls)).toEqual([])
        expect(kinds(b.pieces)).toEqual([kind])
        expect(b.pieces).toHaveLength(kind === 'portal' ? 1 : r.count)
        expect(b.robots).not.toContain(b.target)
        b.pieces.forEach(p => { if (p.kind === 'bumper') expect([...b.robots, b.target]).not.toContain(p.cell) })
        expect(b.par).toBeGreaterThanOrEqual(r.par[0]); expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(bruteP(b.n, b.walls, b.pieces, b.robots, b.target, r.par[1])).toBe(b.par)
        const bare = bruteP(b.n, b.walls, [], b.robots, b.target, b.par)
        expect(bare).toBeNull() // without the pieces, par can't be met
        expect(b.solution.reduce<number[]>((p, m) => apply(b.n, b.walls, p, m, b.pieces), [...b.robots])[0]).toBe(b.target)
        // Every piece is touched by some first slide.
        b.pieces.forEach((_, k) => expect(b.robots.some((_, i) => [0, 1, 2, 3].some(d => trace(b.n, b.walls, b.robots, i, d, b.pieces).path.some(s => s.piece === k || s.door === k)))).toBe(true))
      }
    })
  }

  it('gives the same debut board for the same seed, and never the one to avoid', () => {
    expect(debut('door', 2, seeded(4))).toEqual(debut('door', 2, seeded(4)))
    const first = debut('pad', 0, seeded(9)), again = debut('pad', 0, seeded(9), first)
    expect(JSON.stringify(again)).not.toBe(JSON.stringify(first))
  })
})

describe('robots: unlocked pieces in the levels', () => {
  it('never puts pieces on Easy, or anywhere before one is unlocked', () => {
    const rng = seeded(31)
    for (let t = 0; t < 10; t++) expect(generate('Easy', rng, undefined, [...PIECES]).pieces).toEqual([])
    for (let t = 0; t < 10; t++) expect(generate('Hard', rng).pieces).toEqual([])
  })

  for (const level of ['Medium', 'Hard'] as const) {
    it(`${level} boards carry only unlocked pieces, which matter, and still need a helper`, () => {
      const rng = seeded(level.length * 5), unlocked: PieceKind[] = ['bumper', 'portal']
      let withPieces = 0
      for (let t = 0; t < 30; t++) {
        const b = generate(level, rng, undefined, unlocked), r = RULES[level]
        expect(kinds(b.pieces).every(k => unlocked.includes(k))).toBe(true)
        expect(kinds(b.pieces).length).toBeLessThanOrEqual(1)
        expect(b.par).toBeGreaterThanOrEqual(r.par[0]); expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(b.par).toBe(solve(b.n, b.walls, b.robots, b.target, false, 20, b.pieces)!.par)
        expect(b.solution.reduce<number[]>((p, m) => apply(b.n, b.walls, p, m, b.pieces), [...b.robots])[0]).toBe(b.target)
        expect(solve(b.n, b.walls, b.robots, b.target, true, b.par, b.pieces)).toBeNull()
        if (b.pieces.length) { withPieces++; expect(solve(b.n, b.walls, b.robots, b.target, false, b.par)).toBeNull() }
      }
      expect(withPieces).toBeGreaterThan(10)
      expect(withPieces).toBeLessThan(30)
    })
  }
})

describe('robots: the piece trail', () => {
  it('opens each piece after the one before it, and unlocks a piece for the levels once its three boards are solved', () => {
    const best: Record<string, number> = {}
    expect(PIECES.map(k => pieceOpen(best, k))).toEqual([true, false, false, false])
    expect(unlockedPieces(best)).toEqual([])
    expect([nextStage(best, 'bumper'), pieceProgress(best).bumper]).toEqual([0, 0])
    best[pieceKey('bumper')] = 2
    expect([pieceOpen(best, 'door'), nextStage(best, 'bumper')]).toEqual([false, 2])
    best[pieceKey('bumper')] = 3
    expect(PIECES.map(k => pieceOpen(best, k))).toEqual([true, true, false, false])
    expect(unlockedPieces(best)).toEqual(['bumper'])
    expect(nextStage(best, 'bumper')).toBe(0) // all done: replay from the first
    best[pieceKey('door')] = 9 // a bad saved value counts as done, no more
    expect([pieceProgress(best).door, unlockedPieces(best)]).toEqual([3, ['bumper', 'door']])
    expect(pieceKey('pad')).toBe('robots:piece:pad')
  })
})

describe('lookAt (the "where to look" hint)', () => {
  it('points at the end of a shortest way home, all the way there', () => {
    const rng = seeded(41), seen = new Set<string>()
    const boards = [...LEVELS.flatMap(l => Array.from({ length: 12 }, () => generate(l, rng))), ...LEVELS.map(l => generate(l, rng, undefined, PIECES)), ...PIECES.flatMap(k => [0, 1, 2].map(s => debut(k, s, rng)))]
    for (const b of boards) {
      let pos: readonly number[] = b.robots
      for (;;) {
        const way = solve(b.n, b.walls, pos, b.target, false, 20, b.pieces)!, look = lookAt(b.n, b.walls, pos, b.target, b.pieces)
        if (!way.par) { expect(look).toBeNull(); break }
        seen.add(look!.kind)
        expect(look!.kind === 'last').toBe(way.par === 1)
        // Play it out: just before the last slide, Zip (or the helper) stands on the cell shown.
        const before = way.moves.slice(0, -1).reduce<readonly number[]>((p, m) => apply(b.n, b.walls, p, m, b.pieces), pos)
        expect(look!.kind === 'helper' ? before.slice(1) : [before[0]]).toContain(look!.cell)
        if (look!.kind === 'helper') expect(before[0]).toBe(pos[0])
        if (look!.kind === 'launch') expect(look!.cell).not.toBe(pos[0])
        pos = apply(b.n, b.walls, pos, way.moves[0], b.pieces)
      }
    }
    expect([...seen].sort()).toEqual(['helper', 'last', 'launch'])
  })

  it('has nothing to say when Zip is stuck', () => {
    // One robot in an empty box only ever reaches corners, never the middle.
    expect(lookAt(3, emptyWalls(3), [0], 4)).toBeNull()
  })
})
