import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  BLANK, blankCells, byGrade, CRITTER, critter, CROSS, DRAWINGS, FILL, forced, generate, hasWrong, isSolved, layouts, levelKey, LEVELS, linesOf, lineState,
  nextHint, overlap, packed, paint, pictureKey, pushBar, room, rubOut, runs, showLine, SIZE, solve, solvedIds, starsFor, strokeAt, strokeCells, tidy, toBoard, TOTAL, xpForBoard,
  type Board, type Cell, type Line,
} from './picture'
import { INK } from './pictureArt'

const bits = (v: number, n: number) => Array.from({ length: n }, (_, i) => ((v >> i) & 1) === 1)
/** The clue of a line, worked out a second way: split a string of 0s and 1s at the gaps. */
const clueOf = (line: readonly boolean[]) => line.map(Number).join('').split(/0+/).filter(Boolean).map(s => s.length)
/** Every way to finish a line, by trying all 2^n of them. */
const brute = (clue: readonly number[], marks: readonly Cell[]) => Array.from({ length: 2 ** marks.length }, (_, v) => bits(v, marks.length))
  .filter(l => clueOf(l).join() === clue.join() && l.every((on, i) => marks[i] === BLANK || (marks[i] === FILL) === on))
const lineFor = (clue: number[], n: number): Line => ({ name: 'Row 1', row: true, n: 0, idx: Array.from({ length: n }, (_, i) => i), clue })
const heart = toBoard(DRAWINGS.Easy.find(d => d.id === 'heart')!, 'Easy')!
const answer = (b: Board): Cell[] => b.art.map(a => (a ? FILL : CROSS))

describe('picture: one line', () => {
  it('reads runs the same way as splitting at the gaps, for every line of 8', () => {
    for (let v = 0; v < 256; v++) expect(runs(bits(v, 8))).toEqual(clueOf(bits(v, 8)))
  })

  it('lists exactly the layouts that brute force finds, whatever is already marked', () => {
    const rng = seeded(1), key = (ls: boolean[][]) => ls.map(l => l.map(Number).join('')).sort()
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(rng() * 8), clue = clueOf(bits(Math.floor(rng() * 2 ** n), n))
      const marks = Array.from({ length: n }, () => (rng() < 0.6 ? BLANK : rng() < 0.5 ? FILL : CROSS) as Cell)
      const ways = brute(clue, marks), got = layouts(clue, marks)
      expect(key(got), `${clue} on ${marks}`).toEqual(key(ways))
      const sure = ways.length ? marks.flatMap((m, i) => (m === BLANK && ways.every(w => w[i] === ways[0][i]) ? [[i, ways[0][i] ? FILL : CROSS]] : [])) : []
      expect(forced(lineFor(clue, n), marks)).toEqual(sure)
      const now = clueOf(marks.map(m => m === FILL)).join() === clue.join()
      expect(lineState(lineFor(clue, n), marks)).toBe(now ? 'done' : ways.length ? 'open' : 'broken')
    }
  })

  it('shows overlap: a 7 in 10 always covers the middle 4', () => {
    const line = lineFor([7], 10)
    expect(overlap(line)).toEqual({ spare: 3, sure: [3, 4, 5, 6] })
    expect(forced(line, Array(10).fill(BLANK))).toEqual([3, 4, 5, 6].map(i => [i, FILL]))
  })

  it('finds by overlap exactly the cells brute force says are certain on a blank line', () => {
    for (let v = 1; v < 1024; v++) {
      const clue = clueOf(bits(v, 10)), ways = brute(clue, Array(10).fill(BLANK))
      expect(overlap(lineFor(clue, 10)).sure).toEqual(Array.from({ length: 10 }, (_, i) => i).filter(i => ways.every(w => w[i])))
    }
  })

  it('packs an empty line and a full one', () => {
    expect(room([])).toBe(0)
    expect(packed([], 5)).toEqual([])
    expect(packed([2, 1], 6)).toEqual([0, 3])
    expect(packed([2, 1], 6, true)).toEqual([2, 5])
    expect(forced(lineFor([], 3), [0, 0, 0])).toEqual([[0, CROSS], [1, CROSS], [2, CROSS]])
  })
})

