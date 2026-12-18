import { describe, expect, it } from 'vitest'
import { capsOf, par, solve, targetOf } from './pour'
import {
  COURSE_PLAN, course, coursePar, counts, freshProgress, holeKey, holeScore, HOLES, mergeRewards, nextHole, parseProgress, record, replay,
  roundTotal, scoreLabel, shareLine, shortDate, totalLabel,
} from './pourGolf'
import type { Reward } from './game'

/** Every date of 2026, as YYYY-MM-DD. */
const YEAR = Array.from({ length: 365 }, (_, k) => {
  const d = new Date(Date.UTC(2026, 0, 1 + k))
  return d.toISOString().slice(0, 10)
})

describe('the course', () => {
  it('is the same on the same date and different on another', () => {
    expect(course('2026-12-18')).toEqual(course('2026-12-18'))
    expect(course('2026-12-18')).not.toEqual(course('2026-12-19'))
  })

  it('a year of dates gives nine solvable holes in plan order, none twice, each with its exact par', () => {
    for (const day of YEAR) {
      const holes = course(day)
      expect(holes.map(h => h.level), day).toEqual(COURSE_PLAN)
      expect(new Set(holes.map(h => h.board.join('-'))).size, day).toBe(HOLES)
      for (const h of holes) {
        // An independent check of par: a fresh search from empty jugs.
        const path = solve(capsOf(h.board), capsOf(h.board).map(() => 0), targetOf(h.board))
        expect(path, `${day} ${h.board}`).not.toBeNull()
        expect(h.par).toBe(path!.length)
      }
      expect(holes.at(-1)!.board.length, 'the signature hole has three jugs').toBe(4)
    }
  })

  it('course par stays in a fair band all year', () => {
    const pars = YEAR.map(d => coursePar(course(d)))
    expect(Math.min(...pars)).toBeGreaterThanOrEqual(55)
    expect(Math.max(...pars)).toBeLessThanOrEqual(100)
  })

  it("one date's course is locked in, so a generator change that alters courses shows up on purpose", () => {
    expect(course('2026-12-18').map(h => [h.level, h.board.join('-'), h.par])).toEqual([
      ['Easy', '5-7-3', 4], ['Easy', '2-7-4', 4], ['Easy', '2-9-5', 4],
      ['Medium', '8-9-5', 12], ['Medium', '5-11-7', 8], ['Medium', '6-11-9', 12], ['Medium', '2-9-8', 8],
      ['Hard', '11-14-1', 16], ['Trio', '5-12-15-14', 7],
    ])
  })
})

describe('scoring', () => {
  it('a hole scores strokes over par and never goes below 0', () => {
    for (let p = 1; p < 20; p++) for (let s = 0; s < 40; s++) {
      expect(holeScore(s, p)).toBe(s <= p ? 0 : s - p)
      expect(holeScore(s, p)).toBeGreaterThanOrEqual(0)
    }
  })

  it('names each score as golfers do', () => {
    expect([0, 1, 2, 3, 4, 7].map(scoreLabel)).toEqual(['Par', 'Bogey', 'Double bogey', 'Triple bogey', '+4', '+7'])
    expect(totalLabel(0)).toBe('E')
    expect(totalLabel(5)).toBe('+5')
  })

  it('the round total is the sum of the holes played, counted by brute force', () => {
    const holes = course('2026-03-01')
    for (let t = 0; t < 50; t++) {
      const card = holes.map((h, i) => (i < (t % 10) ? h.par + ((t * 7 + i * 3) % 4) : null))
      let sum = 0
      card.forEach((v, i) => { if (v !== null) sum += Math.max(0, v - holes[i].par) })
      expect(roundTotal(holes, card)).toBe(sum)
    }
  })
})

