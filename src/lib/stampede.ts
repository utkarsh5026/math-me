import { apply, type Gate, type OpKind } from './gateRunner'
import { pick, shuffle, type Rng } from './rng'

/**
 * Stampede, Gate Runner's main game: one long road instead of a single short
 * track. The rules and the dealing; how it runs and looks is in
 * src/components/stampedeShow.ts.
 *
 * A road is a chain of stretches. Ten Pis set off on each one, through rows of
 * three gates (stay in your lane or step one sideways, as in Gate Runner), and
 * a boss waits at the end who takes `boss` Pis to beat.
 *
 * Between rows live picky monsters. Each only likes some crowds: even ones,
 * fives, threes, or ones small enough not to wake it. A crowd it likes, and it
 * joins you and does the work of FRIEND Pis at the boss. Any other crowd, and
 * it eats half. So the biggest crowd is often the wrong crowd, and the question
 * at a gate is no longer "which is more?" but "which number do I need?".
 *
 * What's left after a boss rides the bus (SEATS of them). When a crowd falls
 * short of a boss the bus makes up the difference; when it can't, the run is
 * over. Every stretch starts from the same ten, so every boss on the road can
 * be beaten, whatever happened before it.
 */

export const START = 10
export const SEATS = 40
/** Riders at the start of a run, so a first mistake isn't the last. */
export const FIRST_RIDERS = 10
/** What a happy monster is worth at the boss. */
export const FRIEND = 10

export type Taste = 'even' | 'fives' | 'threes' | 'small'
export interface Monster { taste: Taste; /** 'small': the biggest crowd that doesn't wake it. */ max?: number }
/** A row of gates, and the monster waiting behind it. */
export interface Row { gates: readonly [Gate, Gate, Gate]; monster?: Monster }
export interface Stretch { no: number; rows: readonly Row[]; boss: number; best: number }

export const likes = (m: Monster, n: number): boolean =>
  m.taste === 'even' ? n % 2 === 0 : m.taste === 'fives' ? n % 5 === 0 : m.taste === 'threes' ? n % 3 === 0 : n <= m.max!

/** What the monster's sign says. */
export const signOf = (m: Monster) => (m.taste === 'even' ? 'EVEN' : m.taste === 'fives' ? '5s' : m.taste === 'threes' ? '3s' : `max ${m.max}`)
/** Their names, for the banner when one first turns up. */
export const NAMES: Record<Taste, string> = { even: 'Twosie', fives: 'Star', threes: 'Trio', small: 'Dozy' }
/** The same in words, for the cards and screen readers. */
export const wants = (m: Monster) =>
  m.taste === 'even' ? 'an even crowd' : m.taste === 'fives' ? 'a crowd in fives' : m.taste === 'threes' ? 'a crowd in threes' : `${m.max} or fewer`

/** Where a crowd stands: before row `r`, in `lane`, `n` strong with `friends` monsters along. */
export interface Spot { r: number; lane: number; n: number; friends: number }
export const begin = (): Spot => ({ r: 0, lane: 1, n: START, friends: 0 })
/** What a crowd is worth at the boss. */
export const power = (s: Spot) => (s.n <= 0 ? 0 : s.n + s.friends * FRIEND)
export const canStep = (from: number, to: number) => to >= 0 && to <= 2 && Math.abs(from - to) <= 1
export const lanesFrom = (lane: number) => [0, 1, 2].filter(j => canStep(lane, j))

export interface Step { spot: Spot; /** The crowd after the gate, before the monster. */ gate: number; happy: boolean | null }

/** One row run in lane `j`: the gate, then the monster behind it. */
export function step(st: Stretch, s: Spot, j: number): Step {
  const row = st.rows[s.r], n = apply(s.n, row.gates[j])
  if (n <= 0 || !row.monster) return { spot: { r: s.r + 1, lane: j, n, friends: s.friends }, gate: n, happy: null }
  const happy = likes(row.monster, n)
  return { spot: { r: s.r + 1, lane: j, n: happy ? n : Math.floor(n / 2), friends: s.friends + (happy ? 1 : 0) }, gate: n, happy }
}

/** Every route from a spot, tried: the most it can be worth at the boss, and one way there. */
export function bestFrom(st: Stretch, s: Spot): { best: number; path: number[] } {
  if (s.n <= 0) return { best: 0, path: [] }
  if (s.r === st.rows.length) return { best: power(s), path: [] }
  let out = { best: -1, path: [] as number[] }
  for (const j of lanesFrom(s.lane)) {
    const b = bestFrom(st, step(st, s, j).spot)
    if (b.best > out.best) out = { best: b.best, path: [j, ...b.path] }
  }
  return out
}

