import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  BEATS_PER_ROW, beatMs, beatTimes, bestRun, BPM0, BPM_STEP, bpmFor, COUNT_IN, GOOD_MS, isDownbeat, isSpeedUp, judge, lagFrom, LANES, LEVELS, levelKey,
  makeTrack, MAX_FACTOR, MAX_LAG, PERFECT_MS, rowBeat, rowY, ROWS, slidPast, SPEED_EVERY, stars, tapOffset, trackById, TRACKS, tracksFor, TUNE, tuneNote,
  TUNE_MIN_TAPS, TUNE_REACH, xpFor, type Mark, type Row,
} from './beatTables'

// Answers are checked against an independent reading of the question text, not
// against the code that made them.
function fromText(q: string): number {
  const times = /^(\d+) × (\d+)$/.exec(q)
  if (times) return Number(times[1]) * Number(times[2])
  const bond = /^(\d+) \+ \? = (\d+)$/.exec(q)
  if (bond) return Number(bond[2]) - Number(bond[1])
  throw new Error(`unreadable question ${q}`)
}

describe('Beat Tables tracks', () => {
  it('every level has four tracks, and ids are unique', () => {
    for (const l of LEVELS) expect(tracksFor(l)).toHaveLength(4)
    expect(new Set(TRACKS.map(t => t.id)).size).toBe(TRACKS.length)
  })

  it('every row has three different whole answers, one of them right and in its lane', () => {
    for (const t of TRACKS) for (let seed = 1; seed <= 30; seed++) {
      for (const r of makeTrack(t.id, seeded(seed))) {
        const right = fromText(r.q)
        expect(r.answer, r.q).toBe(right)
        expect(r.opts).toHaveLength(LANES)
        expect(new Set(r.opts).size, r.q).toBe(LANES)
        expect(r.opts[r.lane]).toBe(right)
        expect(r.opts.filter(n => n === right)).toHaveLength(1)
        for (const n of r.opts) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThanOrEqual(0) }
      }
    }
  })

  it('questions stay in their track: the right table or total, factors 1 to 10', () => {
    for (const t of TRACKS) for (const r of makeTrack(t.id, seeded(7))) {
      expect(t.tables).toContain(r.b)
      if (t.kind === 'times') { expect(r.a).toBeGreaterThanOrEqual(1); expect(r.a).toBeLessThanOrEqual(MAX_FACTOR); expect(r.q).toBe(`${r.a} × ${r.b}`) }
      else { expect(r.a).toBeGreaterThanOrEqual(0); expect(r.a).toBeLessThanOrEqual(r.b); expect(r.q).toBe(`${r.a} + ? = ${r.b}`) }
    }
  })

  it('wrong answers are near the right one, so size alone gives nothing away', () => {
    for (const t of TRACKS) for (const r of makeTrack(t.id, seeded(3))) {
      for (const n of r.opts) if (n !== r.answer) {
        const d = Math.abs(n - r.answer)
        const ok = t.kind === 'times' ? [r.b, 1, 10].includes(d) : [1, 2, 10].includes(d) || n === r.a
        expect(ok, `${r.q}: ${n}`).toBe(true)
      }
    }
    // Over a long run the right answer is sometimes the smallest, sometimes the middle and sometimes the largest.
    const where = new Set(makeTrack('x7', seeded(11), 200).map(r => [...r.opts].sort((a, b) => a - b).indexOf(r.answer)))
    expect(where).toEqual(new Set([0, 1, 2]))
  })

  it('the right answer moves between lanes', () => {
    const lanes = new Set(makeTrack('x4', seeded(5), 60).map(r => r.lane))
    expect(lanes).toEqual(new Set([0, 1, 2]))
  })

  it('never asks the same fact twice in a row, and has ROWS rows', () => {
    for (const t of TRACKS) {
      const rows = makeTrack(t.id, seeded(9))
      expect(rows).toHaveLength(ROWS)
      for (let i = 1; i < rows.length; i++) expect(rows[i].q).not.toBe(rows[i - 1].q)
    }
  })

  it('a fixed seed gives a fixed track', () => {
    expect(makeTrack('mix', seeded(42))).toEqual(makeTrack('mix', seeded(42)))
    expect(makeTrack('mix', seeded(42))).not.toEqual(makeTrack('mix', seeded(43)))
    expect(trackById('b20').label).toBe('Bonds to 20')
    expect(levelKey('x9')).toBe('beat:x9')
  })
})

