import { int, pick, shuffle, type Rng } from '../lib/rng'
import type { Hit } from '../lib/untangleGroove'

/**
 * The rules of Pattern's three lab versions, with no drawing or sound in them:
 * what each one shows, what has to be tapped back, and how it gets harder.
 * All three are Pattern at heart: something lights up, goes dark, and you
 * bring it back from memory, helped by the shape it hides.
 */

/** Where a run starts, so a strong player skips the easy rounds. */
export const STARTS = ['Warm-up', 'Normal', 'Tough'] as const
export type Start = (typeof STARTS)[number]
export const HEARTS = 3

// ------------------------------------------------------------ Band

/** Beats in a bar: the board's columns. */
export const COLS = 8

/** One line of the board: a drum, or the pitches it plays (MIDI). */
export interface Line { hit?: Hit; part: VoicePart; pitches: readonly number[]; len: number; loud: number }
type VoicePart = 'drums' | 'claps' | 'hi-hat' | 'bass' | 'keys' | 'marimba' | 'bells' | 'flute' | 'singers' | 'congas' | 'guitar'
/** A player in the band. Its lines go from the top of the board down, high notes on top. */
export interface Voice { id: string; name: string; lines: readonly Line[] }

const tune = (part: VoicePart, len: number, loud: number, ...rows: (number | readonly number[])[]): Line[] =>
  rows.map(p => ({ part, len, loud, pitches: typeof p === 'number' ? [p] : p }))

/** Everything pitched is in A minor pentatonic over a C–F–Am feel, so any pattern the game deals sounds good with any other. */
export const VOICES: readonly Voice[] = [
  { id: 'drums', name: 'Drums', lines: [
    { part: 'hi-hat', hit: 'open', pitches: [], len: 1, loud: 0.9 },
    { part: 'claps', hit: 'clap', pitches: [], len: 1, loud: 1 },
    { part: 'drums', hit: 'kick', pitches: [], len: 1, loud: 1 },
  ] },
  { id: 'bass', name: 'Bass', lines: tune('bass', 2, 0.95, 43, 40, 36, 33) },
  { id: 'marimba', name: 'Marimba', lines: tune('marimba', 2, 1, 76, 72, 69, 67) },
  { id: 'keys', name: 'Keys', lines: tune('keys', 3, 0.85, [60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64]) },
  { id: 'bells', name: 'Bells', lines: tune('bells', 3, 0.9, 88, 84, 81, 79, 76) },
  { id: 'singers', name: 'Singers', lines: tune('singers', 2, 1, [72, 76], [69, 72], [67, 72]) },
  { id: 'flute', name: 'Flute', lines: tune('flute', 2, 0.9, 81, 79, 76, 74, 72) },
  { id: 'guitar', name: 'Guitar', lines: tune('guitar', 1, 1, [67, 72, 76], [64, 69, 72], [60, 64, 69]) },
]
const voice = (id: string) => VOICES.findIndex(v => v.id === id)

/** The shape a part hides: the idea that turns eight pads into three or four. */
export type Trick = 'loop' | 'almost' | 'bounce' | 'answer' | 'climb'
export const TRICK_LINE: Record<Trick, string> = {
  loop: 'The second half was the first half again.',
  almost: 'The second half was the first half again, plus one.',
  bounce: 'It read the same forwards and backwards.',
  answer: 'The second half was the first half upside down.',
  climb: 'It walked up and down the lines, one step at a time.',
}

/** What is different about a part, from the second song on. */
export type Twist = 'plain' | 'grump' | 'once' | 'back' | 'ears'
export const TWISTS: Record<Exclude<Twist, 'plain'>, { name: string; rule: string }> = {
  grump: { name: 'Grump on stage', rule: 'A grumpy pad lights up too. Leave it out.' },
  once: { name: 'One look', rule: 'It plays only once.' },
  back: { name: 'Backwards', rule: 'Tap it back in reverse: the last beat comes first.' },
  ears: { name: 'Ears only', rule: "The pads stay dark. Listen for the note, watch the beat." },
}
const TWIST_ORDER = ['grump', 'once', 'back', 'ears'] as const

