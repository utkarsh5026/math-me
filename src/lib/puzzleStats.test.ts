import { beforeEach, describe, expect, it } from 'vitest'
import { PUZZLE_MODES, puzzleStats, puzzleTotals, type PuzzleMode } from './puzzleStats'
import { getData, resetAll, update, type Session } from './storage'
import { bestKey, pool } from './pour'

const s = (mode: Session['mode'], over: Partial<Session> = {}): Session =>
  ({ mode, at: '2026-03-01T12:00:00Z', day: '2026-03-01', durationMs: 1000, attempted: 1, correct: 1, score: 1, ...over })
const stat = (mode: PuzzleMode) => puzzleStats(getData()).find(x => x.mode === mode)!

describe('puzzle stats', () => {
  beforeEach(() => resetAll())

  it('one row per puzzle, empty when nothing is played', () => {
    const all = puzzleStats(getData())
    expect(all.map(x => x.mode)).toEqual([...PUZZLE_MODES])
    expect(all.every(x => x.solves === 0 && x.notes.length === 0)).toBe(true)
    expect(stat('glow').par).toEqual({ hit: 0, of: 0 })
    expect(stat('pour')).toMatchObject({ proved: 0, notes: [] })
    expect(stat('slide').par).toBeUndefined() // Slide has no exact par
    expect(puzzleTotals(all)).toEqual({ solves: 0, parHit: 0, parOf: 0, proved: 0 })
  })

  it('ignores Training sessions and given-up games', () => {
    update(d => { d.sessions = [s('sprint', { correct: 30 }), s('target', { correct: 0 }), s('target')] })
    expect(stat('target').solves).toBe(1)
    expect(puzzleTotals(puzzleStats(getData())).solves).toBe(1)
  })

  it('Slide and Glow: the largest board solved; Glow par counts only solves that recorded it', () => {
    update(d => { d.sessions = [s('slide', { tag: '3:numbers' }), s('slide', { tag: '4:maths' }), s('glow', { tag: '5' }), s('glow', { tag: '3', par: true }), s('glow', { tag: '4', par: false })] })
    expect(stat('slide')).toMatchObject({ solves: 2, notes: [{ label: 'Largest board', text: '4×4' }] })
    expect(stat('glow')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, notes: [{ text: '5×5' }] })
  })

  it('Sum Trail counts trails, and its best run', () => {
    update(d => { d.sessions = [s('sumtrail', { correct: 4, attempted: 6 }), s('sumtrail', { correct: 7, attempted: 7 }), s('sumtrail', { correct: 0, attempted: 2 })] })
    expect(stat('sumtrail')).toMatchObject({ solves: 11, notes: [{ label: 'Best run', text: '7 trails' }] })
    update(d => { d.sessions = [s('sumtrail')] })
    expect(stat('sumtrail').notes).toEqual([{ label: 'Best run', text: '1 trail' }])
  })

  it('Sum Trail runs against par show their best stars and perfect runs, alongside the old timed games', () => {
    update(d => { d.sessions = [s('sumtrail', { correct: 10, attempted: 10, score: 22, tag: 'sumtrail:stars', par: false }), s('sumtrail', { correct: 10, attempted: 10, score: 30, tag: 'sumtrail:stars', par: true })] })
    expect(stat('sumtrail')).toMatchObject({ solves: 20, notes: [{ label: 'Best run', text: '30/30 stars' }, { label: 'All ten at par', text: '1' }] })
    update(d => { d.sessions.push(s('sumtrail', { correct: 7, attempted: 7 })) })
    expect(stat('sumtrail').notes).toEqual([{ label: 'Best run', text: '30/30 stars' }, { label: 'All ten at par', text: '1' }, { label: 'Best timed game', text: '7 trails' }])
    // Ladder rounds show their highest target, kept apart from the climb and the old timed games.
    update(d => { d.sessions.push(s('sumtrail', { correct: 14, attempted: 15, score: 23, tag: 'sumtrail:ladder' }), s('sumtrail', { correct: 9, attempted: 9, score: 18, tag: 'sumtrail:ladder:clock' })) })
    expect(stat('sumtrail').notes).toEqual([{ label: 'Best run', text: '30/30 stars' }, { label: 'All ten at par', text: '1' }, { label: 'Best timed game', text: '7 trails' },
      { label: 'Best ladder', text: 'up to 23' }, { label: 'Best ladder on the clock', text: 'up to 18' }])
    // Clear the board shows its best stars over four boards, kept apart from the timed games too.
    update(d => { d.sessions.push(s('sumtrail', { correct: 4, attempted: 4, score: 9, tag: 'sumtrail:clear' }), s('sumtrail', { correct: 4, attempted: 4, score: 11, tag: 'sumtrail:clear' })) })
    expect(stat('sumtrail').notes).toEqual([{ label: 'Best run', text: '30/30 stars' }, { label: 'All ten at par', text: '1' }, { label: 'Best timed game', text: '7 trails' },
      { label: 'Best ladder', text: 'up to 23' }, { label: 'Best ladder on the clock', text: 'up to 18' }, { label: 'Best clear the board', text: '11/12 stars' }])
  })

  it('Pour: 3-star boards and Hard progress toward Full Marks, par leaves proofs out, proofs counted', () => {
    const [h0, h1] = pool('Hard').solvable, [l0] = pool('Learn').solvable
    update(d => {
      d.best[bestKey(h0)] = 3; d.best[bestKey(h1)] = 2; d.best[bestKey(l0)] = 3; d.best['pour:1-2-3'] = 3 // not a board the game deals
      d.sessions = [s('pour', { par: true, stars: 3 }), s('pour', { par: false, stars: 2 }), s('pour', { proved: true, stars: 3 }), s('pour', { proved: true, stars: 3 })]
    })
    expect(stat('pour')).toMatchObject({ solves: 4, par: { hit: 1, of: 2 }, proved: 2, notes: [{ label: '3-star boards', text: '2' }, { label: 'Hard 3-star boards', text: '1/10' }] })
    expect(puzzleTotals(puzzleStats(getData()))).toEqual({ solves: 4, parHit: 1, parOf: 2, proved: 2 })
  })

  it("Pour counts every board of a Flood run and shows the best run", () => {
    update(d => { d.best['flood:run'] = 6; d.sessions = [s('pour', { par: true, stars: 3 }), s('pour', { correct: 6, attempted: 7, tag: 'flood:run' }), s('pour', { correct: 0, attempted: 1, tag: 'flood:run' })] })
    expect(stat('pour')).toMatchObject({ solves: 7, par: { hit: 1, of: 1 }, notes: [{ label: 'Best Flood run', text: '6 boards' }] })
    update(d => { d.best['flood:run'] = 1 })
    expect(stat('pour').notes).toEqual([{ label: 'Best Flood run', text: '1 board' }])
  })

  it('Nim: wins, the hardest level beaten and the best streak there', () => {
    update(d => { d.best['nim:Easy'] = 4; d.sessions = [s('nim', { tag: 'nim:Easy' }), s('nim', { tag: 'nim:Easy' })] })
    expect(stat('nim')).toMatchObject({ solves: 2, notes: [{ label: 'Beaten on', text: 'Easy' }, { label: 'Best streak', text: '4' }] })
    update(d => { d.sessions.push(s('nim', { tag: 'nim:Hard' })) })
    expect(stat('nim').notes).toEqual([{ label: 'Beaten on', text: 'Hard' }, { label: 'Best streak', text: '1' }]) // no saved best yet
  })

  it('Cut: wins, the hardest level beaten and the best streak there', () => {
    expect(stat('cut')).toMatchObject({ solves: 0, notes: [] })
    update(d => { d.best['cut:Easy'] = 3; d.sessions = [s('cut', { tag: 'cut:Learn' }), s('cut', { tag: 'cut:Easy' })] })
    expect(stat('cut')).toMatchObject({ solves: 2, notes: [{ label: 'Beaten on', text: 'Easy' }, { label: 'Best streak', text: '3' }] })
    update(d => { d.sessions.push(s('cut', { tag: 'cut:Hard' })) })
    expect(stat('cut').notes).toEqual([{ label: 'Beaten on', text: 'Hard' }, { label: 'Best streak', text: '1' }]) // no saved best yet
  })

  it('Hex: wins, the biggest board beaten and the best streak at full strength', () => {
    update(d => { d.sessions = [] })
    expect(stat('hex')).toMatchObject({ solves: 0, notes: [] })
    update(d => { d.sessions = [s('hex', { tag: 'hex:0' }), s('hex', { tag: 'hex:2' }), s('hex', { tag: 'hex:1' })] })
    expect(stat('hex')).toMatchObject({ solves: 3, notes: [{ label: 'Biggest board beaten', text: '5×5' }] })
    update(d => { d.best['hex:full'] = 2; d.sessions.push(s('hex', { tag: 'hex:5' })) })
    expect(stat('hex').notes).toEqual([{ label: 'Biggest board beaten', text: 'Full strength' }, { label: 'Full strength streak', text: '2' }])
  })

  it('Hex: a road counts each rival beaten, next to the plain boards', () => {
    update(d => { d.best['hex:road'] = 2; d.sessions = [s('hex', { tag: 'hex:road:2', correct: 2, attempted: 5 }), s('hex', { tag: 'hex:road:0', correct: 0, attempted: 3 }), s('hex')] })
    expect(stat('hex')).toMatchObject({ solves: 3, notes: [{ label: 'Furthest on the road', text: '2 of 6' }] })
    update(d => { d.best['hex:road'] = 6; d.best['hex:crown'] = 1; d.sessions.push(s('hex', { tag: 'hex:road:6', correct: 6, attempted: 8 })) })
    expect(stat('hex')).toMatchObject({ solves: 9, notes: [{ label: 'Furthest on the road', text: '6 of 6' }, { label: 'Hearts kept', text: '1 of 3' }] })
  })

  it('Balance: fakes found, the hardest level won and the best streak there', () => {
    update(d => { d.best['balance:Medium'] = 3; d.sessions = [s('balance', { tag: 'balance:Easy' }), s('balance', { tag: 'balance:Medium' })] })
    expect(stat('balance')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Best streak', text: '3' }] })
    update(d => { d.sessions = [s('balance', { tag: 'balance:Hard' })] })
    expect(stat('balance').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }, { label: 'Best streak', text: '1' }])
    update(d => { d.sessions = [] })
    expect(stat('balance').notes).toEqual([])
  })

  it('Dots: decks cleared, the hardest level cleared and the best time there', () => {
    update(d => { d.best['dots:Medium'] = 95_000; d.sessions = [s('dots', { tag: 'dots:Learn' }), s('dots', { tag: 'dots:Medium' }), s('dots', { tag: 'dots:Medium', correct: 0 })] })
    expect(stat('dots')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Best time', text: '1:35' }] })
    update(d => { d.sessions = [s('dots', { tag: 'dots:Hard' })] })
    expect(stat('dots').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }]) // no saved time yet
    update(d => { d.sessions = [] })
    expect(stat('dots').notes).toEqual([])
  })

  it('Roll: boards solved, par over solvable boards only, proofs, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('roll', { tag: 'roll:Learn', par: true }), s('roll', { tag: 'roll:Easy', par: false }), s('roll', { tag: 'roll:Easy', proved: true }), s('roll', { tag: 'roll:Hard', correct: 0 })] })
    expect(stat('roll')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Easy' }] })
    update(d => { d.sessions = [] })
    expect(stat('roll')).toMatchObject({ solves: 0, proved: 0, notes: [] })
  })

  it('Curtain: rows sorted, par, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('curtain', { tag: 'curtain:Learn', par: true }), s('curtain', { tag: 'curtain:Easy', par: false }), s('curtain', { tag: 'curtain:Hard', correct: 0 })] })
    expect(stat('curtain')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Easy' }] })
    update(d => { d.sessions.push(s('curtain', { tag: 'curtain:Expert', par: true })) })
    expect(stat('curtain')).toMatchObject({ solves: 3, notes: [{ label: 'Hardest level', text: 'Expert' }] })
    update(d => { d.sessions = [] })
    expect(stat('curtain')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Liars: boards solved, the hardest level solved, and boards with no wrong mark', () => {
    update(d => { d.sessions = [s('liars', { tag: 'liars:Learn', stars: 3 }), s('liars', { tag: 'liars:Easy', stars: 2 }), s('liars', { tag: 'liars:Hard', correct: 0 })] })
    expect(stat('liars')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'Flawless boards', text: '1' }] })
    expect(stat('liars').par).toBeUndefined()
    update(d => { d.sessions = [s('liars', { tag: 'liars:Hard', stars: 1 })] })
    expect(stat('liars').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
    update(d => { d.sessions = [] })
    expect(stat('liars')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Untangle: networks untangled or proved, the hardest level cleared, and the best time there', () => {
    update(d => {
      d.sessions = [s('untangle', { tag: 'untangle:Learn' }), s('untangle', { tag: 'untangle:Easy', proved: true }), s('untangle', { tag: 'untangle:Hard', correct: 0 })]
      d.best = { 'untangle:time:Easy': 42000 }
    })
    expect(stat('untangle')).toMatchObject({ solves: 2, proved: 1, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'Best time', text: '42.0s' }] })
    update(d => { d.sessions = []; d.best = {} })
    expect(stat('untangle')).toMatchObject({ solves: 0, proved: 0, notes: [] })
  })

  it('Dominoes: boards covered or proved, the hardest level cleared, and the best time there', () => {
    update(d => {
      d.sessions = [s('dominoes', { tag: 'dominoes:Learn' }), s('dominoes', { tag: 'dominoes:Hard', proved: true }), s('dominoes', { tag: 'dominoes:Easy', correct: 0 })]
      d.best = { 'dominoes:time:Hard': 61000 }
    })
    expect(stat('dominoes')).toMatchObject({ solves: 2, proved: 1, notes: [{ label: 'Hardest level', text: 'Hard' }, { label: 'Best time', text: '1:01' }] })
    update(d => { d.sessions = [s('dominoes', { tag: 'dominoes:Easy', proved: true })]; d.best = {} })
    expect(stat('dominoes')).toMatchObject({ solves: 1, proved: 1, notes: [{ label: 'Hardest level', text: 'Easy' }] })
    update(d => { d.sessions = []; d.best = {} })
    expect(stat('dominoes')).toMatchObject({ solves: 0, proved: 0, notes: [] })
  })

  it('Pattern: runs that cleared a pattern, the hardest level played that far, and the longest pattern there', () => {
    update(d => {
      d.sessions = [s('pattern', { tag: 'pattern:Learn', correct: 4, score: 6 }), s('pattern', { tag: 'pattern:Turn', correct: 2, score: 4 }), s('pattern', { tag: 'pattern:Mix', correct: 0, score: 0 })]
      d.best = { 'pattern:Learn': 6, 'pattern:Turn': 4 }
    })
    expect(stat('pattern')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Turn' }, { label: 'Longest pattern', text: '4 pads' }] })
    expect(stat('pattern').par).toBeUndefined()
    update(d => { d.sessions = [] })
    expect(stat('pattern')).toMatchObject({ solves: 0, notes: [] })
    // The Band: the hardest start that got a part in, with the old pads' notes after it.
    update(d => {
      d.sessions = [s('pattern', { tag: 'pattern:band:Warm-up', correct: 9, score: 9 }), s('pattern', { tag: 'pattern:band:Normal', correct: 1, score: 1 }), s('pattern', { tag: 'pattern:band:Tough', correct: 0, score: 0 })]
      d.best = { 'pattern:band:Warm-up': 9, 'pattern:band:Normal': 1 }
    })
    expect(stat('pattern')).toMatchObject({ solves: 2, notes: [{ label: 'Best band, Normal', text: '1 part' }] })
    update(d => { d.sessions = [...d.sessions.slice(0, 1), s('pattern', { tag: 'pattern:Learn', correct: 4, score: 6 })]; d.best = { 'pattern:band:Warm-up': 9 } })
    expect(stat('pattern').notes).toEqual([{ label: 'Best band, Warm-up', text: '9 parts' }, { label: 'Hardest level', text: 'Learn' }])
  })

  it('Chime: grooves locked, the hardest level locked, and grooves locked in the first loop', () => {
    update(d => { d.sessions = [s('chime', { tag: 'chime:Learn', stars: 3 }), s('chime', { tag: 'chime:Easy', stars: 2 }), s('chime', { tag: 'chime:Hard', correct: 0 })] })
    expect(stat('chime')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'First-loop grooves', text: '1' }] })
    expect(stat('chime').par).toBeUndefined()
    update(d => { d.sessions = [s('chime', { tag: 'chime:Learn', stars: 1 })] })
    expect(stat('chime')).toMatchObject({ solves: 1, notes: [{ label: 'Hardest level', text: 'Learn' }] })
    update(d => { d.sessions = [] })
    expect(stat('chime')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Pancakes: stacks sorted, par, the hardest level cleared and orders served', () => {
    update(d => { d.sessions = [s('pancakes', { tag: 'pancakes:Learn', par: true }), s('pancakes', { tag: 'pancakes:Easy', par: false }), s('pancakes', { tag: 'pancakes:Hard', correct: 0 })] })
    expect(stat('pancakes')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Easy' }] })
    update(d => { d.sessions = [s('pancakes', { tag: 'pancakes:Orders', par: true }), s('pancakes', { tag: 'pancakes:Orders', par: false }), s('pancakes', { tag: 'pancakes:Learn', par: true })] })
    expect(stat('pancakes')).toMatchObject({ solves: 3, notes: [{ label: 'Hardest level', text: 'Learn' }, { label: 'Orders served', text: '2' }] })
    update(d => { d.sessions = [] })
    expect(stat('pancakes')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Loop: loops closed, the hardest level closed, and flawless loops', () => {
    update(d => { d.sessions = [s('loop', { tag: 'loop:Easy', stars: 3 }), s('loop', { tag: 'loop:Medium', stars: 2 }), s('loop', { tag: 'loop:Hard', correct: 0 })] })
    expect(stat('loop')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Flawless loops', text: '1' }] })
    expect(stat('loop').par).toBeUndefined()
    update(d => { d.sessions = [] })
    expect(stat('loop')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Robots: boards solved, par, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('robots', { tag: 'robots:Easy', par: true }), s('robots', { tag: 'robots:Medium', par: false }), s('robots', { tag: 'robots:Hard', correct: 0 })] })
    expect(stat('robots')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
    update(d => { d.sessions = [] })
    expect(stat('robots')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Traffic: lots cleared, par, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('traffic', { tag: 'traffic:Easy', par: true }), s('traffic', { tag: 'traffic:Normal', par: false }), s('traffic', { tag: 'traffic:Hard', correct: 0 })] })
    // Hard was started but not cleared, so the hardest level is Normal.
    expect(stat('traffic')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Normal' }] })
    update(d => { d.sessions = [] })
    expect(stat('traffic')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Traffic: a Rush hour run counts its lots at par, stays out of par and the hardest level, and shows the best run', () => {
    update(d => { d.sessions = [s('traffic', { tag: 'traffic:Easy', par: true }), s('traffic', { tag: 'traffic:rush', correct: 4 }), s('traffic', { tag: 'traffic:rush', correct: 0 })]; d.best['traffic:rush'] = 4 })
    expect(stat('traffic')).toMatchObject({ solves: 5, par: { hit: 1, of: 1 }, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'Best Rush hour', text: '4 at par' }] })
    update(d => { d.sessions = [s('traffic', { tag: 'traffic:rush', correct: 2 })]; d.best['traffic:rush'] = 2 })
    expect(stat('traffic')).toMatchObject({ solves: 2, notes: [{ label: 'Best Rush hour', text: '2 at par' }] })
    update(d => { d.sessions = []; delete d.best['traffic:rush'] })
  })

  it('Traffic: Park it lots count as lots and towards par, with a hardest level of their own', () => {
    update(d => { d.sessions = [s('traffic', { tag: 'traffic:Easy', par: true }), s('traffic', { tag: 'traffic:park:Easy', par: true }), s('traffic', { tag: 'traffic:park:Normal', par: false }), s('traffic', { tag: 'traffic:park:Hard', correct: 0 })] })
    expect(stat('traffic')).toMatchObject({ solves: 3, par: { hit: 2, of: 3 }, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'Hardest Park it', text: 'Normal' }] })
    update(d => { d.sessions = [] })
  })

  it('Wrap: boards solved, par over solvable ones only, proofs, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('wrap', { tag: 'wrap:Learn', par: true }), s('wrap', { tag: 'wrap:Easy', par: false }), s('wrap', { tag: 'wrap:Easy', proved: true }), s('wrap', { tag: 'wrap:Hard', correct: 0 })] })
    expect(stat('wrap')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Easy' }] })
    update(d => { d.sessions = [] })
    expect(stat('wrap')).toMatchObject({ solves: 0, proved: 0, notes: [] })
  })

  it('Dollar Game: villages cleared, par over solvable ones only, proofs, and the hardest level cleared', () => {
    update(d => { d.sessions = [s('dollar', { tag: 'dollar:Easy', par: true }), s('dollar', { tag: 'dollar:Medium', par: false }), s('dollar', { tag: 'dollar:Medium', proved: true }), s('dollar', { tag: 'dollar:Hard', correct: 0 })] })
    expect(stat('dollar')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Medium' }] })
    update(d => { d.sessions = [] })
    expect(stat('dollar')).toMatchObject({ solves: 0, proved: 0, notes: [] })
  })

  it('Code: codes cracked, par, and the hardest level cracked', () => {
    update(d => { d.sessions = [s('code', { tag: 'code:Easy', par: true }), s('code', { tag: 'code:Medium', par: false }), s('code', { tag: 'code:Hard', correct: 0 })] })
    expect(stat('code')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
    update(d => { d.sessions = [] })
    expect(stat('code')).toMatchObject({ solves: 0, notes: [] })
  })

  it('Make 24: best streak and fraction traps solved', () => {
    update(d => { d.sessions = [s('target', { tag: '1,2,3,4' })] })
    expect(stat('target').notes).toEqual([])
    update(d => { d.best['target-streak'] = 5; d.sessions = [s('target', { tag: '3,3,8,8' }), s('target', { tag: '1,2,3,4' }), s('target')] })
    expect(stat('target')).toMatchObject({ solves: 3, notes: [{ label: 'Best streak', text: '5' }, { label: 'Fraction traps', text: '1' }] })
    update(d => { d.best = {} })
    expect(stat('target').notes).toEqual([{ label: 'Fraction traps', text: '1' }])
  })
})

