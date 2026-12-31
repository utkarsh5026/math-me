import { int, pick, shuffle, type Rng } from './rng'
import type { Note } from './untangleGroove'

/**
 * Pattern's Band: a memory game where every pattern you bring back is a part
 * of a song. The board is one bar of music: eight beats from left to right,
 * and a line for each drum or pitch, high notes on top. A part plays and
 * lights its pads as the beat sweeps past; tap it back, in any order, and it
 * keeps playing while the next part goes on top. Three wrong pads end the run.
 *
 * The idea to discover is structure. No part is scattered at random; each one
 * hides a trick that makes it half as much to remember:
 * - a **loop**: the second half is the first half again;
 * - **almost** a loop: the first half again, plus one pad;
 * - a **bounce**: it reads the same forwards and backwards;
 * - an **answer**: the second half is the first half upside down;
 * - a **climb**: it walks up and down the lines one step at a time.
 *
 * From the second song on, some parts come with a twist (see TWISTS). Any part
 * can be brought back, so there are no impossible boards.
 */

/** Beats in a bar: the board's columns. */
export const COLS = 8
export const HEARTS = 3

/** One line of the board: what it plays when the beat reaches a pad on it. */
export type Line = Note
/** A player in the band, with its lines from the top of the board down. */
export interface Voice { id: string; name: string; lines: readonly Line[] }

const drum = (part: Note['part'], hit: Note['hit'], loud: number): Line => ({ part, hit, pitches: [], len: 1, loud })
const tune = (part: Note['part'], len: number, loud: number, ...rows: (readonly number[])[]): Line[] => rows.map(pitches => ({ part, len, loud, pitches }))

/** Pitches are MIDI notes. Single notes are all A minor pentatonic and the chords share it, so any two parts the game deals sound right together. */
export const VOICES: readonly Voice[] = [
  { id: 'drums', name: 'Drums', lines: [drum('hi-hat', 'open', 0.9), drum('claps', 'clap', 1), drum('drums', 'kick', 1)] },
  { id: 'bass', name: 'Bass', lines: tune('bass', 2, 0.95, [43], [40], [36], [33]) },
  { id: 'marimba', name: 'Marimba', lines: tune('marimba', 2, 1, [76], [72], [69], [67]) },
  { id: 'keys', name: 'Keys', lines: tune('keys', 3, 0.85, [60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64]) },
  { id: 'bells', name: 'Bells', lines: tune('bells', 3, 0.9, [88], [84], [81], [79], [76]) },
  { id: 'singers', name: 'Singers', lines: tune('singers', 2, 1, [72, 76], [69, 72], [67, 72]) },
  { id: 'flute', name: 'Flute', lines: tune('flute', 2, 0.9, [81], [79], [76], [74], [72]) },
  { id: 'guitar', name: 'Guitar', lines: tune('guitar', 1, 1, [67, 72, 76], [64, 69, 72], [60, 64, 69]) },
]
const DRUMS = 0, BASS = 1

export type Trick = 'loop' | 'almost' | 'bounce' | 'answer' | 'climb'
/** The trick a part hid, said once it has been brought back or missed. */
export const TRICK_LINE: Record<Trick, string> = {
  loop: 'The second half was the first half again.',
  almost: 'The second half was the first half again, plus one.',
  bounce: 'It read the same forwards and backwards.',
  answer: 'The second half was the first half upside down.',
  climb: 'It walked up and down the lines, one step at a time.',
}

export type Twist = 'plain' | 'grump' | 'once' | 'back' | 'ears'
export const TWISTS: Record<Exclude<Twist, 'plain'>, { name: string; rule: string }> = {
  grump: { name: 'Grump on stage', rule: 'A grumpy pad lights up too. Leave it out.' },
  once: { name: 'One look', rule: 'It plays only once.' },
  back: { name: 'Backwards', rule: 'Tap it back in reverse: the last beat comes first.' },
  ears: { name: 'Ears only', rule: 'The pads stay dark. Listen for the note, watch the beat.' },
}
/** The order twists turn up in: one new one a song, from the second song. */
export const TWIST_ORDER = ['grump', 'once', 'back', 'ears'] as const

/** One part of a song. Pads are numbered line · COLS + beat. */
export interface Part {
  /** Its player, in VOICES, and how many lines the board has for it. */
  voice: number; rows: number
  /** The pads that light up, and the ones to tap back: the same, except Backwards. Both in the order the beat meets them. */
  shown: number[]; answer: number[]
  /** Pads that light up but don't belong. */
  grumps: number[]
  trick: Trick; twist: Twist
  /** How many times it plays before you tap. */
  looks: number
}

