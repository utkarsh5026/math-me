import { describe, expect, it } from 'vitest'
import { seeded } from '../../lib/rng'
import { ROWS, type Mark } from '../../lib/beatTables'
import { bandAt, BeatRun, type Heard } from './beatRun'

const marks = (s: string): Mark[] => [...s].map(c => (c === '+' ? 'good' : c === '-' ? 'miss' : 'open'))
describe('the band', () => {
  it('comes on one by one for a clean run, loses one player for a moment on a miss, and never leaves', () => {
    expect(bandAt(marks('++++....'))).toEqual({ here: 0, lost: -1 }); expect(bandAt(marks('+++++'))).toEqual({ here: 1, lost: -1 }); expect(bandAt(marks('+'.repeat(24)))).toEqual({ here: 4, lost: -1 })
    expect(bandAt(marks('-+-'))).toEqual({ here: 0, lost: -1 }); expect(bandAt(marks('++++++++++-+'))).toEqual({ here: 2, lost: 1 }); expect(bandAt(marks('++++++++++-++'))).toEqual({ here: 2, lost: -1 })
    expect(bandAt(marks('++++-+++++'))).toEqual({ here: 1, lost: -1 })
  })
})
describe('a run', () => {
  it('ends the same as the real game: every row decided once, whoever plays', () => {
    for (const how of ['right', 'wrong', 'nothing'] as const) for (const first of [0, 12, 20]) {
      const r = new BeatRun('x7', first, seeded(5)), heard: Heard[] = []; let t = r.from; r.clock = () => t; r.on(e => { heard.push(e) })
      for (; !r.over && t < 1e5; t += 16) { const i = r.next; if (how !== 'nothing' && i >= 0 && t >= r.hits[i]) r.tap(how === 'right' ? r.rows[i].lane : (r.rows[i].lane + 1) % 3); r.pass() }
      expect(r.over).toBe(true); expect(r.next).toBe(-1); expect(heard.filter(e => e.k === 'hit' || e.k === 'miss')).toHaveLength(ROWS - first); expect(heard.filter(e => e.k === 'end')).toHaveLength(1)
      expect(r.right).toBe(how === 'right' ? ROWS : first); if (how === 'right') expect(r.band.here).toBe(4)
    }
  })
  it('counts beats evenly through a change of speed', () => {
    const r = new BeatRun('x2'); r.beats.forEach((b, i) => { if (i < r.beats.length - 1) { expect(r.beat(b + 0.01)).toBeCloseTo(i, 3); expect(r.beat((b + r.beats[i + 1]) / 2)).toBeCloseTo(i + 0.5, 6) } })
    expect(r.along(3, r.hits[3])).toBe(1)
  })
})
