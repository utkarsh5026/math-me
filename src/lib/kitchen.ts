import type { Rng } from './rng'
import { boardXp, CAPPED_STARS, type Stars } from './puzzle'

/**
 * Kitchen: cooking in parallel. Every dish has its steps in a fixed order
 * (chop, fry, bake...), and each of the three stations holds one dish at a
 * time. The player sends dishes to their next station, or lets the clock run;
 * time stands still while there is something to choose. Dinner is at 7:00.
 *
 * This is job-shop scheduling, and small kitchens can be searched completely:
 * par is the earliest minute everything can be ready.
 *
 * "Can't be done" is only ever offered for a reason anyone can count: one
 * station's own work already takes longer than there is until 7:00. Every
 * other kitchen is dealt with 7:00 after its par, so it can be done.
 */

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]
export const levelKey = (l: Level) => `kitchen:${l}`

/** The stations: 0 the knife, 1 the pan, 2 the oven. */
export type Station = 0 | 1 | 2
export const STATIONS: readonly Station[] = [0, 1, 2]
export const STATION_NAME = ['knife', 'pan', 'oven'] as const

/** Every dish and the order of its steps. */
export const FOOD = {
  pizza: { name: 'Pizza', steps: [0, 2] },
  carrot: { name: 'Carrots', steps: [0, 1] },
  pie: { name: 'Apple pie', steps: [0, 1, 2] },
  bread: { name: 'Bread', steps: [2, 0] },
  steak: { name: 'Steak', steps: [1, 2, 0] },
  potato: { name: 'Potato', steps: [2, 0, 1] },
  fish: { name: 'Fish', steps: [1, 0] },
} as const satisfies Record<string, { name: string; steps: readonly Station[] }>
export type Food = keyof typeof FOOD
export const FOODS = Object.keys(FOOD) as Food[]

export interface Kitchen {
  dishes: readonly Food[]
  /** Minutes each dish needs at each of its steps, in order. */
  mins: readonly (readonly number[])[]
  /** Minutes from the start until 7:00. */
  time: number
}
export interface Board extends Kitchen {
  level: Level
  /** The fewest minutes until everything is ready, or null when that is after 7:00. */
  par: number | null
}

/** One step that was started: the dish, the station, and the minutes it runs from and to. */
export interface Job { d: number; m: Station; from: number; to: number }
/** Everything started so far, and the minute it is. */
export interface State { log: readonly Job[]; t: number }
export const START: State = { log: [], t: 0 }

/**
 * What a level deals. `mins` is how long a step can take, `slack` how many
 * minutes 7:00 comes after par. `luck` is how often tapping whatever is free,
 * at random and without ever waiting, may stumble on par. On Hard that is
 * never: every best plan there lets a free station stand idle at least once.
 */
export const RULES: Record<Level, { dishes: readonly number[]; foods: readonly Food[]; mins: readonly [number, number]; slack: readonly number[]; luck: readonly [number, number]; impossible: number }> = {
  Learn: { dishes: [2, 3], foods: ['pizza', 'carrot', 'bread', 'fish'], mins: [1, 4], slack: [2], luck: [0.2, 0.6], impossible: 0 },
  Easy: { dishes: [3], foods: FOODS, mins: [1, 6], slack: [2], luck: [0.08, 0.3], impossible: 0 },
  Medium: { dishes: [4], foods: FOODS, mins: [1, 7], slack: [1, 2], luck: [0.02, 0.12], impossible: 1 / 6 },
  Hard: { dishes: [4], foods: FOODS, mins: [1, 9], slack: [1, 2], luck: [0, 0], impossible: 1 / 6 },
}

// ---------- the rules ----------