/** One part of a song. Pads are numbered line · COLS + beat. */
export interface Part {
  voice: number; rows: number
  /** What lights up, and what has to be tapped back (the same, except Backwards). */
  shown: number[]; answer: number[]
  /** Pads that light up but don't belong. */
  grumps: number[]
  trick: Trick; twist: Twist
}

const cell = (row: number, col: number) => row * COLS + col
export const rowOf = (x: number) => Math.floor(x / COLS)
export const colOf = (x: number) => x % COLS
/** The same pads played backwards: the last beat becomes the first. */
export const backwards = (pads: readonly number[]) => pads.map(x => cell(rowOf(x), COLS - 1 - colOf(x)))
const inOrder = (pads: readonly number[]) => [...pads].sort((a, b) => colOf(a) - colOf(b) || a - b)

/** A drum part of k pads: kick on the first beat and a clap on the third, always, so it grooves. The second half repeats the first, plus one hat if k is odd. */
function drums(rng: Rng, k: number): { pads: number[]; trick: Trick } {
  const base = [cell(2, 0), cell(1, 2)]
  const more = shuffle(rng, [cell(0, 1), cell(0, 3), cell(0, 0), cell(0, 2), cell(2, 3), cell(2, 1)])
  const half = [...base, ...more].slice(0, Math.floor(k / 2)), pads = [...half, ...half.map(x => x + COLS / 2)]
  if (k % 2 === 0) return { pads, trick: 'loop' }
  const extra = pick(rng, [4, 5, 6, 7].map(c => cell(0, c)).filter(x => !pads.includes(x)))
  return { pads: [...pads, extra], trick: 'almost' }
}

/** A tune of k pads, at most one on each beat, always starting on the first. */
function melody(rng: Rng, rows: number, k: number): { pads: number[]; trick: Trick } {
  const row = () => int(rng, 0, rows - 1)
  const trick: Trick = k % 2 ? pick(rng, k >= 5 ? ['almost', 'climb'] : ['climb', 'almost']) : pick(rng, ['loop', 'bounce', 'answer', 'climb'])
  if (trick === 'climb') {
    const cols = [0, ...shuffle(rng, [1, 2, 3, 4, 5, 6, 7]).slice(0, k - 1)].sort((a, b) => a - b)
    let r = row(), d = r === 0 ? 1 : r === rows - 1 ? -1 : pick(rng, [1, -1])
    return { trick, pads: cols.map(c => { const x = cell(r, c); if (r + d < 0 || r + d >= rows) d = -d; r += d; return x }) }
  }
  const h = Math.floor(k / 2), cols = [0, ...shuffle(rng, [1, 2, 3]).slice(0, h - 1)].sort((a, b) => a - b)
  // At least two different lines, or there is nothing to remember.
  let rs = cols.map(row)
  if (h > 1 && new Set(rs).size === 1) rs = rs.map((r, i) => (i ? r : (r + int(rng, 1, rows - 1)) % rows))
  const first = cols.map((c, i) => cell(rs[i], c))
  if (trick === 'bounce') return { trick, pads: [...first, ...backwards(first)] }
  if (trick === 'answer') {
    const second = first.map(x => cell(rows - 1 - rowOf(x), colOf(x) + COLS / 2))
    // A tune on the middle line only is its own mirror: then it is simply a loop.
    return { trick: second.every((x, i) => x === first[i] + COLS / 2) ? 'loop' : trick, pads: [...first, ...second] }
  }
  const pads = [...first, ...first.map(x => x + COLS / 2)]
  if (trick === 'almost') pads.push(cell(row(), pick(rng, [4, 5, 6, 7].filter(c => !pads.some(x => colOf(x) === c)))))
  return { trick, pads }
}

/** Songs already behind you when a run starts here. */
export const songAt = (s: Start) => ({ 'Warm-up': 0, Normal: 2, Tough: 5 })[s]
/** Pads in the part at `i` of song `song` (both from 0): 4 to begin with, 8 at most, 10 for the drums. */
export const partSize = (song: number, i: number) => Math.min(i === 0 ? 10 : 8, 4 + Math.floor((song * 2) / 3) + (i >= 2 ? 1 : 0) + (i >= 4 ? 1 : 0))
export const PARTS_IN = (song: number) => (song === 0 ? 3 : song < 4 ? 4 : 5)

