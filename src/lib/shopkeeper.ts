import { comboMult, xpForAnswer } from './game'
import { pick, type Rng } from './rng'

/**
 * Shopkeeper (Training, a shop counter): customers bring a bill and pay with
 * a note; hand back the change in as few coins as you can before their
 * patience runs out. Fewest coins is par, from an exact solver.
 *
 * With everyday coins (1, 2, 5, 10, 20, 50), taking the biggest coin that
 * still fits always gives the fewest coins. The Moon market uses made-up
 * coins (1, 3, 4 and others) where it doesn't: 6 is 3 + 3, two coins, but
 * biggest-first gives 4 + 1 + 1. Spotting those is the idea to discover.
 *
 * The page is src/pages/Shopkeeper.tsx; the counter, coins and tray are in
 * src/components/ShopPieces.tsx.
 */

/** Everyday coins: the Corner shop and the Market. */
export const COINS: readonly number[] = [1, 2, 5, 10, 20, 50]
/** The Moon market's made-up coins, one set per shift. Each has amounts where biggest-first loses. */
export const MOON_SETS: readonly (readonly number[])[] = [[1, 3, 4], [1, 4, 6], [1, 5, 6, 9], [1, 7, 10]]

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const desc = (xs: readonly number[]) => [...xs].sort((a, b) => b - a)

/**
 * The fewest coins that make `amount` exactly, biggest first. Exact: the
 * fewest coins for every amount from 0 up, each built from a smaller one.
 * Every coin set here has a 1, so every whole amount can be made.
 */
export function best(coins: readonly number[], amount: number): number[] {
  const fewest = [0], last = [0]
  for (let a = 1; a <= amount; a++) {
    fewest[a] = Infinity
    for (const c of coins) if (c <= a && fewest[a - c] + 1 < fewest[a]) { fewest[a] = fewest[a - c] + 1; last[a] = c }
  }
  const out: number[] = []
  for (let a = amount; a > 0; a -= last[a]) out.push(last[a])
  return desc(out)
}

/** Par: the fewest coins for the change. */
export const par = (coins: readonly number[], amount: number) => best(coins, amount).length

/** Biggest coin that still fits, every time: the way most people make change. */
export function greedy(coins: readonly number[], amount: number): number[] {
  const out: number[] = []
  for (const c of desc(coins)) while (amount >= c) { out.push(c); amount -= c }
  return out
}

/** A change where biggest-first takes more coins than par. Never happens with everyday coins. */
export const isTrap = (coins: readonly number[], amount: number) => greedy(coins, amount).length > par(coins, amount)

/** Coins written out for a reveal: "3 + 3". */
export const wayText = (xs: readonly number[]) => xs.join(' + ')

// ---------- shops ----------

export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
export const SHOP: Record<Level, string> = { Easy: 'Corner shop', Medium: 'Market', Hard: 'Moon market' }

/**
 * Each shop: the notes customers pay with, the range of change and of par,
 * and whether the change is shown. In the Market it isn't: work out paid −
 * bill yourself and press Hand over.
 */
export const SPECS: Record<Level, { notes: readonly number[]; lo: number; hi: number; par: readonly [number, number]; show: boolean }> = {
  Easy: { notes: [10, 20, 50], lo: 3, hi: 49, par: [2, 4], show: true },
  Medium: { notes: [50, 100], lo: 6, hi: 99, par: [3, 6], show: false },
  Hard: { notes: [10, 20], lo: 4, hi: 19, par: [2, 5], show: true },
}
/** Moon market: about this share of customers are greedy traps. */
export const TRAP_RATE = 0.5

/** The coins for a shift: everyday coins, or one Moon set for the whole Moon shift. */
export const coinsFor = (level: Level, rng: Rng = Math.random): readonly number[] => (level === 'Hard' ? pick(rng, MOON_SETS) : COINS)

export interface Customer { bill: number; paid: number }
export const changeOf = (c: Customer) => c.paid - c.bill

/** Every change a shop can ask for with these coins. The Market leaves out multiples of 5, so the subtraction is real. */
export function changes(level: Level, coins: readonly number[]): number[] {
  const s = SPECS[level], out: number[] = []
  for (let a = s.lo; a <= s.hi; a++) {
    const p = par(coins, a)
    if (p < s.par[0] || p > s.par[1]) continue
    if (level === 'Medium' && a % 5 === 0) continue
    out.push(a)
  }
  return out
}

/**
 * The next customer. The change comes from the shop's list (never the same
 * as the last customer's); in the Moon market about half of them are traps.
 * The note is one big enough to need change, and the bill is what's left.
 */
export function deal(level: Level, coins: readonly number[], prev = 0, rng: Rng = Math.random): Customer {
  const all = changes(level, coins).filter(a => a !== prev)
  let pool = all
  if (level === 'Hard') {
    const want = rng() < TRAP_RATE
    const fit = all.filter(a => isTrap(coins, a) === want)
    if (fit.length) pool = fit
  }
  const change = pick(rng, pool)
  const paid = pick(rng, SPECS[level].notes.filter(n => n > change))
  return { bill: paid - change, paid }
}

export const levelTag = (level: Level) => `shop:${level}`
export const bestKey = (level: Level) => `shop:${level}`

// ---------- serving ----------

/** Customers in a shift. */
export const SHIFT = 10
/** How long a customer waits, in ms: longer when the change needs more coins, and longer in the Market, where you work the change out first. */
export const patienceMs = (level: Level, parCoins: number) => (level === 'Medium' ? 12000 : 8000) + 2500 * parCoins
/** Share of patience a wrong Hand over costs (Market only). */
export const WRONG_COST = 0.25

/** Whether a coin still fits: in shops that show the change, a coin that would give too much bounces back. */
export const fits = (change: number, given: readonly number[], coin: number) => sum(given) + coin <= change

export type Verdict = 'par' | 'over' | 'gone'

/** Exact change hands over: at par, or over par. Anything else isn't a hand-over yet. */
export function judge(coins: readonly number[], change: number, given: readonly number[]): Verdict | null {
  if (sum(given) !== change) return null
  return given.length === par(coins, change) ? 'par' : 'over'
}

export const keepsCombo = (v: Verdict) => v === 'par'

/** Tips: 10 at par (15 when you beat biggest-first) times the combo multiplier, 3 over par, nothing if they walk off. */
export function points(v: Verdict, combo: number, trap: boolean): number {
  if (v === 'par') return (trap ? 15 : 10) * comboMult(combo)
  return v === 'over' ? 3 : 0
}

export function xpFor(v: Verdict, combo: number, ms: number): number {
  if (v === 'par') return xpForAnswer(combo, ms)
  return v === 'over' ? 5 : 0
}