export const stepsOf = (b: Kitchen, d: number): readonly Station[] => FOOD[b.dishes[d]].steps
/** How many of a dish's steps have been started. */
export const begun = (log: readonly Job[], d: number) => log.reduce((n, j) => n + (j.d === d ? 1 : 0), 0)
/** The station a dish needs next, or undefined once its last step has been started. */
export const nextOf = (b: Kitchen, log: readonly Job[], d: number): Station | undefined => stepsOf(b, d)[begun(log, d)]
/** The step a station is busy with at a minute. */
export const busyAt = (log: readonly Job[], m: Station, t: number) => log.find(j => j.m === m && j.from <= t && t < j.to)
/** The step a dish is in at a minute. */
export const cooking = (log: readonly Job[], d: number, t: number) => log.find(j => j.d === d && j.from <= t && t < j.to)
export function canSend(b: Kitchen, s: State, d: number): boolean {
  const m = nextOf(b, s.log, d)
  return m !== undefined && !cooking(s.log, d, s.t) && !busyAt(s.log, m, s.t)
}
/** The dishes that could go to their next station right now. */
export const sendable = (b: Kitchen, s: State) => b.dishes.flatMap((_, d) => (canSend(b, s, d) ? [d] : []))
const nextFinish = (s: State) => s.log.reduce((n, j) => (j.to > s.t ? Math.min(n, j.to) : n), Infinity)
/** Nothing is left to choose: the clock runs to the next minute there is, or to the end. */
function settle(b: Kitchen, s: State): State {
  while (!sendable(b, s).length) { const t = nextFinish(s); if (t === Infinity) break; s = { ...s, t } }
  return s
}
const begin = (b: Kitchen, s: State, d: number): State => { const k = begun(s.log, d); return { log: [...s.log, { d, m: stepsOf(b, d)[k], from: s.t, to: s.t + b.mins[d][k] }], t: s.t } }
/** Sends a dish to its next station. Null when it can't go now. */
export const send = (b: Kitchen, s: State, d: number): State | null => (canSend(b, s, d) ? settle(b, begin(b, s, d)) : null)
/** Lets the clock run until a dish is finished and there is something to choose. Null when nothing is cooking. */
export function wait(b: Kitchen, s: State): State | null { const t = nextFinish(s); return t === Infinity ? null : settle(b, { ...s, t }) }
/** Every step of every dish is finished. */
export const served = (b: Kitchen, s: State) => b.dishes.every((_, d) => begun(s.log, d) === stepsOf(b, d).length) && nextFinish(s) === Infinity
/** How many steps of a dish are finished at a minute. */
export const finished = (log: readonly Job[], d: number, t: number) => log.reduce((n, j) => n + (j.d === d && j.to <= t ? 1 : 0), 0)