describe('picture: the solver is exact', () => {
  it('on every 4x4 picture: what it fills is true of every answer, and finishing means there is only one', () => {
    const answers = new Map<string, number[]>(), key = (v: number) => linesOf(bits(v, 16), 4, 4).map(l => l.clue.join(' ')).join('/')
    for (let v = 0; v < 65536; v++) { const k = key(v), a = answers.get(k); if (a) a.push(v); else answers.set(k, [v]) }
    let finished = 0, stuck = 0
    for (const all of answers.values()) {
      const { cells } = solve(linesOf(bits(all[0], 16), 4, 4), 16)
      if (cells.some((c, i) => c !== BLANK && all.some(v => (c === FILL) !== bits(v, 16)[i]))) throw new Error(`wrong cell for ${all}`)
      if (cells.includes(BLANK)) stuck++; else { finished++; expect(all).toHaveLength(1) }
    }
    expect(finished).toBeGreaterThan(1000)
    expect(stuck).toBeGreaterThan(100)
  }, 30_000)

  it('turns away a picture that needs a guess', () => {
    expect(toBoard({ id: 'x', name: 'x', art: 'r.\n.r' }, 'Easy')).toBeNull()
  })
})

describe('picture: drawings', () => {
  it('every drawing is the right size, uses known colours, has its own id and name, and needs no guess, flipped or not', () => {
    const all = LEVELS.flatMap(l => DRAWINGS[l])
    expect(TOTAL).toBe(all.length)
    expect(new Set([...all.map(d => d.id), CRITTER]).size).toBe(all.length + 1)
    expect(new Set(all.map(d => d.name)).size).toBe(all.length)
    for (const l of LEVELS) for (const d of DRAWINGS[l]) {
      const rows = d.art.trim().split('\n')
      expect(rows.map(r => r.length), d.id).toEqual(Array(SIZE[l]).fill(SIZE[l]))
      for (const c of rows.join('')) expect(c === '.' || c in INK, `${d.id} ${c}`).toBe(true)
      const b = toBoard(d, l), f = toBoard(d, l, true)
      expect(b, d.id).not.toBeNull()
      expect(f!.rounds, d.id).toBe(b!.rounds)
      expect(solve(b!.lines, b!.w * b!.h).cells).toEqual(answer(b!))
      expect(f!.lines[0].clue).toEqual(b!.lines[0].clue.slice().reverse())
    }
  })

  it('grades a level from fewest rounds to most', () => {
    for (const l of LEVELS) {
      const r = byGrade(l).map(d => toBoard(d, l)!.rounds)
      expect(r).toEqual(r.slice().sort((a, b) => a - b))
      expect(byGrade(l)).toBe(byGrade(l))
    }
  })
})

describe('picture: dealing', () => {
  it('makes critters that are symmetric, joined up, take at least two rounds and need no guess', () => {
    const rng = seeded(7)
    for (const l of LEVELS) {
      let made = 0
      for (let t = 0; t < 60; t++) {
        const b = critter(l, rng)
        if (!b) continue
        made++
        const n = SIZE[l]
        expect([b.w, b.h]).toEqual([n, n])
        expect(b.rounds).toBeGreaterThanOrEqual(2)
        expect(solve(b.lines, n * n).cells).toEqual(answer(b))
        b.art.forEach((a, i) => expect(!!b.art[i - (i % n) + n - 1 - (i % n)]).toBe(!!a))
      }
      expect(made, l).toBeGreaterThan(3)
    }
  })

  it('starts a level with one of its three easiest drawings, and the same seed deals the same board', () => {
    for (const l of LEVELS) for (let s = 0; s < 20; s++) {
      const b = generate(l, [], seeded(s))
      expect(byGrade(l).slice(0, 3).map(d => d.id)).toContain(b.id)
      expect(generate(l, [], seeded(s))).toEqual(b)
    }
  })

  it('deals only unsolved drawings and critters, never the same drawing twice running', () => {
    const ids = DRAWINGS.Medium.map(d => d.id), solved = ids.slice(0, 5), got = new Set<string>()
    for (let s = 0; s < 80; s++) { const b = generate('Medium', solved, seeded(s), ids[6]); got.add(b.id); expect(b.level).toBe('Medium') }
    for (const id of [...solved, ids[6]]) expect(got).not.toContain(id)
    expect(got).toContain(CRITTER)
    const after = new Set(Array.from({ length: 80 }, (_, s) => generate('Medium', ids, seeded(s), ids[0]).id))
    expect(after).toContain(CRITTER)
    expect(after.size).toBeGreaterThan(5)
    expect(after).not.toContain(ids[0])
  })

  it('falls back to a drawing if no critter comes out', () => {
    expect(generate('Easy', ['heart'], () => 0).id).not.toBe(CRITTER)
  })
})

