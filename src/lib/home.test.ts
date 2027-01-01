import { describe, expect, it } from 'vitest'
import { EASY, GROUPS, groupOf, lastPuzzle, PICKS, picksFor, ungrouped, WHY } from './home'
import { PUZZLE_MODES, type PuzzleMode } from './puzzleStats'
import type { Session } from './storage'

const s = (mode: Session['mode'], at: string): Session =>
  ({ mode, at, day: at.slice(0, 10), durationMs: 1000, attempted: 1, correct: 1, score: 1 })

const none = new Set<string>()

describe('Home groups', () => {
  it('places each game in at most one group, and only real puzzles', () => {
    const all = GROUPS.flatMap(g => g.modes)
    expect(new Set(all).size).toBe(all.length)
    for (const m of all) expect(PUZZLE_MODES).toContain(m)
    expect(new Set(GROUPS.map(g => g.k)).size).toBe(GROUPS.length)
  })

  it('finds a game\'s group, and lists games not placed yet', () => {
    expect(groupOf('nim')?.k).toBe('pi')
    expect(groupOf('ladder')?.k).toBe('words')
    const placed = GROUPS.flatMap(g => g.modes)
    expect(ungrouped()).toEqual(PUZZLE_MODES.filter(m => !placed.includes(m)))
    expect(ungrouped(['nim', 'nope' as PuzzleMode])).toEqual(['nope'])
  })

  it('has a reason line for every grouped game, and easy games come from the groups', () => {
    for (const m of GROUPS.flatMap(g => g.modes)) expect(WHY[m], m).toBeTruthy()
    for (const m of EASY) expect(groupOf(m), m).toBeDefined()
  })
})

describe('Pi\'s picks', () => {
  it('a newcomer gets each group\'s first games', () => {
    for (const g of GROUPS) expect(picksFor(g.k, none, 1)).toEqual(g.modes.slice(0, PICKS))
    expect(picksFor('plan', none, 1)[0]).toBe('pour')
    expect(picksFor('pi', none, 1)).toEqual(['nim', 'hex', 'cut'])
  })

  it('after playing, games not tried yet come first', () => {
    expect(picksFor('plan', new Set(['pour', 'slide']), 1)).toEqual(['robots', 'glow', 'roll'])
    expect(picksFor('pi', new Set(['nim']), 1)).toEqual(['hex', 'cut', 'nim'])
    const memory = GROUPS.find(g => g.k === 'memory')!.modes
    expect(picksFor('memory', new Set(memory), 1)).toEqual(memory.slice(0, PICKS))
  })

  it('a surprise for a newcomer is three easy games from three different groups, the same for the same seed', () => {
    for (let seed = 0; seed < 50; seed++) {
      const p = picksFor('surprise', none, seed)
      expect(p).toHaveLength(PICKS)
      for (const m of p) expect(EASY.has(m)).toBe(true)
      expect(new Set(p.map(m => groupOf(m)!.k)).size).toBe(PICKS)
      expect(picksFor('surprise', none, seed)).toEqual(p)
    }
    const seen = new Set(Array.from({ length: 30 }, (_, i) => picksFor('surprise', none, i).join()))
    expect(seen.size).toBeGreaterThan(1)
  })

  it('a surprise after playing deals unplayed games, or any once all are played', () => {
    const played = new Set<string>(GROUPS.flatMap(g => g.modes).filter(m => m !== 'hex' && m !== 'keys' && m !== 'fold'))
    expect(new Set(picksFor('surprise', played, 7))).toEqual(new Set(['hex', 'keys', 'fold']))
    const everything = new Set<string>(GROUPS.flatMap(g => g.modes))
    const p = picksFor('surprise', everything, 3)
    expect(p).toHaveLength(PICKS)
    expect(new Set(p.map(m => groupOf(m)!.k)).size).toBe(PICKS)
  })
})

describe('Pick up where you left off', () => {
  it('is the puzzle played most recently, ignoring Training', () => {
    expect(lastPuzzle([])).toBeNull()
    expect(lastPuzzle([s('sprint', '2026-12-20T10:00:00Z')])).toBeNull()
    expect(lastPuzzle([
      s('pour', '2026-12-19T10:00:00Z'),
      s('mines', '2026-12-20T09:00:00Z'),
      s('sprint', '2026-12-20T11:00:00Z'),
      s('nim', '2026-12-18T10:00:00Z'),
    ])).toBe('mines')
  })
})
