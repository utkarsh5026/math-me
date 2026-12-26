import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { PARTS } from './untangleGroove'
import {
  backwards, bandKey, BAR_SLOTS, COLS, colOf, FIRST_SONG, makePart, makeSong, MAX_DRUMS, MAX_PADS, MIN_PADS, nextStart, ONE_LOOK_FROM, partSize, partsIn, rowOf,
  samePads, sheet, STARTS, tapResult, TRICK_LINE, TWIST_ORDER, TWISTS, VOICES, xpForRun, type Part, type Playing, type Trick, type Twist,
} from './patternBand'

// Independent model: every trick is checked straight from (line, beat) pairs written out by hand,
// never with the generator's own helpers.
const at = (x: number) => ({ line: Math.floor(x / 8), beat: x % 8 })
const key = (line: number, beat: number) => `${line}:${beat}`
const setOf = (pads: readonly number[]) => new Set(pads.map(x => key(at(x).line, at(x).beat)))
const eq = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(x => b.has(x))

function holds(p: Part): boolean {
  const all = setOf(p.shown), pts = p.shown.map(at)
  const move = (f: (l: number, b: number) => [number, number], pick = (b: number) => b < 4) => new Set(pts.filter(q => pick(q.beat)).map(q => key(...f(q.line, q.beat))))
  const second = new Set(pts.filter(q => q.beat >= 4).map(q => key(q.line, q.beat)))
  const again = move((l, b) => [l, b + 4])
  if (p.trick === 'loop') return eq(second, again)
  if (p.trick === 'almost') return second.size === again.size + 1 && [...again].every(x => second.has(x))
  if (p.trick === 'bounce') return eq(all, move((l, b) => [l, 7 - b], () => true))
  if (p.trick === 'answer') return eq(second, move((l, b) => [p.rows - 1 - l, b + 4]))
  // climb: one line at a time, turning only at the edges
  const lines = [...pts].sort((a, b) => a.beat - b.beat).map(q => q.line)
  return lines.every((l, i) => i === 0 || Math.abs(l - lines[i - 1]) === 1)
    && lines.every((l, i) => i < 2 || l - lines[i - 1] === lines[i - 1] - lines[i - 2] || lines[i - 1] === 0 || lines[i - 1] === p.rows - 1)
}

describe('Pattern, the Band: songs', () => {
  const songs = Array.from({ length: 12 }, (_, s) => s)

  it('deals drums, bass and then others, never the same player twice, and every part the size its place asks for', () => {
    const rng = seeded(7), seen = new Set<number>()
    for (const s of songs) for (let t = 0; t < 60; t++) {
      const song = makeSong(s, rng)
      expect(song).toHaveLength(partsIn(s))
      expect(song.slice(0, 2).map(p => VOICES[p.voice].id)).toEqual(['drums', 'bass'])
      expect(new Set(song.map(p => p.voice)).size).toBe(song.length)
      song.forEach((p, i) => {
        seen.add(p.voice)
        const size = `song ${s} part ${i}`
        expect(p.shown, size).toHaveLength(partSize(s, i))
        expect(new Set(p.shown).size, size).toBe(p.shown.length)
        expect(p.rows).toBe(VOICES[p.voice].lines.length)
        expect(p.shown.every(x => Number.isInteger(x) && x >= 0 && x < p.rows * COLS)).toBe(true)
        // in the order the beat meets them
        for (let k = 1; k < p.shown.length; k++) expect(at(p.shown[k]).beat).toBeGreaterThanOrEqual(at(p.shown[k - 1]).beat)
      })
    }
    expect(seen.size).toBe(VOICES.length)
  })

  it('hides the trick it names in every part, and deals all five', () => {
    const rng = seeded(11), seen = new Set<Trick>()
    for (const s of songs) for (let t = 0; t < 60; t++) for (const p of makeSong(s, rng)) { seen.add(p.trick); expect(holds(p), `${p.trick} ${p.shown}`).toBe(true) }
    expect(seen).toEqual(new Set(Object.keys(TRICK_LINE)))
  })

  it('keeps the drums on the beat, and a tune to one note at a time on at least two lines', () => {
    const rng = seeded(3)
    for (const s of songs) for (let t = 0; t < 60; t++) for (const p of makeSong(s, rng)) {
      if (p.voice === 0) {
        const pads = setOf(p.shown)
        for (const x of ['2:0', '1:2', '2:4', '1:6']) expect(pads.has(x)).toBe(true)
      } else {
        expect(new Set(p.shown.map(x => at(x).beat)).size).toBe(p.shown.length)
        expect(p.shown.some(x => at(x).beat === 0)).toBe(true)
        expect(new Set(p.shown.map(x => at(x).line)).size).toBeGreaterThan(1)
      }
    }
  })

  it('never shrinks a part from one song to the next, and tops out', () => {
    for (let i = 0; i < 5; i++) for (const s of songs) {
      expect(partSize(s + 1, i)).toBeGreaterThanOrEqual(partSize(s, i))
      expect(partSize(s, i)).toBeGreaterThanOrEqual(MIN_PADS)
      expect(partSize(s, i)).toBeLessThanOrEqual(i === 0 ? MAX_DRUMS : MAX_PADS)
    }
    expect([0, 1, 2].map(i => partSize(0, i))).toEqual([4, 4, 5])
    expect(partSize(50, 0)).toBe(MAX_DRUMS)
    expect(partSize(50, 4)).toBe(MAX_PADS)
    expect([0, 1, 3, 4, 9].map(partsIn)).toEqual([3, 4, 4, 5, 5])
  })

  it('is the same song for the same seed, and works with no seed', () => {
    expect(makeSong(6, seeded(5))).toEqual(makeSong(6, seeded(5)))
    expect(makeSong(0)).toHaveLength(3)
  })
})

