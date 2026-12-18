import { describe, expect, it } from 'vitest'
import words from '../data/words.json'
import { seeded } from './rng'
import type { WordData } from './words'
import { BLOCKED } from './fillin'
import {
  answerAt, boardFrom, cellsOf, countSolutions, fair, generate, gridOf, inTray, isSolved, lineKey, linesOf, lineState,
  LEVELS, levelKey, loadWordSquare, makeSqDict, makeSqDicts, placeSure, propagate, RULES, solveByLogic, squareOf,
  starsFor, sureTile, tightest, wordsFitting, xpFor, type Board, type Placed, type SqDict,
} from './wordsquare'

const DS = makeSqDicts(words as WordData)
const D3 = DS[3], D4 = DS[4], D5 = DS[5]
const cols = (rows: readonly string[]) => Array.from({ length: rows.length }, (_, c) => rows.map(r => r[c]).join(''))

// A real 3×3 with different words across (cat ago pen) and down (cap age ton).
const CAT = ['cat', 'ago', 'pen']

// Every way to lay the tray letters on the open squares, checked the slow way:
// all rows and columns real words. Fine for up to 7 open squares.
function brute(d: SqDict, b: Board): string[][] {
  const open = b.given.flatMap((g, i) => (g ? [] : [i]))
  const out = new Set<string>()
  const used = Array<boolean>(b.tray.length).fill(false)
  const grid = gridOf(b, {})
  const rec = (k: number) => {
    if (k === open.length) {
      const rows = Array.from({ length: b.n }, (_, r) => grid.slice(r * b.n, r * b.n + b.n).join(''))
      if ([...rows, ...cols(rows)].every(w => d.has(w))) out.add(rows.join(' '))
      return
    }
    for (let t = 0; t < b.tray.length; t++) {
      if (used[t]) continue
      used[t] = true; grid[open[k]] = b.tray[t]
      rec(k + 1)
      used[t] = false; grid[open[k]] = null
    }
  }
  rec(0)
  return [...out].map(s => s.split(' '))
}

/** Places tray tiles so the grid reads `rows` (tiles taken in tray order). */
function placeAll(b: Board, rows: readonly string[], skip: number[] = []): Record<number, number> {
  const placed: Record<number, number> = {}
  const free = b.tray.map((_, t) => t)
  for (let i = 0; i < b.n * b.n; i++) {
    if (b.given[i] || skip.includes(i)) continue
    const ch = rows[Math.floor(i / b.n)][i % b.n]
    const k = free.findIndex(t => b.tray[t] === ch)
    placed[i] = free[k]
    free.splice(k, 1)
  }
  return placed
}

describe('dictionaries', () => {
  it('keeps one length of lower-case words, everyday ones a subset without blocked words', () => {
    const d = makeSqDict(3, ['cat', 'Cat', 'dogs', 'ox', 'a-b', 'zzz', 'cat'], ['cat', 'zzz', 'dog'])
    expect(d.all).toEqual(['cat', 'zzz'])
    expect(d.common).toEqual(['cat', 'zzz'])
    expect(d.has('cat') && !d.has('dog')).toBe(true)
    expect(d.isPrefix('zz') && d.isPrefix('') && !d.isPrefix('ca t')).toBe(true)
    expect(d.isCommon('zzz') && !d.isCommon('dog')).toBe(true)
    expect(d.isCommonPrefix('c') && !d.isCommonPrefix('d')).toBe(true)
    const blocked = [...BLOCKED].find(w => w.length === 3)!
    expect(makeSqDict(3, [blocked, 'cat'], [blocked, 'cat']).common).toEqual(['cat'])
  })

  it('builds 3-, 4- and 5-letter lists from the word file', () => {
    for (const n of [3, 4, 5] as const) {
      expect(DS[n].n).toBe(n)
      expect(DS[n].common.length).toBeGreaterThan(200)
      expect(DS[n].all.every(w => w.length === n)).toBe(true)
      expect(DS[n].common.every(w => DS[n].has(w))).toBe(true)
    }
    const empty = makeSqDicts({ common: {}, all: {} } as unknown as WordData)
    expect(empty[4].all).toEqual([])
  })

  it('loads once, lazily', async () => {
    const a = loadWordSquare(), b = loadWordSquare()
    expect(a).toBe(b)
    expect((await a)[4].has('stem')).toBe(true)
  })
})

