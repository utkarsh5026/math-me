import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  addWall, canGo, COUNT, DIRS, doorSide, edgeCells, emptyWalls, foeStep, generate, KINDS, LEVELS, levelKey, MOVES, nextTrap, pattern, piStep, playOut, RULES, rulesFor,
  runWins, solve, starsFor, stepTo, trapsIn, turn, WAIT, walk, xpForBoard, type Board, type Kind, type Maze,
} from './chaser'

// Pi's rule, written again from scratch with rows and columns, so piStep is
// checked against something other than itself. open(r, c, dr, dc) says
// whether the side of (r, c) facing (dr, dc) has no wall.
function refPi(open: (r: number, c: number, dr: number, dc: number) => boolean, pr: number, pc: number, yr: number, yc: number): [number, number] {
  if (yc > pc && open(pr, pc, 0, 1)) return [pr, pc + 1]
  if (yc < pc && open(pr, pc, 0, -1)) return [pr, pc - 1]
  if (yr > pr && open(pr, pc, 1, 0)) return [pr + 1, pc]
  if (yr < pr && open(pr, pc, -1, 0)) return [pr - 1, pc]
  return [pr, pc]
}
const openOf = (m: Maze) => (r: number, c: number, dr: number, dc: number) => {
  const d = DIRS.findIndex(D => D.dr === dr && D.dc === dc)
  return !(m.walls[r * m.n + c] & DIRS[d].bit)
}

/** Whether any list of k moves or fewer wins, by trying them all (no memory of positions). */
function winsWithin(m: Maze, you: number, pi: number, k: number, beat = 0): boolean {
  if (k === 0) return false
  for (const mv of MOVES) {
    const t = turn(m, you, pi, mv, beat)
    if (t.out === 'won') return true
    if (t.out === 'play' && winsWithin(m, t.you, t.pi, k - 1, t.beat)) return true
  }
  return false
}

const boards = (level: (typeof LEVELS)[number], count: number) => Array.from({ length: count }, (_, s) => generate(level, seeded(s + 1)))

describe('Chaser walls', () => {
  it('walls the border and stores every inner wall on both sides', () => {
    const w = emptyWalls(4)
    addWall(w, 4, 5, 1)
    expect(canGo(4, w, 5, 1)).toBe(false)
    expect(canGo(4, w, 6, 3)).toBe(false)
    expect(canGo(4, w, 5, 2)).toBe(true)
    for (let k = 0; k < 4; k++) {
      expect(canGo(4, w, k, 0)).toBe(false)
      expect(canGo(4, w, 12 + k, 2)).toBe(false)
      expect(canGo(4, w, k * 4, 3)).toBe(false)
      expect(canGo(4, w, k * 4 + 3, 1)).toBe(false)
    }
    // A wall on the border stays on one cell.
    addWall(w, 4, 0, 0)
    expect(w[0] & 1).toBe(1)
  })

  it('every dealt board has matching walls on both sides of each inner edge', () => {
    for (const l of LEVELS) for (const b of boards(l, 10)) {
      for (let cell = 0; cell < b.n * b.n; cell++) for (let d = 0; d < 4; d++) {
        const r = Math.floor(cell / b.n) + DIRS[d].dr, c = (cell % b.n) + DIRS[d].dc
        if (r < 0 || r >= b.n || c < 0 || c >= b.n) expect(canGo(b.n, b.walls, cell, d)).toBe(false)
        else expect(canGo(b.n, b.walls, cell, d)).toBe(canGo(b.n, b.walls, stepTo(b.n, cell, d), (d + 2) % 4))
      }
    }
  })

  it('finds the edge cells and the side the door opens on', () => {
    expect(edgeCells(3)).toEqual([0, 1, 2, 3, 5, 6, 7, 8])
    expect(edgeCells(4)).toHaveLength(12)
    expect(doorSide(4, 0)).toBe(0)
    expect(doorSide(4, 13)).toBe(2)
    expect(doorSide(4, 4)).toBe(3)
    expect(doorSide(4, 7)).toBe(1)
  })

  it('measures the plain walk with walls, and -1 when walled off', () => {
    const w = emptyWalls(3)
    const m: Maze = { n: 3, walls: w, exit: 2 }
    expect(walk(m, 6, 2)).toBe(4)
    addWall(w, 3, 0, 2); addWall(w, 3, 1, 2); addWall(w, 3, 2, 2)
    expect(walk(m, 6, 2)).toBe(-1)
    expect(walk(m, 0, 0)).toBe(0)
  })
})

