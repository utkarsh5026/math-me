import { beforeEach, describe, expect, it } from 'vitest'
import { puzzleStats } from './puzzleStats'
import { getData, resetAll, update, type Session } from './storage'
import { levelKey } from './mines'

const s = (over: Partial<Session> = {}): Session =>
  ({ mode: 'mines', at: '2026-12-15T12:00:00Z', day: '2026-12-15', durationMs: 1000, attempted: 1, correct: 1, score: 1, ...over })
const mines = () => puzzleStats(getData()).find(x => x.mode === 'mines')!

describe('Mines on the Stats page', () => {
  beforeEach(() => resetAll())

  it('is empty before any board is cleared', () => {
    expect(mines()).toEqual({ mode: 'mines', solves: 0, notes: [] })
  })

  it('counts boards cleared, the hardest level whatever the twist, and boards cleared with 3 stars', () => {
    update(d => { d.sessions = [s({ tag: levelKey('Easy'), stars: 3 }), s({ tag: levelKey('Medium', 'loners'), stars: 2 }), s({ tag: levelKey('Medium', 'touch'), stars: 3 }), s({ correct: 0, tag: levelKey('Hard', 'touch') })] })
    expect(mines()).toEqual({ mode: 'mines', solves: 3, notes: [{ label: 'Hardest level', text: 'Medium' }, { label: 'Flawless boards', text: '2' }] })
  })

  it('leaves out the flawless count when no board got 3 stars', () => {
    update(d => { d.sessions = [s({ tag: levelKey('Hard', 'nothree'), stars: 1 }), s({ stars: 2 })] })
    expect(mines().notes).toEqual([{ label: 'Hardest level', text: 'Hard' }])
  })
})