describe('Pattern, the Band: twists', () => {
  const kinds = (song: Part[]) => song.map(p => p.twist).filter(t => t !== 'plain')

  it('brings in one new twist a song, always dealt in that song, and leaves the first song and the drums plain', () => {
    const rng = seeded(9)
    for (let t = 0; t < 200; t++) expect(kinds(makeSong(0, rng))).toEqual([])
    for (let s = 1; s <= TWIST_ORDER.length; s++) for (let t = 0; t < 100; t++) {
      const song = makeSong(s, rng)
      expect(kinds(song)).toContain(TWIST_ORDER[s - 1])
      expect(kinds(song).every(k => TWIST_ORDER.indexOf(k as (typeof TWIST_ORDER)[number]) < s)).toBe(true)
      expect(song[0].twist).toBe('plain')
    }
  })

  it('twists more parts as songs go on, and later songs mix all four', () => {
    const rng = seeded(2)
    const seen = new Set(Array.from({ length: 80 }, () => makeSong(7, rng)).flatMap(kinds))
    expect(seen).toEqual(new Set(TWIST_ORDER))
    expect(kinds(makeSong(2, rng))).toHaveLength(1)
    expect(kinds(makeSong(10, rng))).toHaveLength(4)
  })

  it('never asks for listening when the sound is off', () => {
    const rng = seeded(4)
    for (let s = 0; s < 12; s++) for (let t = 0; t < 60; t++) expect(kinds(makeSong(s, rng, false))).not.toContain('ears')
  })

  it('Backwards asks for the pads in reverse, which is never the same as they were shown; every other part asks for what it showed', () => {
    const rng = seeded(6)
    for (const twist of ['plain', ...TWIST_ORDER] as Twist[]) for (let v = 0; v < VOICES.length; v++) for (let k = MIN_PADS; k <= MAX_PADS; k++) for (let t = 0; t < 12; t++) {
      const p = makePart(rng, v, k, twist)
      const want = twist === 'back' ? new Set(p.shown.map(x => key(at(x).line, 7 - at(x).beat))) : setOf(p.shown)
      expect(eq(setOf(p.answer), want)).toBe(true)
      expect(samePads(p.shown, p.answer)).toBe(twist !== 'back')
    }
  })

  it('a grump stands on a pad that is not in the part, two of them on a big one', () => {
    const rng = seeded(8)
    for (let k = MIN_PADS; k <= MAX_PADS; k++) for (let t = 0; t < 40; t++) {
      const p = makePart(rng, 2, k, 'grump')
      expect(p.grumps).toHaveLength(k >= 6 ? 2 : 1)
      for (const g of p.grumps) { expect(p.shown).not.toContain(g); expect(g).toBeLessThan(p.rows * COLS) }
    }
    expect(makePart(rng, 2, 5, 'plain').grumps).toEqual([])
  })

  it('plays a part twice, but once for One look and in the late songs', () => {
    const rng = seeded(1)
    expect(makePart(rng, 1, 5, 'plain').looks).toBe(2)
    expect(makePart(rng, 1, 5, 'once').looks).toBe(1)
    expect(makePart(rng, 1, 8, 'plain', ONE_LOOK_FROM - 1).looks).toBe(2)
    expect(makePart(rng, 1, 8, 'plain', ONE_LOOK_FROM).looks).toBe(1)
    for (const t of TWIST_ORDER) expect(TWISTS[t].rule).toMatch(/\.$/)
  })
})

