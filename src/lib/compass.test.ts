import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  after, ALL_MOVES, apply, gap, has, inverse, judge, key, LEVEL, LEVELS, levelKey, makeSky, MOVES, RUN, skyLine, starsFor, toggle, xpForRun, type Cell, type Move,
} from './compass'

// The page turns the board with CSS rotate3d(axis, deg). This is an
// independent version of that: Rodrigues' rotation of each cell's centre
// (x right, y down, as on screen) about MOVES[move].axis, then back to a cell.
function onScreen(move: Move, [r, c]: Cell, n: number): Cell {
  const { axis, deg } = MOVES[move]
  const len = Math.hypot(...axis), [ax, ay, az] = axis.map(v => v / len)
  const t = (deg * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t)
  const m = (n - 1) / 2, x = c - m, y = r - m
  const dot = ax * x + ay * y
  const nx = x * cos + (ay * 0 - az * y) * sin + ax * dot * (1 - cos)
  const ny = y * cos + (az * x - ax * 0) * sin + ay * dot * (1 - cos)
  // + 0 turns a rounded -0 into 0.
  return [Math.round(ny + m) + 0, Math.round(nx + m) + 0]
}

const cellsOf = (n: number) => Array.from({ length: n * n }, (_, i): Cell => [Math.floor(i / n), i % n])

describe('moves', () => {
  it('every move lands every cell where the screen rotation puts it', () => {
    for (const n of [3, 4, 5, 6]) for (const mv of ALL_MOVES) for (const c of cellsOf(n)) expect(apply(mv, c, n), `${mv} ${c} on ${n}`).toEqual(onScreen(mv, c, n))
  })

  it('the seven moves are the seven symmetries of the square other than doing nothing', () => {
    const n = 4, corner: Cell = [0, 0], edge: Cell = [0, 1]
    const pictures = ALL_MOVES.map(mv => `${key(apply(mv, corner, n))}|${key(apply(mv, edge, n))}`)
    expect(new Set(pictures).size).toBe(7)
    expect(pictures).not.toContain(`${key(corner)}|${key(edge)}`)
    expect(ALL_MOVES.filter(mv => MOVES[mv].mirror)).toEqual(['flipLR', 'flipTB', 'flipDiag', 'flipAnti'])
  })

  it('each move is a one-to-one shuffle of the cells, and its inverse undoes it', () => {
    for (const n of [4, 5, 6]) for (const mv of ALL_MOVES) {
      const out = cellsOf(n).map(c => apply(mv, c, n))
      expect(new Set(out.map(key)).size).toBe(n * n)
      expect(out.every(([r, c]) => r >= 0 && c >= 0 && r < n && c < n)).toBe(true)
      for (const c of cellsOf(n)) expect(apply(inverse(mv), apply(mv, c, n), n)).toEqual(c)
    }
  })

  it('four quarter turns, two half turns and two of any mirror do nothing', () => {
    const n = 5
    for (const c of cellsOf(n)) {
      let x = c
      for (let i = 0; i < 4; i++) x = apply('cw', x, n)
      expect(x).toEqual(c)
      expect(apply('half', apply('half', c, n), n)).toEqual(c)
      for (const mv of ALL_MOVES.filter(m => MOVES[m].mirror)) expect(apply(mv, apply(mv, c, n), n)).toEqual(c)
      expect(apply('cw', apply('cw', c, n), n)).toEqual(apply('half', c, n))
    }
  })

  it('a quarter turn right moves the top-left corner to the top-right, by hand', () => {
    expect(apply('cw', [0, 0], 4)).toEqual([0, 3])
    expect(apply('ccw', [0, 0], 4)).toEqual([3, 0])
    expect(apply('flipLR', [1, 0], 4)).toEqual([1, 3])
    expect(apply('flipTB', [1, 0], 4)).toEqual([2, 0])
    expect(apply('flipDiag', [0, 2], 4)).toEqual([2, 0])
    expect(apply('flipAnti', [0, 0], 4)).toEqual([3, 3])
  })

  it('every move has a name and a tip', () => {
    for (const mv of ALL_MOVES) { expect(MOVES[mv].name.length).toBeGreaterThan(3); expect(MOVES[mv].tip.length).toBeGreaterThan(3) }
  })
})