describe("Pi's greedy step", () => {
  it('closes the side gap first, then the up-down gap, and stands still when both are blocked', () => {
    const w = emptyWalls(4)
    // Pi at 5 (row 1, col 1), you at 15 (row 3, col 3): sideways first.
    expect(piStep(4, w, 5, 15)).toEqual({ to: 6, bump: null })
    // Same column: straight down.
    expect(piStep(4, w, 5, 13)).toEqual({ to: 9, bump: null })
    // A wall to the right: down instead. That isn't a bump: Pi still got closer.
    addWall(w, 4, 5, 1)
    expect(piStep(4, w, 5, 15)).toEqual({ to: 9, bump: null })
    // Walls right and below: stuck, and the bump is the sideways one.
    addWall(w, 4, 5, 2)
    expect(piStep(4, w, 5, 15)).toEqual({ to: 5, bump: 1 })
    // Same row, wall in the way: stuck pushing that wall.
    expect(piStep(4, w, 5, 7)).toEqual({ to: 5, bump: 1 })
    // Same column, wall in the way.
    expect(piStep(4, w, 5, 13)).toEqual({ to: 5, bump: 2 })
    // On you already: nothing to close.
    expect(piStep(4, w, 5, 5)).toEqual({ to: 5, bump: null })
  })

  it('matches a from-scratch version for every pair of cells on dealt boards', () => {
    for (const l of LEVELS) for (const b of boards(l, 6)) {
      const open = openOf(b)
      for (let pi = 0; pi < b.n * b.n; pi++) for (let you = 0; you < b.n * b.n; you++) {
        const [r, c] = refPi(open, Math.floor(pi / b.n), pi % b.n, Math.floor(you / b.n), you % b.n)
        const s = piStep(b.n, b.walls, pi, you)
        expect(s.to).toBe(r * b.n + c)
        // A step always closes the distance by exactly one, or Pi stays.
        const dist = (a: number) => Math.abs(Math.floor(a / b.n) - Math.floor(you / b.n)) + Math.abs((a % b.n) - (you % b.n))
        expect(dist(pi) - dist(s.to)).toBe(s.to === pi ? 0 : 1)
        // A bump is reported exactly when Pi wanted to move and a wall said no.
        if (s.bump !== null) expect(canGo(b.n, b.walls, pi, s.bump)).toBe(false)
      }
    }
  })
})

describe('A turn', () => {
  const w = emptyWalls(4)
  addWall(w, 4, 6, 3)
  const m: Maze = { n: 4, walls: w, exit: 3 }

  it('moves you, then Pi twice, and tells where Pi went', () => {
    // You step up beside the wall; Pi comes right once, then pushes into the wall and stays.
    const t = turn(m, 10, 4, 0)
    expect(t).toEqual({ you: 6, pi: 5, out: 'play', path: [4, 5, 5], bumps: [{ cell: 5, d: 1 }], beat: 0, steps: [{ k: 'go', from: 4, to: 5 }, { k: 'bump', cell: 5, d: 1 }] })
  })

  it('a step into a wall does nothing', () => {
    expect(turn(m, 6, 12, 3)).toEqual({ you: 6, pi: 12, out: 'blocked', path: [12], bumps: [], beat: 0, steps: [] })
    expect(turn(m, 0, 12, 0).out).toBe('blocked')
  })

  it('waiting lets Pi move', () => {
    const t = turn(m, 15, 12, WAIT)
    expect(t.you).toBe(15)
    expect(t.path).toEqual([12, 13, 14])
  })

  it('escapes on the door before Pi moves, even with Pi right behind', () => {
    expect(turn(m, 2, 1, 1)).toEqual({ you: 3, pi: 1, out: 'won', path: [1], bumps: [], beat: 0, steps: [] })
  })

  it('is caught stepping onto Pi, or when Pi lands on you on its first or second step', () => {
    expect(turn(m, 9, 10, 1).out).toBe('caught')
    const first = turn(m, 13, 15, WAIT)
    expect(first).toMatchObject({ out: 'caught', path: [15, 14, 13] })
    const near = turn(m, 13, 14, WAIT)
    expect(near).toMatchObject({ out: 'caught', path: [14, 13] })
  })
})

