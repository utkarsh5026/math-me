import { comboMult, xpForAnswer } from './game'
import type { Rng } from './rng'

/**
 * Checkout (Training, darts): a card shows a score; throw up to three darts
 * (one visit) to take it to exactly 0, the last dart a double or the bull.
 * Fewest darts is par. On Hard some scores have no 3-dart checkout at all,
 * and "Can't be done" is the right answer, with a reveal that proves it.
 *
 * Everything here is exact and has no UI: the darts, the board's geometry
 * (which segment a point hits), the par solver, the proof for impossible
 * scores, dealing cards and scoring.
 */

// ---------- the darts ----------

export type Ring = 'S' | 'D' | 'T'
export interface Dart { ring: Ring; n: number; v: number; label: string }

/** The numbers on the board, and 25 for the bull (single 25, double "Bull" = 50, no treble). */
export const NUMS: readonly number[] = [...Array.from({ length: 20 }, (_, i) => i + 1), 25]

const RINGS: readonly Ring[] = ['S', 'D', 'T']
const times = (r: Ring) => (r === 'S' ? 1 : r === 'D' ? 2 : 3)

/** Every dart a throw can score: 62 of them (20 × 3 rings, plus 25 and the Bull). */
export const DARTS: readonly Dart[] = NUMS.flatMap(n => RINGS
  .filter(r => !(n === 25 && r === 'T'))
  .map(ring => ({ ring, n, v: n * times(ring), label: n === 25 ? (ring === 'D' ? 'Bull' : '25') : `${ring === 'S' ? '' : ring}${n}` })))

/** The dart for a number and ring, or undefined (there is no treble bull). */
export const dartOf = (n: number, ring: Ring): Dart | undefined => DARTS.find(d => d.n === n && d.ring === ring)

/** A dart by its label ("T20", "D16", "7", "25", "Bull"). */
export const dartByLabel = (label: string): Dart | undefined => DARTS.find(d => d.label === label)

/** The darts a visit may finish on: the 20 doubles and the Bull. */
export const FINISH: readonly Dart[] = DARTS.filter(d => d.ring === 'D')

/** The distinct scores one dart can make: 43 of them, from 1 to 60. */
export const VALUES: readonly number[] = [...new Set(DARTS.map(d => d.v))].sort((a, b) => a - b)

// ---------- par ----------

/** The highest score a card can show: T20 T20 Bull. */
export const MAX_CARD = 170
const MAXT = MAX_CARD

/** fewest[t]: the fewest darts, of any ring, that add up to exactly t (a coin-change table). */
const fewest: number[] = Array(MAXT + 1).fill(Infinity)
fewest[0] = 0
for (let t = 1; t <= MAXT; t++) for (const v of VALUES) if (v <= t && fewest[t - v] + 1 < fewest[t]) fewest[t] = fewest[t - v] + 1

/**
 * Par: the fewest darts that take `score` to exactly 0 with the last one a
 * double. Every dart scores at least 1 and the last at least 2, so a route
 * never passes through 1 or 0 early, and no bust rule is needed in the search:
 * par is 1 + the fewest darts for what each possible double leaves.
 * Infinity for a score below 2 or above MAX_CARD.
 */
export function par(score: number): number {
  if (!Number.isInteger(score) || score < 2 || score > MAX_CARD) return Infinity
  let best = Infinity
  for (const d of FINISH) if (d.v <= score) best = Math.min(best, fewest[score - d.v] + 1)
  return best
}

/** Darts in one visit. */
export const VISIT = 3

/** Whether one visit (three darts) can finish the score. */
export const canFinish = (score: number) => par(score) <= VISIT

/** How Pi picks a finish when several make par: the classic D20, D16 and D8 first. */
const pref = (d: Dart) => (d.n === 20 ? 30 : d.n === 16 ? 29 : d.n === 8 ? 20 : d.n === 25 ? 5 : d.n)
const ringRank = (d: Dart) => (d.ring === 'T' ? 0 : d.ring === 'S' ? 1 : 2)
const FINISH_ORDER = [...FINISH].sort((a, b) => pref(b) - pref(a))
const SETUP_ORDER = [...DARTS].sort((a, b) => b.v - a.v || ringRank(a) - ringRank(b))

/**
 * Pi's way: one checkout in exactly par darts, or null if one visit can't do
 * it. Set-up darts are the biggest that keep par, trebles before singles.
 */
