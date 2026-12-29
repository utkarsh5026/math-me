import { changeOf, COINS, deal, LEVELS, refuses, wishWay, type Customer, type Kind, type Level, type Wish } from './shopkeeper'
import { pick, shuffle, type Rng } from './rng'

/**
 * Open late: Shopkeeper's run (docs/hooks/shopkeeper.md, shop-2).
 *
 * You see the whole queue and a till that isn't refilled until tomorrow, so
 * every coin you hand over is one the people behind can't have. A customer
 * you can't serve costs one of three hearts, days get harder, and a helper
 * joins you each night. The score is the day you reach.
 *
 * Every day can be served in full: the till is stocked from one way of
 * serving everybody, and an exact search says how hard that is to find.
 *
 * The page is src/components/OpenLate.tsx, its pieces are in
 * OpenLatePieces.tsx, and its How to play is openLateHowto.ts.
 */

/** What Shopkeeper's level bar offers: the three shops, then this. */
export type ShopPick = Level | 'Late'
export const PICKS: readonly ShopPick[] = [...LEVELS, 'Late']
/** Both the best day's key and the tag its sessions are saved under. */
export const LATE_KEY = 'shop:late'

/** Every coin a till can hold: the everyday ones, and the 3 and 4 a helper can bring. A till is how many you have of each. */
export const TILL_COINS: readonly number[] = [1, 2, 3, 4, 5, 10, 20, 50]
export type Till = number[]
export const emptyTill = (): Till => TILL_COINS.map(() => 0)
export const tillOf = (counts: Partial<Record<number, number>>): Till => TILL_COINS.map(c => counts[c] ?? 0)
export const add = (t: Till, coin: number, n = 1): Till => t.map((x, k) => (TILL_COINS[k] === coin ? x + n : x))
export const minus = (t: Till, u: Till): Till => t.map((x, k) => x - u[k])
export const countOf = (t: Till, coin: number) => t[TILL_COINS.indexOf(coin)] ?? 0
export const toTill = (xs: readonly number[]): Till => xs.reduce((t, c) => add(t, c), emptyTill())
/** Written out as coins, biggest first. */
export const toCoins = (t: Till): number[] => TILL_COINS.flatMap((c, k) => Array<number>(t[k]).fill(c)).reverse()
/** The coins to draw for a day's till: the everyday ones, and a 50, 3 or 4 on the days there is one. */
export const drawer = (t: Till): number[] => TILL_COINS.filter((c, k) => t[k] > 0 || (COINS.includes(c) && c < 50))
export const size = (t: Till) => t.reduce((a, b) => a + b, 0)

export interface Order { change: number; wish: Wish | null }

/** The wish, checked on counts. The same rule as `meets` in src/lib/shopkeeper.ts, without writing the coins out. */
export function suits(w: Wish | null, t: Till): boolean {
  if (!w) return true
  const no = refuses(w)
  if (no !== undefined && countOf(t, no) > 0) return false
  if (w.k === 'count') return size(t) === w.n
  if (w.k === 'have') return countOf(t, w.coin) >= w.n
  if (w.k === 'kinds') return t.filter(n => n > 0).length >= w.n
  return w.k !== 'pairs' || t.every(n => n % 2 === 0)
}

/** Every way to serve this order from this till, in at most `most` coins. */
export function ways({ change, wish }: Order, till: Till, most = Infinity): Till[] {
  const out: Till[] = [], cur = emptyTill()
  // What the coins from here down can still add up to, to stop early.
  const reach: number[] = []
  TILL_COINS.forEach((c, k) => { reach[k] = (reach[k - 1] ?? 0) + c * till[k] })
  const go = (k: number, left: number, room: number) => {
    if (left === 0) { if (suits(wish, cur)) out.push([...cur]); return }
    if (k < 0 || reach[k] < left || room === 0) return
    for (let n = Math.min(till[k], Math.floor(left / TILL_COINS[k]), room); n >= 0; n--) { cur[k] = n; go(k - 1, left - n * TILL_COINS[k], room - n) }
    cur[k] = 0
  }
  go(TILL_COINS.length - 1, change, most)
  return out
}

