import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { addMove, grid, LEVELS, makeBoard, N, par, parkBoard, room, slides, won, YOU, type Board, type Car, type Level, type Move } from './traffic'
import { chain, driven, gains, longest, parRoute } from './trafficChain'

/** Lots to check: both ways to play, every level. Hard ones are slow to make, so there are fewer. */
const COUNT: Record<Level, number> = { Easy: 25, Normal: 15, Hard: 8 }
const LOTS: Board[] = LEVELS.flatMap(l => [makeBoard, parkBoard].flatMap(make => Array.from({ length: COUNT[l] }, (_, s) => make(l, seeded(s + 1)))))

/** Every position along a route, checking each move is a legal slide from where the cars stand. */
function play(b: Board, moves: readonly Move[]): number[][] {
  const out = [b.pos.slice()]
  for (const m of moves) {
    const p = out[out.length - 1], [lo, hi] = room(b.cars, p, m.car), d = m.to - m.from
    expect(p[m.car]).toBe(m.from)
    expect(d !== 0 && d >= lo && d <= hi).toBe(true)
    const q = p.slice(); q[m.car] = m.to
    out.push(q)
  }
  return out
}

/** A finished route with `extra` random slides thrown in somewhere, as a player would make it. */
function wander(b: Board, seed: number, extra: number): Move[] {
  const rng = seeded(seed), after = Math.floor(rng() * b.par)
  let hist = parRoute(b).moves.slice(0, after), pos = play(b, hist)[after]
  const go = (q: number[]) => { const i = q.findIndex((v, k) => v !== pos[k]); hist = addMove(hist, i, pos[i], q[i]); pos = q }
  for (let k = 0; k < extra; k++) {
    const ways = slides(b.cars, pos).filter(q => !won(q, b.goal))
    go(ways[Math.floor(rng() * ways.length)])
  }
  while (!won(pos, b.goal)) go(slides(b.cars, pos).find(q => b.left(q) === b.left(pos) - 1)!)
  return hist
}

const car = (dir: 'h' | 'v', len: 2 | 3, lane: number): Car => ({ dir, len, lane })

describe('Traffic chain: a par route', () => {
  it('is legal, takes exactly par moves and finishes the lot', () => {
    for (const b of LOTS) {
      const { moves, kept } = parRoute(b), at = play(b, moves)
      expect(moves).toHaveLength(b.par)
      expect(kept).toBe(0)
      expect(won(at[at.length - 1], b.goal)).toBe(true)
    }
  })

  it("is the player's own route when they finished at par", () => {
    for (const b of LOTS) {
      const mine = wander(b, 1, 0)
      expect(mine).toHaveLength(b.par)
      expect(parRoute(b, mine)).toEqual({ moves: mine, kept: b.par })
    }
  })

  it('stays with the player until the first move that left the best way', () => {
    let left = 0
    LOTS.forEach((b, s) => {
      const mine = wander(b, s, 2), { moves, kept } = parRoute(b, mine)
      play(b, moves)
      expect(moves).toHaveLength(b.par)
      expect(moves.slice(0, kept)).toEqual(mine.slice(0, kept))
      expect(kept).toBe(mine.length === b.par ? b.par : gains(b, mine).findIndex(d => d >= 0))
      if (kept < b.par) left++
    })
    expect(left).toBeGreaterThan(LOTS.length / 2)
  })
})

describe('Traffic chain: what each move did', () => {
  it('goes by the fewest moves left, worked out again by the search from scratch', () => {
    LOTS.filter(b => b.level === 'Easy').forEach((b, s) => {
      const mine = wander(b, s, 2), at = play(b, mine).map(p => par(b.cars, p, undefined, b.goal))
      expect(gains(b, mine)).toEqual(mine.map((_, k) => at[k + 1] - at[k]))
    })
  })

  it('adds up to how far over par the route is', () => {
    LOTS.forEach((b, s) => {
      const mine = wander(b, s + 50, 3), g = gains(b, mine)
      expect(g.every(d => d === -1 || d === 0 || d === 1)).toBe(true)
      expect(mine.length - b.par).toBe(g.filter(d => d === 0).length + 2 * g.filter(d => d === 1).length)
    })
  })
})

describe('Traffic chain: who waits on whom', () => {
  it('knows the cells a slide drives onto, both ways', () => {
    expect(driven(car('h', 2, 2), { car: 0, from: 0, to: 2 })).toEqual([2 * N + 2, 2 * N + 3])
    expect(driven(car('v', 3, 4), { car: 0, from: 3, to: 1 })).toEqual([2 * N + 4, N + 4])
  })

  it('reads a chain off a small lot: you wait on the truck, the truck waits on the car under it', () => {
    // The truck covers rows 1 to 3 of column 3; it can only clear row 2 by going down, where a flat car covers row 4.
    const cars = [YOU, car('v', 3, 3), car('h', 2, 4)]
    const links = chain(cars, [{ car: 2, from: 3, to: 4 }, { car: 1, from: 1, to: 3 }, { car: 0, from: 0, to: 4 }])
    expect(links.map(l => l.waits)).toEqual([[], [0], [1]])
    expect(links.map(l => l.frees)).toEqual([1, 2, -1])
    expect(longest(links)).toEqual([2, 1, 0])
  })

  it('waits on exactly the moves that emptied a cell it drives over, read off pictures of the lot', () => {
    for (const b of LOTS) {
      const { moves } = parRoute(b), pics = play(b, moves).map(p => grid(b.cars, p))
      chain(b.cars, moves).forEach((l, k) => {
        const want = new Set<number>()
        for (const x of driven(b.cars[l.car], l)) {
          // The last picture before this move with a car on the cell: the move after it took that car away.
          for (let t = k - 1; t >= 0; t--) if (pics[t][x] >= 0) { if (pics[t][x] !== l.car) want.add(t); break }
        }
        expect(l.waits).toEqual([...want].sort((a, z) => a - z))
      })
    }
  })

  it('reaches every move of a par route from the last one, so none can be skipped', () => {
    for (const b of LOTS) {
      const links = chain(b.cars, parRoute(b).moves)
      links.forEach((l, j) => {
        if (j === links.length - 1) expect(l.frees).toBe(-1)
        else expect(l.frees).toBeGreaterThan(j)
      })
    }
  })

  it('leaves a wasted move out of the chain', () => {
    // The last car's slide opens nothing for anyone.
    const links = chain([YOU, car('v', 2, 3), car('v', 2, 0)], [{ car: 2, from: 4, to: 3 }, { car: 1, from: 2, to: 4 }, { car: 0, from: 0, to: 4 }])
    expect(links.map(l => l.frees)).toEqual([-1, 2, -1])
    expect(longest(links)).toEqual([2, 1])
  })

  it('finds the longest line, each move needed by the one before it', () => {
    for (const b of LOTS) {
      const links = chain(b.cars, parRoute(b).moves), line = longest(links)
      expect(line[0]).toBe(links.length - 1)
      for (let i = 1; i < line.length; i++) expect(links[line[i - 1]].waits.includes(line[i]) || links[line[i]].frees === line[i - 1]).toBe(true)
      // Every path back from the last move, tried one by one, is no longer.
      const deep = (k: number): number => 1 + Math.max(0, ...links.map((l, j) => (links[k].waits.includes(j) || l.frees === k ? deep(j) : 0)))
      expect(line).toHaveLength(deep(links.length - 1))
    }
    expect(longest([])).toEqual([])
  })
})
