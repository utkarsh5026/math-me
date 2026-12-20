import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { parse, typeable } from '../test/math'
import {
  ALL_LOOKS, answerMs, avgTarget, BASE, block, BOSS_OPS, BOSSES, bossAt, LAP_HP, LAP_PACE, lapOf, lookId, lookOf, LOOKS, MIN_PACE, newLooks, CHOOSE_MS, COMBO_STEPS, comboBoost, COUNTER, damage, HEARTS, land, levelsFrom, matchOf,
  matchup, miss, MISS_CHARGE, newRun, nextBoss, openParry, opsFrom, PARRY_AT, parrySum, pickOp, replaceCard, speedOf, START_LEVEL, startFight,
  strike, strikeMs, styleTag, SYM, tick, TURNS, xpFor, type BossOp, type Card, type Levels, type Run,
} from './bossBattle'

// The rules are checked against plain arithmetic written out here: the target
// times are 2000 ms (+, −) and 2600 ms (×, ÷) at level 1, 650 ms more a level,
// and a sum's answer is read back from its text by src/test/math.ts.

const ALL = [...BOSS_OPS]
const LV2: Levels = { add: 2, sub: 2, mul: 2, div: 2 }
const target = (op: BossOp, lv: number) => (op === 'mul' || op === 'div' ? 2600 : 2000) + 650 * (lv - 1)
const fight = (seed = 1, ops: BossOp[] = ALL, levels = LV2) => startFight(newRun(levels), ops, seeded(seed))
/** A hand made up by the test, so a card's op is known. */
const handOf = (r: Run, ops: BossOp[]): Run => ({ ...r, hand: ops.map((op, k) => ({ id: 100 + k, op, lv: r.levels[op], p: { text: '2 + 2', answer: 4, op } })) })

describe('Boss Battle setup', () => {
  it('starts from Adaptive’s saved levels, and START_LEVEL for any not played', () => {
    expect(levelsFrom({})).toEqual({ add: START_LEVEL, sub: START_LEVEL, mul: START_LEVEL, div: START_LEVEL })
    expect(levelsFrom({ add: 4.35, mul: 7, sq: 9 })).toEqual({ add: 4.35, sub: 2, mul: 7, div: 2 })
  })

  it('keeps the picked operations in the usual order, and needs at least two', () => {
    expect(opsFrom(['div', 'add', 'x'])).toEqual(['add', 'div'])
    expect(opsFrom(['mul'])).toBeNull()
    expect(opsFrom([])).toBeNull()
  })

  it('gives each boss its own weak spot and shield when you play them', () => {
    BOSSES.forEach((b, i) => expect(matchup(i, ALL)).toEqual({ weak: b.weak, shield: b.shield }))
  })

  it('picks a stand-in weak spot and shield from your operations, never the same one', () => {
    // Pinch is weak to × and shielded against +; with only − and ÷ it uses those.
    expect(matchup(1, ['sub', 'div'])).toEqual({ weak: 'div', shield: 'sub' })
    // Hoot is weak to ÷ and shielded against ×: with + and ×, the shield stays ×.
    expect(matchup(2, ['add', 'mul'])).toEqual({ weak: 'add', shield: 'mul' })
    // Grumble's stand-in weak spot is its own shield (÷), so the shield moves to +.
    expect(matchup(3, ['add', 'div'])).toEqual({ weak: 'div', shield: 'add' })
    expect(matchup(3, ['mul', 'div'])).toEqual({ weak: 'div', shield: 'mul' })
    expect(matchup(0, ['mul', 'div'])).toEqual({ weak: 'mul', shield: null })
    for (let i = 0; i < BOSSES.length; i++) for (const a of ALL) for (const b of ALL) if (a !== b) {
      const ops = opsFrom([a, b])!, m = matchup(i, ops)
      expect(ops).toContain(m.weak)
      if (m.shield) { expect(ops).toContain(m.shield); expect(m.shield).not.toBe(m.weak) }
    }
  })

  it('tells a card’s matchup', () => {
    const m = { weak: 'mul' as const, shield: 'add' as const }
    expect([matchOf('mul', m), matchOf('add', m), matchOf('sub', m)]).toEqual(['weak', 'shield', 'plain'])
    expect(matchOf('add', { weak: 'mul', shield: null })).toBe('plain')
  })

  it('climbs four bosses that get tougher and quicker', () => {
    expect(BOSSES).toHaveLength(4)
    for (let i = 1; i < BOSSES.length; i++) {
      expect(BOSSES[i].hp).toBeGreaterThan(BOSSES[i - 1].hp)
      expect(BOSSES[i].pace).toBeLessThan(BOSSES[i - 1].pace)
    }
    expect(Object.values(SYM)).toEqual(['+', '−', '×', '÷'])
  })
})