/** One way to serve the whole queue from this till, or null when somebody has to go without. Exact: tries everything, once per till. */
export function plan(queue: readonly Order[], till: Till, i = 0, dead = new Set<string>()): Till[] | null {
  if (i === queue.length) return []
  const key = `${i}:${till}`
  if (dead.has(key)) return null
  for (const w of ways(queue[i], till).sort((a, b) => size(a) - size(b))) {
    const rest = plan(queue, minus(till, w), i + 1, dead)
    if (rest) return [w, ...rest]
  }
  dead.add(key)
  return null
}

/** How likely somebody who hands over any right change, without looking down the queue, is to serve everyone. This is how hard a day is. */
export function luck(queue: readonly Order[], till: Till, i = 0, memo = new Map<string, number>()): number {
  if (i === queue.length) return 1
  const key = `${i}:${till}`, known = memo.get(key)
  if (known !== undefined) return known
  const all = ways(queue[i], till)
  const p = all.length ? all.reduce((s, w) => s + luck(queue, minus(till, w), i + 1, memo), 0) / all.length : 0
  memo.set(key, p)
  return p
}

/** The habit from the other shops: the fewest coins you can, every time. How many it serves before somebody can't be. */
export function habit(queue: readonly Order[], till: Till): number {
  for (let i = 0; i < queue.length; i++) {
    const all = ways(queue[i], till)
    if (!all.length) return i
    till = minus(till, all.reduce((a, b) => (size(b) < size(a) ? b : a)))
  }
  return queue.length
}

/** How one customer went: the till as they were settled, and the coins they got (null when they were sent away). */
export interface Turn { till: Till; gave: Till | null }

/**
 * Where a day slipped: the last customer, up to the first one lost, at whom
 * everybody still in the queue could have been served. Either what you gave
 * them ended that, or you sent them away. `better` keeps everyone happy.
 * Null when nobody was lost.
 */
export function slip(queue: readonly Order[], turns: readonly Turn[]): { at: number; yours: Till | null; better: Till } | null {
  for (let i = turns.findIndex(t => !t.gave); i >= 0; i--) {
    const good = plan(queue.slice(i), turns[i].till)
    if (good) return { at: i, yours: turns[i].gave, better: good[0] }
  }
  return null
}

// ---------- days ----------

/** A day's size, who can come, how many coins to spare, how hard it is (see `luck`), and whether one order is over 100. */
export interface DaySpec { people: number; spare: number; luck: readonly [number, number]; big: boolean }
const JOINS: readonly (readonly Kind[])[] = [['plain', 'kid'], ['rider'], ['fuss', 'nana'], ['twins'], ['magpie'], ['queen']]
/** Who comes for the first time on day `day`. */
export const newcomers = (day: number): readonly Kind[] => JOINS[day - 1] ?? []
/** Everyone who can come by day `day` (1 is the first). */
export const crowd = (day: number): Kind[] => JOINS.slice(0, day).flat()
const SPECS: readonly DaySpec[] = [
  { people: 3, spare: 3, luck: [0.3, 0.8], big: false },
  { people: 3, spare: 3, luck: [0.15, 0.5], big: false },
  { people: 3, spare: 2, luck: [0.08, 0.3], big: false },
  { people: 4, spare: 3, luck: [0.05, 0.2], big: false },
  { people: 4, spare: 2, luck: [0.03, 0.12], big: true },
  { people: 4, spare: 2, luck: [0.015, 0.07], big: true },
  { people: 5, spare: 2, luck: [0.01, 0.05], big: true },
  { people: 5, spare: 1, luck: [0.004, 0.03], big: true },
  { people: 5, spare: 1, luck: [0.001, 0.015], big: true },
  { people: 6, spare: 1, luck: [0.0002, 0.01], big: true },
]
export const specFor = (day: number) => SPECS[Math.min(day, SPECS.length) - 1]

export interface Day { day: number; queue: Customer[]; till: Till }

/** Coins above the fewest that the way the till is stocked from may use, so the fewest isn't always what's there. */
const LOOSE = 2