/**
 * A player who looks `depth` rows ahead and takes the lane that leaves the most
 * by then. Depth 1 is "always the bigger gate" (it doesn't even see the monster
 * behind it). These are the habits a stretch has to beat.
 */
export function habit(st: Stretch, depth: number): number {
  const value = (s: Spot, d: number): number =>
    s.n <= 0 ? 0 : d === 0 || s.r === st.rows.length ? power(s) : Math.max(...lanesFrom(s.lane).map(j => value(step(st, s, j).spot, d - 1)))
  let s = begin()
  while (s.r < st.rows.length && s.n > 0) {
    const here = s
    const of = (j: number) => (depth === 1 ? apply(here.n, st.rows[here.r].gates[j]) : value(step(st, here, j).spot, depth - 1))
    s = step(st, s, lanesFrom(s.lane).reduce((a, b) => (of(b) > of(a) ? b : a))).spot
  }
  return power(s)
}

// ---------- the road ----------

/** n² is left out: it makes crowds too big to see. */
type Op = Exclude<OpKind, '^'>

interface Spec {
  rows: number
  ops: readonly Op[]
  /** Monsters on the stretch, and which kinds can turn up. */
  monsters: number
  tastes: readonly Taste[]
  /** The boss, as a share of the best crowd. */
  share: number
  /** The habit (rows looked ahead) that must not beat the boss, or 0 for none. */
  beats: 0 | 1 | 2
  /** The best crowd stays in this range, so the sums stay friendly. */
  best: readonly [number, number]
}

/** One new thing at a time, then longer roads and bosses closer to the best crowd. */
export function specOf(no: number): Spec {
  const share = Math.min(0.96, 0.55 + 0.045 * (no - 1))
  if (no === 1) return { rows: 3, ops: ['+', 'x'], monsters: 0, tastes: [], share, beats: 0, best: [40, 120] }
  if (no === 2) return { rows: 3, ops: ['+', 'x'], monsters: 1, tastes: ['even'], share, beats: 1, best: [40, 120] }
  if (no === 3) return { rows: 4, ops: ['+', 'x', '-'], monsters: 1, tastes: ['fives'], share, beats: 1, best: [50, 150] }
  if (no === 4) return { rows: 4, ops: ['+', 'x', '-'], monsters: 2, tastes: ['even', 'fives'], share, beats: 1, best: [60, 160] }
  if (no === 5) return { rows: 4, ops: ['+', 'x', '-'], monsters: 1, tastes: ['small'], share, beats: 1, best: [60, 180] }
  if (no === 6) return { rows: 4, ops: ['+', 'x', '-', '/'], monsters: 2, tastes: ['even', 'fives', 'small'], share, beats: 1, best: [60, 180] }
  if (no === 7) return { rows: 4, ops: ['+', 'x', '-'], monsters: 2, tastes: ['threes'], share, beats: 1, best: [60, 180] }
  return { rows: 5, ops: ['+', 'x', '-', '/'], monsters: no < 11 ? 2 : 3, tastes: ['even', 'fives', 'threes', 'small'], share, beats: 2, best: [80, 240] }
}

const VALUES: Record<Op, readonly number[]> = { '+': [3, 5, 8, 10, 12, 15, 20, 25], x: [2, 3], '-': [2, 5, 7, 10], '/': [2] }
const shrinks = (o: OpKind) => o === '-' || o === '/'

/** Three different gates, plus twice as likely as the rest, and never more than one that shrinks: a row should tempt, not only threaten. */
function randomRow(ops: readonly Op[], rng: Rng): Row['gates'] {
  const gates: [Op, number][] = []
  while (gates.length < 3) {
    const left = (o: Op) => VALUES[o].filter(v => !gates.some(g => g[0] === o && g[1] === v))
    const k = pick(rng, ops.filter(o => left(o).length > 0 && !(shrinks(o) && gates.some(g => shrinks(g[0])))).flatMap((o): Op[] => (o === '+' ? ['+', '+'] : [o])))
    gates.push([k, pick(rng, left(k))])
  }
  return shuffle(rng, gates) as unknown as Row['gates']
}

/** A boss number that reads easily: a five or ten where there's room. */
const round = (n: number) => (n >= 60 ? Math.floor(n / 5) * 5 : n)