export function route(score: number): Dart[] | null {
  const p = par(score)
  if (p > VISIT) return null
  for (const fin of FINISH_ORDER) {
    if (fin.v > score || fewest[score - fin.v] + 1 !== p) continue
    const out: Dart[] = []
    for (let t = score - fin.v; t > 0;) {
      const d = SETUP_ORDER.find(x => x.v <= t && fewest[t - x.v] === fewest[t] - 1)!
      out.push(d); t -= d.v
    }
    return [...out, fin]
  }
  /* c8 ignore next */
  return null
}

export const routeText = (score: number) => route(score)?.map(d => d.label).join(' ') ?? ''

// ---------- impossible scores, and the proof ----------

/** Every total two darts can make (0 to 120). Above 100 it has gaps: 103, 106, 109, 112, 113, 115, 116, 118, 119. */
export const TWO: ReadonlySet<number> = new Set(VALUES.flatMap(a => VALUES.map(b => a + b)))
/** The most two darts can make: T20 T20. */
export const TWO_MAX = 120

/** The scores up to MAX_CARD with no 3-dart checkout: 159, 162, 163, 165, 166, 168, 169. */
export const BOGEYS: readonly number[] = Array.from({ length: MAX_CARD - 1 }, (_, i) => i + 2).filter(s => !canFinish(s))

export interface ProofRow { d: Dart; left: number }
export interface Proof {
  /** The doubles that leave no more than two darts can make, with what each leaves: the ones to check. */
  close: ProofRow[]
  /** The biggest double that leaves too much for two darts; every smaller double leaves more. */
  far: ProofRow | null
}

/**
 * Why a score has no checkout in one visit. The last dart must be a double
 * (or the Bull), and the two darts before it make at most 120, so only the
 * doubles that leave 120 or less are worth a look. A score is proved
 * impossible when none of those leftovers is a total two darts can make
 * (0 counts: no darts at all).
 */
export function proof(score: number): Proof {
  const rows = [...FINISH].sort((a, b) => b.v - a.v).filter(d => d.v <= score).map(d => ({ d, left: score - d.v }))
  return { close: rows.filter(r => r.left <= TWO_MAX), far: rows.find(r => r.left > TWO_MAX) ?? null }
}

/** Whether the proof holds: no double leaves something zero, one or two darts can make. */
export const proved = (score: number) => proof(score).close.every(r => r.left !== 0 && !TWO.has(r.left) && !VALUES.includes(r.left))

// ---------- a visit ----------

export type Verdict = 'par' | 'over' | 'bust' | 'noout'

/**
 * What a visit has come to after its last dart, or null if it carries on.
 * Exactly 0 on a double is a checkout (at par or over it); going below 0,
 * leaving 1 (no double makes 1) or reaching 0 on a single or treble is a bust;
 * a third dart that leaves 2 or more is no checkout.
 */
export function judge(card: number, darts: readonly Dart[]): Verdict | null {
  if (!darts.length) return null
  const left = card - darts.reduce((s, d) => s + d.v, 0), last = darts[darts.length - 1]
  if (left === 0 && last.ring === 'D') return darts.length <= par(card) ? 'par' : 'over'
  if (left < 2) return 'bust'
  return darts.length >= VISIT ? 'noout' : null
}

/** Why a visit bust, in a few words. */
export function bustWhy(card: number, darts: readonly Dart[]): string {
  const left = card - darts.reduce((s, d) => s + d.v, 0)
  return left < 0 ? `${-left} too many` : left === 1 ? '1 left: no double makes 1' : '0, but not on a double'
}

// ---------- levels and cards ----------

export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
export const SPECS: Record<Level, { lo: number; hi: number; par: [number, number]; cant: boolean }> = {
  Easy: { lo: 2, hi: 60, par: [1, 2], cant: false },
  Medium: { lo: 61, hi: 120, par: [2, 3], cant: false },
  Hard: { lo: 100, hi: MAX_CARD, par: [2, 3], cant: true },
}
/** On Hard, about one card in four is a score with no checkout. */
export const BOGEY_RATE = 0.25

