import { boardXp } from './puzzle'
import { int, shuffle, type Rng } from './rng'

/**
 * Alibi, a timeline mystery. Each guest came to the party once and names
 * everyone they met. One visit is one unbroken bar on the evening's timeline
 * (6 PM to midnight, in half hours), and two guests met exactly when their
 * bars overlap. Two stories disagree: one guest says they met another, who
 * says they never did. Only one version can be drawn as bars, so the other
 * guest is lying.
 *
 * The maths is interval graphs. A graph can be drawn as overlapping bars
 * exactly when it has no ring of four or more guests with nobody crossing it
 * (no chordless cycle, so it is chordal) and its biggest groups of guests who
 * all met (maximal cliques) can be put in a line so that every guest's groups
 * sit side by side (Gilmore and Hoffman). With at most six guests both checks
 * are exact by brute force, and the tests compare them with trying every bar.
 *
 * Every case is kept only when exactly one version can be drawn and the other
 * holds a ring, so the reveal can always point at the ring that breaks.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** Guests per case and the level's XP bonus. */
export const RULES: Record<Level, { guests: number; xp: number }> = {
  easy: { guests: 4, xp: 0 },
  medium: { guests: 5, xp: 20 },
  hard: { guests: 6, xp: 40 },
}

/** Half hours from 6 PM to midnight. */
export const SLOTS = 12

/** Short, everyday first names, one letter each so every face shows a different letter. */
export const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Ivy', 'Jo', 'Kit', 'Lou', 'Max', 'Ned', 'Pip', 'Rae', 'Sam', 'Tia', 'Viv'] as const
/** Candy tones for the guests, never the same twice in one case. */
export const TONES = ['pink', 'sky', 'mint', 'sun', 'orange', 'lilac', 'lime', 'coral'] as const
export type GuestTone = (typeof TONES)[number]

/** A visit: [arrive, leave) in half-hour slots. Bars that only touch did not meet. */
export type Bar = readonly [number, number]
/** Who met whom: bit j of adj[i] is set when guests i and j met. */
export type Adj = readonly number[]

export interface Case {
  names: string[]
  tones: GuestTone[]
  /** What really happened. */
  truth: Adj
  /** The guest who says they met `denies`, and the guest who says they never did. */
  says: number
  denies: number
  /** The guest whose story can't be drawn. */
  liar: number
  /** The ring in the liar's version, in order around it. */
  ring: number[]
  /** One timeline that fits the truth. */
  solution: Bar[]
  /** Where the bars start, scrambled. */
  start: Bar[]
}

// ---------- graphs ----------

export const met = (adj: Adj, i: number, j: number) => ((adj[i] >> j) & 1) === 1
export const overlap = (a: Bar, b: Bar) => a[0] < b[1] && b[0] < a[1]

/** The same graph with the meeting between i and j switched on or off. */
export function withMeeting(adj: Adj, i: number, j: number, on: boolean): number[] {
  const out = [...adj]
  if (on) { out[i] |= 1 << j; out[j] |= 1 << i } else { out[i] &= ~(1 << j); out[j] &= ~(1 << i) }
  return out
}

/** Builds a graph on n guests from a list of meetings. */
export function graph(n: number, meetings: readonly (readonly [number, number])[]): number[] {
  let adj = Array<number>(n).fill(0)
  for (const [i, j] of meetings) adj = withMeeting(adj, i, j, true)
  return adj
}

/** Every pair of guests, i < j. */
export function pairs(n: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j])
  return out
}

const bits = (m: number) => { const out: number[] = []; for (let i = 0; m >> i; i++) if ((m >> i) & 1) out.push(i); return out }

/**
 * A ring: four or more guests, each meeting exactly the two beside them and
 * nobody else in the ring (a chordless cycle). Returns the shortest one, in
 * order around it, that holds every guest in `through`; null if none.
 */
export function ring(adj: Adj, through: readonly number[] = []): number[] | null {
  const n = adj.length
  const need = through.reduce((m, v) => m | (1 << v), 0)
  let best: number[] | null = null
  for (let set = 0; set < 1 << n; set++) {
    if ((set & need) !== need) continue
    const vs = bits(set)
    if (vs.length < 4 || (best && vs.length >= best.length)) continue
    if (vs.some(v => bits(adj[v] & set).length !== 2)) continue
    // Two neighbours each inside the set: it is a cycle if one walk visits them all.
    const order = [vs[0]]
    let prev = -1, cur = vs[0]
    for (;;) {
      const next = bits(adj[cur] & set).find(v => v !== prev)!
      if (next === vs[0]) break
      order.push(next); prev = cur; cur = next
    }
    if (order.length === vs.length) best = order
  }
  return best
}