function draft(day: number, rng: Rng): Day {
  const s = specFor(day), who = crowd(day)
  // Whoever joined today always comes; the rest are drawn from everyone so far, each at most twice.
  const fresh = newcomers(day)
  const pool = shuffle(rng, [...who, ...who.filter(k => !fresh.includes(k))])
  const kinds = shuffle(rng, [...fresh, ...pool].slice(0, s.people))
  const bigAt = s.big ? Math.floor(rng() * s.people) : -1
  let prev = 0
  const queue = kinds.map((k, i) => { const c = deal('Easy', COINS, prev, rng, k, i === bigAt); prev = changeOf(c); return c })
  let till = emptyTill()
  const plenty = TILL_COINS.map(c => (COINS.includes(c) ? 12 : 0))
  for (const c of queue) {
    const change = changeOf(c), near = ways({ change, wish: c.wish }, plenty, wishWay(COINS, change, c.wish)!.length + LOOSE)
    const w = pick(rng, near)
    till = till.map((x, k) => x + w[k])
  }
  for (let k = 0; k < s.spare; k++) till = add(till, pick(rng, [1, 2, 5, 10, 20]))
  return { day, queue, till }
}

export const orders = (queue: readonly Customer[]): Order[] => queue.map(c => ({ change: changeOf(c), wish: c.wish }))

/**
 * A day everybody can be served, as hard as it should be. After the first
 * day, always giving the fewest coins must leave somebody out, even with the
 * coins your helpers bring: that's what makes the queue worth reading. The
 * till here is without those coins.
 */
export function makeDay(day: number, rng: Rng = Math.random, helpers: readonly Helper[] = []): Day {
  const [lo, hi] = specFor(day).luck
  let near = draft(day, rng), gap = Infinity
  // Grading a day is the slow part, so settle for the closest of the first few that will do.
  for (let graded = 0, tries = 0; graded < GRADES && tries < 2000; tries++) {
    const d = draft(day, rng), q = orders(d.queue)
    if (day > 1 && [d.till, stock(d.till, helpers)].some(t => habit(q, t) === q.length)) continue
    graded++
    const p = luck(q, d.till), off = p < lo ? lo / p : p / hi
    if (p >= lo && p <= hi) return d
    if (off < gap) { gap = off; near = d }
  }
  return near
}
const GRADES = 24

const plain = (change: number, paid: number): Customer => ({ bill: paid - change, paid, kind: 'plain', wish: null, big: false })
/** The first day of a player's first run, always the same: spend the only 1 on the 6, and the 3 can't be made. */
export const FIRST_DAY: Day = { day: 1, queue: [plain(6, 10), plain(3, 10), plain(7, 20)], till: tillOf({ 1: 1, 2: 5, 5: 1 }) }

// ---------- helpers ----------

export type Helper = 'ones' | 'twos' | 'fives' | 'tens' | 'three' | 'four' | 'tea' | 'smash' | 'rewind' | 'heart'
export const HEARTS = 3
/** Helpers you can keep. With a full shelf, a new one takes an old one's place. */
export const SHELF = 3
/** Coins a helper adds to every till from now on. */
export const GIVES: Partial<Record<Helper, readonly number[]>> = { ones: [1], twos: [2], fives: [5], tens: [10], three: [3], four: [4] }
/** Helpers you use yourself, once a day for each one you have. */
export const TOOLS = ['tea', 'smash', 'rewind'] as const
export type Tool = (typeof TOOLS)[number]
/** What a coin breaks into. */
export const PIECES: Record<number, readonly number[]> = { 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [2, 2, 1], 10: [5, 5], 20: [10, 10], 50: [20, 20, 10] }

/** Three to pick from tonight: a tool, coins, and one more: a heart, if you've lost one and today went perfectly. */
export function offers(hearts: number, perfect: boolean, rng: Rng = Math.random): Helper[] {
  const coins = shuffle<Helper>(rng, ['ones', 'twos', 'fives', 'tens', 'three', 'four']), tools = shuffle<Helper>(rng, [...TOOLS])
  return shuffle(rng, [tools[0], coins[0], perfect && hearts < HEARTS ? 'heart' : coins[1]])
}
export const stock = (till: Till, helpers: readonly Helper[]): Till => helpers.flatMap(h => GIVES[h] ?? []).reduce((t, c) => add(t, c), till)

// ---------- scoring ----------

/** XP for a run: 10 for each customer served, and 10 more for each day with everyone served. */
export const xpForRun = (served: number, perfect: number) => 10 * (served + perfect)
