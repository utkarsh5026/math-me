import { describe, expect, it } from 'vitest'
import { emptyState, merge, mergeSessions, same, sessionKey, stateOf, type SyncedState } from './sync'
import { empty, type Card, type Session } from './storage'

const st = (over: Partial<SyncedState> = {}): SyncedState => ({ ...emptyState(), ...over })
const card = (over: Partial<Card> = {}): Card => ({ text: '7 × 8', answer: 56, op: 'mul', box: 1, due: 100, lapses: 1, ...over })
const game = (at: string, mode: Session['mode'] = 'sprint'): Session =>
  ({ mode, at, day: at.slice(0, 10), durationMs: 60000, attempted: 10, correct: 9, score: 9 })

describe('same', () => {
  it('compares JSON values deeply, ignoring key order and undefined keys', () => {
    expect(same({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true)
    expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(same({ a: 1 }, { a: 2 })).toBe(false)
    expect(same({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(same([1, 2], { 0: 1, 1: 2 })).toBe(false)
    expect(same(null, {})).toBe(false)
    expect(same(1, '1')).toBe(false)
  })
})

describe('stateOf', () => {
  it('is the save without its session log', () => {
    const d = { ...empty(), xp: 5, sessions: [game('2026-12-01T10:00:00.000Z')] }
    const s = stateOf(d)
    expect('sessions' in s).toBe(false)
    expect(s.xp).toBe(5)
  })
})

describe('merge: counters keep both sides\' earnings', () => {
  it('adds what each side earned since the base', () => {
    // Both devices started from 100 XP; one earned 30, the other 50.
    const m = merge(st({ xp: 100 }), st({ xp: 130 }), st({ xp: 150 }))
    expect(m.xp).toBe(180)
  })
  it('handles spending (a negative change) on one side', () => {
    // 10 gems agreed; this device spent 4 on a freeze, the other earned 3.
    const m = merge(st({ gems: 10, freezes: 0 }), st({ gems: 6, freezes: 1 }), st({ gems: 13, freezes: 0 }))
    expect(m.gems).toBe(9)
    expect(m.freezes).toBe(1)
  })
  it('never goes below zero', () => {
    // Both devices spent the same 2 freezes on the same missed days.
    const m = merge(st({ freezes: 2 }), st({ freezes: 0 }), st({ freezes: 0 }))
    expect(m.freezes).toBe(0)
    expect(merge(st({ freezes: 1 }), st({ freezes: 0 }), st({ freezes: 0 })).freezes).toBe(0)
  })
  it('with an empty base (first sync) sums both sides', () => {
    expect(merge(emptyState(), st({ xp: 40 }), st({ xp: 200 })).xp).toBe(240)
  })
})

describe('merge: settings and levels follow whoever changed them', () => {
  it('takes the remote change when this side did not change', () => {
    const m = merge(st({ dailyGoal: 3, sound: true }), st({ dailyGoal: 3, sound: true }), st({ dailyGoal: 5, sound: false }))
    expect(m.dailyGoal).toBe(5)
    expect(m.sound).toBe(false)
  })
  it('keeps the local change when this side changed', () => {
    const m = merge(st({ dailyGoal: 3 }), st({ dailyGoal: 1 }), st({ dailyGoal: 3 }))
    expect(m.dailyGoal).toBe(1)
  })
  it('lets local win when both changed the same setting', () => {
    expect(merge(st({ dailyGoal: 3 }), st({ dailyGoal: 1 }), st({ dailyGoal: 5 })).dailyGoal).toBe(1)
  })
  it('merges adaptive levels per operation', () => {
    const m = merge(
      st({ levels: { add: 3, mul: 2 } }),
      st({ levels: { add: 4, mul: 2 } }),        // this device moved addition
      st({ levels: { add: 3, mul: 5, sub: 1 } }), // the other moved multiplication and started subtraction
    )
    expect(m.levels).toEqual({ add: 4, mul: 5, sub: 1 })
  })
  it('lets local win a level both sides changed', () => {
    expect(merge(st({ levels: { add: 3 } }), st({ levels: { add: 2 } }), st({ levels: { add: 6 } })).levels).toEqual({ add: 2 })
  })
})

describe('merge: records keep the better one', () => {
  it('keeps the higher score when both set a record', () => {
    const m = merge(st({ best: { survival: 10 } }), st({ best: { survival: 14 } }), st({ best: { survival: 12 } }))
    expect(m.best.survival).toBe(14)
    expect(merge(st({ best: { survival: 10 } }), st({ best: { survival: 11 } }), st({ best: { survival: 12 } })).best.survival).toBe(12)
  })
  it('keeps the lower one for lower-is-better keys', () => {
    const m = merge(
      st({ best: { 'glow:5': 12 } }),
      st({ best: { 'glow:5': 9 }, lowBest: { 'glow:5': true } }),
      st({ best: { 'glow:5': 10 }, lowBest: { 'glow:5': true } }),
    )
    expect(m.best['glow:5']).toBe(9)
  })
  it('learns the direction from either side', () => {
    const m = merge(st(), st({ best: { 'trick:x': 900 } }), st({ best: { 'trick:x': 700 }, lowBest: { 'trick:x': true } }))
    expect(m.best['trick:x']).toBe(700)
    expect(m.lowBest).toEqual({ 'trick:x': true })
  })
  it('takes a record set on one side only', () => {
    const m = merge(st({ best: { a: 1 } }), st({ best: { a: 1, b: 5 } }), st({ best: { a: 3 } }))
    expect(m.best).toEqual({ a: 3, b: 5 })
  })
  it('keeps the existing record if one side lost it', () => {
    expect(merge(st({ best: { a: 1 } }), st({ best: {} }), st({ best: { a: 2 } })).best).toEqual({ a: 2 })
    expect(merge(st({ best: { a: 1 } }), st({ best: { a: 2 } }), st({ best: {} })).best).toEqual({ a: 2 })
  })
  it('keeps the faster daily time for each day', () => {
    const m = merge(st(), st({ daily: { '2026-12-01': 40000, '2026-12-02': 50000 } }), st({ daily: { '2026-12-01': 35000, '2026-12-03': 60000 } }))
    expect(m.daily).toEqual({ '2026-12-01': 35000, '2026-12-02': 50000, '2026-12-03': 60000 })
  })
})

describe('merge: collections', () => {
  it('unions badges, keeping the day each was first earned', () => {
    const m = merge(st(), st({ badges: { first: '2026-12-05', streak3: '2026-12-07' } }), st({ badges: { first: '2026-12-01', combo: '2026-12-02' } }))
    expect(m.badges).toEqual({ first: '2026-12-01', streak3: '2026-12-07', combo: '2026-12-02' })
    expect(merge(st(), st({ badges: { first: '2026-11-01' } }), st({ badges: { first: '2026-12-01' } })).badges.first).toBe('2026-11-01')
  })
  it('unions freeze days and chest days, sorted', () => {
    const m = merge(st(), st({ frozenDays: ['2026-12-03'], chests: ['2026-12-09', '2026-12-01'] }), st({ frozenDays: ['2026-12-01', '2026-12-03'], chests: ['2026-12-05'] }))
    expect(m.frozenDays).toEqual(['2026-12-01', '2026-12-03'])
    expect(m.chests).toEqual(['2026-12-01', '2026-12-05', '2026-12-09'])
  })
})

describe('merge: review cards', () => {
  const k = '7 × 8'
  it('takes the side that reviewed a card', () => {
    const b = st({ cards: { [k]: card() } })
    expect(merge(b, st({ cards: { [k]: card({ box: 2, due: 102 }) } }), b).cards[k].box).toBe(2)
    expect(merge(b, b, st({ cards: { [k]: card({ box: 3, due: 104 }) } })).cards[k].box).toBe(3)
  })
  it('lets a mastered card leave the deck when only one side touched it', () => {
    const b = st({ cards: { [k]: card({ box: 5 }) } })
    expect(merge(b, st({ cards: {} }), b).cards[k]).toBeUndefined()
  })
  it('keeps a card over a deletion when both sides changed it', () => {
    const b = st({ cards: { [k]: card({ box: 5 }) } })
    const missed = card({ box: 1, due: 101, lapses: 2 })
    expect(merge(b, st({ cards: {} }), st({ cards: { [k]: missed } })).cards[k]).toEqual(missed)
    expect(merge(b, st({ cards: { [k]: missed } }), st({ cards: {} })).cards[k]).toEqual(missed)
  })
  it('keeps the later review when both sides reviewed', () => {
    const b = st({ cards: { [k]: card() } })
    expect(merge(b, st({ cards: { [k]: card({ due: 101 }) } }), st({ cards: { [k]: card({ box: 2, due: 102 }) } })).cards[k].due).toBe(102)
    expect(merge(b, st({ cards: { [k]: card({ due: 104, box: 3 }) } }), st({ cards: { [k]: card({ due: 102 }) } })).cards[k].due).toBe(104)
    // Same due day: the one with more misses, so a slip isn't forgotten.
    expect(merge(b, st({ cards: { [k]: card({ due: 101, lapses: 3 }) } }), st({ cards: { [k]: card({ due: 101, lapses: 2 }) } })).cards[k].lapses).toBe(3)
    expect(merge(b, st({ cards: { [k]: card({ due: 101, lapses: 1, box: 2 }) } }), st({ cards: { [k]: card({ due: 101, lapses: 2 }) } })).cards[k].lapses).toBe(2)
  })
  it('adds cards new on either side', () => {
    const m = merge(st(), st({ cards: { a: card({ text: 'a' }) } }), st({ cards: { b: card({ text: 'b' }) } }))
    expect(Object.keys(m.cards).sort()).toEqual(['a', 'b'])
  })
})

describe('merge: laws', () => {
  const b = st({ xp: 100, gems: 5, dailyGoal: 3, best: { s: 4 }, badges: { a: '2026-12-01' } })
  const l = st({ xp: 130, gems: 2, dailyGoal: 3, best: { s: 6 }, badges: { a: '2026-12-01', b: '2026-12-02' }, levels: { add: 2 } })
  const r = st({ xp: 160, gems: 9, dailyGoal: 4, best: { s: 5, t: 1 }, badges: { a: '2026-12-01' } })
  it('changes nothing when this side did nothing', () => {
    expect(merge(b, b, r)).toEqual(r)
  })
  it('keeps every local change when the other side did nothing', () => {
    expect(merge(b, l, b)).toEqual(l)
  })
  it('is the same whichever side merges, for everything but direct conflicts', () => {
    const x = merge(b, l, r), y = merge(b, r, l)
    expect(x.xp).toBe(y.xp)
    expect(x.gems).toBe(y.gems)
    expect(x.best).toEqual(y.best)
    expect(x.badges).toEqual(y.badges)
    expect(x.levels).toEqual(y.levels)
    expect(x.dailyGoal).toBe(y.dailyGoal)
  })
  it('is idempotent: merging an agreed copy again changes nothing', () => {
    const m = merge(b, l, r)
    expect(merge(m, m, m)).toEqual(m)
  })
})

describe('sessions', () => {
  it('keys a game by start time and mode', () => {
    expect(sessionKey(game('2026-12-01T10:00:00.000Z', 'glow'))).toBe('2026-12-01T10:00:00.000Z|glow')
  })
  it('unions two logs without duplicates, oldest first', () => {
    const a = game('2026-12-01T10:00:00.000Z'), b = game('2026-12-02T10:00:00.000Z'), c = game('2026-12-03T10:00:00.000Z')
    const sameStartOtherMode = game('2026-12-01T10:00:00.000Z', 'pour')
    expect(mergeSessions([c, a], [b, a, sameStartOtherMode])).toEqual([a, sameStartOtherMode, b, c])
  })
  it('keeps only the newest games past the limit', () => {
    const log = Array.from({ length: 5 }, (_, i) => game(`2026-12-0${i + 1}T10:00:00.000Z`))
    expect(mergeSessions(log.slice(0, 3), log.slice(3), 4)).toEqual(log.slice(1))
  })
})