/** The biggest groups of guests who all met each other (maximal cliques), as bitmasks. */
export function cliques(adj: Adj): number[] {
  const n = adj.length
  const isClique = (set: number) => bits(set).every(v => (adj[v] | (1 << v) | ~set) === -1)
  const all: number[] = []
  for (let set = 1; set < 1 << n; set++) if (isClique(set)) all.push(set)
  return all.filter(c => !all.some(d => d !== c && (d & c) === c))
}

function* orders(xs: number[]): Generator<number[]> {
  if (xs.length <= 1) { yield xs; return }
  for (let k = 0; k < xs.length; k++) for (const rest of orders([...xs.slice(0, k), ...xs.slice(k + 1)])) yield [xs[k], ...rest]
}

/**
 * Lines the maximal cliques up so that every guest's cliques sit side by
 * side, or null if no line works. Only tried on graphs with no ring, which
 * have at most one clique per guest.
 */
export function cliqueLine(adj: Adj): number[] | null {
  const cs = cliques(adj)
  for (const line of orders(cs)) {
    const ok = adj.every((_, v) => {
      const at = line.map((c, k) => ((c >> v) & 1 ? k : -1)).filter(k => k >= 0)
      return at[at.length - 1] - at[0] === at.length - 1
    })
    if (ok) return line
  }
  return null
}

/** True when the meetings can be drawn as one unbroken bar per guest. */
export const drawable = (adj: Adj) => ring(adj) === null && cliqueLine(adj) !== null

/** Bars that draw the graph exactly, spread over the evening; null if it can't be drawn. */
export function layout(adj: Adj): Bar[] | null {
  if (ring(adj)) return null
  const line = cliqueLine(adj)
  if (!line) return null
  const u = Math.floor(SLOTS / line.length)
  return adj.map((_, v) => {
    const at = line.map((c, k) => ((c >> v) & 1 ? k : -1)).filter(k => k >= 0)
    return [at[0] * u, (at[at.length - 1] + 1) * u] as Bar
  })
}

/** True when these bars overlap exactly where the guests met. */
export const draws = (bars: readonly Bar[], adj: Adj) => pairs(adj.length).every(([i, j]) => overlap(bars[i], bars[j]) === met(adj, i, j))

// ---------- the case ----------

/** Builds a case from what really happened and the disputed meeting; null if it isn't a fair one. */
export function makeCase(truth: Adj, says: number, denies: number, names: string[], tones: GuestTone[], start: Bar[]): Case | null {
  const lie = withMeeting(truth, says, denies, !met(truth, says, denies))
  const solution = layout(truth)
  if (!solution || drawable(lie)) return null
  const r = ring(lie, [says, denies])
  if (!r) return null
  return { names, tones, truth, says, denies, liar: met(truth, says, denies) ? denies : says, ring: r, solution, start }
}

/** True when this pair's meeting is the one in dispute. */
export const disputed = (c: Case, i: number, j: number) => (i === c.says && j === c.denies) || (i === c.denies && j === c.says)

export type Claim = 'met' | 'apart' | 'disputed'
export interface PairCheck { i: number; j: number; claim: Claim; ok: boolean }

/** What the stories say about every pair, and whether the bars agree. A disputed pair is never wrong. */
export function checks(c: Case, bars: readonly Bar[]): PairCheck[] {
  return pairs(c.truth.length).map(([i, j]) => {
    const claim: Claim = disputed(c, i, j) ? 'disputed' : met(c.truth, i, j) ? 'met' : 'apart'
    return { i, j, claim, ok: claim === 'disputed' || overlap(bars[i], bars[j]) === (claim === 'met') }
  })
}

/** True when the bars fit every story both guests agree on. */
export const fits = (c: Case, bars: readonly Bar[]) => checks(c, bars).every(p => p.ok)

/** Once the bars fit, the guest whose story they break; -1 before that. */
export const broken = (c: Case, bars: readonly Bar[]) =>
  !fits(c, bars) ? -1 : overlap(bars[c.says], bars[c.denies]) ? c.denies : c.says

/** Meetings both sides agree on that the bars still miss. */
export const missing = (c: Case, bars: readonly Bar[]) => checks(c, bars).filter(p => p.claim === 'met' && !p.ok)
/** Guests whose bars overlap though neither says they met. */
export const strangers = (c: Case, bars: readonly Bar[]) => checks(c, bars).filter(p => p.claim === 'apart' && !p.ok)