describe('picture: playing', () => {
  it('draws straight strokes along the longer way, forwards and back', () => {
    expect(strokeCells(5, { from: 6, to: 8 })).toEqual([6, 7, 8])
    expect(strokeCells(5, { from: 8, to: 6 })).toEqual([6, 7, 8])
    expect(strokeCells(5, { from: 6, to: 17 })).toEqual([6, 11, 16])
    expect(strokeCells(5, { from: 16, to: 1 })).toEqual([1, 6, 11, 16])
    expect(strokeCells(5, { from: 3, to: 3 })).toEqual([3])
  })

  it('paints only cells like the first one: a fill skips crosses, a rub-out skips blanks and the other mark', () => {
    const cells: Cell[] = [0, 2, 0, 1, 0]
    expect(paint(5, cells, { ...strokeAt(cells, 0, FILL), to: 4 })).toEqual([1, 2, 1, 1, 1])
    expect(paint(5, cells, { ...strokeAt(cells, 1, FILL), to: 4 })).toEqual([0, 0, 0, 1, 0])
    expect(paint(5, cells, { ...strokeAt(cells, 3, CROSS), to: 0 })).toEqual([0, 2, 0, 0, 0])
    expect(cells).toEqual([0, 2, 0, 1, 0])
  })

  it('is solved by the right fills alone, crosses or not, and by nothing less', () => {
    const full = answer(heart), fills = full.map(c => (c === FILL ? FILL : BLANK)) as Cell[]
    expect(isSolved(heart, full)).toBe(true)
    expect(isSolved(heart, fills)).toBe(true)
    fills[fills.indexOf(FILL)] = BLANK
    expect(isSolved(heart, fills)).toBe(false)
    expect(isSolved(heart, blankCells(heart))).toBe(false)
  })

  it('tidies only the blanks of its own line', () => {
    const cells = blankCells(heart); cells[1] = cells[3] = FILL
    expect(tidy(heart.lines[0], cells).slice(0, 6)).toEqual([2, 1, 2, 1, 2, 0])
  })

  it('keeps the bars in order, inside the line and a gap apart, wherever one is pushed', () => {
    const rng = seeded(3)
    for (let t = 0; t < 300; t++) {
      const n = 10, clue = clueOf(bits(1 + Math.floor(rng() * 1023), n))
      let at = packed(clue, n)
      for (let m = 0; m < 6; m++) {
        const k = Math.floor(rng() * clue.length), to = Math.floor(rng() * 14) - 2
        at = pushBar(clue, n, at, k, to)
        at.forEach((p, i) => { expect(p).toBeGreaterThanOrEqual(i ? at[i - 1] + clue[i - 1] + 1 : 0); expect(p + clue[i]).toBeLessThanOrEqual(n) })
        expect(at[k]).toBe(Math.max(packed(clue, n)[k], Math.min(packed(clue, n, true)[k], to)))
      }
    }
  })

  it('shows the overlap on a line that really has one', () => {
    for (const l of LEVELS) for (const d of DRAWINGS[l]) {
      const line = showLine(toBoard(d, l)!)
      if (line) { const o = overlap(line); expect(o.spare).toBeGreaterThan(0); expect(o.sure.length).toBeGreaterThan(0) }
    }
    expect(showLine(toBoard({ id: 'x', name: 'x', art: 'rr\nrr' }, 'Easy')!)).toBeNull()
  })
})

describe('picture: hints and scoring', () => {
  it('following the last hint alone solves every drawing, and every cell it gives is right', () => {
    for (const l of LEVELS) for (const d of DRAWINGS[l].slice(0, 4)) {
      const b = toBoard(d, l)!, cells = blankCells(b)
      while (!isSolved(b, cells)) {
        const h = nextHint(b, cells)
        if (h.kind !== 'line') throw new Error('nothing is wrong yet')
        expect(h.line.idx).toContain(h.cell)
        expect(cells[h.cell]).toBe(BLANK)
        expect(h.put).toBe(b.art[h.cell] ? FILL : CROSS)
        cells[h.cell] = h.put
      }
    }
  })

  it('finds a wrong mark of either kind, and rubs out only those', () => {
    const cells = blankCells(heart); cells[0] = FILL; cells[1] = CROSS; cells[3] = FILL; cells[4] = CROSS
    expect(hasWrong(heart, cells)).toBe(true)
    expect(nextHint(heart, cells)).toEqual({ kind: 'wrong' })
    const clean = rubOut(heart, cells)
    expect(clean.slice(0, 5)).toEqual([0, 0, 0, 1, 2])
    expect(hasWrong(heart, clean)).toBe(false)
  })

  it('gives 3 stars for no slips, 2 for one or two, 1 for more, and at most 2 with the last hint', () => {
    expect([0, 1, 2, 3, 9].map(n => starsFor(n, false))).toEqual([3, 2, 2, 1, 1])
    expect([0, 1, 3].map(n => starsFor(n, true))).toEqual([2, 2, 1])
  })

  it('pays by level, and remembers solved drawings', () => {
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 80, 120])
    expect(xpForBoard('Easy', 2)).toBe(30)
    expect(levelKey('Hard')).toBe('picture:Hard')
    expect(solvedIds({ [pictureKey('owl')]: 3, [pictureKey('heart')]: 1, 'picture:pic:critter': 3 })).toEqual(['heart', 'owl'])
  })
})
