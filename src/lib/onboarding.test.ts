import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasPlayed, loadPref, newPuzzles, parsePref, savePref, START_HERE, startHere, strategyOpen, STUCK_MS } from './onboarding'
import { PUZZLE_MODES } from './puzzleStats'
import { getData, importData, markTried, resetAll, update, type Session } from './storage'

const s = (mode: Session['mode'], over: Partial<Session> = {}): Session =>
  ({ mode, at: '2026-03-01T12:00:00Z', day: '2026-03-01', durationMs: 1000, attempted: 1, correct: 1, score: 1, ...over })

describe('Start here and new puzzles', () => {
  it('a brand-new player is pointed at Pour, and no card is marked new', () => {
    expect(START_HERE).toBe('pour')
    expect(startHere([])).toBe('pour')
    expect(newPuzzles([]).size).toBe(0)
  })

  it('Training alone does not count as having played a puzzle', () => {
    const ss = [s('sprint'), s('daily'), s('memory')]
    expect(startHere(ss)).toBe('pour')
    expect(newPuzzles(ss).size).toBe(0)
  })

  it('after any puzzle, Start here goes and the unplayed puzzles are new', () => {
    const ss = [s('glow'), s('sprint')]
    expect(startHere(ss)).toBeNull()
    expect([...newPuzzles(ss)]).toEqual(PUZZLE_MODES.filter(m => m !== 'glow'))
  })

  it('a give-up counts as played (Make 24 saves one with no score)', () => {
    const ss = [s('target', { correct: 0, score: 0 })]
    expect(startHere(ss)).toBeNull()
    expect(newPuzzles(ss).has('target')).toBe(false)
  })

  it('nothing is new once every puzzle has been played', () => {
    expect(newPuzzles(PUZZLE_MODES.map(m => s(m))).size).toBe(0)
  })
})

describe('strategy card', () => {
  beforeEach(() => resetAll())

  it('is shut for a puzzle not yet tried', () => {
    expect(STUCK_MS).toBe(120_000)
    expect(strategyOpen(getData(), 'glow')).toBe(false)
  })

  it('opens once a game of that puzzle is saved, and only for that puzzle', () => {
    update(d => { d.sessions = [s('glow')] })
    expect(hasPlayed(getData().sessions, 'glow')).toBe(true)
    expect(strategyOpen(getData(), 'glow')).toBe(true)
    expect(strategyOpen(getData(), 'slide')).toBe(false)
  })

  it('opens after a try that saves no game (a restart, a loss, a hint, time spent), and stays open', () => {
    markTried('nim')
    markTried('nim')
    expect(getData().tried).toEqual(['nim'])
    expect(strategyOpen(getData(), 'nim')).toBe(true)
    expect(strategyOpen(getData(), 'balance')).toBe(false)
  })

  it('a backup saved before tries were recorded loads with none', () => {
    importData(JSON.stringify({ version: 1, sessions: [] }))
    expect(getData().tried).toEqual([])
  })
})

describe('remembered settings', () => {
  it('reads back an allowed value', () => {
    expect(parsePref('4', 3, [3, 4, 5])).toBe(4)
    expect(parsePref('"maths"', 'numbers', ['numbers', 'maths'])).toBe('maths')
  })

  it('falls back to the easy default when missing, broken or no longer allowed', () => {
    expect(parsePref(null, 3, [3, 4, 5])).toBe(3)
    expect(parsePref('{oops', 3, [3, 4, 5])).toBe(3)
    expect(parsePref('6', 3, [3, 4, 5])).toBe(3)
    expect(parsePref('"4"', 3, [3, 4, 5])).toBe(3) // a string is not the number 4
  })

  describe('in the browser', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('saves and loads through localStorage', () => {
      const store = new Map<string, string>()
      vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
      expect(loadPref('k', 3, [3, 4, 5])).toBe(3)
      savePref('k', 5)
      expect(loadPref('k', 3, [3, 4, 5])).toBe(5)
    })

    it('without storage, uses the default and does not throw', () => {
      vi.stubGlobal('localStorage', undefined)
      expect(loadPref('k', 3, [3, 4, 5])).toBe(3)
      expect(() => savePref('k', 4)).not.toThrow()
    })
  })
})
