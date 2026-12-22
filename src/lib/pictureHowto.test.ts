import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { BLANK, blankCells, CROSS, FILL, isSolved, lineState, overlap, paint, strokeAt, toBoard, type Cell } from './picture'
import { PICTURE_HOWTO, PUP, PUP_W } from './pictureHowto'

// Every demo is replayed against the real rules: cells change only by one
// stroke of the tool in hand, from the cell tapped to where the hand is now.

const board = toBoard(PUP, 'Easy')!
const state = (cells: readonly Cell[], k: number) => lineState(board.lines[k], cells)

describe("Picture logic's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(PICTURE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(PICTURE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of PICTURE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a fair picture smaller than any real board', () => {
    expect([board.w, board.h]).toEqual([PUP_W, 3])
    expect(board.lines.slice(0, 3).map(l => l.clue)).toEqual([[4], [5], [2, 1]])
  })

  it('changes the board only by legal strokes, tool taps and bar pushes', () => {
    for (const st of PICTURE_HOWTO) {
      const shots = replay(st)
      let base = shots[0].demo.cells, from = -1
      for (let k = 1; k < shots.length; k++) {
        const p = shots[k - 1], s = shots[k], tapped = s.taps > p.taps, at = s.hand?.startsWith('c') && s.hand !== 'cross' ? Number(s.hand.slice(1)) : -1
        if (tapped) { base = p.demo.cells; from = at }
        if (s.demo.cells !== p.demo.cells) {
          expect(from).toBeGreaterThanOrEqual(0)
          expect(s.demo.cells).toEqual(paint(PUP_W, base, { ...strokeAt(base, from, s.demo.tool), to: at }))
        }
        if (s.demo.tool !== p.demo.tool) expect([tapped, s.hand, s.demo.tool]).toEqual([true, 'cross', CROSS])
        if (s.demo.bar !== p.demo.bar) expect([tapped, s.hand]).toEqual([true, s.demo.bar])
        for (const l of board.lines) expect(lineState(l, s.demo.cells), st.caption).not.toBe('broken')
        s.demo.cells.forEach((c, i) => { if (c !== BLANK) expect(c === FILL, `cell ${i}`).toBe(board.art[i] !== null) })
      }
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('shows what the captions say', () => {
    const ends = PICTURE_HOWTO.map(st => replay(st).at(-1)!.demo.cells)
    expect(state(ends[0], 1)).toBe('done')
    expect(state(ends[0], 3 + 1)).toBe('done')
    expect(state(ends[1], 2)).toBe('done')
    expect(ends[1][12]).toBe(CROSS)
    // A 4 in 5 covers the middle 3 wherever it goes, and the demo fills in what was missing there.
    expect(overlap(board.lines[0]).sure).toEqual([1, 2, 3])
    for (const i of [1, 2, 3]) { expect(PICTURE_HOWTO[2].start.cells[i]).toBe(BLANK); expect(ends[2][i]).toBe(FILL) }
  })

  it('wins only when every line matches', () => {
    for (const st of PICTURE_HOWTO) for (const { demo } of replay(st)) expect(demo.won).toBe(isSolved(board, demo.cells))
    expect(replay(PICTURE_HOWTO[3]).at(-1)!.demo.won).toBe(true)
    expect(isSolved(board, blankCells(board))).toBe(false)
  })

  it('each still frame shows a board from its own demo', () => {
    for (const st of PICTURE_HOWTO) expect(replay(st).map(x => x.demo.cells), st.caption).toContainEqual(stillShot(st).demo.cells)
  })
})