describe('Beat Tables timing', () => {
  it('tempo starts at the level and steps up every SPEED_EVERY rows', () => {
    for (const l of LEVELS) {
      expect(bpmFor(l, 0)).toBe(BPM0[l])
      expect(bpmFor(l, SPEED_EVERY - 1)).toBe(BPM0[l])
      expect(bpmFor(l, SPEED_EVERY)).toBe(BPM0[l] + BPM_STEP)
      expect(bpmFor(l, ROWS - 1)).toBe(BPM0[l] + BPM_STEP * Math.floor((ROWS - 1) / SPEED_EVERY))
      expect(bpmFor(l, -3)).toBe(BPM0[l])
    }
  })

  it('beats are spaced by their tempo, rows land every second beat, and the gaps shrink as it speeds up', () => {
    const b = beatTimes('Easy')
    expect(b[0]).toBe(0)
    expect(b).toHaveLength(COUNT_IN + ROWS * BEATS_PER_ROW + 3)
    for (let k = 1; k <= COUNT_IN; k++) expect(b[k] - b[k - 1]).toBeCloseTo(beatMs(BPM0.Easy))
    for (let i = 0; i < ROWS; i++) {
      const gap = b[rowBeat(i)] - b[rowBeat(i) - 1]
      expect(gap).toBeCloseTo(beatMs(bpmFor('Easy', i)))
    }
    const first = b[rowBeat(1)] - b[rowBeat(0)], last = b[rowBeat(ROWS - 1)] - b[rowBeat(ROWS - 2)]
    expect(last).toBeLessThan(first)
  })

  it('downbeats and the speed-up beats', () => {
    expect(isDownbeat(0)).toBe(true)
    expect(isDownbeat(1)).toBe(false)
    expect(isDownbeat(COUNT_IN)).toBe(true)
    expect(isDownbeat(COUNT_IN + 2)).toBe(false)
    expect(isDownbeat(COUNT_IN + 4)).toBe(true)
    const ups = Array.from({ length: COUNT_IN + ROWS * BEATS_PER_ROW + 3 }, (_, k) => k).filter(k => isSpeedUp(k))
    expect(ups).toEqual([1, 2].map(n => COUNT_IN + n * SPEED_EVERY * BEATS_PER_ROW - BEATS_PER_ROW))
    // Right after that beat, the beats get closer together.
    const b = beatTimes('Learn')
    for (const k of ups) expect(b[k + 1] - b[k]).toBeLessThan(b[k] - b[k - 1] - 1)
  })

  it('a row is at the top LEAD_BEATS beats before its hit, and on the line at its hit', () => {
    const hit = 5000
    expect(rowY('Learn', hit, 0, hit)).toBe(1)
    expect(rowY('Learn', hit, 0, hit - 4 * beatMs(BPM0.Learn))).toBeCloseTo(0)
    expect(rowY('Learn', hit, 0, hit + 100)).toBeGreaterThan(1)
  })
})

describe('Beat Tables judging', () => {
  const rows: Row[] = [
    { q: '2 × 3', a: 2, b: 3, answer: 6, opts: [6, 9, 3], lane: 0 },
    { q: '4 × 3', a: 4, b: 3, answer: 12, opts: [15, 12, 9], lane: 1 },
    { q: '5 × 3', a: 5, b: 3, answer: 15, opts: [12, 18, 15], lane: 2 },
  ]
  const hits = [1000, 2000, 3000]
  const open: Mark[] = ['open', 'open', 'open']

  it('right lane: Perfect within PERFECT_MS, Good within GOOD_MS, nothing further out', () => {
    expect(judge(rows, hits, open, 0, 1000)).toEqual({ k: 'hit', row: 0, grade: 'perfect', off: 0 })
    expect(judge(rows, hits, open, 0, 1000 - PERFECT_MS)).toMatchObject({ k: 'hit', grade: 'perfect' })
    expect(judge(rows, hits, open, 0, 1000 + PERFECT_MS + 1)).toMatchObject({ k: 'hit', grade: 'good', off: PERFECT_MS + 1 })
    expect(judge(rows, hits, open, 0, 1000 + GOOD_MS)).toMatchObject({ k: 'hit', grade: 'good' })
    expect(judge(rows, hits, open, 0, 1000 + GOOD_MS + 1)).toEqual({ k: 'none' })
    expect(judge(rows, hits, open, 0, 1000 - GOOD_MS - 1)).toEqual({ k: 'none' })
  })

  it('a wrong lane in the window is a miss for that row, however close the timing', () => {
    expect(judge(rows, hits, open, 2, 2000)).toEqual({ k: 'wrong', row: 1, off: 0 })
    expect(judge(rows, hits, open, 0, 2010)).toEqual({ k: 'wrong', row: 1, off: 10 })
  })

  it('the first tap decides a row: once marked, later taps pass it by', () => {
    const marked: Mark[] = ['miss', 'open', 'open']
    expect(judge(rows, hits, marked, 0, 1000)).toEqual({ k: 'none' })
    expect(judge(rows, hits, ['perfect', 'open', 'open'], 0, 1050)).toEqual({ k: 'none' })
  })

  it('picks the nearest open row when two are in reach', () => {
    const close = [1000, 1200, 3000]
    expect(judge(rows, close, open, 1, 1150)).toMatchObject({ k: 'hit', row: 1 })
    expect(judge(rows, close, open, 0, 1050)).toMatchObject({ k: 'hit', row: 0 })
  })

  it('rows that slide past the line are found once they are out of reach', () => {
    expect(slidPast(hits, open, 1000 + GOOD_MS)).toEqual([])
    expect(slidPast(hits, open, 1000 + GOOD_MS + 1)).toEqual([0])
    expect(slidPast(hits, ['good', 'open', 'open'], 2500)).toEqual([1])
  })
})

