import { int, shuffle, type Rng } from './rng'

/**
 * Beat Tables (Training): answers ride down three lanes on a beat, and you tap
 * the lane with the right answer as its row reaches the line. Each track is a
 * times table or a set of number bonds, and every 8 rows it speeds up.
 *
 * The rules, all here with no UI:
 * - A row arrives on every second beat, after a four-beat count-in.
 * - A tap belongs to the nearest open row within GOOD_MS of the line (after
 *   allowing for the player's audio lag). On the right lane it is Perfect
 *   within PERFECT_MS and Good otherwise; on a wrong lane it is a miss. The
 *   first tap in a row's window decides it, so mashing lanes can't win.
 * - A row that slides past the line untouched is a miss. A miss breaks the run.
 * - A tap with no row near the line does nothing.
 * - The two wrong answers are near the right one (a table step, one or ten
 *   away), so the lane can't be picked by size alone.
 *
 * The beat itself is scheduled on the audio clock (sfx's beat clock), and the
 * page's frame loop reads positions from these times.
 */

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

export type TrackId = 'x2' | 'x5' | 'x10' | 'b10' | 'x3' | 'x4' | 'x6' | 'b20' | 'x7' | 'x8' | 'x9' | 'mix'
export interface Track { id: TrackId; label: string; level: Level; kind: 'times' | 'bonds'; tables: number[] }

/** Times tables use the factors 1 to MAX_FACTOR; bonds make 10 or 20. */
export const MAX_FACTOR = 10

const T = (id: TrackId, label: string, level: Level, kind: Track['kind'], tables: number[]): Track => ({ id, label, level, kind, tables })
export const TRACKS: readonly Track[] = [
  T('x2', '× 2', 'Learn', 'times', [2]), T('x5', '× 5', 'Learn', 'times', [5]), T('x10', '× 10', 'Learn', 'times', [10]), T('b10', 'Bonds to 10', 'Learn', 'bonds', [10]),
  T('x3', '× 3', 'Easy', 'times', [3]), T('x4', '× 4', 'Easy', 'times', [4]), T('x6', '× 6', 'Easy', 'times', [6]), T('b20', 'Bonds to 20', 'Easy', 'bonds', [20]),
  T('x7', '× 7', 'Hard', 'times', [7]), T('x8', '× 8', 'Hard', 'times', [8]), T('x9', '× 9', 'Hard', 'times', [9]), T('mix', '× 6 to 9', 'Hard', 'times', [6, 7, 8, 9]),
]
export const trackById = (id: TrackId) => TRACKS.find(t => t.id === id)!
export const tracksFor = (level: Level) => TRACKS.filter(t => t.level === level)

/** Starting tempo by level, in beats per minute. */
export const BPM0: Record<Level, number> = { Learn: 84, Easy: 92, Hard: 100 }
/** Rows in a track. */
export const ROWS = 24
/** Beats of count-in before the first row reaches the line. */
export const COUNT_IN = 4
/** A row reaches the line on every second beat. */
export const BEATS_PER_ROW = 2
/** The track speeds up after every this many rows... */
export const SPEED_EVERY = 8
/** ...by this many beats per minute. */
export const BPM_STEP = 8
/** A tap this close to the line (ms) is Perfect... */
export const PERFECT_MS = 55
/** ...and this close is Good. Further away, it belongs to no row. */
export const GOOD_MS = 140
/** How many beats a row is on screen before it reaches the line. */
export const LEAD_BEATS = 4
export const LANES = 3

export interface Row {
  /** The sum shown in the question card. */
  q: string
  /** The two numbers in the sum: factors (a × b) or the known part and the total (a + ? = b). */
  a: number
  b: number
  /** The right answer. */
  answer: number
  /** The three answers, by lane. */
  opts: number[]
  /** The lane holding the right answer. */
  lane: number
}

/** The right answer to a row, worked out from its two numbers. */
export const solve = (kind: Track['kind'], a: number, b: number) => (kind === 'times' ? a * b : b - a)

/** Wrong answers close to the right one: a table step either side, then one and ten away. */
function near(kind: Track['kind'], a: number, b: number, answer: number): number[] {
  const out = kind === 'times' ? [answer + b, answer - b, answer + 1, answer - 1, answer + 10, answer - 10] : [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, a]
  return [...new Set(out.filter(n => n >= 0 && n !== answer))]
}

/** A track's rows. The same fact never comes twice in a row. */
export function makeTrack(id: TrackId, rng: Rng = Math.random, rows = ROWS): Row[] {
  const t = trackById(id)
  const out: Row[] = []
  let last = ''
  while (out.length < rows) {
    let a: number, b: number, q: string
    if (t.kind === 'bonds') { b = t.tables[0]; a = int(rng, 0, b); q = `${a} + ? = ${b}` }
    else { b = t.tables[int(rng, 0, t.tables.length - 1)]; a = int(rng, 1, MAX_FACTOR); q = `${a} × ${b}` }
    if (q === last) continue
    last = q
    const answer = solve(t.kind, a, b)
    const wrong = shuffle(rng, near(t.kind, a, b, answer)).slice(0, LANES - 1)
    const opts = shuffle(rng, [answer, ...wrong])
    out.push({ q, a, b, answer, opts, lane: opts.indexOf(answer) })
  }
  return out
}

/** The tempo for a row: the level's start, plus BPM_STEP after every SPEED_EVERY rows. */
export const bpmFor = (level: Level, row: number) => BPM0[level] + BPM_STEP * Math.floor(Math.max(0, row) / SPEED_EVERY)
export const beatMs = (bpm: number) => 60000 / bpm

