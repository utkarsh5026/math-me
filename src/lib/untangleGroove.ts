/**
 * The groove in Untangle's free play, written down: a slow, swinging beat for
 * a band of up to fourteen, where every ball on the board is one player. Three
 * balls are drums, bass and keys, already a groove; each ball added brings the
 * next instrument in, and one popped takes its instrument away.
 *
 * This file is the sheet music only, with no sound in it: `notesAt` says which
 * notes start in a given slot (a sixteenth of a bar). untangleMusic.ts plays
 * them. Every pitch is a white key, so whatever the player adds on top, always
 * from C D E G A, fits.
 *
 * The song is 16 bars long and loops: eight of the verse, eight of the bridge,
 * each ending in a drum fill.
 */

export const BPM = 92
/** Slots in a bar, bars in half the song, and bars in all of it. */
export const BAR = 16, HALF = 8, SONG = 16
/** Every second slot comes this late, as a share of a slot: the swing. */
export const SWING = 0.22

/** The players, in the order balls bring them in. */
export const PARTS = ['drums', 'bass', 'keys', 'hi-hat', 'marimba', 'guitar', 'claps', 'flute', 'congas', 'strings', 'bells', 'singers', 'shaker', 'brass'] as const
export type Part = (typeof PARTS)[number]

export type Hit = 'kick' | 'snare' | 'tom' | 'crash' | 'hat' | 'open' | 'clap' | 'rim' | 'shake' | 'conga' | 'slap'
/** One note: who plays it, what it is (a drum, or MIDI pitches played together), how long in slots, and how loud from 0 to 1. */
export interface Note { part: Part; hit?: Hit; pitches: readonly number[]; len: number; loud: number }

/** A chord: its bass note, and the four notes above. */
export interface Chord { root: number; notes: readonly number[] }
const Dm: Chord = { root: 38, notes: [53, 57, 60, 64] }, G: Chord = { root: 43, notes: [53, 57, 59, 64] }, C: Chord = { root: 36, notes: [52, 55, 59, 62] }
const Am: Chord = { root: 45, notes: [55, 59, 60, 64] }, F: Chord = { root: 41, notes: [57, 60, 64, 67] }, Em: Chord = { root: 40, notes: [55, 59, 62, 64] }
/** One chord a bar. */
export const CHORDS: readonly Chord[] = [Dm, G, C, Am, Dm, G, C, Am, F, Em, Dm, G, F, Em, Am, G]
export const chordAt = (slot: number) => CHORDS[Math.floor(slot / BAR) % SONG]

/** C major pentatonic from C4: step 0 is C4, step 5 is C5. */
export const pitch = (step: number) => 60 + 12 * Math.floor(step / 5) + [0, 2, 4, 7, 9][((step % 5) + 5) % 5]
/** The notes of a chord going on up in octaves, for a strum: rung 0 is its lowest note an octave up. */
export const rung = (c: Chord, k: number) => c.notes[k % 4] + 12 * (1 + Math.floor(k / 4))
/** The white key just under a note: how the bass walks into the next bar. */
const under = (m: number) => ([1, 3, 6, 8, 10].includes((m + 10) % 12) ? m - 1 : m - 2)

/** A tune as [slot, step, length], slots counted from the start of its half. */
type Tune = readonly (readonly [number, number, number])[]
const RIFF: Tune = [[0, 7, 2], [3, 5, 2], [6, 6, 2], [10, 5, 1], [11, 4, 2], [14, 5, 2], [18, 3, 2], [22, 4, 2], [24, 5, 2], [27, 7, 1], [28, 6, 3]]
const VERSE: Tune = [[0, 7, 6], [6, 8, 2], [8, 9, 8], [20, 8, 4], [24, 7, 8], [32, 5, 6], [38, 6, 2], [40, 7, 8], [52, 4, 10], [64, 7, 6], [70, 8, 2], [72, 9, 8], [80, 10, 8], [88, 9, 4], [92, 8, 4], [96, 7, 14]]
const BRIDGE: Tune = [[0, 9, 14], [16, 8, 10], [26, 7, 4], [32, 6, 8], [40, 7, 6], [48, 8, 12], [64, 9, 10], [74, 10, 6], [80, 8, 14], [96, 7, 6], [102, 6, 2], [104, 5, 12]]

