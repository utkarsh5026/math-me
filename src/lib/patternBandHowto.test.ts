import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { colOf, COLS, partsIn, tapResult, VOICES } from './patternBand'
import { BAND_HOWTO, BASS, BEAT, GRUMPY } from './patternBandHowto'

// The demos must never show something the real game wouldn't: every tap is
// checked with the Band's own tapResult, and only after the part has been shown.

describe("the Band's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(BAND_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(BAND_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of BAND_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('plays real parts: distinct pads on their own board, a grump that is not one of them', () => {
    for (const p of [BEAT, BASS, GRUMPY]) {
      expect(p.rows).toBe(VOICES[p.voice].lines.length)
      expect(new Set([...p.shown, ...p.grumps]).size).toBe(p.shown.length + p.grumps.length)
      expect([...p.shown, ...p.grumps].every(x => x >= 0 && x < p.rows * COLS)).toBe(true)
      expect(p.answer).toEqual(p.shown)
    }
    for (const p of [BEAT, GRUMPY]) {
      // A loop: the second half is the first half four beats later.
      const half = p.shown.filter(x => x % 8 < 4)
      expect(p.shown.filter(x => x % 8 >= 4).sort()).toEqual(half.map(x => x + 4).sort())
    }
    expect(BASS.shown.map(x => Math.floor(x / 8))).toEqual([3, 2, 1, 0])
    for (const st of BAND_HOWTO) expect(st.parts.length).toBeLessThanOrEqual(partsIn(0))
  })

  it('every new pad is one tap on that pad, legal by the game, while the pads are dark, and the last one brings the part back', () => {
    for (const st of BAND_HOWTO) {
      const part = st.parts.at(-1)!, shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.found.length === a.demo.found.length) { expect(b.demo.found).toEqual(a.demo.found); continue }
        const x = b.demo.found.at(-1)!
        expect(b.demo.found).toEqual([...a.demo.found, x])
        expect(b.taps).toBe(a.taps + 1)
        expect(b.hand).toBe(`pad${x}`)
        expect(a.demo.phase).toBe('recall')
        const clear = tapResult(part, a.demo.found, x) === 'clear'
        expect(tapResult(part, a.demo.found, x)).toBe(clear ? 'clear' : 'found')
        expect(b.demo.phase).toBe(clear ? 'lock' : 'recall')
      }
      for (const s of shots) if (s.demo.phase === 'lock') expect([...s.demo.found].sort()).toEqual([...part.answer].sort())
    }
  })

  it('the first step starts with its button, shows the part twice with the beat stepping along, and taps no pad', () => {
    const shots = replay(BAND_HOWTO[0]), shown = shots.filter(s => s.demo.phase === 'show')
    expect(BAND_HOWTO[0].button).toBe(true)
    expect(shots.find(s => s.taps === 1)!.hand).toBe('start')
    expect(shown.map(s => s.demo.col)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7])
    expect(new Set(shown.map(s => s.demo.look))).toEqual(new Set([0, 1]))
    expect(shots.at(-1)!.demo).toMatchObject({ phase: 'recall', found: [] })
  })

  it('the second step taps out of order, and every step but the first ends with the part in the song', () => {
    const end = replay(BAND_HOWTO[1]).at(-1)!.demo.found
    expect(end.map(colOf)).not.toEqual([...end.map(colOf)].sort())
    for (const st of BAND_HOWTO.slice(1)) expect(replay(st).at(-1)!.demo.phase).toBe('lock')
    expect(replay(BAND_HOWTO[3]).at(-1)!.demo.found).not.toContain(GRUMPY.grumps[0])
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of BAND_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => x.demo.phase === s.phase && [...x.demo.found].sort().join() === [...s.found].sort().join()), st.caption).toBe(true)
    }
  })
})