describe('The solver', () => {
  it('finds no shorter win than par, by trying every list of moves, on Learn and Easy boards', () => {
    for (const b of [...boards('Learn', 20), ...boards('Easy', 4)]) {
      expect(winsWithin(b, b.you, b.pi, b.par - 1)).toBe(false)
      expect(winsWithin(b, b.you, b.pi, b.par)).toBe(true)
    }
  })

  it("its moves really win in par, with no step blocked or caught", () => {
    for (const l of LEVELS) for (const b of boards(l, 10)) {
      const turns = playOut(b, b.you, b.pi, b.solution)!
      expect(turns).toHaveLength(b.par)
      expect(turns.at(-1)!.out).toBe('won')
      expect(turns.slice(0, -1).every(t => t.out === 'play')).toBe(true)
    }
  })

  it('returns null when Pi always wins', () => {
    // You in a dead end with Pi between you and the door.
    const w = emptyWalls(3)
    addWall(w, 3, 0, 2); addWall(w, 3, 1, 2)
    expect(solve({ n: 3, walls: w, exit: 2 }, 0, 1)).toBeNull()
  })

  it('playOut stops at a blocked or caught move', () => {
    const w = emptyWalls(4)
    addWall(w, 4, 6, 3)
    const m: Maze = { n: 4, walls: w, exit: 3 }
    expect(playOut(m, 6, 12, [3])).toBeNull()
    expect(playOut(m, 9, 10, [1])).toBeNull()
    expect(playOut(m, 15, 12, [WAIT])).toHaveLength(1)
    expect(playOut(m, 15, 12, [])).toEqual([])
  })
})

describe('Dealing boards', () => {
  it('every level deals fair boards of its size that need a trap', () => {
    for (const l of LEVELS) {
      const r = RULES[l]
      for (const b of boards(l, 25)) {
        expect(b.level).toBe(l)
        expect(b.n).toBe(r.n)
        expect(b.walls).toHaveLength(r.n * r.n)
        expect(edgeCells(r.n)).toContain(b.exit)
        expect(new Set([b.you, b.pi, b.exit]).size).toBe(3)
        expect(b.par).toBeGreaterThanOrEqual(r.par[0])
        expect(b.par).toBeLessThanOrEqual(r.par[1])
        expect(solve(b, b.you, b.pi)!.par).toBe(b.par)
        // Walking straight to the door can't be the answer.
        expect(b.par).toBeGreaterThanOrEqual(walk(b, b.you, b.exit) + r.detour)
        expect(trapsIn(playOut(b, b.you, b.pi, b.solution)!)).toBeGreaterThanOrEqual(r.traps)
        // Exactly the level's number of inner wall pieces.
        const inner = b.walls.reduce((t, w, c) => t + (c % r.n < r.n - 1 && w & 2 ? 1 : 0) + (Math.floor(c / r.n) < r.n - 1 && w & 4 ? 1 : 0), 0)
        expect(inner).toBe(r.walls)
      }
    }
  })

  it('the same seed deals the same board, and avoid deals another', () => {
    const a = generate('Easy', seeded(7)), b = generate('Easy', seeded(7))
    expect(b).toEqual(a)
    const c = generate('Easy', seeded(7), a)
    expect(c).not.toEqual(a)
  })
})