describe('Ladder stats', () => {
  beforeEach(() => resetAll())

  it('counts ladders climbed, par over them, and the longest words climbed', () => {
    expect(stat('ladder')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('ladder', { tag: 'ladder:3', par: true }),
        s('ladder', { tag: 'ladder:5', par: false }),
        s('ladder', { tag: 'ladder:4', correct: 0 }),
      ]
    })
    expect(stat('ladder')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Longest words', text: '5 letters' }] })
  })
})

describe('Pi cheats stats', () => {
  beforeEach(() => resetAll())

  it('counts times Pi was cornered, par over them, and the hardest level won', () => {
    expect(stat('picheats')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('picheats', { tag: 'picheats:Easy', par: true }),
        s('picheats', { tag: 'picheats:Medium', par: false }),
        s('picheats', { tag: 'picheats:Hard', correct: 0 }),
      ]
    })
    expect(stat('picheats')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})

describe('One Lie stats', () => {
  beforeEach(() => resetAll())

  it('counts Pi cornered and boards proved, par over the cornered ones only, and the hardest level cleared', () => {
    expect(stat('onelie')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('onelie', { tag: 'onelie:Easy', par: true }),
        s('onelie', { tag: 'onelie:Learn', par: false }),
        s('onelie', { tag: 'onelie:Medium', proved: true }),
        s('onelie', { tag: 'onelie:Hard', correct: 0 }),
      ]
    })
    expect(stat('onelie')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})

describe('Hive stats', () => {
  beforeEach(() => resetAll())

  it('counts boards taken to Halfway, the hardest level, boards with every word and the most words on one', () => {
    expect(stat('hive')).toMatchObject({ solves: 0, notes: [] })
    expect(stat('hive').par).toBeUndefined()
    update(d => {
      d.sessions = [
        s('hive', { tag: 'hive:easy', par: true, score: 14 }),
        s('hive', { tag: 'hive:medium', par: false, score: 18 }),
        s('hive', { tag: 'hive:hard', correct: 0, score: 9 }),
      ]
    })
    expect(stat('hive')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'medium' }, { label: 'Every word', text: '1' }, { label: 'Most words', text: '18' }] })
  })
})

