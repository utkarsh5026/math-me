import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  generate, gridFor, pentatonic, kindsFor, knightMoves, LEVELS, levelKey, MAX_GRID, MAX_SIZE, mirrorCell, sizeFor, START, structureLine, studyMs,
  tapResult, tuneOrder, turnCell, xpForRun, type Axis, type Pattern,
} from './pattern'

// Independent model: reflections and turns worked out from (row, column) by hand, and every
// pattern's structure checked directly against them, never by calling the generator's helpers.
const rc = (i: number, n: number) => [Math.floor(i / n), i % n]
const id = (r: number, c: number, n: number) => r * n + c
function reflect(i: number, n: number, axis: Axis) {
  const [r, c] = rc(i, n)
  if (axis === 'v') return id(r, n - 1 - c, n)
  if (axis === 'h') return id(n - 1 - r, c, n)
  if (axis === 'd') return id(c, r, n)
  return id(n - 1 - c, n - 1 - r, n)
}
/** Quarter turn clockwise: the top row becomes the right column. */
const quarter = (i: number, n: number) => { const [r, c] = rc(i, n); return id(c, n - 1 - r, n) }
const isKnightJump = (a: number, b: number, n: number) => {
  const [r1, c1] = rc(a, n), [r2, c2] = rc(b, n), dr = Math.abs(r1 - r2), dc = Math.abs(c1 - c2)
  return (dr === 1 && dc === 2) || (dr === 2 && dc === 1)
}

function checkStructure(p: Pattern) {
  const { n, cells, shape } = p, set = new Set(cells)
  if (shape.k === 'mirror') for (const x of cells) expect(set.has(reflect(x, n, shape.axis))).toBe(true)
  if (shape.k === 'turn') {
    for (const x of cells) {
      expect(set.has(quarter(quarter(x, n), n))).toBe(true)
      if (shape.order === 4) expect(set.has(quarter(x, n))).toBe(true)
    }
  }
  if (shape.k === 'knight') {
    expect(shape.path).toEqual(cells)
    for (let j = 1; j < cells.length; j++) expect(isKnightJump(cells[j - 1], cells[j], n)).toBe(true)
  }
  if (shape.k === 'repeat') {
    const { copies } = shape
    expect(copies.length).toBeGreaterThanOrEqual(2)
    expect(copies.length).toBeLessThanOrEqual(4)
    expect(copies.flat()).toEqual(cells)
    // every copy is the first one moved by the same (row, column) step
    const [r0, c0] = rc(copies[0][0], n)
    for (const cp of copies) {
      const [r1, c1] = rc(cp[0], n)
      expect(cp.map(x => rc(x, n)).map(([r, c]) => [r - r1, c - c1])).toEqual(copies[0].map(x => rc(x, n)).map(([r, c]) => [r - r0, c - c0]))
    }
    // and no two copies touch, even at a corner
    for (let a = 0; a < copies.length; a++) for (let b = a + 1; b < copies.length; b++)
      for (const x of copies[a]) for (const y of copies[b]) {
        const [r1, c1] = rc(x, n), [r2, c2] = rc(y, n)
        expect(Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2))).toBeGreaterThan(1)
      }
  }
}

describe('pattern: geometry', () => {
  it('reflects across all four lines and turns a quarter turn clockwise', () => {
    for (const n of [4, 5, 6, 7]) for (let i = 0; i < n * n; i++) {
      for (const axis of ['v', 'h', 'd', 'a'] as Axis[]) {
        expect(mirrorCell(i, n, axis)).toBe(reflect(i, n, axis))
        expect(mirrorCell(mirrorCell(i, n, axis), n, axis)).toBe(i)
      }
      expect(turnCell(i, n)).toBe(quarter(i, n))
      expect(turnCell(turnCell(turnCell(turnCell(i, n), n), n), n)).toBe(i)
    }
    // the top-left corner of a 4×4 grid goes to the top-right corner
    expect(turnCell(0, 4)).toBe(3)
    expect(mirrorCell(0, 4, 'v')).toBe(3)
    expect(mirrorCell(1, 4, 'd')).toBe(4)
  })

  it('lists exactly the knight jumps that stay on the board', () => {
    for (const n of [4, 5, 6]) for (let i = 0; i < n * n; i++) {
      const brute = Array.from({ length: n * n }, (_, j) => j).filter(j => isKnightJump(i, j, n))
      expect([...knightMoves(i, n)].sort((a, b) => a - b)).toEqual(brute)
    }
    expect(knightMoves(0, 4).sort()).toEqual([6, 9])
  })
})

