import { describe, expect, it } from 'vitest'
import { DAILY_MODES, LAUNCH, planFor } from './dailyPuzzle'
import { codeOf, dailyBoard, fromCode, fromLink, toLink, type Shared } from './sharedBoard'
import * as code from './code'
import * as liars from './liars'
import * as loop from './loop'
import * as mines from './mines'
import * as pour from './pour'
import * as wrap from './wrap'
import { seeded } from './rng'

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
/** What a board is, leaving out two things that don't change it: which shortest solution was found, and which tiles were swapped. */
const essence = (s: Shared) => ({ ...s, board: { ...s.board, solution: null, swapped: null } })

/** Two boards of every level of every game. */
const samples: Shared[] = [1, 2].flatMap(seed => {
  const r = seeded(seed)
  return [
    ...pour.LEVELS.map((level): Shared => ({ mode: 'pour', level, board: pour.generate(level, r) })),
    ...loop.LEVELS.map((level): Shared => ({ mode: 'loop', level, board: loop.generate(level, r) })),
    ...code.LEVELS.map((level): Shared => ({ mode: 'code', level, board: code.generate(level, r) })),
    ...wrap.LEVELS.map((level): Shared => ({ mode: 'wrap', level, board: wrap.generate(level, r) })),
    ...liars.LEVELS.map((level): Shared => ({ mode: 'liars', level, board: liars.generate(level, r) })),
    ...mines.LEVELS.flatMap(level => mines.TWISTS.map((t): Shared => ({ mode: 'mines', level, board: mines.generate(level, t, r) }))),
  ]
})

describe('the daily board', () => {
  // Everyone must get the same board, so a change to a generator that moves these is a decision, not an accident.
  it('is exactly this for the first eleven days', () => {
    expect(Array.from({ length: 11 }, (_, i) => codeOf(dailyBoard(addDays(LAUNCH, i))))).toEqual([
      'wrap.2.4.fd27c1b4069a58e3',
      'liars.1.4.4.5.a901.s130r20ic1c32ie1s5a1n32r13n81c02sd51c10n81sdb1sec1r01',
      'mines.1.6.6.0.6.00430a408',
      'wrap.3.5.l28ok017d456ch9eabnifgm3j',
      'pour.2.6-8-3',
      'loop.2.6.6.08e31e3df.1909c1d44',
      'code.1.0147a.93',
      'wrap.2.4.01534a678dbc92ef',
      'liars.1.4.4.9.0baa.n01s151n22n62s030s570if1c11s8b1s980sac0sb11s900r22ne3se50',
      'mines.1.6.6.0.12.004304281',
      'liars.2.4.5.12.4c12f.i11n73o2s931ii0o5i11obs840n40r22ia1sc31sdh0oesb60sb40ig0c32if1',
    ])
  })

  it('is the planned game and level, and a fair board, for eight weeks', () => {
    for (let i = 0; i < 56; i++) {
      const day = addDays('2027-03-01', i), s = dailyBoard(day)
      expect({ mode: s.mode, level: s.level }, day).toEqual(planFor(day))
      expect(essence(fromCode(codeOf(s))!), day).toEqual(essence(s))
    }
  })
})

describe('links', () => {
  it('open the exact board and result, for every level of every game', () => {
    for (const s of samples) {
      const link = toLink(s, { stars: 2, ms: 83_700, moves: 7 }), got = fromLink(link)!
      expect(link).toMatch(new RegExp(`^${s.mode}-[A-Za-z0-9_-]+$`))
      expect(link.length).toBeLessThan(200)
      expect(essence(got.shared), codeOf(s)).toEqual(essence(s))
      expect(got.friend).toEqual({ stars: 2, ms: 83_000, moves: 7 })
    }
  })

  it('give a solution that works, with par moves, for a Wrap board', () => {
    for (const s of samples) {
      if (s.mode !== 'wrap' || s.board.par === null) continue
      const b = fromCode(codeOf(s))!.board as wrap.Board
      expect(b.solution).toHaveLength(s.board.par)
      expect(wrap.isSolved(b.solution.reduce((t, m) => wrap.apply(t, b.n, m), [...b.tiles]))).toBe(true)
    }
  })

  it('keep a proof and a game without moves', () => {
    expect(fromLink(toLink(samples[0], { stars: 3, ms: 9_000, proved: true }))!.friend).toEqual({ stars: 3, ms: 9_000, proved: true })
  })

  it('do not show the board or the score to someone reading the link', () => {
    const s = samples.find(x => x.mode === 'code')!, link = toLink(s, { stars: 3, ms: 9_000, moves: 4 })
    expect(atob(link.slice(5).replace(/-/g, '+').replace(/_/g, '/'))).not.toContain(codeOf(s).slice(5))
  })

  it('are refused when cut short, changed or made up', () => {
    const link = toLink(samples[0], { stars: 3, ms: 9_000, moves: 4 })
    for (const bad of ['', 'pour', 'pour-', 'pour-%%%', 'pour-AAAA', link.slice(0, -3), link.slice(0, 9) + (link[9] === 'A' ? 'B' : 'A') + link.slice(10)]) expect(fromLink(bad), bad).toBeNull()
  })

  it('are refused when they are well formed but carry a bad board or score', () => {
    const s: Shared = { mode: 'pour', level: 'Easy', board: [3, 5, 5] } // the target is a full jug
    expect(fromLink(toLink(s, { stars: 3, ms: 9_000 }))).toBeNull()
    expect(fromLink(toLink(samples[0], { stars: 4, ms: 9_000 }))).toBeNull()
  })
})

