import { describe, expect, it } from 'vitest'
import { endingFor, winLine, winShowFor } from './ending'

describe('endingFor', () => {
  it('never plays a win for a round that just ran out', () => {
    expect(endingFor({ party: false, over: true })).toBe('over')
    expect(endingFor({ party: false })).toBeNull()
  })
  it('does not repeat a solve the page already played', () => {
    expect(endingFor({ party: true })).toBe('solved')
    expect(endingFor({ party: true, rang: true })).toBeNull()
    expect(endingFor({ party: false, rang: true, over: true })).toBeNull()
  })
  it('still tells a perfect solve after a plain solve sound', () => {
    expect(endingFor({ party: true, perfect: true })).toBe('perfect')
    expect(endingFor({ party: true, perfect: true, rang: true })).toBe('perfect')
  })
  it('puts a new best first, whatever else is true', () => {
    for (const party of [true, false]) for (const perfect of [true, false]) for (const rang of [true, false]) for (const over of [true, false])
      expect(endingFor({ party, perfect, rang, over, best: true })).toBe('best')
  })
})

describe('winShowFor', () => {
  it('goes by the stars in a game that has them', () => {
    expect([0, 1, 2, 3].map(stars => winShowFor({ stars, party: true, mood: 'party' }))).toEqual(['over', 'solved', 'solved', 'perfect'])
  })
  it('goes by how it went in a game that has none', () => {
    expect(winShowFor({ party: true, mood: 'party' })).toBe('cheer')
    expect(winShowFor({ party: false, mood: 'proud' })).toBe('solved')
    for (const mood of ['encourage', 'shrug']) expect(winShowFor({ party: false, mood })).toBe('over')
  })
  it('puts the loser in it when somebody lost, and a record before the stars', () => {
    expect(winShowFor({ party: true, mood: 'party', beatIp: true })).toBe('duel')
    for (const mood of ['dizzy', 'beaten']) expect(winShowFor({ party: true, mood })).toBe('beaten')
    expect(winShowFor({ stars: 2, best: true, party: true, mood: 'starstruck' })).toBe('best')
  })
  it('has something of its own to say for every ending, short enough for the bubble', () => {
    const lines = (['duel', 'best', 'beaten', 'perfect', 'solved', 'cheer', 'over'] as const).map(k => winLine(k))
    expect(new Set(lines).size).toBe(7)
    for (const l of lines) { expect(l.length).toBeGreaterThan(8); expect(l.length).toBeLessThanOrEqual(40) }
    expect(winLine('best')).toContain('crown'); expect(winLine('over')).toContain('again')
  })
  it('only talks about stars where there are some', () => {
    expect(winLine('solved', 2)).toContain('One star'); expect(winLine('solved', 1)).toContain('Two stars'); expect(winLine('solved')).not.toContain('star')
  })
})

describe('the games', () => {
  const pages = Object.entries(import.meta.glob<string>(['../pages/*.tsx', '../components/Pour*.tsx'], { query: '?raw', import: 'default', eager: true }))
  it('all hand their stars to the results screen, so Pi can catch them', () => {
    let n = 0
    for (const [file, src] of pages) for (const part of src.split('<Celebrate ').slice(1)) {
      const tile = /label="STARS"[^>]*>\{([^}]+)\}\/3</.exec(part)
      if (tile) { n++; expect(part.includes(`stars={${tile[1]}}`), file).toBe(true) }
    }
    expect(n).toBeGreaterThan(35)
  })
})