describe('Fill-in stats', () => {
  beforeEach(() => resetAll())

  it('counts grids filled, no-hint grids as par, and the hardest level filled', () => {
    expect(stat('fillin')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('fillin', { tag: 'fillin:easy', par: true }),
        s('fillin', { tag: 'fillin:medium', par: false }),
        s('fillin', { tag: 'fillin:hard', correct: 0 }),
      ]
    })
    expect(stat('fillin')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'medium' }] })
  })
})

describe('Trace stats', () => {
  beforeEach(() => resetAll())

  it('counts boards taken to Halfway, the hardest level (calm or timed), boards with every word and the most words in 3 minutes', () => {
    expect(stat('trace')).toMatchObject({ solves: 0, notes: [] })
    expect(stat('trace').par).toBeUndefined()
    update(d => {
      d.sessions = [
        s('trace', { tag: 'trace:easy', par: true, score: 20 }),
        s('trace', { tag: 'trace:medium:3m', par: false, score: 17 }),
        s('trace', { tag: 'trace:easy:3m', correct: 0, score: 9 }),
        s('trace', { tag: 'trace:hard:3m', correct: 0, score: 30 }),
      ]
    })
    // Hard was played but never taken to Halfway, so the hardest level is Medium; the timed best counts every timed board.
    expect(stat('trace')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'medium' }, { label: 'Every word', text: '1' }, { label: 'Most in 3 minutes', text: '30' }] })
  })
})