/** A song: drums, bass, then two or three more players, each with a pattern of its own. */
export function makeSong(song: number, rng: Rng = Math.random): Part[] {
  const others = shuffle(rng, VOICES.map((_, i) => i).filter(i => i !== voice('drums') && i !== voice('bass')))
  const cast = [voice('drums'), voice('bass'), ...others].slice(0, PARTS_IN(song))
  // Each song brings in one new twist, and later songs mix the ones you know.
  const known = TWIST_ORDER.slice(0, song), fresh = known[known.length - 1]
  const count = Math.min(cast.length - 1, Math.ceil(song / 2))
  const spots = new Set(shuffle(rng, cast.map((_, i) => i).slice(1)).slice(0, count))
  let first = true
  return cast.map((v, i) => {
    let twist: Twist = 'plain'
    if (spots.has(i)) { twist = first && song <= TWIST_ORDER.length ? fresh : pick(rng, known); first = false }
    return makePart(rng, v, partSize(song, i), twist)
  })
}

export function makePart(rng: Rng, v: number, k: number, twist: Twist): Part {
  const rows = VOICES[v].lines.length
  let made = VOICES[v].id === 'drums' ? drums(rng, k) : melody(rng, rows, k)
  // Backwards on a tune that reads the same both ways would be no twist at all.
  for (let t = 0; twist === 'back' && t < 50 && sameSet(made.pads, backwards(made.pads)); t++) made = melody(rng, rows, k)
  const shown = inOrder(made.pads)
  const free = Array.from({ length: rows * COLS }, (_, x) => x).filter(x => !shown.includes(x))
  return {
    voice: v, rows, shown, trick: made.trick, twist,
    answer: inOrder(twist === 'back' ? backwards(shown) : shown),
    grumps: twist === 'grump' ? shuffle(rng, free).slice(0, k >= 6 ? 2 : 1) : [],
  }
}
export const sameSet = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every(x => b.includes(x))

// ------------------------------------------------------------ River

/** Stones across the river. */
export const WIDE = 5
export type Water = 'calm' | 'mist' | 'current' | 'back'
export const WATERS: Record<Water, { name: string; rule: string }> = {
  calm: { name: 'Calm', rule: 'The path lights up. Hop it from memory.' },
  mist: { name: 'Mist', rule: 'The stones light one at a time, and each goes out as the next one lights.' },
  current: { name: 'Current', rule: 'When the lights go out, rows with an arrow drift one stone that way.' },
  back: { name: 'There and back', rule: 'Fetch the gem, then hop the same stones home.' },
}
export interface River {
  water: Water; rows: number
  /** The lit stone in each row, from the near bank to the far one, before anything drifts. */
  path: number[]
  /** How far each row drifts once the lights go out: −1, 0 or 1. */
  drift: number[]
  /** Gems for each stone. */
  worth: number
}

/** Where the safe stone of a row is by the time you hop. */
export const safeAt = (r: River, row: number) => r.path[row] + r.drift[row]
/** Rows in the river at step `i` of a run; a wild one is one row longer. */
export const riverRows = (i: number, wild: boolean) => Math.min(9, 4 + Math.floor(i / 2) + (wild ? 1 : 0))
export const riverAt = (s: Start) => ({ 'Warm-up': 0, Normal: 3, Tough: 6 })[s]
/** How long the whole path stays lit, in ms. */
export const riverMs = (rows: number) => 700 + 260 * rows
/** In mist, how long each stone is lit. */
export const MIST_MS = 520

export function makeRiver(rng: Rng, i: number, water: Water, wild: boolean): River {
  const rows = riverRows(i, wild), path = [int(rng, 0, WIDE - 1)]
  while (path.length < rows) {
    const at = path[path.length - 1], straight = path.length > 1 && path[path.length - 2] === at
    path.push(pick(rng, [-2, -1, -1, 0, 1, 1, 2].filter(d => at + d >= 0 && at + d < WIDE && !(d === 0 && straight)).map(d => at + d)))
  }
  const drift = path.map(() => 0)
  if (water === 'current') for (const r of shuffle(rng, path.map((_, k) => k)).slice(0, Math.max(2, Math.floor(rows / 2))))
    drift[r] = pick(rng, [-1, 1].filter(d => path[r] + d >= 0 && path[r] + d < WIDE))
  return { water, rows, path, drift, worth: wild ? 2 : 1 }
}

