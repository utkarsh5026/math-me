import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { evaluate } from './target'
import { doneRows, dragCommits, dragDistance, isSolved, lineToGap, pickSums, shuffle, slide, solvedBoard, SUMS, tileFor } from './slide'

/** Solvability test for an n×n board (the standard parity rule). */
function solvable(b: number[], n: number) {
  const tiles = b.filter(v => v !== 0)
  let inv = 0
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) if (tiles[i] > tiles[j]) inv++
  if (n % 2 === 1) return inv % 2 === 0
  const gapRowFromBottom = n - Math.floor(b.indexOf(0) / n)
  return (inv + gapRowFromBottom) % 2 === 1
}

const value = (s: string): number => {
  const fact = /^(\d+)!$/.exec(s); if (fact) { let f = 1; for (let k = 2; k <= Number(fact[1]); k++) f *= k; return f }
  const root = /^√(\d+)$/.exec(s); if (root) return Math.sqrt(Number(root[1]))
  const pow = /^(\d+)([²³])$/.exec(s); if (pow) return Number(pow[1]) ** (pow[2] === '²' ? 2 : 3)
  const r = evaluate(s)
  if (!r.ok) throw new Error(s)
  return r.value[0] / r.value[1]
}

describe('slide puzzle', () => {
  it('solved board is 1..n²−1 then the gap', () => {
    expect(solvedBoard(3)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0])
    expect(isSolved(solvedBoard(4))).toBe(true)
    expect(isSolved([2, 1, 3, 4, 5, 6, 7, 8, 0])).toBe(false)
  })

  it('shuffles are never solved, always solvable, and end with the gap bottom-right', () => {
    const rng = seeded(42)
    for (const n of [3, 4, 5]) for (let k = 0; k < 200; k++) {
      const b = shuffle(rng, n)
      expect(isSolved(b)).toBe(false)
      expect(solvable(b, n)).toBe(true)
      expect(b[b.length - 1]).toBe(0)
      expect([...b].sort((x, y) => x - y)).toEqual([...solvedBoard(n)].sort((x, y) => x - y))
    }
  })

  it('slides a single tile or a whole line into the gap', () => {
    const b = solvedBoard(3) // gap at index 8
    expect(slide(b, 3, 7)).toEqual({ board: [1, 2, 3, 4, 5, 6, 7, 0, 8], moved: 1 })
    expect(slide(b, 3, 6)).toEqual({ board: [1, 2, 3, 4, 5, 6, 0, 7, 8], moved: 2 })
    expect(slide(b, 3, 2)).toEqual({ board: [1, 2, 0, 4, 5, 3, 7, 8, 6], moved: 2 })
    expect(slide(b, 3, 0)).toBeNull() // not in line with the gap
    expect(slide(b, 3, 8)).toBeNull() // the gap itself
  })

  it('arrow directions move the tile on the far side of the gap', () => {
    const b = solvedBoard(3)
    expect(tileFor(b, 3, 'right')).toBe(7)
    expect(tileFor(b, 3, 'down')).toBe(5)
    expect(tileFor(b, 3, 'left')).toBeNull()
    expect(tileFor(b, 3, 'up')).toBeNull()
  })

  it('every maths sum equals its tile value', () => {
    for (const [v, sums] of Object.entries(SUMS)) for (const s of sums) expect(value(s), s).toBe(Number(v))
    const picked = pickSums(seeded(1), 5)
    expect(picked).toHaveLength(25)
    picked.slice(1).forEach((s, i) => expect(value(s)).toBe(i + 1))
  })
})

describe('slide: drag and row helpers', () => {
  it('lineToGap lists the tiles that move, nearest the gap first, and their direction', () => {
    const b = solvedBoard(3) // gap at index 8
    expect(lineToGap(b, 3, 7)).toEqual({ cells: [7], dir: 'right' })
    expect(lineToGap(b, 3, 6)).toEqual({ cells: [7, 6], dir: 'right' })
    expect(lineToGap(b, 3, 2)).toEqual({ cells: [5, 2], dir: 'down' })
    const top = [0, 1, 2, 3, 4, 5, 6, 7, 8] // gap at index 0
    expect(lineToGap(top, 3, 2)).toEqual({ cells: [1, 2], dir: 'left' })
    expect(lineToGap(top, 3, 6)).toEqual({ cells: [3, 6], dir: 'up' })
    expect(lineToGap(b, 3, 0)).toBeNull()
    expect(lineToGap(b, 3, 8)).toBeNull()
    expect(lineToGap(b, 3, -1)).toBeNull()
    expect(lineToGap(b, 3, 9)).toBeNull()
  })

  it('lineToGap agrees with slide on every cell of many boards', () => {
    const rng = seeded(9)
    for (const n of [3, 4, 5]) for (let k = 0; k < 30; k++) {
      const b = shuffle(rng, n)
      for (let pos = 0; pos < b.length; pos++) {
        const line = lineToGap(b, n, pos), out = slide(b, n, pos)
        expect(line === null).toBe(out === null)
        if (line && out) {
          expect(line.cells.length).toBe(out.moved)
          expect(line.cells[line.cells.length - 1]).toBe(pos)
          // the arrow key in the line's direction moves the tile nearest the gap
          expect(tileFor(b, n, line.dir)).toBe(line.cells[0])
        }
      }
    }
  })

  it('doneRows finds rows that are fully in place; the last row needs the gap in the corner', () => {
    expect(doneRows(solvedBoard(3), 3)).toEqual([0, 1, 2])
    expect(doneRows([1, 2, 3, 4, 5, 6, 7, 0, 8], 3)).toEqual([0, 1])
    expect(doneRows([1, 2, 3, 4, 0, 6, 7, 5, 8], 3)).toEqual([0])
    expect(doneRows([2, 1, 3, 4, 5, 6, 7, 8, 0], 3)).toEqual([1, 2])
    expect(doneRows([4, 5, 6, 1, 2, 3, 7, 0, 8], 3)).toEqual([])
  })

  it('a drag follows the finger up to one cell and resists the wrong way', () => {
    expect(dragDistance(0, 100)).toBe(0)
    expect(dragDistance(30, 100)).toBe(30)
    expect(dragDistance(250, 100)).toBe(100)
    expect(dragDistance(-20, 100)).toBeCloseTo(-3)
    expect(dragDistance(-500, 100)).toBe(-8)
  })

  it('a drag commits past 40%, or sooner when flicked', () => {
    expect(dragCommits(40, 100, 0)).toBe(true)
    expect(dragCommits(39, 100, 0.2)).toBe(false)
    expect(dragCommits(15, 100, 0.6)).toBe(true)
    expect(dragCommits(10, 100, 2)).toBe(false) // a twitch is not a flick
    expect(dragCommits(-5, 100, 1)).toBe(false)
  })
})