describe('skies', () => {
  it('each level makes skies of its size, with its count, cluster, strays and moves', () => {
    const rng = seeded(7)
    for (const level of LEVELS) {
      const { n, count, strays, moves } = LEVEL[level]
      const seen = new Set<Move>()
      for (let i = 0; i < 400; i++) {
        const s = makeSky(level, rng)
        seen.add(s.move)
        expect(s.n).toBe(n)
        expect(s.buddies).toHaveLength(count)
        expect(new Set(s.buddies.map(key)).size).toBe(count)
        expect(s.buddies.every(([r, c]) => r >= 0 && c >= 0 && r < n && c < n)).toBe(true)
        expect(moves).toContain(s.move)
        // The first count - strays buddies are one cluster: everyone reachable by touching steps.
        const cluster = s.buddies.slice(0, count - strays)
        const reach = [cluster[0]]
        for (let k = 0; k < reach.length; k++) for (const b of cluster) if (!has(reach, b) && gap(b, reach[k]) === 1) reach.push(b)
        expect(reach).toHaveLength(cluster.length)
        // Strays sit at least two steps from everyone else.
        for (const st of s.buddies.slice(count - strays)) expect(s.buddies.filter(b => key(b) !== key(st)).every(b => gap(b, st) >= 2)).toBe(true)
        // The sky never looks the same after its move.
        expect(new Set(after(s).map(key))).not.toEqual(new Set(s.buddies.map(key)))
      }
      expect([...seen].sort()).toEqual([...moves].sort())
    }
  })

  it('Easy only turns; Normal and Hard mirror too, and only Hard uses the diagonals', () => {
    expect(LEVEL.Easy.moves.every(m => !MOVES[m].mirror)).toBe(true)
    expect(LEVEL.Normal.moves.some(m => MOVES[m].mirror)).toBe(true)
    expect(LEVEL.Normal.moves).not.toContain('flipDiag')
    expect(LEVEL.Hard.moves).toEqual(ALL_MOVES)
    expect(LEVELS.map(l => LEVEL[l].n)).toEqual([4, 5, 6])
  })

  it('a fixed seed gives a fixed sky', () => {
    for (const level of LEVELS) expect(makeSky(level, seeded(99))).toEqual(makeSky(level, seeded(99)))
    expect(makeSky('Hard', seeded(1))).not.toEqual(makeSky('Hard', seeded(2)))
  })

  it('works with Math.random too', () => {
    expect(makeSky('Easy').buddies).toHaveLength(4)
  })

  it('after() is every buddy moved', () => {
    const s = { n: 4, buddies: [[0, 0], [0, 1]] as Cell[], move: 'cw' as Move }
    expect(after(s)).toEqual([[0, 3], [1, 3]])
  })
})

describe('tapping and judging', () => {
  const sky = { n: 4, buddies: [[0, 0], [0, 1], [1, 1]] as Cell[], move: 'cw' as Move }

  it('a tap switches a square on and off, up to one per buddy', () => {
    let t: Cell[] = []
    t = toggle(t, [0, 0], 3); t = toggle(t, [2, 2], 3); t = toggle(t, [3, 3], 3)
    expect(t).toEqual([[0, 0], [2, 2], [3, 3]])
    expect(toggle(t, [1, 1], 3)).toEqual(t)
    expect(toggle(t, [2, 2], 3)).toEqual([[0, 0], [3, 3]])
  })

  it('judges found, wrong and missed in the sky\'s own cells', () => {
    expect(judge(sky, [[0, 0], [0, 1], [1, 1]])).toMatchObject({ placed: 3, of: 3, wrong: [], missed: [] })
    const r = judge(sky, [[0, 0], [3, 3]])
    expect(r.found).toEqual([[0, 0]])
    expect(r.wrong).toEqual([[3, 3]])
    expect(r.missed).toEqual([[0, 1], [1, 1]])
    expect(r.placed).toBe(1)
    expect(judge(sky, [])).toMatchObject({ placed: 0, missed: sky.buddies })
  })

  it('says how a sky went', () => {
    expect(skyLine(3, 3)).toContain('All 3')
    expect(skyLine(1, 1)).toBe('Found them!')
    expect(skyLine(0, 4)).toContain('None')
    expect(skyLine(2, 4)).toContain('2 of 4')
  })
})

describe('runs', () => {
  it('stars: 3 with nothing missed, 2 with one or two missed, else 1', () => {
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 2, 1, 1])
  })

  it('XP: 30, plus 30 or 70 for Normal and Hard, plus 20 for three stars', () => {
    expect(xpForRun('Easy', 3)).toBe(50)
    expect(xpForRun('Normal', 2)).toBe(60)
    expect(xpForRun('Hard', 3)).toBe(120)
  })

  it('a run is five skies, tagged by level', () => {
    expect(RUN).toBe(5)
    expect(LEVELS.map(levelKey)).toEqual(['compass:Easy', 'compass:Normal', 'compass:Hard'])
  })
})