function tryStretch(no: number, rng: Rng, spec: Spec): Stretch | null {
  const at = shuffle(rng, Array.from({ length: spec.rows }, (_, i) => i)).slice(0, spec.monsters)
  const rows = Array.from({ length: spec.rows }, (_, i): Row => {
    const gates = randomRow(spec.ops, rng)
    if (!at.includes(i)) return { gates }
    const taste = pick(rng, spec.tastes)
    return { gates, monster: taste === 'small' ? { taste, max: pick(rng, [20, 25, 30, 40, 50, 60].slice(Math.min(i, 3), i + 3)) } : { taste } }
  })
  const st = { no, rows, boss: 0, best: 0 }
  const { best, path } = bestFrom(st, begin())
  if (best < spec.best[0] || best > spec.best[1]) return null
  const boss = round(Math.ceil(best * spec.share))
  if (spec.beats >= 1 && habit(st, 1) >= boss) return null
  if (spec.beats >= 2 && habit(st, 2) >= boss) return null
  if (spec.monsters) {
    // Every monster has to be worth thinking about: somebody can please it and somebody can upset it,
    // and the best route makes friends with at least one.
    const seen = rows.map(() => new Set<boolean>())
    const walk = (s: Spot) => { if (s.n > 0 && s.r < rows.length) for (const j of lanesFrom(s.lane)) { const t = step(st, s, j); if (t.happy !== null) seen[s.r].add(t.happy); walk(t.spot) } }
    walk(begin())
    if (rows.some((r, i) => r.monster && seen[i].size < 2)) return null
    let s = begin()
    for (const j of path) s = step(st, s, j).spot
    if (s.friends === 0) return null
  }
  return { ...st, boss, best }
}

/** A hand-checked stretch, used only if dealing runs out of tries (very unlikely). */
export const FALLBACK: readonly Row[] = [{ gates: [['x', 2], ['+', 3], ['+', 15]], monster: { taste: 'even' } }, { gates: [['+', 5], ['x', 2], ['+', 8]] }, { gates: [['+', 20], ['+', 10], ['x', 2]] }]

/** Stretch `no` of a road (from 1): random stretches until one is worth running. */
export function stretch(no: number, rng: Rng): Stretch {
  const spec = specOf(no)
  for (let t = 0; t < 6000; t++) { const st = tryStretch(no, rng, spec); if (st) return st }
  const st = { no, rows: FALLBACK, boss: 0, best: 0 }, { best } = bestFrom(st, begin())
  return { ...st, best, boss: round(Math.ceil(best * spec.share)) }
}

// ---------- the boss and the bus ----------

export interface Fight { won: boolean; /** Pis left over, before the bus. */ spare: number; /** Pis who came off the bus to help. */ helped: number; bus: number; /** How many short, when even the bus couldn't. */ short: number }

export function fight(boss: number, worth: number, bus: number): Fight {
  if (worth >= boss) return { won: true, spare: worth - boss, helped: 0, bus: Math.min(SEATS, bus + worth - boss), short: 0 }
  const need = boss - worth
  return need <= bus ? { won: true, spare: 0, helped: need, bus: bus - need, short: 0 } : { won: false, spare: 0, helped: bus, bus: 0, short: need - bus }
}

/** The first choice that let the best crowd slip: what was taken and left, and what would have kept it. Null for a perfect stretch. */
export function slip(st: Stretch, path: readonly number[]) {
  let s = begin()
  for (const j of path) {
    const here = bestFrom(st, s), took = step(st, s, j), after = bestFrom(st, took.spot).best
    if (after < here.best) return { row: s.r, n: s.n, took: j, better: here.path[0], tookStep: took, betterStep: step(st, s, here.path[0]), could: here.best, kept: after }
    s = took.spot
  }
  return null
}

/** Seconds between rows when the crowd never stops: quicker as the road goes on, with a floor a person can still think at. */
export const secondsPerRow = (no: number) => Math.max(2.3, 3.6 - 0.1 * (no - 1))

/** Which world a stretch runs through. A new one every three bosses. */
export const WORLDS = ['meadow', 'beach', 'candy', 'night'] as const
export type World = (typeof WORLDS)[number]
export const worldOf = (no: number): World => WORLDS[Math.floor((no - 1) / 3) % WORLDS.length]

// ---------- what a run is worth ----------

/** `run` never stops; `walk` waits at every row. Each keeps its own best. */
export const PACES = ['run', 'walk'] as const
export type Pace = (typeof PACES)[number]
/** Where the most bosses beaten is kept, and the tag its sessions carry. */
export const bestKey = (pace: Pace) => `gates:stampede:${pace}`
/** 10 a boss, and 5 more for each stretch run at its best. Nothing for a run that beat nobody. */
export const xpFor = (beaten: number, perfect: number) => beaten * 10 + perfect * 5
/** How the end of a run reads: the near miss when it was close, otherwise how far it got. */
export function headline(beaten: number, short: number): string {
  return short > 0 && short <= 10 ? `${short} short!` : `${beaten} ${beaten === 1 ? 'boss' : 'bosses'}`
}
