import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE, type Shot } from './howto'
import { canFit, ctxOf, flood, opening, solve } from './mines'
import { MINES_HOWTO, tellOf, type MinesDemo, type MinesStep, type MinesTarget } from './minesHowto'

// The demos must never show a move the real game wouldn't allow, or one a
// player couldn't have worked out: every dig and flag is replayed against
// Mines' own flood and its exact solver.

type S = Shot<MinesDemo, MinesTarget>
const cell = (i: number): MinesTarget => `c${i}`
const allSafeOpen = (st: MinesStep, open: readonly number[]) => st.board.mines.every((m, i) => m || open.includes(i))

/** Walks a step's replay, checking every move as it goes, and returns the moves it saw. */
function walk(st: MinesStep) {
  const b = st.board, c = ctxOf(b), k = opening(b), shots: S[] = replay(st)
  const moves: { i: number; mine: boolean; needsTwist: boolean }[] = []
  for (let n = 1; n < shots.length; n++) {
    const a = shots[n - 1].demo, z = shots[n].demo, s = shots[n]
    // Every tap does something real: it digs, or it starts a press to flag.
    if (s.taps !== shots[n - 1].taps) expect(z.open.length > a.open.length || (z.held !== null && a.held === null), `${st.caption}: tap ${s.taps} does nothing`).toBe(true)
    // A press starts only with a tap on the cell under the hand.
    if (z.held !== null && z.held !== a.held) {
      expect(s.taps, st.caption).toBe(shots[n - 1].taps + 1)
      expect(s.hand).toBe(cell(z.held))
    }
    if (z.open.length !== a.open.length) {
      // A dig: a tap on a hidden safe cell that logic proves safe, opening exactly what the game floods.
      expect(a.won, `${st.caption}: no moves after the win`).toBe(false)
      const i = z.dug!
      expect(s.taps, st.caption).toBe(shots[n - 1].taps + 1)
      expect(s.hand).toBe(cell(i))
      expect(b.mines[i]).toBe(false)
      expect(k[i]).toBe(-1)
      expect(canFit(c, k, i, 1), `${st.caption}: dig ${i} is proved safe`).toBe(false)
      moves.push({ i, mine: false, needsTwist: canFit(c, k, i, 1, false) !== false })
      const opened = flood(b, k, i).map(([x]) => x)
      expect(z.open, st.caption).toEqual([...a.open, ...opened])
      expect(z.flags).toEqual(a.flags)
    }
    if (z.flags.length !== a.flags.length) {
      // A flag: released after a press on the same cell, on a mine that logic proves.
      expect(a.won, `${st.caption}: no moves after the win`).toBe(false)
      const i = z.flags.at(-1)!
      expect(z.flags).toEqual([...a.flags, i])
      expect(a.held, `${st.caption}: flag ${i} comes from a press`).toBe(i)
      expect(z.held).toBeNull()
      expect(s.hand).toBe(cell(i))
      expect(b.mines[i]).toBe(true)
      expect(k[i]).toBe(-1)
      expect(canFit(c, k, i, 0), `${st.caption}: flag ${i} is proved a mine`).toBe(false)
      moves.push({ i, mine: true, needsTwist: canFit(c, k, i, 0, false) !== false })
      k[i] = 1
    }
    // The candy and the party show only when the board is really solved.
    expect(z.won, st.caption).toBe(allSafeOpen(st, z.open))
    if (z.pi === 'party') expect(z.won).toBe(true)
  }
  return { shots, moves }
}

describe("Mines' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(MINES_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(MINES_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of MINES_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every demo starts on the board the game would deal: the opening flooded open', () => {
    for (const st of MINES_HOWTO) {
      const k = opening(st.board)
      expect([...st.start.open].sort((x, y) => x - y)).toEqual([...k.keys()].filter(i => k[i] === 0))
      expect(st.start.flags).toEqual([])
      expect(st.board.mines.filter(Boolean)).toHaveLength(st.board.total)
      expect(st.board.mines[st.board.open]).toBe(false)
    }
  })

  it('every dig and flag is a legal move a player could prove, tapped the way the game takes it', () => {
    for (const st of MINES_HOWTO) expect(walk(st).moves.length, st.caption).toBeGreaterThan(0)
  })

  it('every loop ends with the hand gone and nothing half-pressed', () => {
    for (const st of MINES_HOWTO) {
      const end = walk(st).shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.held).toBeNull()
      expect(end.demo.dug).toBeNull()
    }
  })

  it('the first step digs and flags, and stops before the win', () => {
    const { shots, moves } = walk(MINES_HOWTO[0])
    expect(moves.map(m => m.mine)).toEqual([true, false])
    expect(shots.at(-1)!.demo.won).toBe(false)
  })

  it('the logic step solves its board, with no twist to lean on', () => {
    const st = MINES_HOWTO[1]
    expect(st.board.twist).toBe('classic')
    const { shots, moves } = walk(st)
    expect(shots.at(-1)!.demo.won).toBe(true)
    expect(moves.some(m => m.mine) && moves.some(m => !m.mine)).toBe(true)
    expect(solve(st.board)).not.toBeNull()
  })

  it('the twist step really needs its twist, and lights the rule card for the move it decides', () => {
    const st = MINES_HOWTO[2]
    expect(st.board.twist).not.toBe('classic')
    expect(solve(st.board, false)).toBeNull()
    const { shots, moves } = walk(st)
    expect(shots.at(-1)!.demo.won).toBe(true)
    const twisty = moves.filter(m => m.needsTwist)
    expect(twisty).toHaveLength(1)
    const before = shots.findIndex(x => x.demo.dug === twisty[0].i) - 1
    expect(shots[before].demo.rule).toBe(true)
    expect(shots[before].demo.safe).toBe(twisty[0].i)
  })

  it('each still frame is a moment the demo really reaches', () => {
    for (const st of MINES_HOWTO) {
      const still = stillShot(st)
      const same = (x: S) => x.hand === still.hand && JSON.stringify(x.demo) === JSON.stringify(still.demo)
      expect(replay(st).some(same), st.caption).toBe(true)
    }
  })
})

it('tells the garden about every dig and flag of a demo, once, and when it starts over', () => {
  for (const st of MINES_HOWTO) {
    const d = replay(st).map(s => s.demo), tells = d.slice(1).map((z, n) => tellOf(d[n], z)).filter(t => t !== null)
    const last = d[d.length - 1], first = d[0], opened = tells.flatMap(t => (t !== 'again' && t.k === 'open' ? t.cells : []))
    expect(opened).toEqual(last.open.slice(first.open.length)); expect(tells.flatMap(t => (t !== 'again' && t.k === 'flag' ? [t.i] : []))).toEqual(last.flags)
    expect(tells.some(t => t !== 'again' && t.k === 'open' && t.won)).toBe(last.won); expect(tellOf(last, first)).toBe('again'); expect(tellOf(first, first)).toBeNull()
    for (const t of tells) if (t !== 'again' && t.k === 'open') expect(t.cells).toContain(t.from)
  }
})
