import { describe, expect, it } from 'vitest'
import words from '../data/words.json'
import type { WordData } from './words'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { answerAt, boardFrom, cellsOf, countSolutions, fair, gridOf, inTray, isSolved, linesOf, lineState, makeSqDict, makeSqDicts, solveByLogic } from './wordsquare'
import { DEMO_GIVEN, DEMO_ROWS, DEMO_WORDS, TILE, WORDSQUARE_HOWTO } from './wordsquareHowto'

// The demos must never show a move the real game wouldn't allow: the board is
// a fair one, every tile goes where the game would put it, and lines turn
// good or bad exactly as they would with the full word list.

const D = makeSqDicts(words as WordData)[3]
const demoDict = makeSqDict(3, DEMO_WORDS, DEMO_WORDS)
const board = boardFrom('easy', DEMO_ROWS, DEMO_GIVEN)

const states = (placed: Record<number, number>, d = D) => { const g = gridOf(board, placed); return linesOf(3).map(l => lineState(d, board, g, l)) }

describe("Word square's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(WORDSQUARE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(WORDSQUARE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of WORDSQUARE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows a fair board, with the tile names and words it uses', () => {
    expect(fair(D, board)).toBe(true)
    expect(countSolutions(D, board)).toBe(1)
    expect(solveByLogic(D, board).ok).toBe(true)
    for (const [name, t] of Object.entries(TILE)) expect(board.tray[t]).toBe(name[0])
    const lines = linesOf(3).map(l => cellsOf(l, 3).map(i => answerAt(board, i)).join(''))
    expect(lines.sort()).toEqual([...DEMO_WORDS].sort())
  })

  it('judges every line it shows the same way the full word list does', () => {
    for (const st of WORDSQUARE_HOWTO) for (const s of replay(st)) expect(states(s.demo.placed, demoDict)).toEqual(states(s.demo.placed))
  })

  it('a tile is picked by tapping it, from the tray', () => {
    let picks = 0
    for (const st of WORDSQUARE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.sel === null || b.demo.sel === a.demo.sel) continue
        picks++
        expect(b.hand).toBe(`tile${b.demo.sel}`)
        expect(b.taps).toBe(a.taps + 1)
        expect(inTray(board, a.demo.placed)).toContain(b.demo.sel)
      }
    }
    expect(picks).toBe(7)
  })

  it('every tap on a square does what the game does', () => {
    let puts = 0, wobbles = 0
    for (const st of WORDSQUARE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps && b.hand?.startsWith('cell'))) continue
        puts++
        const cell = Number(b.hand.slice(4)), t = a.demo.sel!
        expect(t).not.toBeNull()
        expect(board.given[cell]).toBe(false)
        // The tile lands; whatever sat there goes back to the tray.
        expect(b.demo.placed).toEqual({ ...a.demo.placed, [cell]: t })
        expect(b.demo.sel).toBeNull()
        expect(b.demo.last).toBe(cell)
        const before = states(a.demo.placed), after = states(b.demo.placed)
        const newBad = after.some((s, i) => s === 'bad' && before[i] !== 'bad')
        if (newBad) wobbles++
        expect(b.demo.shake).toBe(a.demo.shake + (newBad ? 1 : 0))
        expect(b.demo.pi).toBe(isSolved(D, board, b.demo.placed) ? 'party' : newBad ? 'oops' : after.some((s, i) => s === 'good' && before[i] !== 'good') ? 'correct' : 'focus')
      }
    }
    expect(puts).toBe(7)
    expect(wobbles).toBe(1)
  })

  it('each step starts where the one before ends, and the last one is the answer', () => {
    for (let i = 1; i < WORDSQUARE_HOWTO.length; i++) {
      const end = replay(WORDSQUARE_HOWTO[i - 1]).at(-1)!.demo.placed
      expect(WORDSQUARE_HOWTO[i].start.placed).toEqual(end)
    }
    const end = replay(WORDSQUARE_HOWTO.at(-1)!).at(-1)!.demo.placed
    expect(isSolved(D, board, end)).toBe(true)
    expect(gridOf(board, end).join('')).toBe(DEMO_ROWS.join(''))
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of WORDSQUARE_HOWTO) {
      const still = stillShot(st).demo
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still))
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop ends with the hand gone and no tile held', () => {
    for (const st of WORDSQUARE_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.sel).toBeNull()
    }
  })
})
