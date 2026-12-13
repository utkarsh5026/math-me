import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { bestKey, isSolved, pickSums, shuffle, SIZES, slide, solvedBoard, SUMS, tileFor, xpForSolve, type Dir } from './slide'

const sorted = (b: readonly number[]) => [...b].sort((x, y) => x - y)

describe('Slide: boards and shuffles', () => {
  it('sizes are 3, 4 and 5', () => {
    expect([...SIZES]).toEqual([3, 4, 5])
  })
  it('a board is not solved if the gap is anywhere but last', () => {
    expect(isSolved([1, 2, 3, 4, 5, 6, 7, 0, 8])).toBe(false)
    expect(isSolved([0, 1, 2, 3, 4, 5, 6, 7, 8])).toBe(false)
  })
  it('exact shuffles for seed 1 (locked in)', () => {
    const r = seeded(1)
    expect(shuffle(r, 3)).toEqual([2, 5, 3, 4, 8, 7, 6, 1, 0])
    expect(shuffle(r, 4)).toEqual([8, 11, 14, 1, 4, 3, 2, 6, 13, 10, 5, 9, 7, 12, 15, 0])
  })
  it('shuffle is reproducible with a seed', () => {
    for (const n of SIZES) expect(shuffle(seeded(9), n)).toEqual(shuffle(seeded(9), n))
  })
  it('even a very short walk never hands back a solved board', () => {
    const r = seeded(3)
    for (let k = 0; k < 200; k++) expect(isSolved(shuffle(r, 3, 2))).toBe(false)
  })
})

describe('Slide: moves', () => {
  it('a slide keeps the same tiles, and sliding back undoes it', () => {
    const r = seeded(4)
    for (const n of SIZES) for (let k = 0; k < 100; k++) {
      const b = shuffle(r, n)
      const gap = b.indexOf(0)
      for (let pos = 0; pos < b.length; pos++) {
        const out = slide(b, n, pos)
        const inLine = pos !== gap && (Math.floor(pos / n) === Math.floor(gap / n) || pos % n === gap % n)
        if (!inLine) { expect(out).toBeNull(); continue }
        expect(out).not.toBeNull()
        const { board, moved } = out!
        expect(sorted(board)).toEqual(sorted(b))
        expect(board.indexOf(0)).toBe(pos)
        const dist = Math.floor(pos / n) === Math.floor(gap / n) ? Math.abs(pos - gap) : Math.abs(pos - gap) / n
        expect(moved).toBe(dist)
        expect(slide(board, n, gap)!.board).toEqual(b)
      }
    }
  })
  it('positions off the board are ignored', () => {
    expect(slide(solvedBoard(3), 3, -1)).toBeNull()
    expect(slide(solvedBoard(3), 3, 9)).toBeNull()
  })
  it('an arrow moves the gap the opposite way, or does nothing at the edge', () => {
    const gapMove: Record<Dir, [number, number]> = { left: [0, 1], right: [0, -1], up: [1, 0], down: [-1, 0] }
    for (const n of SIZES) for (let gap = 0; gap < n * n; gap++) {
      const b = solvedBoard(n).map(v => (v === 0 ? n * n : v))
      b[gap] = 0
      for (const dir of ['left', 'right', 'up', 'down'] as Dir[]) {
        const t = tileFor(b, n, dir)
        const [dr, dc] = gapMove[dir]
        const r = Math.floor(gap / n) + dr, c = (gap % n) + dc
        if (r < 0 || r >= n || c < 0 || c >= n) { expect(t, `${n} ${gap} ${dir}`).toBeNull(); continue }
        expect(t, `${n} ${gap} ${dir}`).toBe(r * n + c)
        expect(slide(b, n, t!)!.moved).toBe(1)
      }
    }
  })
})

describe('Slide: maths tiles', () => {
  it('there are sums for every tile up to 24 (enough for 5×5), with no repeats', () => {
    expect(Object.keys(SUMS).map(Number)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1))
    for (const [v, sums] of Object.entries(SUMS)) {
      expect(sums.length, v).toBeGreaterThanOrEqual(3)
      expect(new Set(sums).size, v).toBe(sums.length)
    }
  })
  it('pickSums gives one sum per tile from that value’s list, with the gap blank', () => {
    const r = seeded(6)
    for (const n of SIZES) for (let k = 0; k < 50; k++) {
      const s = pickSums(r, n)
      expect(s).toHaveLength(n * n)
      expect(s[0]).toBe('')
      for (let v = 1; v < n * n; v++) expect(SUMS[v]).toContain(s[v])
    }
  })
  it('exact pick for seed 2 (locked in)', () => {
    expect(pickSums(seeded(2), 3)).toEqual(['', '1²', '√4', '12÷4', '√16', '13−8', '√36', '14÷2', '2×4'])
  })
})

describe('Slide: XP and records', () => {
  it('40 XP for a solve, +40 for 4×4 or +100 for 5×5, +30 for maths tiles, +20 for a new best', () => {
    expect(xpForSolve(3, 'numbers', false)).toBe(40)
    expect(xpForSolve(4, 'numbers', false)).toBe(80)
    expect(xpForSolve(5, 'numbers', false)).toBe(140)
    expect(xpForSolve(3, 'maths', false)).toBe(70)
    expect(xpForSolve(4, 'maths', true)).toBe(130)
    expect(xpForSolve(5, 'maths', true)).toBe(190)
  })
  it('best scores are kept per size and tile set', () => {
    expect(bestKey(4, 'maths')).toBe('slide:4:maths')
    expect(bestKey(3, 'numbers')).toBe('slide:3:numbers')
  })
})