describe('Hints', () => {
  it('names a wall Pi really pushes into on a shortest route', () => {
    for (const b of boards('Easy', 10)) {
      const trap = nextTrap(b, b.you, b.pi)!
      expect(canGo(b.n, b.walls, trap.cell, trap.d)).toBe(false)
      const turns = playOut(b, b.you, b.pi, solve(b, b.you, b.pi)!.moves)!
      expect(turns.flatMap(t => t.bumps)).toContainEqual(trap)
    }
  })

  it('is null once no trap is left, or the board is lost', () => {
    const w = emptyWalls(3)
    const m: Maze = { n: 3, walls: w, exit: 2 }
    expect(nextTrap(m, 1, 6)).toBeNull()
    addWall(w, 3, 0, 2); addWall(w, 3, 1, 2)
    expect(nextTrap(m, 0, 1)).toBeNull()
  })
})

describe('Scoring', () => {
  it('uses the shared stars, and XP grows with the level', () => {
    expect(starsFor(5, 5, false)).toBe(3)
    expect(starsFor(7, 5, false)).toBe(2)
    expect(starsFor(8, 5, false)).toBe(1)
    expect(starsFor(5, 5, true)).toBe(2)
    expect(xpForBoard('Learn', 1)).toBe(30)
    expect(xpForBoard('Easy', 3)).toBe(80)
    expect(xpForBoard('Hard', 3)).toBe(120)
    expect(levelKey('Hard')).toBe('chaser:Hard')
    expect(levelKey('Hard', 'pi')).toBe('chaser:Hard')
    expect(levelKey('Easy', 'gobb')).toBe('chaser:Easy:gobb')
  })
})

// ---------- the other monsters ----------

const NEW = KINDS.slice(1)
const dealt = (kind: Kind, level: (typeof LEVELS)[number], count: number) => Array.from({ length: count }, (_, s) => generate(level, seeded(s + 1), undefined, kind))
const every = (b: Board, go: (foe: number, you: number) => void) => { for (let foe = 0; foe < b.n * b.n; foe++) for (let you = 0; you < b.n * b.n; you++) if (foe !== you) go(foe, you) }

describe("The other monsters' moves", () => {
  it('match a from-scratch version for every pair of cells on dealt boards', () => {
    for (const kind of NEW) for (const l of LEVELS) for (const b of dealt(kind, l, 4)) {
      const open = openOf(b), n = b.n
      every(b, (foe, you) => {
        const r = Math.floor(foe / n), c = foe % n, yr = Math.floor(you / n), yc = you % n, sr = Math.sign(yr - r), sc = Math.sign(yc - c)
        let want: [number, number] = [r, c]
        if (kind === 'gumbo') want = refPi(open, r, c, yr, yc)
        else if (kind === 'floss') want = sc ? [r, c + sc] : [r + sr, c]
        else if (kind === 'boing') want = Math.abs(yc - c) >= 2 ? [r, c + 2 * sc] : Math.abs(yr - r) >= 2 ? [r + 2 * sr, c] : [r, c]
        else {
          const [dr, dc] = sc && open(r, c, 0, sc) ? [0, sc] : sr && open(r, c, sr, 0) ? [sr, 0] : [0, 0]
          while ((dr || dc) && open(want[0], want[1], dr, dc) && !(want[0] === yr && want[1] === yc)) want = [want[0] + dr, want[1] + dc]
        }
        const s = foeStep(b, foe, you)
        expect(s.k === 'go' ? s.to : foe).toBe(want[0] * n + want[1])
        if (s.k === 'bump') { expect(['gobb', 'gumbo']).toContain(kind); expect(canGo(n, b.walls, foe, s.d)).toBe(false) }
        if (s.k === 'still') expect(kind).toBe('boing')
      })
    }
  })

  it('Gumbo hops once, twice, three times, naps, and starts again; nobody else counts', () => {
    const m: Maze = { n: 6, walls: emptyWalls(6), exit: 0, kind: 'gumbo' }
    let pi = 30, beat = 0
    const went: number[] = []
    for (let k = 0; k < 5; k++) { const t = turn(m, 5, pi, WAIT, beat); went.push(t.path.length - 1); pi = t.pi; beat = t.beat; if (k === 3) expect(t.steps).toEqual([{ k: 'nap', cell: pi }]) }
    expect(went).toEqual([1, 2, 3, 0, 1])
    expect(COUNT).toEqual([1, 2, 3, 0])
    for (const kind of KINDS) if (kind !== 'gumbo') expect(turn({ ...m, kind }, 5, 30, WAIT).beat).toBe(0)
  })

  it('Gobb rolling over you is a catch, even on its way past', () => {
    const m: Maze = { n: 4, walls: emptyWalls(4), exit: 0, kind: 'gobb' }
    expect(turn(m, 14, 12, WAIT)).toMatchObject({ out: 'caught', pi: 14 })
    expect(turn(m, 10, 12, WAIT)).toMatchObject({ out: 'play', pi: 15 })
  })

  it("Boing's pattern is every square it can ever reach, and Floss's odd squares are safe to start from", () => {
    for (const l of LEVELS) for (const b of dealt('boing', l, 5)) every(b, (foe, you) => {
      const p = pattern(b, foe)!
      if (you !== b.exit) for (const mv of MOVES) expect(p).toContain(turn(b, you, foe, mv).pi)
    })
    for (const l of LEVELS) for (const b of dealt('floss', l, 5)) every(b, (foe, you) => {
      if (you === b.exit || !pattern(b, foe)!.includes(you)) return
      for (const mv of [0, 1, 2, 3]) {
        const t = turn(b, you, foe, mv)
        if (t.out === 'blocked' || t.out === 'won' || !t.steps.length) continue
        expect(t.out).toBe('play')
        expect(pattern(b, t.pi)).toContain(t.you)
      }
    })
    for (const kind of ['pi', 'gobb', 'gumbo'] as const) expect(pattern({ n: 4, walls: emptyWalls(4), exit: 0, kind }, 5)).toBeNull()
  })
})