/**
 * When every beat falls, in ms from the first count-in tick. The count-in is at
 * the starting tempo; each later beat takes the tempo of the row it leads to,
 * so the two beats up to a row's hit are at that row's tempo.
 * Runs two beats past the last row so the beat carries on to the end.
 */
export function beatTimes(level: Level, rows = ROWS): number[] {
  const out = [0]
  const total = COUNT_IN + rows * BEATS_PER_ROW + 2
  for (let b = 1; b <= total; b++) out.push(out[b - 1] + beatMs(bpmFor(level, Math.ceil((b - COUNT_IN) / BEATS_PER_ROW))))
  return out
}

/** The beat index on which row `i` reaches the line. */
export const rowBeat = (i: number) => COUNT_IN + i * BEATS_PER_ROW
/** Whether a beat (counted from the first count-in tick) is the first of a bar of four. */
export const isDownbeat = (beat: number) => beat < COUNT_IN ? beat === 0 : (beat - COUNT_IN) % 4 === 0
/** Whether the track speeds up right after this beat: it is the hit of the last row before a new tempo. */
export const isSpeedUp = (beat: number, rows = ROWS) => {
  const k = beat - COUNT_IN + BEATS_PER_ROW
  return k > BEATS_PER_ROW && k < rows * BEATS_PER_ROW && k % (SPEED_EVERY * BEATS_PER_ROW) === 0
}

/** How far down the stage row `i` is at time `t`: 0 at the top, 1 on the line, past 1 below it. */
export function rowY(level: Level, hit: number, i: number, t: number) {
  return 1 - (hit - t) / (LEAD_BEATS * beatMs(bpmFor(level, i)))
}

export type Mark = 'open' | 'perfect' | 'good' | 'miss'
export type Tap =
  | { k: 'none' }
  | { k: 'hit'; row: number; grade: 'perfect' | 'good'; off: number }
  | { k: 'wrong'; row: number; off: number }

/**
 * Judges a tap on `lane` at time `t` (ms from the first tick, with the lag
 * already taken off). `hits` are the times rows reach the line.
 */
export function judge(rows: readonly Row[], hits: readonly number[], marks: readonly Mark[], lane: number, t: number): Tap {
  let pick = -1, gap = Infinity
  for (let i = 0; i < rows.length; i++) {
    if (marks[i] !== 'open') continue
    const d = Math.abs(t - hits[i])
    if (d <= GOOD_MS && d < gap) { pick = i; gap = d }
  }
  if (pick < 0) return { k: 'none' }
  const off = t - hits[pick]
  if (rows[pick].lane !== lane) return { k: 'wrong', row: pick, off }
  return { k: 'hit', row: pick, grade: gap <= PERFECT_MS ? 'perfect' : 'good', off }
}

/** The open rows that have slid past the line by more than GOOD_MS at time `t`. */
export const slidPast = (hits: readonly number[], marks: readonly Mark[], t: number) =>
  hits.map((h, i) => (marks[i] === 'open' && t - h > GOOD_MS ? i : -1)).filter(i => i >= 0)

/** Stars by right answers out of the track's rows: 95% for 3, 80% for 2, 60% for 1. */
export function stars(right: number, rows = ROWS): 0 | 1 | 2 | 3 {
  if (right * 100 >= 95 * rows) return 3
  if (right * 100 >= 80 * rows) return 2
  if (right * 100 >= 60 * rows) return 1
  return 0
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Hard: 40 }
/** XP: 2 per Good, 3 per Perfect, plus the level's bonus once you earn a star and 20 more for three stars. */
export function xpFor(level: Level, perfect: number, good: number) {
  const s = stars(perfect + good)
  return 3 * perfect + 2 * good + (s ? LEVEL_XP[level] : 0) + (s === 3 ? 20 : 0)
}

/** The longest run of right answers in a list of marks. */
export function bestRun(marks: readonly Mark[]) {
  let run = 0, best = 0
  for (const m of marks) { run = m === 'perfect' || m === 'good' ? run + 1 : m === 'miss' ? 0 : run; best = Math.max(best, run) }
  return best
}

export const levelKey = (id: TrackId) => `beat:${id}`

// ---------- audio lag ----------

/** The lag allowance, in ms, is kept between 0 and MAX_LAG. */
export const MAX_LAG = 250
/** Tune the beat: ticks played, their spacing, and the fewest taps that give a reading. */
export const TUNE_TICKS = 8
export const TUNE_GAP = 600
export const TUNE_MIN_TAPS = 4
/** A tap further than this from every tick isn't counted as tapping along. */
export const TUNE_REACH = 300

/** The tick a tap at time `t` belongs to, as its offset (tap minus tick), or null if it is too far from every tick. */
export function tapOffset(ticks: readonly number[], t: number): number | null {
  let best: number | null = null
  for (const c of ticks) if (best === null || Math.abs(t - c) < Math.abs(best)) best = t - c
  return best !== null && Math.abs(best) <= TUNE_REACH ? best : null
}

/** The lag to allow for: the middle of the offsets (so one stray tap doesn't move it), kept in 0 to MAX_LAG. Null with too few taps. */
export function lagFrom(offsets: readonly number[]): number | null {
  if (offsets.length < TUNE_MIN_TAPS) return null
  const s = [...offsets].sort((a, b) => a - b)
  const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
  return Math.max(0, Math.min(MAX_LAG, Math.round(m)))
}

// ---------- the tune ----------

/** An original 16-note tune in C major pentatonic (MIDI notes). Each right answer plays the next note. */
export const TUNE = [72, 76, 79, 76, 74, 72, 69, 72, 76, 79, 81, 79, 76, 74, 72, 79] as const
export const tuneNote = (n: number) => TUNE[((n % TUNE.length) + TUNE.length) % TUNE.length]
