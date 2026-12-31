import { describe, expect, it } from 'vitest'
import type { Cue } from '../lib/drillSound'
import type { Op } from '../lib/problems'
import { seeded } from '../lib/rng'
import { BoxStrip } from './boxStrip'
import { ClimbStrip } from './climbStrip'
import { GardenStrip } from './gardenStrip'
import { PathStrip } from './pathStrip'
import { RunStrip, type Look, type Scene } from './runStrip'

// What each strip says as it happens, which is all its sounds go by. With
// reduced motion nothing flies, so the same things are said at once.

const go = (s: Scene, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) s.update(1 / 60) }
function listen<T extends Scene>(calm: boolean, make: (l: Look) => T) {
  const said: Cue[] = [], s = make({ dark: false, calm, say: c => said.push(c) })
  /** What has been said since the last time. */
  return { s, heard: () => said.splice(0) }
}

describe.each([false, true])('what the strips say (reduced motion: %s)', calm => {
  /** Said at once with reduced motion, and only later without. */
  const soon = (now: Cue[], cue: Cue) => expect(now).toEqual(calm ? [cue] : [])

  it('the plain strip: down after a leap, and a thud only out of the air', () => {
    const { s, heard } = listen(calm, l => new RunStrip(l, seeded(1)))
    s.leap(1); const a = heard(); soon(a, 'land'); go(s, 1); expect([...a, ...heard()]).toEqual(['land'])
    s.leap(2); go(s, 0.1); s.stumble(); go(s, 1.5)
    expect(heard()).toEqual(calm ? ['land', 'thud'] : ['thud'])
  })

  it('Survival: one flag for each level, a pop for each heart, one parachute', () => {
    const { s, heard } = listen(calm, l => new ClimbStrip(l, seeded(1)))
    s.level(1); s.heart(3)
    for (let i = 1; i <= 5; i++) { s.leap(i); if (i === 5) s.level(2); go(s, 0.8) }
    expect(heard()).toEqual(['land', 'land', 'land', 'land', 'land', 'level'])
    s.leap(6); go(s, 1); expect(heard()).toEqual(['land'])
    s.stumble(); s.heart(2); go(s, 1.4)
    expect(heard().sort()).toEqual(['pop', 'thud'])
    s.stumble(); s.heart(1); go(s, 1.4); heard()
    s.stumble(); s.heart(0); go(s, 1.4)
    const last = heard()
    expect(last.filter(c => c === 'pop')).toHaveLength(1)
    expect(last.filter(c => c === 'chute')).toHaveLength(1)
    expect(last.at(-1)).toBe('chute')
  })

  it('Survival: a strip that turns up in the middle of a run says nothing about the level it finds', () => {
    const { s, heard } = listen(calm, l => new ClimbStrip(l, seeded(1)))
    s.level(4); s.leap(1); go(s, 1)
    expect(heard()).toEqual(['land'])
  })

  it('Adaptive: a badge for a new best level only', () => {
    let level = 2.8
    const { s, heard } = listen(calm, l => new GardenStrip({ ops: ['add'], level: () => level, asking: () => 'add' }, l, seeded(1)))
    level = 3.15; s.leap(1); go(s, 1); expect(heard().sort()).toEqual(['land', 'level'])
    level = 2.25; s.leap(2); if (!calm) go(s, 0.1); s.stumble(); go(s, 1.4); expect(heard().at(-1)).toBe('thud')
    level = 3.1; s.leap(1); go(s, 1); expect(heard()).toEqual(['land'])
  })

  it.each([true, false])('Daily Mix: the flag once, and a rainbow only when flawless (%s)', flawless => {
    const been: boolean[] = [], ops: Op[] = ['add', 'sub', 'mul']
    const { s, heard } = listen(calm, l => new PathStrip({ ops, soFar: () => been }, l, seeded(1)))
    s.leap(1); go(s, 0.8)
    if (flawless) s.leap(2); else s.stumble()
    go(s, 1.4); s.leap(1); go(s, 4)
    // Without reduced motion the hop ashore is a landing too.
    expect(heard()).toEqual(['land', flawless ? 'land' : 'thud', 'land', ...(calm ? [] : ['land']), 'flag', ...(flawless ? ['rainbow'] : [])])
  })

  it('Review: cards land, a mastered one rings, a second miss goes to the floor, the lid shuts once', () => {
    const cards = ['add', 'sub', 'mul', 'div'].map(op => ({ op }))
    let i = 0, solved = 0, gold = false, again = false
    const { s, heard } = listen(calm, l => new BoxStrip({ card: () => cards[i] ?? null, turn: () => i, left: () => cards.length - i - 1, solved: () => solved, mastered: () => gold, again: () => again }, l, seeded(1)))
    const right = (g: boolean) => { gold = g; solved++; s.leap(1); i++; go(s, 1) }
    const miss = (a: boolean) => { again = a; gold = false; s.stumble(); go(s, 1.4); i++; go(s, 0.2) }
    right(false); expect(heard()).toEqual(['land'])
    right(true); expect(heard()).toEqual(['land', 'gold'])
    miss(true); expect(heard()).toEqual([])
    miss(false); go(s, 2.5)
    expect(heard()).toEqual(['floor', 'shut', 'nap'])
  })
})