describe('pattern: generator', () => {
  it('deals exactly the size asked for, on the grid, with no cell twice, for every level and size', () => {
    const rng = seeded(7)
    for (const level of LEVELS) for (let k = START; k <= MAX_SIZE; k++) for (let t = 0; t < 25; t++) {
      const p = generate(level, k, rng)
      expect(p.cells, `${level} ${k}`).toHaveLength(k)
      expect(new Set(p.cells).size).toBe(k)
      expect(p.cells.every(x => Number.isInteger(x) && x >= 0 && x < p.n * p.n)).toBe(true)
      expect(p.n).toBeGreaterThanOrEqual(gridFor(k))
      expect(p.n).toBeLessThanOrEqual(Math.min(gridFor(k) + 1, MAX_GRID))
    }
  })

  it('hides the structure each level promises, and it really holds', () => {
    const rng = seeded(11)
    const seen = new Set<string>()
    for (const level of LEVELS) for (let k = START; k <= MAX_SIZE; k++) for (let t = 0; t < 25; t++) {
      const p = generate(level, k, rng)
      if (level === 'Learn') expect(p.shape.k).toBe('random')
      if (level === 'Mirror') expect(p.shape.k).toBe('mirror')
      if (level === 'Turn') expect(p.shape.k).toBe('turn')
      if (level === 'Mix') { expect(p.shape.k).not.toBe('random'); seen.add(p.shape.k) }
      checkStructure(p)
    }
    // Mix really mixes all four kinds
    expect(seen).toEqual(new Set(['mirror', 'turn', 'knight', 'repeat']))
  })

  it('uses side mirrors for small patterns and quarter turns only from 8 pads', () => {
    const rng = seeded(3)
    for (let t = 0; t < 200; t++) {
      const m = generate('Mirror', 4, rng)
      if (m.shape.k === 'mirror') expect(['v', 'h']).toContain(m.shape.axis)
      const turn = generate('Turn', 6, rng)
      if (turn.shape.k === 'turn') expect(turn.shape.order).toBe(2)
    }
    const orders = new Set(Array.from({ length: 100 }, () => generate('Turn', 12, rng)).map(p => p.shape.k === 'turn' && p.shape.order))
    expect(orders.has(4)).toBe(true)
  })

  it('an odd half turn moves to an odd grid, which has a centre cell', () => {
    const p = generate('Turn', 3, seeded(1))
    expect(p.n % 2).toBe(1)
    expect(p.cells).toContain((p.n * p.n - 1) / 2)
  })

  it('never shrinks the grid below minN', () => {
    const rng = seeded(5)
    for (const level of LEVELS) for (let k = START; k <= 10; k++) expect(generate(level, k, rng, 7).n).toBeGreaterThanOrEqual(7)
  })

  it('gives the same pattern for the same seed', () => {
    for (const level of LEVELS) expect(generate(level, 9, seeded(42))).toEqual(generate(level, 9, seeded(42)))
  })

  it('tries one kind per level, and all four on Mix', () => {
    expect(kindsFor('Learn')).toEqual(['random'])
    expect(kindsFor('Mirror')).toEqual(['mirror'])
    expect(kindsFor('Turn')).toEqual(['turn'])
    expect([...kindsFor('Mix', seeded(2))].sort()).toEqual(['knight', 'mirror', 'repeat', 'turn'])
  })
})

