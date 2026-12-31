import { beforeEach, describe, expect, it, vi } from 'vitest'

interface Note { freq: number; at: number; dur: number; type: string; vol: number; to?: number }
const h = vi.hoisted(() => ({ notes: [] as Note[], hisses: 0, on: true }))
vi.mock('./sound', () => ({ on: () => h.on }))
vi.mock('./audio', () => {
  const tone = (freq: number, at: number, dur: number, type: string, vol: number, to?: number) => { h.notes.push({ freq, at, dur, type, vol, to }) }
  return { tone, boom: (f: number, at: number, dur: number, vol: number, to: number) => tone(f, at, dur, 'boom', vol, to), hiss: () => { h.hisses++ } }
})
import { climb, digit, drillSound, RINGS, type Cue, type Place } from './drillSound'

const PLACES: Place[] = ['track', 'cliff', 'garden', 'lake', 'box']
const CUES: Cue[] = ['land', 'thud', 'level', 'passed', 'overtaken', 'pop', 'chute', 'flag', 'rainbow', 'gold', 'floor', 'shut', 'nap']
const play = (go: () => void) => { h.notes = []; h.hisses = 0; go(); return h.notes }
/** Every C is home. */
const home = (f: number) => { const o = Math.log2(f / 523.25); return Math.abs(o - Math.round(o)) < 0.01 }
beforeEach(() => { h.on = true })

describe('the drills’ sounds', () => {
  it('a right answer climbs with the streak, up to a ceiling', () => {
    for (let n = 2; n <= 12; n++) expect(climb(n)).toBeGreaterThan(climb(n - 1))
    expect(climb(40)).toBe(climb(12))
    expect(climb(0)).toBe(climb(1))
    // Never shrill: the top note stays under 2 kHz.
    expect(climb(12)).toBeLessThan(2000)
  })

  it.each(PLACES)('%s: a new multiplier rolls, and only a fast answer gets the spark', place => {
    const s = drillSound(place), count = (run: number, fast: boolean) => play(() => s.right(run, fast)).length
    for (const run of [3, 6, 10]) expect(count(run, false)).toBeGreaterThan(count(run + 1, false))
    expect(count(4, true)).toBe(count(4, false) + 1)
  })

  it.each(PLACES)('%s: a miss is lower than any right answer, and a broken streak falls once more', place => {
    const s = drillSound(place)
    const small = [...play(() => s.miss(false))], big = [...play(() => s.miss(true))]
    // The last note, without its overtones.
    const last = big.filter(n => n.at >= 0.28).reduce((a, b) => (b.freq < a.freq ? b : a))
    expect(big.length).toBeGreaterThan(small.length)
    expect(last.freq).toBeLessThan(climb(1))
    expect(home(last.freq) || home(last.freq / 0.62)).toBe(true)
  })

  it('every place plays every cue, and a hotter streak lands harder', () => {
    for (const place of PLACES) {
      const s = drillSound(place)
      for (const c of CUES) { const n = play(() => s.cue(c, 3)); expect(n.length + h.hisses, `${place} ${c}`).toBeGreaterThan(0) }
      expect(play(() => s.cue('land', 10))[0].vol).toBeGreaterThan(play(() => s.cue('land'))[0].vol)
    }
  })

  it('each ending comes to rest on home', () => {
    const at: Partial<Record<Cue, Place>> = { chute: 'cliff', flag: 'lake', shut: 'box' }
    for (const c of RINGS) {
      const n = play(() => drillSound(at[c]!).cue(c)), end = Math.max(...n.map(x => x.at))
      expect(n.some(x => Math.abs(x.at - end) < 1e-9 && home(x.freq)), c).toBe(true)
    }
  })

  it('a key of the keypad is much quieter than an answer', () => {
    const key = play(digit)[0].vol
    for (const place of PLACES) expect(key * 3).toBeLessThan(Math.max(...play(() => drillSound(place).right(1, false)).map(n => n.vol)))
  })

  it('says nothing with the sound off', () => {
    h.on = false
    const s = drillSound('lake')
    expect(play(() => { s.right(3, true); s.miss(true); s.cue('flag'); digit() })).toEqual([])
    expect(h.hisses).toBe(0)
  })
})