/** A card for the level, never the same score twice in a row. Easy and Medium are always finishable. */
export function deal(level: Level, prev = 0, rng: Rng = Math.random): number {
  const { lo, hi, cant } = SPECS[level]
  for (;;) {
    const s = cant && rng() < BOGEY_RATE ? BOGEYS[Math.floor(rng() * BOGEYS.length)] : lo + Math.floor(rng() * (hi - lo + 1))
    if (s !== prev && (cant || canFinish(s))) return s
  }
}

export const levelTag = (level: Level) => `checkout:${level}`
export const bestKey = (level: Level) => `checkout:${level}`

// ---------- the run and scoring ----------

/** Seconds in a run. */
export const RUN_SECONDS = 90
/** Seconds lost to a wrong "Can't be done". */
export const CLAIM_PENALTY = 10
/** Points for proving a score can't be done, before the combo multiplier. */
export const PROOF_POINTS = 100

/**
 * Points for a settled card. A checkout at par scores the card times the
 * combo multiplier (the shared one: 3 in a row doubles it); over par scores
 * half the card; a bust or no checkout scores nothing. `combo` is the streak
 * including this card.
 */
export function points(v: Verdict | 'proof', card: number, combo: number): number {
  if (v === 'par') return card * comboMult(combo)
  if (v === 'over') return Math.round(card / 2)
  if (v === 'proof') return PROOF_POINTS * comboMult(combo)
  return 0
}

/** Whether a verdict keeps the combo going: only a checkout at par or a proof. */
export const keepsCombo = (v: Verdict | 'proof') => v === 'par' || v === 'proof'

/** XP for a settled card: the shared per-answer XP for par and proofs, a little for a checkout over par. */
export function xpFor(v: Verdict | 'proof', combo: number, ms: number): number {
  if (keepsCombo(v)) return xpForAnswer(combo, ms)
  return v === 'over' ? 5 : 0
}

/**
 * Typing a dart: "t20", "d16", "20" (a single), "25" or "b"/"bull" for the
 * Bull. Returns the dart, or undefined for anything that isn't one.
 */
export function parseDart(text: string): Dart | undefined {
  const t = text.trim().toUpperCase()
  if (t === 'B' || t === 'BULL' || t === 'DB' || t === 'D25') return dartOf(25, 'D')
  const m = /^([SDT]?)(\d{1,2})$/.exec(t)
  if (!m) return undefined
  return dartOf(Number(m[2]), (m[1] || 'S') as Ring)
}

// ---------- the board ----------

/** The numbers clockwise from the top, as on a real board. */
export const ORDER: readonly number[] = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
/** Ring radii in board units. Trebles and doubles are wider than on a real board, so they are easy to hit on a phone. */
export const R = { bull: 7, outer: 15, tIn: 50, tOut: 64, dIn: 81, dOut: 96, num: 106, edge: 116 } as const

/** The middle of number i's wedge, in degrees (0 is to the right, -90 is the top). */
export const centre = (i: number) => -90 + i * 18

/** The band a ring covers. A single has two bands, inside and outside the treble. */
export const ringBand = (ring: Ring, inner: boolean): [number, number] =>
  ring === 'T' ? [R.tIn, R.tOut] : ring === 'D' ? [R.dIn, R.dOut] : inner ? [R.outer, R.tIn] : [R.tOut, R.dIn]

/** Which dart a point on the board scores (board units, y down), or null off the scoring area. `inner` says which single band. */
export function hitAt(x: number, y: number): { d: Dart; inner: boolean } | null {
  const r = Math.hypot(x, y)
  if (r > R.dOut) return null
  if (r <= R.bull) return { d: dartOf(25, 'D')!, inner: true }
  if (r <= R.outer) return { d: dartOf(25, 'S')!, inner: true }
  const a = ((((Math.atan2(y, x) * 180) / Math.PI + 90 + 9) % 360) + 360) % 360
  const n = ORDER[Math.floor(a / 18) % 20]
  const ring: Ring = r >= R.dIn ? 'D' : r >= R.tIn && r <= R.tOut ? 'T' : 'S'
  return { d: dartOf(n, ring)!, inner: r < R.tIn }
}

/** A point in the middle of a dart's segment (the outer single band for a single): where a demo or a typed dart lands. */
export function spotOf(d: Dart): [number, number] {
  if (d.n === 25) return d.ring === 'D' ? [0, 0] : [0, -(R.bull + R.outer) / 2]
  const [a, b] = ringBand(d.ring, false)
  const deg = centre(ORDER.indexOf(d.n)), r = (a + b) / 2
  return [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)]
}