describe('damage and speed', () => {
  it('allows a moment to pick a card', () => {
    expect(answerMs(CHOOSE_MS - 100)).toBe(0)
    expect(answerMs(CHOOSE_MS + 1234)).toBe(1234)
  })

  it('is very fast within half the target, fast within it, plain after', () => {
    const t = target('mul', 3)
    expect(speedOf('mul', 3, CHOOSE_MS + t / 2)).toBe('fast2')
    expect(speedOf('mul', 3, CHOOSE_MS + t / 2 + 1)).toBe('fast')
    expect(speedOf('mul', 3, CHOOSE_MS + t)).toBe('fast')
    expect(speedOf('mul', 3, CHOOSE_MS + t + 1)).toBe('plain')
    expect(speedOf('add', 2.4, CHOOSE_MS + target('add', 2))).toBe('fast') // a level in between rounds
  })

  it('hits 10, 15 or 20, ×2 on the weak spot and half (rounded up) on the shield', () => {
    expect(BASE).toEqual({ plain: 10, fast: 15, fast2: 20 })
    expect([damage('plain', 'plain'), damage('fast', 'plain'), damage('fast2', 'plain')]).toEqual([10, 15, 20])
    expect([damage('plain', 'weak'), damage('fast', 'weak'), damage('fast2', 'weak')]).toEqual([20, 30, 40])
    expect([damage('plain', 'shield'), damage('fast', 'shield'), damage('fast2', 'shield')]).toEqual([5, 8, 10])
  })

  it('multiplies by the combo: ×1.2 from 2, ×1.5 from 4, ×2 from 6', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 12].map(comboBoost)).toEqual([1, 1, 1.2, 1.2, 1.5, 1.5, 2, 2])
    expect(COMBO_STEPS.map(([n]) => n)).toEqual([6, 4, 2])
  })

  it('strikes at a pace times the average target time of your operations', () => {
    const lv: Levels = { add: 1, sub: 3, mul: 2, div: 4 }
    expect(avgTarget(['add', 'mul'], lv)).toBe((2000 + 3250) / 2)
    expect(strikeMs(0, ['add', 'mul'], lv)).toBeCloseTo(BOSSES[0].pace * 2625)
    expect(avgTarget(['sub'], { ...lv, sub: 2.6 })).toBe(target('sub', 3))
  })
})

