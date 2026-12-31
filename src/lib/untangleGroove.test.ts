import { describe, expect, it } from 'vitest'
import { MOST, TOP } from './untangleFree'
import { BAR, chordAt, CHORDS, HALF, notesAt, PARTS, pitch, rung, SONG, type Note } from './untangleGroove'

const white = (m: number) => [0, 2, 4, 5, 7, 9, 11].includes(m % 12)
const song = Array.from({ length: SONG * BAR }, (_, slot) => ({ slot, notes: notesAt(slot) }))
const of = (part: string) => song.flatMap(({ slot, notes }) => notes.filter(n => n.part === part).map((n): Note & { slot: number } => ({ ...n, slot })))

describe('untangle free play: the groove', () => {
  it('has one part for every ball the board holds, starting with drums, bass and keys', () => {
    expect(PARTS.length).toBe(MOST)
    expect(PARTS.slice(0, 3)).toEqual(['drums', 'bass', 'keys'])
    expect(CHORDS.length).toBe(SONG)
  })
  it('stays on the white keys, in a range every part can play', () => {
    for (const { notes } of song) for (const n of notes) {
      expect(n.loud).toBeGreaterThan(0)
      expect(n.loud).toBeLessThanOrEqual(1.1)
      expect(n.len).toBeGreaterThanOrEqual(1)
      expect(!!n.hit).toBe(n.pitches.length === 0)
      for (const m of n.pitches) { expect(white(m)).toBe(true); expect(m).toBeGreaterThanOrEqual(n.part === 'bass' ? 33 : 48); expect(m).toBeLessThanOrEqual(n.part === 'bass' ? 57 : 100) }
    }
  })
  it('gives every part something to play in each half of the song', () => {
    for (const p of PARTS) for (const half of [0, 1]) expect(of(p).some(n => Math.floor(n.slot / BAR / HALF) === half)).toBe(true)
  })
  it('keeps the beat: a kick on every one, a snare on two and four, and a fill at the end of each half', () => {
    const drums = of('drums'), at = (bar: number, s: number, hit: string) => drums.some(n => n.slot === bar * BAR + s && n.hit === hit)
    for (let bar = 0; bar < SONG; bar++) {
      expect(at(bar, 0, 'kick')).toBe(true)
      expect(at(bar, 4, 'snare')).toBe(true)
      expect(at(bar, 12, bar % HALF === HALF - 1 ? 'tom' : 'snare')).toBe(true)
    }
    for (const bar of [0, HALF]) expect(at(bar, 0, 'crash')).toBe(true)
  })
  it('walks the bass from the root of each chord to the next', () => {
    const bass = of('bass')
    for (let bar = 0; bar < SONG; bar++) {
      expect(bass.find(n => n.slot === bar * BAR)!.pitches).toEqual([CHORDS[bar].root])
      const step = CHORDS[(bar + 1) % SONG].root - bass.find(n => n.slot === bar * BAR + 14)!.pitches[0]
      expect([1, 2]).toContain(step)
    }
  })
  it('never lets a flute note run into the next one, and loops without a seam', () => {
    const flute = of('flute')
    for (let i = 1; i < flute.length; i++) expect(flute[i - 1].slot + flute[i - 1].len).toBeLessThanOrEqual(flute[i].slot)
    for (const slot of [0, 5, 130]) expect(notesAt(slot + SONG * BAR)).toEqual(notesAt(slot))
    expect(chordAt(SONG * BAR + 3)).toBe(CHORDS[0])
  })
  it("gives the player's own notes a scale that always fits and always climbs", () => {
    for (let s = 0; s <= TOP; s++) { expect([0, 2, 4, 7, 9]).toContain(pitch(s) % 12); expect(pitch(s + 1)).toBeGreaterThan(pitch(s)) }
    expect(pitch(-1)).toBe(57)
    for (const c of CHORDS) for (let k = 0; k < 9; k++) { expect(white(rung(c, k))).toBe(true); expect(rung(c, k + 1)).toBeGreaterThan(rung(c, k)) }
  })
})