describe("The other monsters' boards", () => {
  it('are in range, need more than a run for the door, and are won by the solution in exactly par', () => {
    for (const kind of NEW) for (const l of LEVELS) for (const b of dealt(kind, l, 12)) {
      const r = rulesFor(kind, l), turns = playOut(b, b.you, b.pi, b.solution)!
      expect([b.kind, b.level, b.n]).toEqual([kind, l, RULES[l].n])
      expect(b.par).toBeGreaterThanOrEqual(r.par[0]); expect(b.par).toBeLessThanOrEqual(r.par[1])
      expect(b.par).toBeGreaterThanOrEqual(walk(b, b.you, b.exit) + 2)
      expect(turns).toHaveLength(b.par); expect(turns.at(-1)!.out).toBe('won')
      expect(runWins(b, b.you, b.pi)).toBe(false)
    }
    expect(rulesFor('pi', 'Learn')).toBe(RULES.Learn)
  })

  it('no shorter list of moves wins, by trying them all', () => {
    for (const kind of NEW) for (const b of [...dealt(kind, 'Learn', 10), ...dealt(kind, 'Easy', 3)].filter(x => x.par <= 8)) {
      expect(winsWithin(b, b.you, b.pi, b.par - 1)).toBe(false)
      expect(winsWithin(b, b.you, b.pi, b.par)).toBe(true)
    }
  })

  it('running wins in the open with a head start, and gives up when it would go round for ever', () => {
    const m: Maze = { n: 4, walls: emptyWalls(4), exit: 3 }
    expect(runWins(m, 2, 12)).toBe(true)
    expect(runWins(m, 0, 2)).toBe(false)
    expect(runWins(m, 0, 15, 0)).toBe(false)
  })

  it("hint 2 names the stick at the end of Gobb's next roll", () => {
    for (const b of dealt('gobb', 'Easy', 12)) {
      const h = nextTrap(b, b.you, b.pi)!, t = playOut(b, b.you, b.pi, b.solution)![0]
      expect(canGo(b.n, b.walls, h.cell, h.d)).toBe(false)
      expect(h.cell).toBe(t.pi)
    }
    // A step straight out leaves no roll to wait for.
    expect(nextTrap({ n: 4, walls: emptyWalls(4), exit: 3, kind: 'gobb' }, 2, 12)).toBeNull()
  })
})