describe('Pattern, the Band: playing', () => {
  const p: Part = { voice: 1, rows: 4, shown: [24, 18, 12], answer: [24, 18, 12], grumps: [5], trick: 'climb', twist: 'grump', looks: 2 }

  it('finds pads in any order, ignores a repeat, clears on the last, and counts a grump as wrong', () => {
    expect(tapResult(p, [], 12)).toBe('found')
    expect(tapResult(p, [12], 12)).toBe('again')
    expect(tapResult(p, [12, 24], 18)).toBe('clear')
    expect(tapResult(p, [], 5)).toBe('wrong')
    expect(tapResult(p, [12], 0)).toBe('wrong')
  })

  it('reads lines and beats off a pad, and playing backwards twice changes nothing', () => {
    expect([rowOf(18), colOf(18)]).toEqual([2, 2])
    expect(backwards([24, 18])).toEqual([31, 21])
    expect(backwards(backwards(p.shown))).toEqual(p.shown)
    expect(samePads([1, 2], [2, 1])).toBe(true)
    expect(samePads([1, 2], [2])).toBe(false)
    expect(samePads([1, 2], [2, 3])).toBe(false)
  })

  /** What each beat of a bar plays, as pitches (or the drum's name). */
  const bar = (s: Playing, n: number) => Array.from({ length: COLS }, (_, c) => sheet(s, n * BAR_SLOTS + c * 2).map(x => x.hit ?? x.pitches[0]))
  const beat: Part = { voice: 0, rows: 3, shown: [16, 10], answer: [16, 10], grumps: [], trick: 'loop', twist: 'plain', looks: 2 }

  it('plays each pad on its own beat, the part while it is shown and then only the pads found of it', () => {
    const s: Playing = { locked: [beat], cur: p, from: 1, to: 3, found: [18] }
    const drums = ['kick', undefined, 'clap', undefined, undefined, undefined, undefined, undefined]
    const with_ = (notes: Record<number, number>) => drums.map((d, c) => [...(d ? [d] : []), ...(notes[c] ? [notes[c]] : [])])
    // Before the part is shown there is nothing found, so only the drums would play; here one pad is already known.
    expect(bar({ ...s, found: [] }, 0)).toEqual(with_({}))
    expect(bar(s, 1)).toEqual(with_({ 0: 33, 2: 36, 4: 40 }))
    expect(bar(s, 2)).toEqual(bar(s, 1))
    expect(bar(s, 3)).toEqual(with_({ 2: 36 }))
    expect(bar({ ...s, cur: null }, 3)).toEqual(with_({}))
    // Nothing falls between the beats.
    expect(sheet(s, BAR_SLOTS + 1)).toEqual([])
  })

  it('keeps the rest of the band softer while a new part is shown, and never plays the grump', () => {
    const s: Playing = { locked: [beat], cur: p, from: 1, to: 2, found: [] }
    const kick = (n: number) => sheet(s, n * BAR_SLOTS).find(x => x.hit === 'kick')!.loud
    expect(kick(1)).toBeLessThan(kick(2))
    expect(sheet(s, BAR_SLOTS + 2 * colOf(p.grumps[0]))).toEqual([])
  })

  it('gives every line of every player something the band can play, a different note on each', () => {
    for (const v of VOICES) {
      expect(v.lines.length).toBeGreaterThanOrEqual(3)
      for (const l of v.lines) { expect(PARTS).toContain(l.part); expect(!!l.hit || l.pitches.length > 0).toBe(true) }
      expect(new Set(v.lines.map(l => l.hit ?? l.pitches.join())).size).toBe(v.lines.length)
      // Up on the board is up in pitch.
      if (!v.lines[0].hit) for (let i = 1; i < v.lines.length; i++) expect(v.lines[i].pitches.at(-1)!).toBeLessThanOrEqual(v.lines[i - 1].pitches.at(-1)!)
    }
  })
})

describe('Pattern, the Band: starts and rewards', () => {
  it('starts further along on a harder start, with its own best', () => {
    for (let i = 1; i < STARTS.length; i++) expect(FIRST_SONG[STARTS[i]]).toBeGreaterThan(FIRST_SONG[STARTS[i - 1]])
    expect(bandKey('Tough')).toBe('pattern:band:Tough')
  })

  it('pays only for parts brought back, more for more pads and harder starts', () => {
    for (const s of STARTS) expect(xpForRun(s, 0, 0)).toBe(0)
    expect(xpForRun('Warm-up', 3, 13)).toBe(18)
    expect(xpForRun('Warm-up', 4, 20)).toBeGreaterThan(xpForRun('Warm-up', 3, 13))
    for (let i = 1; i < STARTS.length; i++) expect(xpForRun(STARTS[i], 3, 13)).toBeGreaterThan(xpForRun(STARTS[i - 1], 3, 13))
  })

  it('suggests the next start only once a run has gone past where it begins', () => {
    expect(nextStart('Warm-up', 2)).toBeNull()
    expect(nextStart('Warm-up', 3)).toBe('Normal')
    expect(nextStart('Normal', 3)).toBeNull()
    expect(nextStart('Normal', 4)).toBe('Tough')
    expect(nextStart('Tough', 40)).toBeNull()
  })
})