/** The two rivers on offer after crossing number `i`: a steady one, and a longer one with something odd about it that pays double. */
export function makeFork(rng: Rng, i: number): [River, River] {
  const odd: Water[] = i < 2 ? ['mist'] : i < 3 ? ['current'] : ['mist', 'current', 'back']
  return [makeRiver(rng, i, i >= 5 ? pick(rng, ['calm', 'mist']) : 'calm', false), makeRiver(rng, i, pick(rng, odd), true)]
}

// ------------------------------------------------------------ Wings

export type Creature = 'butterfly' | 'puffer' | 'flower'
export const CREATURES: Record<Creature, { name: string; rule: string; done: string }> = {
  butterfly: { name: 'Butterfly', rule: 'One wing lights up. Paint the other wing to match, like a mirror.', done: 'The wings match, so it can fly.' },
  puffer: { name: 'Puffer', rule: 'The top half lights up. Paint the bottom half to match, flipped over.', done: 'Top and bottom match, so it can swim.' },
  flower: { name: 'Flower', rule: 'One petal lights up. Paint the other three, a quarter turn each.', done: 'One petal, turned three times, is the whole flower.' },
}
/** A creature on a w×h grid. Spots are numbered row · w + column. */
export interface Wing {
  kind: Creature; w: number; h: number
  /** The spots that light up, and the ones to paint. */
  shown: number[]; answer: number[]
  /** The other way round: the right wing or the bottom half is the one that lights. */
  swap: boolean
  /** From round 6 the spots light in two groups, one after the other; before that there is one group. */
  flashes: number[][]
  hue: number
}
export const wingAt = (s: Start) => ({ 'Warm-up': 0, Normal: 4, Tough: 9 })[s]
export const wingMs = (k: number, i: number) => Math.round((800 + 230 * k) * Math.max(0.6, 1 - 0.03 * i))

/** A quarter turn clockwise on an n×n grid. */
const quarter = (x: number, n: number) => (x % n) * n + (n - 1 - Math.floor(x / n))
const flipAcross = (x: number, w: number) => Math.floor(x / w) * w + (w - 1 - (x % w))
const flipDown = (x: number, w: number, h: number) => (h - 1 - Math.floor(x / w)) * w + (x % w)

export function wingKind(rng: Rng, i: number): Creature {
  return i < 2 ? 'butterfly' : i === 2 ? 'puffer' : i === 3 ? 'flower' : pick(rng, ['butterfly', 'puffer', 'flower'])
}
export function makeWing(rng: Rng, i: number, kind: Creature = wingKind(rng, i)): Wing {
  const hue = int(rng, 0, 7), big = i >= 6
  let w = 6, h = 6, shown: number[], answer: number[], swap = false
  if (kind === 'flower') {
    // One 3×3 petal: 2 to 6 of its 9 spots.
    const k = Math.min(6, 2 + Math.floor(i / 3)), petal = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => r * w + c))
    shown = shuffle(rng, petal).slice(0, k)
    const once = shown.map(x => quarter(x, w)), twice = once.map(x => quarter(x, w))
    answer = [...once, ...twice, ...twice.map(x => quarter(x, w))]
  } else {
    const k = Math.min(10, 3 + Math.floor(i / 2)), long = big ? 6 : 5, deep = big ? 4 : 3
    w = kind === 'butterfly' ? deep * 2 : long; h = kind === 'butterfly' ? long : deep * 2
    swap = i >= 4 && rng() < 0.5
    const half = Array.from({ length: w * h }, (_, x) => x).filter(x => (kind === 'butterfly' ? (x % w < deep) : (Math.floor(x / w) < deep)) !== swap)
    shown = shuffle(rng, half).slice(0, k)
    answer = shown.map(x => (kind === 'butterfly' ? flipAcross(x, w) : flipDown(x, w, h)))
  }
  const cut = i >= 5 && shown.length >= 4 ? Math.ceil(shown.length / 2) : shown.length
  return { kind, w, h, shown, answer, swap, hue, flashes: [shown.slice(0, cut), shown.slice(cut)].filter(f => f.length) }
}