describe('boards from outside are checked', () => {
  const refuse = (codes: string[]) => { for (const c of codes) expect(fromCode(c), c).toBeNull() }

  it('refuses an unknown game or level', () => refuse(['', 'chess.0.1', 'pour', 'pour.9.3-5-4', 'pour.x.3-5-4']))

  it('Pour: two or three different jugs, and a target that is neither one of them nor too big', () => {
    refuse(['pour.0', 'pour.0.5-4', 'pour.0.3-5-7-9-4', 'pour.0.5-5-4', 'pour.0.3-5-3', 'pour.0.3-5-6', 'pour.0.3-5-0', 'pour.0.3-99-4', 'pour.0.3-5-4.1'])
    expect(fromCode('pour.1.3-5-4')).toEqual({ mode: 'pour', level: 'Easy', board: [3, 5, 4] })
  })

  it('Loop: a real loop, with clues that leave one answer', () => {
    const s = samples.find(x => x.mode === 'loop')!, f = codeOf(s).split('.')
    refuse(['loop.0.4.4', 'loop.0.2.4.00.00', 'loop.0.4.4.zzzz.ffff', 'loop.0.4.4.06.ffff', 'loop.0.4.4.0000.ffff', [...f.slice(0, 5), '0000'].join('.')])
  })

  it('Code: owls that pin down one code, each of them needed', () => {
    const s = samples.find(x => x.mode === 'code')!, f = codeOf(s).split('.')
    refuse(['code.0.01.5', 'code.0.0123.125', 'code.0.0012.5', 'code.0.012z.5', 'code.0.012.5.1'])
    const unfair = Array.from({ length: 125 }, (_, i) => `code.0.${f[2]}.${i}`).filter(c => !fromCode(c))
    expect(unfair.length).toBeGreaterThan(0)
  })

  it('Wrap: every tile once, not already solved, and within reach', () => {
    refuse(['wrap.0.3', 'wrap.0.6.012345678', 'wrap.0.3.01234567', 'wrap.0.3.012345677', 'wrap.0.3.01234567z', 'wrap.0.3.012345678'])
    // Two tiles swapped is the classic impossible 3×3, and is kept as one.
    expect((fromCode('wrap.1.3.102345678')!.board as wrap.Board).par).toBeNull()
    // A 5×5 far too shuffled to check is refused, not guessed at.
    const far = wrap.solvable([...Array(25).keys()].reverse(), 5) ? [...Array(25).keys()].reverse() : [1, 0, ...[...Array(23).keys()].map(i => 24 - i)]
    expect(wrap.solvable(far, 5)).toBe(true)
    refuse([`wrap.3.5.${far.map(t => t.toString(36)).join('')}`])
  })

  it('Liars: an honest start, clues that match who is lying, and a proof to the end', () => {
    refuse(['liars.0.3.3', 'liars.0.5.5.0.0.0', 'liars.0.3.3.0.zzz.i10', 'liars.0.3.3.0.000.i10', 'liars.0.3.3.9.000.i10'])
    const s = samples.find(x => x.mode === 'liars')! as Extract<Shared, { mode: 'liars' }>, b = s.board
    const change = (x: Partial<liars.Board>) => codeOf({ ...s, board: { ...b, ...x } })
    refuse([
      change({ start: b.liars.indexOf(true) }),
      change({ liars: b.liars.map((l, i) => (i === b.start ? l : !l)) }),
      // True to their speakers, but everyone only says that Ada is or isn't a liar: nobody else is ever proven.
      change({ clues: b.liars.map(l => ({ k: 'is', t: 0, liar: b.liars[0] !== l })) }),
      codeOf(s) + 'x',
      // A clue about row 4 of 3.
      change({ clues: [{ k: 'row', r: 3, n: 1 }, ...b.clues.slice(1)] }),
      change({ clues: [{ k: 'col', c: 3, n: 1 }, ...b.clues.slice(1)] }),
      change({ clues: [{ k: 'same', a: 0, b: 9, same: true }, ...b.clues.slice(1)] }),
    ])
  })

  it('Mines: a safe opening, the twist kept, and never a guess', () => {
    const s = samples.find(x => x.mode === 'mines' && x.board.twist === 'loners')! as Extract<Shared, { mode: 'mines' }>, b = s.board
    const change = (x: Partial<mines.Board>) => codeOf({ ...s, board: { ...b, ...x } })
    const none = b.mines.map(() => false)
    refuse([
      'mines.0.5.5', 'mines.0.5.5.9.0.0000000', 'mines.0.5.5.0.0.zzz', 'mines.0.2.5.0.0.000', 'mines.0.5.5.0.30.0000000',
      change({ open: b.mines.indexOf(true) }), change({ mines: none }),
      // Two mines side by side break "no two touch".
      change({ twist: 'loners', mines: none.map((_, i) => i === 0 || i === 1), open: 24 }),
      // The first cell must have no mine around it.
      change({ twist: 'classic', mines: none.map((_, i) => i === 0), open: b.w + 1 }),
      // A walled-off corner: the last mine is in one of two cells, and nothing says which.
      codeOf({ mode: 'mines', level: 'Easy', board: { w: 5, h: 5, twist: 'classic', mines: Array.from({ length: 25 }, (_, i) => [0, 2, 5, 6, 7].includes(i)), total: 5, open: 24, grade: 0 } }),
    ])
  })
})

it('covers every game in the rotation', () => expect(new Set(samples.map(s => s.mode))).toEqual(new Set(DAILY_MODES)))
