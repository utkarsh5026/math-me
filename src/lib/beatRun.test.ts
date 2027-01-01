import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { bestRun, ROWS, type Mark } from './beatTables'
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
  it('a tap is judged by the rules, and one with no row near, or after the end, changes nothing', () => {
    const r = new BeatRun('x5', 0, seeded(3)), heard: Heard[] = []; let t = -1500; expect(r.now).toBe(-1500); r.clock = () => t; const off = r.on(e => { heard.push(e) })
    expect(r.beat()).toBeLessThan(0); expect(r.gone).toBe(0); expect(r.tap(1)).toEqual({ k: 'none' }); expect(heard).toEqual([{ k: 'tap', lane: 1 }]); expect(r.next).toBe(0)
    t = r.hits[0] + 100; expect(r.tap(r.rows[0].lane).k).toBe('hit'); expect(r.marks[0]).toBe('good'); t = r.hits[1]; r.tap(r.rows[1].lane); expect(r.marks[1]).toBe('perfect')
    t = r.hits[2] + 141; r.pass(); expect(r.marks[2]).toBe('miss'); expect(r.lanes[2]).toBeNull(); expect([r.run, r.best, r.right]).toEqual([0, 2, 2]); expect(r.best).toBe(bestRun(r.marks))
    t = 1e6; r.pass(); r.pass(); expect(r.over).toBe(true); expect(r.gone).toBe(1); const n = heard.length; expect(r.tap(0)).toEqual({ k: 'none' }); expect(heard).toHaveLength(n + 1); off(); r.tap(0); expect(heard).toHaveLength(n + 1)
  })
  it('tells when somebody comes on, and when they find the beat again', () => {
    const r = new BeatRun('x5', 0, seeded(3)), heard: Heard[] = []; let t = 0; r.clock = () => t; r.on(e => { heard.push(e) })
    for (let i = 0; i < 8; i++) { t = r.hits[i]; r.tap(i === 5 ? (r.rows[i].lane + 1) % 3 : r.rows[i].lane) }
    expect(heard.filter(e => e.k === 'join')).toEqual([{ k: 'join', who: 0 }]); expect(heard.filter(e => e.k === 'back')).toEqual([{ k: 'back', who: 0 }])
  })
})
