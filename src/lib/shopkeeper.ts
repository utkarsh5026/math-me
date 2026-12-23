import { comboMult, xpForAnswer } from './game'
import { pick, shuffle, type Rng } from './rng'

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
 * In the Corner shop and the Market, most customers have a wish instead: an
 * exact number of coins, three 2s in it, or no 5s. A wish is only dealt when
 * it can be met and biggest-first doesn't meet it, so each one is a decision.
 *
 * The page is src/pages/Shopkeeper.tsx; the counter, coins and slots are in
 * src/components/ShopPieces.tsx, the customers in src/components/ShopPeople.tsx.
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

// ---------- wishes ----------

/** Who's at the counter: Pip the kid, Bea the bus rider and Mr Fuss have wishes; a plain customer wants the fewest coins. */
export type Kind = 'plain' | 'kid' | 'rider' | 'fuss'
export const NAME: Record<Kind, string> = { plain: 'Your customer', kid: 'Pip', rider: 'Bea', fuss: 'Mr Fuss' }

/** Exactly n coins; at least n of one coin; or none of one coin. */
export type Wish = { k: 'count'; n: number } | { k: 'have'; coin: number; n: number } | { k: 'no'; coin: number }

/** Bea's buses take three 2s; Mr Fuss can't stand a 5. */
export const BEA: Wish = { k: 'have', coin: 2, n: 3 }
export const FUSS: Wish = { k: 'no', coin: 5 }
/** Pip asks for this many coins more than the fewest, and between 4 and 6 in all. */
export const PIP_EXTRA = [1, 3] as const
export const PIP_COINS = [4, 6] as const
/** The most coins the best way to meet a wish may take, so every wish fits the slots on a phone. */
export const WISH_MAX = 7

const countOf = (xs: readonly number[], coin: number) => xs.filter(c => c === coin).length

/** Whether these coins are how the customer wants them (whatever they add up to). */
export function meets(wish: Wish | null, given: readonly number[]): boolean {
  if (!wish) return true
  if (wish.k === 'count') return given.length === wish.n
  if (wish.k === 'have') return countOf(given, wish.coin) >= wish.n
  return !given.includes(wish.coin)
}

/** A way to make `amount` with exactly n coins, biggest coins first, or null. Exact: tries every choice that can still add up. */
export function exactly(coins: readonly number[], amount: number, n: number): number[] | null {
  const big = desc(coins), small = big[big.length - 1]
  const go = (k: number, left: number, need: number): number[] | null => {
    if (need === 0) return left === 0 ? [] : null
    if (k === big.length || left < need * small || left > need * big[k]) return null
    const c = big[k]
    if (c <= left) { const rest = go(k, left - c, need - 1); if (rest) return [c, ...rest] }
    return go(k + 1, left, need)
  }
  return go(0, amount, n)
}

/**
 * The fewest coins that make the change and meet the wish, biggest first, or
 * null when nothing does. For three 2s: they have to be there, so set them
 * aside and make the rest in the fewest. For no 5s: leave the 5 out.
 */
export function wishWay(coins: readonly number[], change: number, wish: Wish | null): number[] | null {
  if (!wish) return best(coins, change)
  if (wish.k === 'count') return exactly(coins, change, wish.n)
  if (wish.k === 'no') { const rest = coins.filter(c => c !== wish.coin); return rest.includes(1) ? best(rest, change) : null }
  const left = change - wish.coin * wish.n
  return left < 0 || !coins.includes(wish.coin) ? null : desc([...Array<number>(wish.n).fill(wish.coin), ...best(coins, left)])
}

/** The wishes a regular could have for this change: each can be met, and never by biggest-first. */
export function wishesFor(kind: Kind, coins: readonly number[], change: number): Wish[] {
  const usual = greedy(coins, change), out: Wish[] = []
  if (kind === 'kid') for (let e = PIP_EXTRA[0]; e <= PIP_EXTRA[1]; e++) out.push({ k: 'count', n: usual.length + e })
  if (kind === 'rider') out.push(BEA)
  if (kind === 'fuss') out.push(FUSS)
  return out.filter(w => {
    if (w.k === 'count' && (w.n < PIP_COINS[0] || w.n > PIP_COINS[1])) return false
    const way = wishWay(coins, change, w)
    return !meets(w, usual) && way !== null && way.length <= WISH_MAX
  })
}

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