describe('the board', () => {
  const b = boardFrom('easy', CAT, [0, 4, 8])

  it('lines are the rows then the columns, cells in reading order', () => {
    expect(linesOf(3).map(lineKey)).toEqual(['row0', 'row1', 'row2', 'col0', 'col1', 'col2'])
    expect(cellsOf({ kind: 'row', i: 1 }, 3)).toEqual([3, 4, 5])
    expect(cellsOf({ kind: 'col', i: 2 }, 4)).toEqual([2, 6, 10, 14])
  })

  it('the tray is every letter not given, A to Z', () => {
    expect(b.given.filter(Boolean).length).toBe(3)
    expect(b.tray).toEqual(['a', 'a', 'e', 'o', 'p', 't'])
    expect(answerAt(b, 5)).toBe('o')
    expect(gridOf(b, {})).toEqual(['c', null, null, null, 'g', null, null, null, 'n'])
    expect(inTray(b, { 1: 0, 2: 5 })).toEqual([1, 2, 3, 4])
  })

  it('a line is open with a gap, good when a real word, bad when not', () => {
    const g = gridOf(b, { 1: 0, 2: 5 })
    expect(lineState(D3, b, g, { kind: 'row', i: 0 })).toBe('good')
    expect(lineState(D3, b, g, { kind: 'col', i: 1 })).toBe('open')
    const g2 = gridOf(b, { 1: 5, 2: 0 })
    expect(lineState(D3, b, g2, { kind: 'row', i: 0 })).toBe('bad') // cta
    expect(isSolved(D3, b, placeAll(b, CAT))).toBe(true)
    expect(isSolved(D3, b, { 1: 0, 2: 5 })).toBe(false)
  })

  it('a full grid of other real words also counts as solved (any word goes)', () => {
    // The transpose of a double word square is another one, made of the same letters.
    const t = boardFrom('easy', CAT, [])
    expect(isSolved(D3, t, placeAll(t, cols(CAT)))).toBe(true)
  })
})

describe('counting answers', () => {
  it('matches a brute force over every tile layout', () => {
    const rng = seeded(7)
    let checked = 0
    for (let k = 0; k < 6; k++) {
      const rows = squareOf(D3, false, rng)!
      for (const given of [[0, 4, 8], [1, 3, 5], [0, 1, 2], [2, 6, 4]]) {
        const b = boardFrom('easy', rows, given)
        const all = brute(D3, b)
        expect(countSolutions(D3, b, 99)).toBe(all.length)
        expect(countSolutions(D3, b)).toBe(Math.min(2, all.length))
        expect(all.map(r => r.join())).toContain(rows.join())
        checked++
      }
    }
    expect(checked).toBe(24)
  })

  it('a board with nothing given has at least the answer and its mirror', () => {
    expect(countSolutions(D3, boardFrom('easy', CAT, []))).toBe(2)
    expect(fair(D3, boardFrom('easy', CAT, []))).toBe(false)
  })
})

describe('reasoning', () => {
  it('fixes only answer letters on a board with one answer', () => {
    const rng = seeded(3)
    for (const level of LEVELS) {
      const b = generate(DS, level, rng)
      const d = DS[b.n]
      const r = propagate(d, b, gridOf(b, {}))
      expect(r.ok).toBe(true)
      expect(r.order.length).toBe(b.tray.length)
      for (const s of r.order) expect(s.letter).toBe(answerAt(b, s.cell))
      expect(solveByLogic(d, b)).toEqual({ ok: true, steps: b.tray.length })
    }
  })

  it('stops, without guessing, when more than one letter could go anywhere', () => {
    const r = propagate(D3, boardFrom('easy', CAT, []), Array(9).fill(null))
    expect(r.ok).toBe(false)
  })

  it('from a full grid there is nothing to do', () => {
    const b = boardFrom('easy', CAT, [0, 4, 8])
    expect(propagate(D3, b, gridOf(b, placeAll(b, CAT)))).toEqual({ ok: true, order: [] })
  })
})

describe('words that fit a line', () => {
  it('match a slow filter on letters and the tiles left', () => {
    const rng = seeded(11)
    for (const level of LEVELS) {
      const b = generate(DS, level, rng)
      const d = DS[b.n]
      const placed: Placed = placeAll(b, b.rows, b.given.flatMap((g, i) => (g || i % 3 ? [] : [i])))
      const grid = gridOf(b, placed)
      const left = inTray(b, placed).map(t => b.tray[t]).sort().join('')
      for (const l of linesOf(b.n)) {
        const cells = cellsOf(l, b.n)
        const slow = d.all.filter(w => {
          let need = ''
          for (let k = 0; k < b.n; k++) {
            const x = grid[cells[k]]
            if (!x) need += w[k]
            else if (x !== w[k]) return false
          }
          // every missing letter must come from the tiles left, each used once
          const pool = [...left]
          return [...need].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true })
        })
        expect(wordsFitting(d, b, placed, l)).toEqual(slow)
      }
    }
  })

  it('the tightest open line has the fewest, and none once the grid is full', () => {
    const b = generate(DS, 'medium', seeded(5))
    const t = tightest(D4, b, {})!
    for (const l of linesOf(4)) expect(wordsFitting(D4, b, {}, l).length).toBeGreaterThanOrEqual(t.count)
    expect(t.count).toBe(wordsFitting(D4, b, {}, t.line).length)
    expect(tightest(D4, b, placeAll(b, b.rows))).toBeNull()
    // Lines already full are skipped.
    const almost = placeAll(b, b.rows, [b.given.findIndex(g => !g)])
    expect(tightest(D4, b, almost)!.count).toBeGreaterThanOrEqual(1)
  })
})