/** What the kitchen's clock says after `t` minutes. */
export function clock(b: Kitchen, t: number): string { const k = 7 * 60 - b.time + Math.floor(t); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, '0')}` }

/** The minutes each dish needs from one station, in the order they are on the table. */
export const workOf = (b: Kitchen, m: Station) => b.dishes.flatMap((_, d) => { const k = stepsOf(b, d).indexOf(m); return k < 0 ? [] : [{ d, mins: b.mins[d][k] }] })
export const load = (b: Kitchen, m: Station) => workOf(b, m).reduce((s, w) => s + w.mins, 0)
/** The station with the most work. */
export const busiest = (b: Kitchen): Station => STATIONS.reduce((a, m) => (load(b, m) > load(b, a) ? m : a))

// ---------- par ----------

export interface Best {
  /** The earliest minute everything can be ready. */
  end: number
  /** A plan that does it, whatever was already started included. */
  log: readonly Job[]
  /** What to do now: send a dish, or wait. Null when there is nothing left to do. */
  first: number | 'wait' | null
}
/**
 * The best that can still happen, by trying every choice: at each moment send
 * one of the dishes that can go, or wait for the next one to finish. Any plan
 * can be shifted earlier until every step starts when another one ends, so
 * those moments are enough. `patient: false` leaves out waiting while
 * something could be sent.
 */
export function solve(b: Kitchen, from: State = START, patient = true): Best {
  // Every new kitchen asks this many times, so it works on plain numbers in place and puts back what it changed.
  const n = b.dishes.length, steps = b.dishes.map((_, d) => stepsOf(b, d)), mins = b.mins
  const k = steps.map((_, d) => begun(from.log, d)), free = steps.map((_, d) => Math.max(from.t, cooking(from.log, d, from.t)?.to ?? 0)), open = STATIONS.map(m => busyAt(from.log, m, from.t)?.to ?? 0)
  /** Minutes a dish still needs once `i` of its steps are begun. */
  const rest = mins.map(x => x.map((_, i) => x.slice(i).reduce((p, q) => p + q, 0)).concat(0)), place = steps.map(x => STATIONS.map(m => x.indexOf(m)))
  const path: Job[] = [...from.log], seen = new Map<number, number>()
  let end = Infinity, log: readonly Job[] = from.log
  const go = (t: number) => {
    // No dish can be ready before its own steps are done, and no station before all its work is.
    let least = 0, key = 0, done = true
    for (let d = 0; d < n; d++) { const f = Math.max(free[d], t); least = Math.max(least, f + rest[d][k[d]]); key = (key * 4 + k[d]) * 32 + (f - t); if (k[d] < steps[d].length) done = false }
    for (const m of STATIONS) {
      let work = 0, after = Infinity
      for (let d = 0; d < n; d++) { const i = place[d][m]; if (i >= k[d]) { work += mins[d][i]; after = Math.min(after, rest[d][i + 1]) } }
      if (work) least = Math.max(least, Math.max(t, open[m]) + work + after)
    }
    if (least >= end) return
    // Every step has been started: this is the soonest finish so far.
    if (done) { end = least; log = [...path]; return }
    // The same steps begun, with as long to go, but later: nothing new can come of it.
    const was = seen.get(key)
    if (was !== undefined && was <= t) return
    seen.set(key, t)
    const can: number[] = []
    for (let d = 0; d < n; d++) if (k[d] < steps[d].length && free[d] <= t && open[steps[d][k[d]]] <= t) can.push(d)
    can.sort((x, y) => rest[y][k[y]] - rest[x][k[x]])
    for (const d of can) {
      const m = steps[d][k[d]], f = free[d], o = open[m], to = t + mins[d][k[d]]
      path.push({ d, m, from: t, to }); k[d]++; free[d] = open[m] = to
      go(t)
      path.pop(); k[d]--; free[d] = f; open[m] = o
    }
    if (patient || !can.length) { let next = Infinity; for (const f of free) if (f > t && f < next) next = f; if (next < Infinity) go(next) }
  }
  go(from.t)
  const next = log[from.log.length]
  return { end, log, first: next ? (next.from === from.t ? next.d : 'wait') : null }
}

// ---------- dealing ----------

const pickOf = <T>(a: readonly T[], rng: Rng) => a[Math.floor(rng() * a.length)]
function some<T>(list: readonly T[], n: number, rng: Rng): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, n)
}
/** How often sending whatever is free, at random and never waiting, is ready by `par`. Stops counting once it is sure to be over `most`. */
export function luck(b: Kitchen, par: number, rng: Rng, most = 1, tries = 250): number {
  const steps = b.dishes.map((_, d) => stepsOf(b, d)), all = steps.reduce((n, x) => n + x.length, 0)
  let hits = 0
  for (let i = 0; i < tries; i++) {
    const k = steps.map(() => 0), free = steps.map(() => 0), open = [0, 0, 0]
    let t = 0
    for (let left = all; left;) {
      const can: number[] = []
      for (let d = 0; d < steps.length; d++) if (k[d] < steps[d].length && free[d] <= t && open[steps[d][k[d]]] <= t) can.push(d)
      if (!can.length) { t = Math.min(...free.filter(f => f > t)); continue }
      const d = pickOf(can, rng)
      free[d] = open[steps[d][k[d]]] = t + b.mins[d][k[d]]; k[d]++; left--
    }
    if (Math.max(...free) === par && ++hits > most * tries) break
  }
  return hits / tries
}

/** A kitchen of a level. `can` forces the kind (for tests). */
export function generate(level: Level, rng: Rng = Math.random, can?: boolean): Board {
  const R = RULES[level], [lo, hi] = R.mins, fair = can ?? rng() >= R.impossible
  for (;;) {
    const dishes = some(R.foods, pickOf(R.dishes, rng), rng), mins = dishes.map(f => FOOD[f].steps.map(() => lo + Math.floor(rng() * (hi - lo + 1))))
    const k: Kitchen = { dishes, mins, time: 0 }, loads = STATIONS.map(m => load(k, m)).sort((a, b) => b - a), long = Math.max(...mins.map(x => x.reduce((a, c) => a + c, 0)))
    if (!fair) {
      // One station, and only one thing, runs past 7:00, and only just: it has to be counted to be seen.
      const time = loads[0] - pickOf([1, 2], rng)
      if (loads[1] > time || long > time || solve(k).end > loads[0] + 3) continue
      return { ...k, time, level, par: null }
    }
    const par = solve(k).end, time = par + pickOf(R.slack, rng)
    // A kitchen that can be done looks as tight as one that can't.
    if (R.impossible && loads[0] < time - 4) continue
    if (R.luck[1] === 0) { if (solve(k, START, false).end === par) continue }
    else { const l = luck(k, par, rng, R.luck[1]); if (l < R.luck[0] || l > R.luck[1]) continue }
    return { ...k, time, level, par }
  }
}

// ---------- seeing why ----------

/**
 * The steps that ran one straight after the other, from the start to the last
 * finish. Nothing on this chain could have started sooner, so hurrying
 * anything else changes nothing.
 */
export function chainOf(log: readonly Job[]): Job[] {
  const end = Math.max(...log.map(j => j.to)), chain = [log.find(j => j.to === end)!]
  while (chain[0].from > 0) {
    const h = chain[0], before = log.find(j => j.to === h.from && j.m === h.m) ?? log.find(j => j.to === h.from && j.d === h.d)
    // A free station was left waiting: the chain starts after the pause.
    if (!before) break
    chain.unshift(before)
  }
  return chain
}

/** Stars for a dinner: 3 at par, 2 by 7:00, 1 when it's late. A right "Can't be done" is worth 3. Help or a wrong claim caps it at 2. */
export function starsFor(b: Board, end: number | null, capped: boolean): Stars {
  const s = end === null || end === b.par ? 3 : end <= b.time ? 2 : 1
  return (capped ? Math.min(s, CAPPED_STARS) : s) as Stars
}
const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 75 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