describe('cards', () => {
  it('deals the weak spot first, then operations the hand lacks', () => {
    const c = (op: BossOp): Card => ({ id: 0, op, lv: 2, p: { text: '', answer: 0, op } })
    expect(pickOp(ALL, [], 'div', seeded(1))).toBe('div')
    expect(pickOp(ALL, [c('add')], 'div')).toBe('div')
    for (let s = 0; s < 20; s++) expect(['sub', 'mul']).toContain(pickOp(ALL, [c('div'), c('add')], 'div', seeded(s)))
    expect(pickOp(['add', 'sub'], [c('add'), c('sub')], 'add', seeded(3))).toMatch(/add|sub/)
  })

  it('deals three right, typeable sums at your levels, one of them the weak spot', () => {
    for (let seed = 0; seed < 40; seed++) {
      const r = fight(seed, ALL, { add: 3, sub: 5, mul: 4, div: 6 })
      expect(r.phase).toBe('fight')
      expect(r.hand).toHaveLength(3)
      expect(r.hand.some(c => c.op === BOSSES[0].weak)).toBe(true)
      expect(new Set(r.hand.map(c => c.op)).size).toBe(3)
      expect(new Set(r.hand.map(c => c.id)).size).toBe(3)
      for (const c of r.hand) {
        expect(parse(c.p.text).kind).toBe(c.op)
        expect(parse(c.p.text).value).toBe(c.p.answer)
        expect(typeable(c.p.answer)).toBe(true)
        expect(c.lv).toBe(r.levels[c.op])
      }
    }
  })

  it('gives cards new ids from the run, never reusing one', () => {
    let r = fight(2)
    const seen = new Set(r.hand.map(c => c.id))
    for (let k = 0; k < 10; k++) {
      r = replaceCard(r, k % 3, ALL, seeded(k))
      const fresh = r.hand[k % 3]
      expect(seen.has(fresh.id)).toBe(false)
      seen.add(fresh.id)
    }
    expect(r.seq).toBe(14)
  })

  it('swaps one card in place and keeps the rest', () => {
    const r = fight(5)
    const next = replaceCard(r, 1, ALL, seeded(9))
    expect(next.hand[0]).toBe(r.hand[0])
    expect(next.hand[2]).toBe(r.hand[2])
    expect(next.hand[1].id).not.toBe(r.hand[1].id)
    expect(r.hand).toHaveLength(3) // the run it came from is unchanged
  })

  it('works with Math.random too', () => {
    const r = startFight(newRun(LV2), ALL)
    expect(replaceCard(r, 0, ALL).hand).toHaveLength(3)
    expect(pickOp(ALL, r.hand, 'add')).toMatch(/add|sub|mul|div/)
    expect(parrySum(r, ALL).op).toBe('add')
    expect(openParry(r, ALL).parry).not.toBeNull()
    expect(land(r, 0, 1000, ALL, 'clock').run.hits).toBe(1)
  })
})