describe('Beat Tables scoring', () => {
  it('stars by right answers: 95%, 80%, 60%', () => {
    expect(stars(ROWS)).toBe(3)
    expect(stars(23)).toBe(3) // 95.8%
    expect(stars(22)).toBe(2) // 91.7%
    expect(stars(20)).toBe(2) // 83.3%
    expect(stars(19)).toBe(1) // 79.2%
    expect(stars(15)).toBe(1) // 62.5%
    expect(stars(14)).toBe(0) // 58.3%
    expect(stars(0)).toBe(0)
    expect(stars(19, 20)).toBe(3)
    expect(stars(16, 20)).toBe(2)
    expect(stars(12, 20)).toBe(1)
  })

  it('XP: 3 per Perfect, 2 per Good, the level bonus with a star, 20 more for three', () => {
    expect(xpFor('Learn', 0, 0)).toBe(0)
    expect(xpFor('Learn', 10, 4)).toBe(38) // no star: 14 of 24
    expect(xpFor('Easy', 10, 5)).toBe(30 + 10 + 20) // one star
    expect(xpFor('Hard', 24, 0)).toBe(72 + 40 + 20)
    expect(xpFor('Hard', 0, 23)).toBe(46 + 40 + 20)
  })

  it('best run counts right answers between misses', () => {
    expect(bestRun([])).toBe(0)
    expect(bestRun(['perfect', 'good', 'miss', 'good', 'good', 'good', 'open'])).toBe(3)
    expect(bestRun(['miss', 'miss'])).toBe(0)
  })
})

describe('Beat Tables audio lag', () => {
  const ticks = [1000, 1600, 2200, 2800]

  it('a tap belongs to its nearest tick, within reach', () => {
    expect(tapOffset(ticks, 1090)).toBe(90)
    expect(tapOffset(ticks, 1550)).toBe(-50)
    expect(tapOffset(ticks, 1000 + TUNE_REACH)).toBe(TUNE_REACH)
    expect(tapOffset(ticks, 2800 + TUNE_REACH + 1)).toBeNull()
    expect(tapOffset([], 1000)).toBeNull()
  })

  it('the lag is the middle offset, kept in 0 to MAX_LAG, and needs enough taps', () => {
    expect(lagFrom([80, 90, 100])).toBeNull()
    expect(TUNE_MIN_TAPS).toBe(4)
    expect(lagFrom([80, 90, 100, 110])).toBe(95)
    expect(lagFrom([80, 90, 100, 110, 400])).toBe(100) // one stray tap doesn't move it far
    expect(lagFrom([-60, -40, -50, -30])).toBe(0)
    expect(lagFrom([300, 290, 280, 310])).toBe(MAX_LAG)
  })
})

describe('Beat Tables tune', () => {
  it('stays in C major pentatonic and loops', () => {
    for (const n of TUNE) expect([0, 2, 4, 7, 9]).toContain(n % 12)
    expect(tuneNote(0)).toBe(TUNE[0])
    expect(tuneNote(TUNE.length)).toBe(TUNE[0])
    expect(tuneNote(TUNE.length + 3)).toBe(TUNE[3])
    expect(tuneNote(-1)).toBe(TUNE[TUNE.length - 1])
  })
})