describe('the share line', () => {
  const day = '2026-12-18', holes = course(day)
  const card = holes.map((h, i) => h.par + [0, 0, 1, 0, 2, 0, 0, 3, 0][i])

  it('gives the date, the total and the strokes, then one square per hole', () => {
    const [head, squares] = shareLine(day, holes, card).split('\n')
    expect(head).toBe(`MathMe Pour Golf · 18 Dec · +6 (${coursePar(holes) + 6})`)
    expect([...squares]).toHaveLength(HOLES)
    expect(squares).toBe('🟩🟩🟨🟩🟧🟩🟩🟥🟩')
  })

  it('gives no board away: no jug size, target or par appears in it', () => {
    const text = shareLine(day, holes, card)
    const numbers = new Set(text.match(/\d+/g))
    // Only the day, the total and the stroke count are numbers in it.
    expect([...numbers].sort()).toEqual(['18', String(coursePar(holes) + 6), '6'].sort())
    for (const h of holes) expect(text).not.toContain(h.board.join('-'))
  })

  it('marks holes not played yet with a blank square', () => {
    const part = card.map((v, i) => (i < 3 ? v : null))
    expect(shareLine(day, holes, part).split('\n')[1]).toBe('🟩🟩🟨⬜⬜⬜⬜⬜⬜')
  })

  it('formats dates short', () => {
    expect(shortDate('2026-01-05')).toBe('5 Jan')
    expect(shortDate('2026-12-31')).toBe('31 Dec')
  })
})

describe('progress', () => {
  const day = '2026-12-18', holes = course(day)

  it('the first full card of the day is the scored round; a replay is practice and keeps it', () => {
    let p = freshProgress(day)
    for (let i = 0; i < HOLES; i++) {
      expect(nextHole(p.card)).toBe(i)
      expect(counts(p)).toBe(true)
      p = record(p, i, holes[i].par + 1)
    }
    expect(nextHole(p.card)).toBe(HOLES)
    expect(p.scored).toEqual(holes.map(h => h.par + 1))
    expect(counts(p)).toBe(false)

    let q = replay(p)
    expect(nextHole(q.card)).toBe(0)
    expect(counts(q)).toBe(false)
    for (let i = 0; i < HOLES; i++) q = record(q, i, holes[i].par)
    expect(q.scored).toEqual(holes.map(h => h.par + 1)) // a better practice round doesn't replace the day's score
  })

  it('survives a save and a load, and a new day starts fresh', () => {
    const p = record(record(freshProgress(day), 0, 5), 1, 6)
    expect(parseProgress(JSON.stringify(p), day)).toEqual(p)
    expect(parseProgress(JSON.stringify(p), '2026-12-19')).toEqual(freshProgress('2026-12-19'))
  })

  it('anything malformed starts fresh', () => {
    const bad = [null, '', 'nope', '{}', '[]',
      JSON.stringify({ day, card: [1, 2], scored: null }),
      JSON.stringify({ day, card: [1, null, 2, null, null, null, null, null, null], scored: null }),
      JSON.stringify({ day, card: [-1, null, null, null, null, null, null, null, null], scored: null }),
      JSON.stringify({ day, card: ['3', null, null, null, null, null, null, null, null], scored: null })]
    for (const raw of bad) expect(parseProgress(raw, day), String(raw)).toEqual(freshProgress(day))
    // A broken scored card is dropped, the round in progress kept.
    const p = parseProgress(JSON.stringify({ day, card: [3, null, null, null, null, null, null, null, null], scored: [1] }), day)
    expect(p.card[0]).toBe(3)
    expect(p.scored).toBeNull()
  })

  it('a practice round never becomes the day\'s score, even when no round was scored yet', () => {
    // A saved practice flag with no scored card is dropped on load.
    const raw = JSON.stringify({ ...freshProgress(day), practice: true })
    expect(parseProgress(raw, day).practice).toBe(false)
  })

  it('adds up the rewards of a round', () => {
    const lv = (level: number) => ({ level }) as unknown as Reward['before']
    const r = (xp: number, a: number, b: number, up: boolean): Reward => ({ xpGained: xp, before: lv(a), after: lv(b), leveledUp: up, badges: [], goalJustMet: false })
    expect(mergeRewards([])).toBeNull()
    const m = mergeRewards([r(40, 3, 3, false), r(50, 3, 4, true), r(60, 4, 4, false)])!
    expect(m.xpGained).toBe(150)
    expect(m.before).toEqual(lv(3))
    expect(m.after).toEqual(lv(4))
    expect(m.leveledUp).toBe(true)
  })

  it("a hole's tag never looks like a plain Pour board", () => {
    expect(holeKey(day, 0)).toBe('golf:2026-12-18:1')
    expect(holeKey(day, 8).startsWith('pour:')).toBe(false)
  })

  it('par helper agrees with the course', () => {
    for (const h of holes) expect(par(h.board)).toBe(h.par)
  })
})
