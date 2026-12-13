import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { evaluate } from './target'
import { isSolved, pickSums, shuffle, slide, solvedBoard, SUMS, tileFor } from './slide'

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
