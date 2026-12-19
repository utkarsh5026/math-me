import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  BELL_HZ, COUNT_IN, DOWNBEATS, FREE_SLIPS, generate, grooveLine, judge, LEVELS, levelKey, loopAt, MAX_LOOPS, noteAt, SLIP_TEXT, SPEC, SPOT_MS, stars, STEPS,
  stepMs, windowMs, xpFor, type Groove,
} from './chime'

// A hand-made groove for the judging tests: 120 BPM, so a step is exactly 250 ms.
const G: Groove = { level: 'Easy', bells: 3, bpm: 120, notes: [{ step: 0, bell: 0 }, { step: 3, bell: 2 }, { step: 4, bell: 1 }, { step: 6, bell: 0 }] }

describe('Chime timing', () => {
  it('a step is an eighth note, and the window is generous but under half a step', () => {
    expect(stepMs(120)).toBe(250)
    expect(stepMs(60)).toBe(500)
    expect(windowMs(60)).toBe(150) // capped at 150 ms
    expect(windowMs(120)).toBe(112.5) // 45% of 250 ms
    for (const l of LEVELS) {
      const { bpm } = SPEC[l]
      expect(windowMs(bpm)).toBeGreaterThanOrEqual(100)
      expect(windowMs(bpm) * 2).toBeLessThan(stepMs(bpm)) // two neighbouring steps' windows never overlap
    }
    expect(COUNT_IN).toBe(STEPS)
    expect(BELL_HZ).toHaveLength(5)
  })
})

describe('Chime grooves', () => {
  it('every level deals grooves that keep its promises', () => {
    for (const level of LEVELS) {
      const sp = SPEC[level]
      for (let seed = 1; seed <= 400; seed++) {
        const g = generate(level, seeded(seed))
        expect(g.level).toBe(level)
        expect(g.bells).toBe(sp.bells)
        expect(g.bpm).toBe(sp.bpm)
        const n = g.notes.length
        expect(n).toBeGreaterThanOrEqual(sp.notes[0])
        expect(n).toBeLessThanOrEqual(sp.notes[1])
        const steps = g.notes.map(x => x.step)
        // Distinct steps in order, inside the bar, starting on the first beat.
        expect(steps).toEqual([...new Set(steps)].sort((a, b) => a - b))
        expect(steps.every(s => Number.isInteger(s) && s >= 0 && s < STEPS)).toBe(true)
        expect(steps[0]).toBe(0)
        // Every bell rings at least once, and no other bell appears.
        const bells = new Set(g.notes.map(x => x.bell))
        expect(bells.size).toBe(sp.bells)
        expect([...bells].every(b => b >= 0 && b < sp.bells)).toBe(true)
        // Notes between the beats: none on Learn, at least the level's minimum above it.
        const off = steps.filter(s => s % 2 === 1).length
        if (sp.offbeats === 0) expect(off).toBe(0)
        else expect(off).toBeGreaterThanOrEqual(sp.offbeats)
      }
    }
  })

  it('a fixed seed gives a fixed groove, and different seeds give different ones', () => {
    expect(generate('Hard', seeded(7))).toEqual(generate('Hard', seeded(7)))
    const seen = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generate('Easy', seeded(i + 1)).notes)))
    expect(seen.size).toBeGreaterThan(30)
  })

  it('uses Math.random by default', () => {
    const g = generate('Learn')
    expect(g.notes[0].step).toBe(0)
  })

  it('finds the note on a step', () => {
    expect(noteAt(G, 3)).toBe(1)
    expect(noteAt(G, 1)).toBe(-1)
  })

  it('describes the groove in words', () => {
    expect(grooveLine(G)).toBe('4 notes on 3 bells, 2 on the big beats, 1 between the beats.')
    expect(grooveLine({ ...G, notes: [{ step: 0, bell: 0 }, { step: 2, bell: 1 }] })).toBe('2 notes on 3 bells, 1 on the big beats.')
    expect(DOWNBEATS).toEqual([0, 4])
  })
})