describe('Compass stats', () => {
  beforeEach(() => resetAll())

  it('counts runs finished, the hardest level finished and perfect runs', () => {
    expect(stat('compass')).toMatchObject({ solves: 0, notes: [] })
    update(d => { d.sessions = [s('compass', { tag: 'compass:Easy', stars: 3 }), s('compass', { tag: 'compass:Normal', stars: 2 }), s('compass', { tag: 'compass:Hard', correct: 0 })] })
    // Hard was tried but nothing found, so the hardest level is Normal.
    expect(stat('compass')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Normal' }, { label: 'Perfect runs', text: '1' }] })
    update(d => { d.sessions = [s('compass', { tag: 'compass:Hard', stars: 1 })] })
    expect(stat('compass').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})

describe('Groups stats', () => {
  beforeEach(() => resetAll())

  it('counts boards sorted, the hardest level sorted and boards with no slips', () => {
    expect(stat('groups')).toMatchObject({ solves: 0, notes: [] })
    update(d => { d.sessions = [s('groups', { tag: 'groups:Easy', stars: 3 }), s('groups', { tag: 'groups:Medium', stars: 2 }), s('groups', { tag: 'groups:Hard', correct: 0 })] })
    // Hard was tried but not sorted, so the hardest level is Medium.
    expect(stat('groups')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Clean boards', text: '1' }] })
    update(d => { d.sessions = [s('groups', { tag: 'groups:Hard', stars: 1 })] })
    expect(stat('groups').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})

describe('Rule stats', () => {
  beforeEach(() => resetAll())

  it('counts rules proved, the hardest level proved and 3-star rules', () => {
    expect(stat('rule')).toMatchObject({ solves: 0, notes: [] })
    update(d => { d.sessions = [s('rule', { tag: 'rule:Easy', stars: 3 }), s('rule', { tag: 'rule:Medium', stars: 2 }), s('rule', { tag: 'rule:Hard', correct: 0 })] })
    // Hard was tried but not proved, so the hardest level is Medium.
    expect(stat('rule')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: '3-star rules', text: '1' }] })
    update(d => { d.sessions = [s('rule', { tag: 'rule:Hard', stars: 1 })] })
    expect(stat('rule').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})

describe('Keys stats', () => {
  beforeEach(() => resetAll())

  it('counts vaults opened, the hardest level opened and vaults opened with no slips', () => {
    expect(stat('keys')).toMatchObject({ solves: 0, notes: [] })
    expect(stat('keys').par).toBeUndefined()
    update(d => { d.sessions = [s('keys', { tag: 'keys:Easy', stars: 3 }), s('keys', { tag: 'keys:Normal', stars: 1 }), s('keys', { tag: 'keys:Hard', correct: 0 })] })
    // Hard was tried but not opened, so the hardest level is Normal.
    expect(stat('keys')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Normal' }, { label: 'Flawless vaults', text: '1' }] })
    update(d => { d.sessions = [s('keys', { tag: 'keys:Hard', stars: 2 })] })
    expect(stat('keys').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})

describe('Fold stats', () => {
  beforeEach(() => resetAll())

  it('counts runs finished, the hardest level finished and runs with no wrong net', () => {
    expect(stat('fold')).toMatchObject({ solves: 0, notes: [] })
    expect(stat('fold').par).toBeUndefined()
    update(d => { d.sessions = [s('fold', { tag: 'fold:Easy', stars: 3 }), s('fold', { tag: 'fold:Normal', stars: 1 }), s('fold', { tag: 'fold:Hard', correct: 0 })] })
    // Hard was started but not finished, so the hardest level is Normal.
    expect(stat('fold')).toMatchObject({ solves: 2, notes: [{ label: 'Hardest level', text: 'Normal' }, { label: 'Flawless runs', text: '1' }] })
    update(d => { d.sessions = [s('fold', { tag: 'fold:Hard', stars: 2 })] })
    expect(stat('fold').notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})

describe('Word square stats', () => {
  beforeEach(() => resetAll())

  it('counts squares solved, no-hint squares as par, and the hardest level solved', () => {
    expect(stat('wordsquare')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('wordsquare', { tag: 'wordsquare:easy', par: true }),
        s('wordsquare', { tag: 'wordsquare:medium', par: false }),
        s('wordsquare', { tag: 'wordsquare:hard', correct: 0 }),
      ]
    })
    expect(stat('wordsquare')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'medium' }] })
  })
})

describe('Cipher stats', () => {
  beforeEach(() => resetAll())

  it('counts sayings cracked, no-hint ones as par, and the hardest level cracked', () => {
    expect(stat('cipher')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('cipher', { tag: 'cipher:easy', par: true }),
        s('cipher', { tag: 'cipher:medium', par: false }),
        s('cipher', { tag: 'cipher:hard', correct: 0 }),
      ]
    })
    expect(stat('cipher')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'medium' }] })
  })
})

describe('Gears stats', () => {
  beforeEach(() => resetAll())

  it('counts machines built and boards proved, par over the built ones, and the hardest level cleared', () => {
    expect(stat('gears')).toMatchObject({ solves: 0, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('gears', { tag: 'gears:Learn', par: true }),
        s('gears', { tag: 'gears:Easy', par: false }),
        s('gears', { tag: 'gears:Easy', proved: true }),
        s('gears', { tag: 'gears:Hard', correct: 0 }),
      ]
    })
    expect(stat('gears')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Easy' }] })
  })
})

describe('Past Me stats', () => {
  beforeEach(() => resetAll())

  it('counts escapes and proofs, par over the escapes only, and the hardest level cleared', () => {
    expect(stat('pastme')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('pastme', { tag: 'pastme:Easy', par: true }),
        s('pastme', { tag: 'pastme:Medium', par: false }),
        s('pastme', { tag: 'pastme:Medium', proved: true }),
        s('pastme', { tag: 'pastme:Hard', correct: 0 }),
      ]
    })
    expect(stat('pastme')).toMatchObject({ solves: 3, par: { hit: 1, of: 2 }, proved: 1, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})

describe('Bridges stats', () => {
  beforeEach(() => resetAll())

  it('counts boards linked up and proved, the hardest level, and flawless boards, with no par', () => {
    expect(stat('bridges')).toMatchObject({ solves: 0, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('bridges', { tag: 'bridges:Easy', stars: 3 }),
        s('bridges', { tag: 'bridges:Medium', stars: 2, proved: true }),
        s('bridges', { tag: 'bridges:Hard', correct: 0 }),
      ]
    })
    expect(stat('bridges')).toMatchObject({ solves: 2, proved: 1, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Flawless boards', text: '1' }] })
    expect(stat('bridges').par).toBeUndefined()
  })
})

describe('Achoo stats', () => {
  beforeEach(() => resetAll())

  it('counts solved boards, par over them, and the hardest level cleared', () => {
    expect(stat('achoo')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('achoo', { tag: 'achoo:Learn', par: true }),
        s('achoo', { tag: 'achoo:Medium', par: false }),
        s('achoo', { tag: 'achoo:Hard', correct: 0 }),
      ]
    })
    expect(stat('achoo')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})

describe('Chaser stats', () => {
  beforeEach(() => resetAll())

  it('counts escapes, par over them, the hardest level escaped and the monsters you got away from', () => {
    expect(stat('chaser')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('chaser', { tag: 'chaser:Learn', par: true }),
        s('chaser', { tag: 'chaser:Easy', par: false }),
        s('chaser', { tag: 'chaser:Learn:gobb', par: false }),
        s('chaser', { tag: 'chaser:Hard', correct: 0 }),
        s('chaser', { tag: 'chaser:Hard:floss', correct: 0 }),
      ]
    })
    expect(stat('chaser')).toMatchObject({ solves: 3, par: { hit: 1, of: 3 }, notes: [{ label: 'Hardest level', text: 'Easy' }, { label: 'Monsters escaped', text: '2 of 5' }] })
  })
})

describe('Cryptic stats', () => {
  beforeEach(() => resetAll())

  it('counts clues solved, no-slip no-hint ones as par, and how many were the day’s clue', () => {
    expect(stat('cryptic')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('cryptic', { tag: 'cryptic:daily', par: true }),
        s('cryptic', { tag: 'cryptic:practice', par: false }),
        s('cryptic', { tag: 'cryptic:daily', correct: 0 }),
      ]
    })
    expect(stat('cryptic')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Daily clues', text: '1' }] })
  })
})

describe('Alibi stats', () => {
  beforeEach(() => resetAll())

  it('counts cases solved, clean ones as par, and the hardest level solved', () => {
    expect(stat('alibi')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, notes: [] })
    update(d => {
      d.sessions = [
        s('alibi', { tag: 'alibi:easy', par: true }),
        s('alibi', { tag: 'alibi:medium', par: false }),
        s('alibi', { tag: 'alibi:hard', correct: 0 }),
      ]
    })
    expect(stat('alibi')).toMatchObject({ solves: 2, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'medium' }] })
  })
})

describe('Borders stats', () => {
  beforeEach(() => resetAll())
  it('counts cakes won and proved, par over the ones won, and the hardest level', () => {
    expect(stat('borders')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('borders', { tag: 'borders:Easy', par: true }),
        s('borders', { tag: 'borders:Medium', par: false }),
        s('borders', { tag: 'borders:Medium', proved: true }),
        s('borders', { tag: 'borders:Hard', correct: 0 }),
      ]
    })
    expect(stat('borders')).toMatchObject({ solves: 3, proved: 1, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})

describe('Kitchen stats', () => {
  beforeEach(() => resetAll())
  it('counts dinners served and proved, par over the ones served, and the hardest level', () => {
    expect(stat('kitchen')).toMatchObject({ solves: 0, par: { hit: 0, of: 0 }, proved: 0, notes: [] })
    update(d => {
      d.sessions = [
        s('kitchen', { tag: 'kitchen:Easy', par: true }),
        s('kitchen', { tag: 'kitchen:Medium', par: false }),
        s('kitchen', { tag: 'kitchen:Medium', proved: true }),
        s('kitchen', { tag: 'kitchen:Hard', correct: 0 }),
      ]
    })
    expect(stat('kitchen')).toMatchObject({ solves: 3, proved: 1, par: { hit: 1, of: 2 }, notes: [{ label: 'Hardest level', text: 'Medium' }] })
  })
})