describe('a fight', () => {
  it('starts with full hearts, an empty bar and no combo', () => {
    const r = newRun(LV2)
    expect(r).toMatchObject({ phase: 'intro', boss: 0, hp: BOSSES[0].hp, hearts: HEARTS, charge: 0, combo: 0, xp: 0, hand: [] })
    expect(fight()).toMatchObject({ phase: 'fight', hearts: HEARTS, charge: 0, turns: 0, parry: null })
  })

  it('a fast right answer hits, adds to the combo, steps the level up and deals a new card', () => {
    const r = handOf(fight(), ['mul', 'add', 'sub'])
    const { run, hit } = land(r, 1, CHOOSE_MS + 900, ALL, 'clock', seeded(4))
    expect(hit).toEqual({ damage: 40, speed: 'fast2', match: 'weak', boost: 1, ko: false }) // Gloop is weak to +
    expect(run.hp).toBe(BOSSES[0].hp - 40)
    expect(run.dmg).toBe(40)
    expect(run.best).toBe(40)
    expect(run.combo).toBe(1)
    expect(run.levels.add).toBeCloseTo(2.35)
    expect(run.levels.mul).toBe(2)
    expect(run.hits).toBe(1)
    expect(run.turns).toBe(1)
    expect(run.streak).toBe(1)
    expect(run.xp).toBe(15) // 10, +5 for under 1.5 s
    expect(run.hand[1].id).not.toBe(r.hand[1].id)
    expect(run.hand[0]).toBe(r.hand[0])
  })

  it('a slow right answer still hits, keeps the combo, and steps the level up a little', () => {
    let r: Run = { ...handOf(fight(), ['mul', 'add', 'sub']), combo: 3 }
    const { run, hit } = land(r, 2, CHOOSE_MS + target('sub', 2) + 1, ALL, 'clock')
    expect(hit).toMatchObject({ speed: 'plain', match: 'plain', boost: 1.2, damage: 12 })
    expect(run.combo).toBe(3)
    expect(run.levels.sub).toBeCloseTo(2.1)
    r = { ...run, streak: 0 }
    expect(land(handOf(r, ['add', 'add', 'add']), 0, 4000, ALL, 'clock').run.xp).toBe(run.xp + 10)
  })

  it('the combo multiplies damage and rounds it', () => {
    const r: Run = { ...handOf(fight(), ['sub', 'sub', 'sub']), combo: 5 }
    const { run, hit } = land(r, 0, CHOOSE_MS + 100, ALL, 'clock')
    expect(hit).toMatchObject({ speed: 'fast2', boost: 2, damage: 40 })
    expect(run.bestCombo).toBe(6)
    const shielded: Run = { ...handOf({ ...fight(), boss: 1, hp: BOSSES[1].hp }, ['add', 'add', 'add']), combo: 1 }
    expect(land(shielded, 0, CHOOSE_MS + 2000, ALL, 'clock').hit).toMatchObject({ speed: 'fast', match: 'shield', boost: 1.2, damage: 10 }) // ceil(15/2) = 8, × 1.2 = 9.6
  })

  it('a hit counts only the health left and beats the boss at 0', () => {
    const r: Run = { ...handOf(fight(), ['add', 'add', 'add']), hp: 12 }
    const { run, hit } = land(r, 0, CHOOSE_MS, ALL, 'clock')
    expect(hit.ko).toBe(true)
    expect(run.phase).toBe('ko')
    expect(run.hp).toBe(0)
    expect(run.dmg).toBe(12)
    expect(run.best).toBe(40)
  })

  it('a wrong answer does no damage, ends the combo, steps down and gives the boss a head start', () => {
    const r: Run = { ...handOf(fight(), ['mul', 'add', 'sub']), combo: 4, streak: 4, charge: 0.5 }
    const next = miss(r, 0, 3000, 'clock')
    expect(next.hp).toBe(r.hp)
    expect(next).toMatchObject({ combo: 0, streak: 0, misses: 1, turns: 1, charge: 0.5 + MISS_CHARGE })
    expect(next.levels.mul).toBeCloseTo(1.1)
    expect(next.hand).toBe(r.hand) // the card stays while its answer shows
    expect(miss({ ...r, charge: 0.95 }, 0, 0, 'clock').charge).toBe(0.99) // a miss never strikes by itself
    expect(miss(r, 0, 0, 'calm').charge).toBe(0.5)
  })

  it('levels never leave the staircase', () => {
    const low: Run = { ...handOf(fight(1, ALL, { add: 1, sub: 1, mul: 1, div: 1 }), ['add', 'add', 'add']) }
    expect(miss(low, 0, 0, 'clock').levels.add).toBe(1)
    const high: Run = { ...handOf(fight(1, ALL, { add: 10, sub: 10, mul: 10, div: 10 }), ['add', 'add', 'add']) }
    expect(land(high, 0, 0, ALL, 'clock').run.levels.add).toBe(10)
  })

  it('a strike takes a heart, empties the bar and ends the combo; the last heart loses the run', () => {
    const r: Run = { ...fight(), charge: 0.99, combo: 3, turns: 2, parry: parrySum(fight(), ALL, seeded(1)) }
    const s = strike(r)
    expect(s).toMatchObject({ hearts: HEARTS - 1, charge: 0, combo: 0, turns: 0, parry: null, phase: 'fight' })
    expect(strike(strike(s)).phase).toBe('lost')
    expect(strike(strike(s)).hearts).toBe(0)
  })

  it('the bar fills on the boss’s clock, and stands still during a parry or outside a fight', () => {
    const r = fight()
    const ms = strikeMs(0, ALL, r.levels)
    expect(tick(r, ms / 4, ALL).charge).toBeCloseTo(0.25)
    expect(tick(tick(r, ms / 2, ALL), ms / 2, ALL).charge).toBeCloseTo(1)
    const parried = openParry(r, ALL, seeded(2))
    expect(tick(parried, 5000, ALL)).toBe(parried)
    expect(tick(newRun(LV2), 5000, ALL).charge).toBe(0)
  })
})