export interface Customer { bill: number; paid: number; kind: Kind; wish: Wish | null }
export const changeOf = (c: Pick<Customer, 'bill' | 'paid'>) => c.paid - c.bill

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
 * A regular gets a change their wish suits; if there is none, they come as a
 * plain customer.
 */
export function deal(level: Level, coins: readonly number[], prev = 0, rng: Rng = Math.random, kind: Kind = 'plain'): Customer {
  const all = changes(level, coins).filter(a => a !== prev)
  const suits = kind === 'plain' ? [] : all.filter(a => wishesFor(kind, coins, a).length > 0)
  const regular = suits.length > 0
  let pool = regular ? suits : all
  if (level === 'Hard') {
    const want = rng() < TRAP_RATE
    const fit = all.filter(a => isTrap(coins, a) === want)
    if (fit.length) pool = fit
  }
  const change = pick(rng, pool)
  const paid = pick(rng, SPECS[level].notes.filter(n => n > change))
  return { bill: paid - change, paid, kind: regular ? kind : 'plain', wish: regular ? pick(rng, wishesFor(kind, coins, change)) : null }
}

export const levelTag = (level: Level) => `shop:${level}`
export const bestKey = (level: Level) => `shop:${level}`

// ---------- serving ----------

/** Customers in a shift. */
export const SHIFT = 10
/** Which places in the shift have a wish. They're the same every shift, so a perfect shift always scores the same. */
export const WISH_SPOTS: readonly number[] = [1, 3, 4, 5, 7, 8, 9]
/** Who takes those places: Pip first (a number of coins is the quickest wish to get), then these in any order. */
const REGULARS: Kind[] = ['kid', 'kid', 'rider', 'rider', 'fuss', 'fuss']

/** Who comes to the shop, in order. The Moon market has its own traps, so nobody there has a wish. */
export function lineUp(level: Level, rng: Rng = Math.random): Kind[] {
  const out = Array<Kind>(SHIFT).fill('plain')
  if (level === 'Hard') return out
  const regulars: Kind[] = ['kid', ...shuffle(rng, REGULARS)]
  WISH_SPOTS.forEach((spot, k) => { out[spot] = regulars[k] })
  return out
}
/** How long a customer waits, in ms: longer when the change needs more coins, and longer in the Market, where you work the change out first, and longer for a wish. */
export const patienceMs = (level: Level, parCoins: number, wish = false) => (level === 'Medium' ? 12000 : 8000) + (wish ? 8000 : 0) + 2500 * parCoins
/** Share of patience a wrong Hand over costs (Market only). */
export const WRONG_COST = 0.25

/** Whether a coin still fits: in shops that show the change, a coin that would give too much bounces back. */
export const fits = (change: number, given: readonly number[], coin: number) => sum(given) + coin <= change

export type Verdict = 'par' | 'over' | 'gone'

/** Exact change that meets the wish hands over: at par, or over par. Anything else isn't a hand-over yet. */
export function judge(coins: readonly number[], change: number, given: readonly number[], wish: Wish | null = null): Verdict | null {
  if (sum(given) !== change || !meets(wish, given)) return null
  return given.length === wishWay(coins, change, wish)?.length ? 'par' : 'over'
}

export const keepsCombo = (v: Verdict) => v === 'par'

/** Tips: 10 at par (15 when biggest-first would lose: a trap, or a wish) times the combo multiplier, 3 over par, nothing if they walk off. */
export function points(v: Verdict, combo: number, trap: boolean): number {
  if (v === 'par') return (trap ? 15 : 10) * comboMult(combo)
  return v === 'over' ? 3 : 0
}

export function xpFor(v: Verdict, combo: number, ms: number): number {
  if (v === 'par') return xpForAnswer(combo, ms)
  return v === 'over' ? 5 : 0
}