describe('making squares', () => {
  it('3×3 and 4×4: all rows and columns everyday words, all different', () => {
    for (const [d, seed] of [[D3, 1], [D4, 2], [D3, 9], [D4, 8]] as const) {
      const rows = squareOf(d, false, seeded(seed))!
      const all = [...rows, ...cols(rows)]
      expect(all.every(w => d.isCommon(w))).toBe(true)
      expect(new Set(all).size).toBe(2 * d.n)
    }
  })

  it('5×5: the same five everyday words across and down', () => {
    const rows = squareOf(D5, true, seeded(4))!
    expect(rows.every(w => D5.isCommon(w))).toBe(true)
    expect(cols(rows)).toEqual(rows)
    expect(new Set(rows).size).toBe(5)
  })

  it('gives up when out of tries', () => {
    expect(squareOf(D5, false, seeded(1), 50)).toBeNull()
    expect(squareOf(makeSqDict(3, ['abc'], ['abc']), false, seeded(1))).toBeNull()
  })
})

describe('dealing a board', () => {
  it('every level deals fair boards of the right size', () => {
    for (const level of LEVELS) {
      const { n, given, same } = RULES[level]
      for (let s = 1; s <= 3; s++) {
        const b = generate(DS, level, seeded(s * 31))
        const d = DS[n]
        expect(b.n).toBe(n)
        expect(b.level).toBe(level)
        expect(b.given.filter(Boolean).length).toBe(given)
        expect(b.tray.length).toBe(n * n - given)
        expect(fair(d, b)).toBe(true)
        expect(countSolutions(d, b, 5)).toBe(1)
        for (const l of linesOf(n)) expect(cellsOf(l, n).every(i => b.given[i])).toBe(false)
        if (same) expect(cols(b.rows)).toEqual(b.rows)
        else expect(new Set([...b.rows, ...cols(b.rows)]).size).toBe(2 * n)
      }
    }
  })

  it('the same seed deals the same board, and never the one just played', () => {
    const a = generate(DS, 'easy', seeded(42))
    expect(generate(DS, 'easy', seeded(42))).toEqual(a)
    for (let s = 0; s < 5; s++) expect(generate(DS, 'easy', seeded(42), a).rows).not.toEqual(a.rows)
  })

  it('a board with a whole line given is not fair', () => {
    expect(fair(D3, boardFrom('easy', CAT, [0, 1, 2]))).toBe(false)
  })
})

describe('the sure-tile hint', () => {
  const b = generate(DS, 'medium', seeded(13))
  const d = D4

  it('names an answer letter on a square not yet right', () => {
    const s = sureTile(d, b, {})!
    expect(b.given[s.cell]).toBe(false)
    expect(s.letter).toBe(answerAt(b, s.cell))
    expect(sureTile(d, b, placeAll(b, b.rows))).toBeNull()
  })

  it('ignores tiles on wrong squares and reasons from the right ones', () => {
    // Swap two different tiles so both squares are wrong.
    const right = placeAll(b, b.rows)
    const cells = Object.keys(right).map(Number)
    const [x, y] = [cells[0], cells.find(c => b.tray[right[c]] !== b.tray[right[cells[0]]])!]
    const wrong = { ...right, [x]: right[y], [y]: right[x] }
    const s = sureTile(d, b, wrong)!
    expect([x, y]).toContain(s.cell)
    expect(s.letter).toBe(answerAt(b, s.cell))
  })

  it('places a free tile, sending back whatever sat there', () => {
    const s = sureTile(d, b, {})!
    const other = b.tray.findIndex(ch => ch !== s.letter)
    const next = placeSure(b, { [s.cell]: other }, s.cell, s.letter)
    expect(b.tray[next[s.cell]]).toBe(s.letter)
    expect(Object.values(next)).not.toContain(other)
  })

  it('moves the tile from a wrong square when none is free', () => {
    const right = placeAll(b, b.rows)
    const cells = Object.keys(right).map(Number)
    const x = cells[0], ch = b.tray[right[x]]
    const y = cells.find(c => b.tray[right[c]] !== ch)!
    // Every tile with letter ch is on the grid; one of them sits wrongly on y, and x is empty.
    const placed: Record<number, number> = { ...right, [y]: right[x] }
    delete placed[x]
    expect(inTray(b, placed).some(t => b.tray[t] === ch)).toBe(false)
    const next = placeSure(b, placed, x, ch)
    expect(b.tray[next[x]]).toBe(ch)
    expect(next[y]).toBeUndefined()
  })
})

describe('scoring', () => {
  it('stars drop with each kind of help', () => {
    expect([0, 1, 2, 3, 7].map(starsFor)).toEqual([3, 2, 2, 1, 1])
  })

  it('XP grows with the level and three stars', () => {
    expect(xpFor('easy', 3)).toBe(50)
    expect(xpFor('easy', 2)).toBe(30)
    expect(xpFor('medium', 3)).toBe(70)
    expect(xpFor('hard', 1)).toBe(70)
    expect(levelKey('hard')).toBe('wordsquare:hard')
  })
})