const cell = (row: number, col: number) => row * COLS + col
export const rowOf = (x: number) => Math.floor(x / COLS)
export const colOf = (x: number) => x % COLS
/** The same pads played backwards: the last beat becomes the first. */
export const backwards = (pads: readonly number[]) => pads.map(x => cell(rowOf(x), COLS - 1 - colOf(x)))
export const samePads = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every(x => b.includes(x))
const inOrder = (pads: readonly number[]) => [...pads].sort((a, b) => colOf(a) - colOf(b) || a - b)
const HALF = COLS / 2

type Made = { pads: number[]; trick: Trick }

/** A drum part of k pads: always a kick on beat 1 and a clap on beat 3, so it grooves, and a second half that repeats the first, plus one hat if k is odd. */
function drums(rng: Rng, k: number): Made {
  const more = shuffle(rng, [cell(0, 1), cell(0, 3), cell(0, 0), cell(0, 2), cell(2, 3), cell(2, 1)])
  const half = [cell(2, 0), cell(1, 2), ...more].slice(0, Math.floor(k / 2)), pads = [...half, ...half.map(x => x + HALF)]
  if (k % 2 === 0) return { pads, trick: 'loop' }
  return { pads: [...pads, pick(rng, [4, 5, 6, 7].map(c => cell(0, c)).filter(x => !pads.includes(x)))], trick: 'almost' }
}

/** A tune of k pads, at most one on each beat, always starting on the first. */
function melody(rng: Rng, rows: number, k: number): Made {
  const trick = pick<Trick>(rng, k % 2 ? ['almost', 'climb'] : ['loop', 'bounce', 'answer', 'climb'])
  if (trick === 'climb') {
    const cols = [0, ...shuffle(rng, [1, 2, 3, 4, 5, 6, 7]).slice(0, k - 1)].sort((a, b) => a - b)
    let r = int(rng, 0, rows - 1), d = r === 0 ? 1 : r === rows - 1 ? -1 : pick(rng, [1, -1])
    return { trick, pads: cols.map(c => { const x = cell(r, c); if (r + d < 0 || r + d >= rows) d = -d; r += d; return x }) }
  }
  const cols = [0, ...shuffle(rng, [1, 2, 3]).slice(0, Math.floor(k / 2) - 1)].sort((a, b) => a - b)
  let lines = cols.map(() => int(rng, 0, rows - 1))
  // At least two different lines, or there is nothing to remember.
  if (new Set(lines).size === 1) lines = lines.map((r, i) => (i ? r : (r + int(rng, 1, rows - 1)) % rows))
  const first = cols.map((c, i) => cell(lines[i], c)), again = first.map(x => x + HALF)
  if (trick === 'bounce') return { trick, pads: [...first, ...backwards(first)] }
  if (trick === 'answer') return { trick, pads: [...first, ...first.map(x => cell(rows - 1 - rowOf(x), colOf(x) + HALF))] }
  if (trick === 'loop') return { trick, pads: [...first, ...again] }
  const free = [4, 5, 6, 7].filter(c => !again.some(x => colOf(x) === c))
  return { trick, pads: [...first, ...again, cell(int(rng, 0, rows - 1), pick(rng, free))] }
}

/** Fewest and most pads in a part; the drums go up to MAX_DRUMS, since two can fall on one beat. */
export const MIN_PADS = 4, MAX_PADS = 8, MAX_DRUMS = 10
/** Pads in the part at `i` of song `song` (both from 0). */
export const partSize = (song: number, i: number) => Math.min(i === 0 ? MAX_DRUMS : MAX_PADS, MIN_PADS + Math.floor((song * 2) / 3) + (i >= 2 ? 1 : 0) + (i >= 4 ? 1 : 0))
export const partsIn = (song: number) => (song === 0 ? 3 : song < 4 ? 4 : 5)
/** From this song on every part plays once: the sizes have stopped growing, so the looks shrink. */
export const ONE_LOOK_FROM = 8