describe('no clock', () => {
  it('the boss strikes after every TURNS answers, right or wrong', () => {
    let r = handOf(fight(), ['sub', 'sub', 'sub'])
    for (let k = 0; k < TURNS - 1; k++) r = handOf(land(r, 0, 99999, ALL, 'calm').run, ['sub', 'sub', 'sub'])
    expect(r.hearts).toBe(HEARTS)
    expect(r.turns).toBe(TURNS - 1)
    const s = land(r, 0, 99999, ALL, 'calm').run
    expect(s).toMatchObject({ hearts: HEARTS - 1, turns: 0 })
    expect(miss({ ...r }, 0, 0, 'calm')).toMatchObject({ hearts: HEARTS - 1, turns: 0 })
    expect(miss({ ...r }, 0, 0, 'clock')).toMatchObject({ hearts: HEARTS, turns: TURNS })
  })

  it('a blow that beats the boss is never answered with a strike', () => {
    const r: Run = { ...handOf(fight(), ['add', 'add', 'add']), turns: TURNS - 1, hp: 5 }
    const { run } = land(r, 0, 0, ALL, 'calm')
    expect(run).toMatchObject({ phase: 'ko', hearts: HEARTS })
  })
})

describe('parry', () => {
  it('uses your lowest operation (the first of a tie), one level down, never below 1', () => {
    const r = fight(1, ALL, { add: 4, sub: 3.4, mul: 3.4, div: 6 })
    for (let s = 0; s < 20; s++) {
      const p = parrySum(r, ALL, seeded(s))
      expect(p.op).toBe('sub')
      expect(parse(p.p.text).kind).toBe('sub')
      expect(parse(p.p.text).value).toBe(p.p.answer)
    }
    expect(parrySum(fight(1, ALL, { add: 1, sub: 1, mul: 1, div: 1 }), ['mul', 'div'], seeded(1)).op).toBe('mul')
  })

  it('opens when the bar reaches PARRY_AT and holds it there', () => {
    const r = { ...fight(), charge: 0.86 }
    expect(openParry(r, ALL, seeded(1))).toMatchObject({ charge: 0.86 })
    expect(openParry({ ...r, charge: 0.5 }, ALL, seeded(1)).charge).toBe(PARRY_AT)
  })

  it('blocks the strike, hits back for COUNTER times the combo, and adds to it', () => {
    const r: Run = { ...openParry({ ...fight(), charge: PARRY_AT, combo: 3 }, ALL, seeded(1)) }
    const { run, hit } = block(r)
    expect(hit).toEqual({ damage: Math.round(COUNTER * 1.5), speed: 'fast2', match: 'plain', boost: 1.5, ko: false })
    expect(run).toMatchObject({ parry: null, charge: 0, combo: 4, bestCombo: 4, parries: 1, hearts: HEARTS, hp: BOSSES[0].hp - 23 })
    expect(block({ ...r, hp: 10, combo: 0 }).run.phase).toBe('ko')
  })
})