const has = (at: number, ...slots: number[]) => slots.includes(at)

/** Every note that starts in this slot, all fourteen parts. The band leaves out the ones nobody on the board plays. */
export function notesAt(slot: number): Note[] {
  const s = slot % BAR, bar = Math.floor(slot / BAR) % SONG, half = bar % HALF, bridge = bar >= HALF, fill = half === HALF - 1, odd = bar % 2 === 1
  const chord = CHORDS[bar], next = CHORDS[(bar + 1) % SONG], inHalf = half * BAR + s
  const out: Note[] = []
  const hit = (part: Part, h: Hit, loud: number, len = 1) => { out.push({ part, hit: h, pitches: [], len, loud }) }
  const play = (part: Part, pitches: readonly number[], len: number, loud: number) => { out.push({ part, pitches, len, loud }) }

  // Drums: kick and snare with ghost notes in between, a crash to open each half and a fill to close it.
  if (inHalf === 0) hit('drums', 'crash', 0.5, 8)
  if (has(s, 0, 10) || s === (bridge ? 6 : 7) || (odd && s === 13 && !fill)) hit('drums', 'kick', s ? 0.85 : 1)
  if (s === 4 || (s === 12 && !fill)) hit('drums', 'snare', 1)
  if (has(s, 9, 15) && !fill) hit('drums', 'snare', 0.22)
  if (fill && s >= 11) hit('drums', s % 2 ? 'snare' : 'tom', 0.45 + (s - 11) * 0.12)

  // Bass: root, fifth and octave, then a step up into the next chord.
  if (s === 0) play('bass', [chord.root], 5, 1)
  if (s === 3 && bridge) play('bass', [chord.root], 2, 0.6)
  if (s === 6) play('bass', [chord.root + (odd ? 12 : 7)], 1, 0.75)
  if (s === 7) play('bass', [chord.root + 12], 2, 0.8)
  if (s === 10) play('bass', [chord.root], 3, 0.95)
  if (s === 14) play('bass', [under(next.root)], 2, 0.8)

  // Keys: warm chords that push ahead of the beat.
  if (s === 0) play('keys', chord.notes, 6, 0.9)
  if (s === (bridge ? 6 : 7)) play('keys', chord.notes, 2, 0.6)
  if (s === 10) play('keys', chord.notes, 5, 0.75)

  if (s % 2 === 0 || (odd && s === 11)) { if (s === 14 && odd) hit('hi-hat', 'open', 0.8, 2); else hit('hi-hat', 'hat', s % 4 === 2 ? 1 : 0.5) }
  for (const [at, step, len] of RIFF) if ((half % 2) * BAR + s === at) play('marimba', [pitch(step - (bridge ? 2 : 0))], len, at % 4 ? 0.75 : 1)
  if (has(s, 2, 6, 10, 14) || (odd && s === 15)) play('guitar', chord.notes.slice(1).map(m => m + 12), 1, s % 8 === 6 ? 1 : 0.7)
  if (has(s, 4, 12)) hit('claps', 'clap', 1)
  if (has(s, 3, 6, 10)) hit('claps', 'rim', 0.6)
  for (const [at, step, len] of bridge ? BRIDGE : VERSE) if (inHalf === at) play('flute', [pitch(step)], len, 0.9)
  if (has(s, 12, 14) || (bridge && s === 3)) hit('congas', 'conga', s === 14 ? 1 : 0.8)
  if (has(s, 4, 7)) hit('congas', 'slap', 0.7)
  if (s === 0) play('strings', chord.notes.slice(1).map(m => m + 12), BAR, bridge ? 1 : 0.7)
  if (s % 3 === 0 && s < 15) play('bells', [rung(chord, (s / 3 + bar) % 4) + 12], 3, s ? 0.6 : 0.9)
  if (bridge ? s === 0 : has(s, 6, 14) && odd) play('singers', chord.notes.slice(1).map(m => m + 12), bridge ? 13 : 1, 1)
  hit('shaker', 'shake', s % 4 === 0 ? 0.55 : s % 2 ? 0.35 : 1)
  if (half % 4 === 3 && has(s, 3, 6, 8)) play('brass', chord.notes.map(m => m + 12), s === 8 ? 4 : 1, s === 8 ? 1 : 0.8)
  return out
}