describe('Chime judging', () => {
  it('locks a right bell on its beat, spot on or just inside the window', () => {
    expect(judge(G, [], 0, 0)).toEqual({ k: 'lock', note: 0, spot: true })
    expect(judge(G, [], 2, 3 * 250 + SPOT_MS)).toEqual({ k: 'lock', note: 1, spot: true })
    expect(judge(G, [], 2, 3 * 250 + 100)).toEqual({ k: 'lock', note: 1, spot: false })
    // Loop 2 and loop 3 count the same way: step 4 of loop 3 is 2·8 + 4 steps in.
    expect(judge(G, [], 1, (2 * STEPS + 4) * 250 - 90)).toEqual({ k: 'lock', note: 2, spot: false })
    // A tap a hair before loop 1 starts still belongs to its first beat.
    expect(judge(G, [], 0, -60)).toEqual({ k: 'lock', note: 0, spot: false })
  })

  it('a locked note is free to tap again', () => {
    expect(judge(G, [1], 2, 3 * 250)).toEqual({ k: 'again', note: 1 })
    expect(judge(G, [1], 0, 3 * 250)).toEqual({ k: 'again', note: 1 }) // any bell: it is already playing
  })

  it('slips: off the beat, no note, or the wrong bell', () => {
    expect(judge(G, [], 0, 120)).toEqual({ k: 'slip', why: 'late' }) // 120 ms after step 0, window 112.5
    expect(judge(G, [], 2, 3 * 250 - 120)).toEqual({ k: 'slip', why: 'early' })
    expect(judge(G, [], 0, 1 * 250)).toEqual({ k: 'slip', why: 'empty' })
    expect(judge(G, [], 1, 3 * 250)).toEqual({ k: 'slip', why: 'bell' })
    expect(Object.keys(SLIP_TEXT).sort()).toEqual(['bell', 'early', 'empty', 'late'])
  })

  it('taps before your first loop or after your last only ring', () => {
    expect(judge(G, [], 0, -200)).toEqual({ k: 'out' })
    expect(judge(G, [], 0, MAX_LOOPS * STEPS * 250)).toEqual({ k: 'out' })
    expect(judge(G, [], 0, (MAX_LOOPS * STEPS - 1) * 250)).toEqual({ k: 'slip', why: 'empty' }) // the last step still counts
  })

  it('says which loop a time falls in', () => {
    expect(loopAt(G, 0)).toBe(0)
    expect(loopAt(G, -50)).toBe(0)
    expect(loopAt(G, 7 * 250)).toBe(0)
    expect(loopAt(G, 8 * 250 - 50)).toBe(1) // nearest step is loop 2's first
    expect(loopAt(G, 20 * 250)).toBe(2)
    expect(loopAt(G, 40 * 250)).toBe(MAX_LOOPS - 1)
  })

  it('a whole groove locks by playing every note on its beat, in any loop', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const level of LEVELS) {
        const g = generate(level, seeded(seed)), ms = stepMs(g.bpm)
        const locked: number[] = []
        // Lock the downbeats in loop 1, the rest in loop 2.
        const order = [...g.notes.keys()].sort((a, b) => Number(g.notes[b].step % 4 === 0) - Number(g.notes[a].step % 4 === 0))
        for (const i of order) {
          const loop = g.notes[i].step % 4 === 0 ? 0 : 1
          const r = judge(g, locked, g.notes[i].bell, (loop * STEPS + g.notes[i].step) * ms)
          expect(r).toEqual({ k: 'lock', note: i, spot: true })
          locked.push(i)
        }
        expect([...locked].sort((a, b) => a - b)).toEqual([...g.notes.keys()])
      }
    }
  })
})

describe('Chime scoring', () => {
  it('stars by the loop the last note locked in, one off for too many slips', () => {
    expect(stars(null, 0)).toBe(0)
    expect(stars(0, 0)).toBe(3)
    expect(stars(0, FREE_SLIPS)).toBe(3)
    expect(stars(0, FREE_SLIPS + 1)).toBe(2)
    expect(stars(1, 0)).toBe(2)
    expect(stars(2, 0)).toBe(1)
    expect(stars(2, 9)).toBe(1) // never below 1
  })

  it('XP follows the shared puzzle rule, and a groove that never locked earns none', () => {
    expect(xpFor('Learn', 0)).toBe(0)
    expect(xpFor('Learn', 1)).toBe(30)
    expect(xpFor('Easy', 2)).toBe(50)
    expect(xpFor('Hard', 3)).toBe(90)
  })

  it('keys bests by level', () => {
    expect(levelKey('Hard')).toBe('chime:Hard')
  })
})