/** A part of k pads for a player. */
export function makePart(rng: Rng, voice: number, k: number, twist: Twist, song = 0): Part {
  const rows = VOICES[voice].lines.length, deal = () => (voice === DRUMS ? drums(rng, k) : melody(rng, rows, k))
  let made = deal()
  // Backwards on a tune that reads the same both ways would be no twist at all.
  while (twist === 'back' && samePads(made.pads, backwards(made.pads))) made = deal()
  const shown = inOrder(made.pads)
  const free = Array.from({ length: rows * COLS }, (_, x) => x).filter(x => !shown.includes(x))
  return {
    voice, rows, shown, trick: made.trick, twist,
    answer: inOrder(twist === 'back' ? backwards(shown) : shown),
    grumps: twist === 'grump' ? shuffle(rng, free).slice(0, k >= 6 ? 2 : 1) : [],
    looks: twist === 'once' || song >= ONE_LOOK_FROM ? 1 : 2,
  }
}

/** A song: drums, bass, then more players, no two the same. With `ears` false (the sound is off) no part has to be told by ear. */
export function makeSong(song: number, rng: Rng = Math.random, ears = true): Part[] {
  const cast = [DRUMS, BASS, ...shuffle(rng, VOICES.map((_, i) => i).slice(2))].slice(0, partsIn(song))
  const known = TWIST_ORDER.slice(0, song).filter(t => ears || t !== 'ears')
  // The song's new twist comes first; the rest are drawn from the ones already met. The drums stay plain, to settle in.
  const twisted = shuffle(rng, cast.map((_, i) => i).slice(1)).slice(0, Math.ceil(song / 2))
  return cast.map((v, i) => {
    const t = twisted.indexOf(i)
    return makePart(rng, v, partSize(song, i), t < 0 ? 'plain' : t === 0 && song <= known.length ? known[known.length - 1] : pick(rng, known), song)
  })
}

export type Tap = 'found' | 'again' | 'clear' | 'wrong'
/** What a tap on a pad does, given the pads already found: finds one, repeats one (ignored), brings the whole part back, or costs a heart. */
export function tapResult(p: Part, found: readonly number[], pad: number): Tap {
  if (!p.answer.includes(pad)) return 'wrong'
  if (found.includes(pad)) return 'again'
  return found.length + 1 === p.answer.length ? 'clear' : 'found'
}

/** Slots of the groove in a bar (a sixteenth each); a beat of the board is two of them. */
export const BAR_SLOTS = COLS * 2

/** What is on stage right now, for the loop to play. */
export interface Playing {
  /** Parts already in the song. */
  locked: readonly Part[]
  /** The part being learned, and the bars it is shown in: from `from` up to, not including, `to`. */
  cur: Part | null; from: number; to: number
  found: readonly number[]
}
/** The notes that start in a slot: the song so far, softer while a new part is shown, plus that part, then plus the pads found of it. */
export function sheet({ locked, cur, from, to, found }: Playing, slot: number): Note[] {
  if (slot % 2) return []
  const bar = Math.floor(slot / BAR_SLOTS), col = (slot % BAR_SLOTS) / 2, showing = cur !== null && bar >= from && bar < to, out: Note[] = []
  const add = (p: Part, pads: readonly number[], soft: number) => {
    for (const x of pads) if (colOf(x) === col) { const l = VOICES[p.voice].lines[rowOf(x)]; out.push({ ...l, loud: l.loud * soft }) }
  }
  for (const p of locked) add(p, p.answer, showing ? 0.45 : 0.8)
  if (cur) add(cur, showing ? cur.shown : found, 1)
  return out
}

/** Where a run begins, so a strong player skips the easy songs. Each keeps a best of its own. */
export const STARTS = ['Warm-up', 'Normal', 'Tough'] as const
export type Start = (typeof STARTS)[number]
/** The song a run opens on, counting from 0. */
export const FIRST_SONG: Record<Start, number> = { 'Warm-up': 0, Normal: 2, Tough: 5 }

const START_XP: Record<Start, number> = { 'Warm-up': 0, Normal: 10, Tough: 20 }
/** XP for a run: nothing if no part was brought back, else 5, one for each pad in the parts that were, and the start's bonus. */
export const xpForRun = (start: Start, parts: number, pads: number) => (parts === 0 ? 0 : 5 + pads + START_XP[start])
/** The session tag and best-score key (most parts in one run) for a start. */
export const bandKey = (start: Start) => `pattern:band:${start}`
/** The start to suggest after finishing `songs` songs in a run, if the player has outgrown theirs. */
export function nextStart(start: Start, songs: number): Start | null {
  const next = STARTS[STARTS.indexOf(start) + 1]
  return next && FIRST_SONG[start] + songs > FIRST_SONG[next] ? next : null
}