/** Each guest's own story: who they say they met, and (for one guest) who they say they never saw. */
export function story(c: Case, i: number): { met: number[]; never: number | null } {
  const others = c.truth.map((_, j) => j).filter(j => j !== i)
  const said = others.filter(j => (disputed(c, i, j) ? i === c.says : met(c.truth, j, i)))
  return { met: said, never: i === c.denies ? c.says : null }
}

/** Accusing a guest: wrong, right but not yet shown by the bars, or right and proved. */
export function accuse(c: Case, bars: readonly Bar[], who: number): 'wrong' | 'prove' | 'solved' {
  if (who !== c.liar) return 'wrong'
  return fits(c, bars) ? 'solved' : 'prove'
}

// ---------- moving a bar ----------

export type Grip = 'move' | 'left' | 'right'

/** A bar after a drag of `by` half hours by its middle or one end. It stays on the timeline and at least half an hour long. */
export function drag(bar: Bar, grip: Grip, by: number): Bar {
  const [s, t] = bar
  if (grip === 'move') { const len = t - s, a = Math.min(Math.max(0, s + by), SLOTS - len); return [a, a + len] }
  if (grip === 'left') return [Math.min(Math.max(0, s + by), t - 1), t]
  return [s, Math.max(Math.min(SLOTS, t + by), s + 1)]
}

/** True when `b` is `a` after one legal drag: one bar changed, still on the timeline and at least a slot long. */
export function oneDrag(a: readonly Bar[], b: readonly Bar[]): boolean {
  const changed = a.map((x, k) => (x[0] !== b[k][0] || x[1] !== b[k][1] ? k : -1)).filter(k => k >= 0)
  if (changed.length !== 1) return false
  const [s, t] = b[changed[0]]
  return s >= 0 && t <= SLOTS && t > s
}

/** "7:30", the clock time of a slot. */
export function clock(slot: number): string {
  const m = 18 * 60 + slot * 30, h = Math.floor(m / 60) % 12 || 12
  return `${h}:${String(m % 60).padStart(2, '0')}`
}

// ---------- dealing ----------

function randomStart(n: number, rng: Rng): Bar[] {
  return Array.from({ length: n }, () => {
    const len = int(rng, 2, 4), s = int(rng, 0, SLOTS - len)
    return [s, s + len] as Bar
  })
}

/** Deals a fair case for the level. The same rng gives the same case; `avoid` keeps the last case from coming straight back. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Case): Case {
  const n = RULES[level].guests
  const ps = pairs(n)
  for (let tries = 0; ; tries++) {
    const truth = graph(n, ps.filter(() => rng() < 0.5))
    const [a, b] = ps[int(rng, 0, ps.length - 1)]
    const [says, denies] = rng() < 0.5 ? [a, b] : [b, a]
    const lie = withMeeting(truth, says, denies, !met(truth, says, denies))
    // Everyone met somebody, in both versions.
    if (truth.some(m => m === 0) || lie.some(m => m === 0)) continue
    const names = shuffle(rng, [...NAMES]).slice(0, n).sort()
    const tones = shuffle(rng, [...TONES]).slice(0, n)
    const c = makeCase(truth, says, denies, names, tones, [])
    if (!c) continue
    if (avoid && JSON.stringify(avoid.truth) === JSON.stringify(c.truth) && avoid.says === c.says && avoid.denies === c.denies && tries < 50) continue
    let start: Bar[]
    do start = randomStart(n, rng); while (fits(c, start))
    return { ...c, start }
  }
}

// ---------- scoring ----------

/** Stars: 3 with no slips, 2 with one, 1 otherwise. A slip is a wrong accusation or a hint. */
export const starsFor = (slips: number): 1 | 2 | 3 => (slips === 0 ? 3 : slips === 1 ? 2 : 1)

/** XP for a solved case. */
export const xpFor = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a case was on. */
export const levelKey = (level: Level) => `alibi:${level}`

/** "Ana, Ben, Cy and Dee". */
export function list(names: readonly string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** The reveal: why the liar's version can't be drawn, in one line. */
export function why(c: Case): string {
  const n = c.names, s = n[c.says], d = n[c.denies]
  const around = list(c.ring.map(k => n[k]))
  return c.liar === c.denies
    ? `${s} met ${d}. Without that meeting, ${around} would meet only around a ring, and no timeline can draw a ring.`
    : `${s} never met ${d}. If they had, ${around} would meet only around a ring, and no timeline can draw a ring.`
}