describe('the tower', () => {
  it('moves up a floor to the next boss with full hearts, and never ends', () => {
    let r: Run = { ...fight(), phase: 'ko', hp: 0, hearts: 1, charge: 0.4, dmg: 100 }
    for (let i = 1; i < 14; i++) {
      r = nextBoss(r)
      expect(r).toMatchObject({ phase: 'intro', boss: i, hp: bossAt(i).hp, hearts: HEARTS, charge: 0, hand: [], beaten: i, dmg: 100 })
      r = { ...startFight(r, ALL, seeded(i)), phase: 'ko', hp: 0 }
    }
  })

  it('keeps floors 1 to 4 exactly as the four bosses', () => {
    BOSSES.forEach((b, i) => expect(bossAt(i)).toMatchObject({ ...b, floor: i, base: i, lap: 0, look: 0, gear: [] }))
  })

  // The laps written out by hand: health × (1 + 0.3 per lap) to the nearest 10, pace × 0.9 per lap, never under 1.6.
  it('makes each lap stronger by the written-out rule', () => {
    expect([LAP_HP, LAP_PACE, MIN_PACE]).toEqual([0.3, 0.9, 1.6])
    expect(bossAt(4)).toMatchObject({ name: 'Horned Gloop', hp: 130, lap: 1, look: 1 })
    expect(bossAt(7)).toMatchObject({ name: 'Horned Grumble', hp: 300 }) // 230 × 1.3 = 299
    expect(bossAt(11)).toMatchObject({ name: 'Armoured Grumble', hp: 370 }) // 230 × 1.6 = 368
    expect(bossAt(16)).toMatchObject({ name: 'Blazing Gloop', hp: 220, look: 4 }) // lap 4: 100 × 2.2
    expect(bossAt(24)).toMatchObject({ name: 'Blazing Gloop', hp: 280, look: 4 }) // lap 6 keeps the last look: 100 × 2.8
    expect(bossAt(4).pace).toBeCloseTo(3.4 * 0.9)
    expect(bossAt(7).pace).toBeCloseTo(2.3 * 0.9)
    expect(bossAt(11).pace).toBeCloseTo(2.3 * 0.81)
    expect(bossAt(15).pace).toBeCloseTo(2.3 * 0.729) // 1.68, still above the floor
    expect(bossAt(19).pace).toBe(MIN_PACE) // 2.3 × 0.6561 = 1.51, held at 1.6
  })

  it('never lets a boss get weaker or slower on a later lap, and never faster than the floor', () => {
    for (let f = 0; f < 200; f++) {
      const a = bossAt(f), b = bossAt(f + 4)
      expect(b.hp).toBeGreaterThan(a.hp)
      expect(b.pace).toBeLessThanOrEqual(a.pace)
      expect(b.pace).toBeGreaterThanOrEqual(MIN_PACE)
      expect(lapOf(f)).toBe(Math.floor(f / 4))
    }
  })

  it('keeps every boss’s weak spot and shield on every lap', () => {
    for (let f = 0; f < 40; f++) {
      expect(matchup(f, ALL)).toEqual(matchup(f % 4, ALL))
      expect(matchup(f, ['sub', 'div'])).toEqual(matchup(f % 4, ['sub', 'div']))
      expect(bossAt(f)).toMatchObject({ weak: BOSSES[f % 4].weak, shield: BOSSES[f % 4].shield, shape: BOSSES[f % 4].shape, tone: BOSSES[f % 4].tone })
    }
  })

  it('times a later boss by its own pace', () => {
    expect(strikeMs(9, ALL, LV2)).toBeCloseTo(bossAt(9).pace * avgTarget(ALL, LV2))
    expect(strikeMs(9, ALL, LV2)).toBeLessThan(strikeMs(1, ALL, LV2))
  })

  it('deals damage the same way on any floor: speed, matchup and combo only', () => {
    for (const floor of [0, 5, 18]) {
      const r = handOf({ ...fight(), boss: floor, hp: bossAt(floor).hp }, ['add', 'sub', 'mul'])
      const { hit } = land(r, 1, CHOOSE_MS + 100, ALL, 'clock', seeded(3))
      expect(hit.damage).toBe(damage(hit.speed, matchOf('sub', matchup(floor, ALL))))
    }
  })

  it('gears each lap up, and keeps the last look from lap 4 on', () => {
    expect(LOOKS.map(l => l.gear.join('+'))).toEqual(['', 'horns', 'horns+armour', 'crown+armour', 'crown+armour+flames'])
    expect([0, 3, 4, 15, 16, 99].map(lookOf)).toEqual([0, 0, 1, 3, 4, 4])
  })

  it('collects every look of every boss once', () => {
    expect(ALL_LOOKS).toHaveLength(LOOKS.length * BOSSES.length)
    expect(new Set(ALL_LOOKS).size).toBe(ALL_LOOKS.length)
    expect(lookId(0)).toBe('blob:0')
    expect(lookId(6)).toBe('owl:1')
    expect(lookId(20)).toBe(lookId(24)) // past the last look, no new ones
    for (let f = 0; f < 20; f++) expect(ALL_LOOKS).toContain(lookId(f))
  })

  it('adds only the new looks a run beat, in order', () => {
    expect(newLooks([], 0)).toEqual([])
    expect(newLooks([], 5)).toEqual(['blob:0', 'crab:0', 'owl:0', 'golem:0', 'blob:1'])
    expect(newLooks(['blob:0', 'owl:0'], 3)).toEqual(['crab:0'])
    expect(newLooks([], 30)).toEqual(ALL_LOOKS)
  })

  it('earns the XP its right answers earned, and keeps bests per style', () => {
    expect(xpFor({ ...newRun(LV2), xp: 75 })).toBe(75)
    expect([styleTag('clock'), styleTag('calm')]).toEqual(['boss:clock', 'boss:calm'])
  })
})