describe('pattern: run rules', () => {
  const p: Pattern = { n: 4, cells: [0, 5, 10], shape: { k: 'random' } }

  it('finds a lit pad, ignores one already found, clears on the last, and ends the run on any other pad', () => {
    expect(tapResult(p, [], 5)).toBe('found')
    expect(tapResult(p, [5], 5)).toBe('again')
    expect(tapResult(p, [5, 0], 10)).toBe('clear')
    expect(tapResult(p, [5], 1)).toBe('wrong')
    expect(tapResult(p, [], 15)).toBe('wrong')
    // order never matters
    expect(tapResult(p, [10, 0], 5)).toBe('clear')
  })

  it('climbs one pad per round from START, up to MAX_SIZE', () => {
    expect(sizeFor(0)).toBe(START)
    expect(sizeFor(4)).toBe(START + 4)
    expect(sizeFor(500)).toBe(MAX_SIZE)
    for (let i = 1; i < 30; i++) expect(sizeFor(i)).toBeGreaterThanOrEqual(sizeFor(i - 1))
  })

  it('grows the grid with the pattern, from 4×4', () => {
    expect(gridFor(3)).toBe(4)
    for (let k = 4; k <= MAX_SIZE; k++) expect(gridFor(k)).toBeGreaterThanOrEqual(gridFor(k - 1))
    // patterns never fill more than about half the grid
    for (let k = START; k <= MAX_SIZE; k++) expect(k / gridFor(k) ** 2).toBeLessThanOrEqual(0.5)
  })

  it('gives bigger patterns longer to study', () => {
    for (let k = START + 1; k <= MAX_SIZE; k++) expect(studyMs(k)).toBeGreaterThan(studyMs(k - 1))
    expect(studyMs(3)).toBe(1380)
  })

  it('plays the tune left to right, top to bottom in a column', () => {
    expect(tuneOrder({ n: 4, cells: [7, 0, 4, 1], shape: { k: 'random' } })).toEqual([0, 4, 1, 7])
  })

  it('pays XP only for a cleared pattern, more for longer runs and harder levels', () => {
    expect(xpForRun('Learn', 0)).toBe(0)
    expect(xpForRun('Mix', 0)).toBe(0)
    expect(xpForRun('Learn', 3)).toBe(10)
    expect(xpForRun('Learn', 8)).toBe(25)
    for (let l = 1; l < LEVELS.length; l++) expect(xpForRun(LEVELS[l], 6)).toBeGreaterThan(xpForRun(LEVELS[l - 1], 6))
  })

  it('names the structure it hid, and tags runs by level', () => {
    expect(structureLine({ k: 'random' }, 4)).toMatch(/Learn/)
    expect(structureLine({ k: 'mirror', axis: 'v' }, 4)).toMatch(/mirror/i)
    expect(structureLine({ k: 'mirror', axis: 'd' }, 4)).toMatch(/diagonal/)
    expect(structureLine({ k: 'turn', order: 4 }, 8)).toMatch(/quarter/)
    expect(structureLine({ k: 'turn', order: 2 }, 6)).toMatch(/Half/)
    expect(structureLine({ k: 'knight', path: [0, 6, 13] }, 3)).toMatch(/2 jumps/)
    expect(structureLine({ k: 'repeat', copies: [[0], [5], [10]] }, 3)).toMatch(/3 times/)
    expect(levelKey('Mix')).toBe('pattern:Mix')
  })
  it('a count bigger than any grid is never dealt, but would get the biggest grid filled', () => {
    const p = generate('Mirror', 100, seeded(3))
    expect(p.n).toBe(MAX_GRID)
    expect(new Set(p.cells).size).toBe(MAX_GRID * MAX_GRID)
    expect(p.shape).toEqual({ k: 'random' })
    expect(generate('Learn', 100, seeded(3)).cells).toHaveLength(MAX_GRID * MAX_GRID)
  })
})

describe('Pattern: the note of each pad (shared with Glow)', () => {
  it('3×3 is locked in: C D E from the bottom-left, a step up per column right and per row up', () => {
    const grid = [0, 1, 2].map(r => [0, 1, 2].map(c => pentatonic(r, c, 3)))
    expect(grid).toEqual([[4, 7, 9], [2, 4, 7], [0, 2, 4]])
  })
  it('every note is on the C major pentatonic scale, and one step right or up always climbs', () => {
    for (const n of [2, 3, 4, 5, 6]) for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const s = pentatonic(r, c, n)
      expect([0, 2, 4, 7, 9]).toContain(s % 12)
      if (c + 1 < n) expect(pentatonic(r, c + 1, n)).toBeGreaterThan(s)
      if (r > 0) expect(pentatonic(r - 1, c, n)).toBeGreaterThan(s)
    }
  })
  it('the bottom-left is the lowest note and a 5×5 grid tops out 19 semitones up (C4 to G5 in Glow)', () => {
    expect(pentatonic(4, 0, 5)).toBe(0)
    expect(pentatonic(0, 4, 5)).toBe(19)
  })
})
