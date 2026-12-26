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
 * exact number of coins, three 2s in it, no 5s, two equal piles, or four
 * different coins. A wish is only dealt when it can be met and biggest-first
 * doesn't meet it, so each one is a decision. Every third order is a big one:
 * change over 100 there, and more moon coins than usual in the Moon market.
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

/** Who's at the counter. A plain customer wants the fewest coins; everyone else has a wish of their own. */
export type Kind = 'plain' | 'kid' | 'rider' | 'fuss' | 'nana' | 'twins' | 'magpie' | 'queen'
export const NAME: Record<Kind, string> = {
  plain: 'Your customer', kid: 'Pip', rider: 'Bea', fuss: 'Mr Fuss', nana: 'Nana Jo', twins: 'Dot and Dash', magpie: 'Maggie', queen: 'the Queen',
}

/**
 * Exactly n coins (and none of one coin, for the Queen); at least n of one
 * coin; none of one coin; at least n different coins; or two equal piles.
 */
export type Wish = { k: 'count'; n: number; no?: number } | { k: 'have'; coin: number; n: number } | { k: 'no'; coin: number } | { k: 'kinds'; n: number } | { k: 'pairs' }

/** Bea's buses take three 2s; Mr Fuss can't stand a 5; Dot and Dash share everything. */
export const BEA: Wish = { k: 'have', coin: 2, n: 3 }
export const FUSS: Wish = { k: 'no', coin: 5 }
export const TWINS: Wish = { k: 'pairs' }
/** Pip asks for this many coins more than the fewest, and between 4 and 6 in all. */
export const PIP_EXTRA = [1, 3] as const
export const PIP_COINS = [4, 6] as const
/** Nana Jo has two grandchildren, and wants two of one of these. */
export const NANA_COINS: readonly number[] = [5, 10, 20]
/** Maggie the magpie collects this many different coins. */
export const MAGPIE_KINDS: readonly number[] = [4, 5]
/** The Queen asks for this many coins, up to 3 more than the fewest, and never one of the coins biggest-first would reach for. */
export const QUEEN_COINS = [5, 7] as const
/** The most coins the best way to meet a wish may take, so every wish fits the slots on a phone (the twins' are in two piles of 4). */
export const wishMax = (w: Wish) => (w.k === 'pairs' ? 8 : 7)

const countOf = (xs: readonly number[], coin: number) => xs.filter(c => c === coin).length
/** The coin this customer won't take at all, if there is one. */
export const refuses = (w: Wish | null) => (w?.k === 'no' ? w.coin : w?.k === 'count' ? w.no : undefined)

/** Whether these coins are how the customer wants them (whatever they add up to). */
export function meets(wish: Wish | null, given: readonly number[]): boolean {
  if (!wish) return true
  if (wish.k === 'count') return given.length === wish.n && (wish.no === undefined || !given.includes(wish.no))
  if (wish.k === 'have') return countOf(given, wish.coin) >= wish.n
  if (wish.k === 'kinds') return new Set(given).size >= wish.n
  // Two equal piles, coin for coin: every coin needs a partner.
  if (wish.k === 'pairs') return given.every(c => countOf(given, c) % 2 === 0)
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

/** Every way to choose n of these coins, each once. */
const choose = (coins: readonly number[], n: number): number[][] =>
  n === 0 ? [[]] : coins.flatMap((c, k) => choose(coins.slice(k + 1), n - 1).map(rest => [c, ...rest]))

/**
 * The fewest coins that make the change and meet the wish, biggest first, or
 * null when nothing does. For three 2s: they have to be there, so set them
 * aside and make the rest in the fewest. For no 5s: leave the 5 out. For two
 * piles: make half in the fewest, twice. For four different coins: set aside
 * one of each for every choice of four, and keep the shortest.
 */
export function wishWay(coins: readonly number[], change: number, wish: Wish | null): number[] | null {
  if (!wish) return best(coins, change)
  if (wish.k === 'count') return exactly(coins.filter(c => c !== wish.no), change, wish.n)
  if (wish.k === 'pairs') return change % 2 ? null : best(coins, change / 2).flatMap(c => [c, c])
  if (wish.k === 'kinds') {
    const ways = choose(coins, wish.n).filter(four => sum(four) <= change).map(four => [...four, ...best(coins, change - sum(four))])
    return ways.length ? desc(ways.reduce((a, b) => (b.length < a.length ? b : a))) : null
  }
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
  if (kind === 'nana') for (const coin of NANA_COINS) out.push({ k: 'have', coin, n: 2 })
  if (kind === 'twins') out.push(TWINS)
  if (kind === 'magpie') for (const n of MAGPIE_KINDS) out.push({ k: 'kinds', n })
  if (kind === 'queen') for (let n = usual.length; n <= usual.length + 3; n++) for (const no of new Set(usual)) if (no !== 1) out.push({ k: 'count', n, no })
  return out.filter(w => {
    const [lo, hi] = kind === 'queen' ? QUEEN_COINS : PIP_COINS
    if (w.k === 'count' && (w.n < lo || w.n > hi)) return false
    const way = wishWay(coins, change, w)
    return !meets(w, usual) && way !== null && way.length <= wishMax(w)
  })
}

/** Whether a regular could have a wish for this change. Remembered, since every deal asks it of the shop's whole list. */
const known = new Map<string, boolean>()
function hasWish(kind: Kind, coins: readonly number[], change: number): boolean {
  const key = `${kind}:${coins}:${change}`
  let has = known.get(key)
  if (has === undefined) known.set(key, (has = wishesFor(kind, coins, change).length > 0))
  return has
}

// ---------- shops ----------

export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
export const SHOP: Record<Level, string> = { Easy: 'Corner shop', Medium: 'Market', Hard: 'Moon market' }

/** The notes customers pay with, and the range of change and of par. */
export interface Order { notes: readonly number[]; lo: number; hi: number; par: readonly [number, number] }
/**
 * Each shop's usual orders and its big ones, and whether the change is shown.
 * In the Market it isn't: work out paid − bill yourself and press Hand over.
 */
export const SPECS: Record<Level, Order & { big: Order; show: boolean }> = {
  Easy: { notes: [10, 20, 50], lo: 3, hi: 49, par: [2, 4], show: true, big: { notes: [200], lo: 101, hi: 199, par: [3, 6] } },
  Medium: { notes: [50, 100], lo: 6, hi: 99, par: [3, 6], show: false, big: { notes: [200, 500], lo: 101, hi: 199, par: [3, 7] } },
  Hard: { notes: [10, 20], lo: 4, hi: 19, par: [2, 5], show: true, big: { notes: [50], lo: 20, hi: 40, par: [3, 7] } },
}
/** Moon market: about this share of customers are greedy traps. */
export const TRAP_RATE = 0.5

/** The coins for a shift: everyday coins, or one Moon set for the whole Moon shift. */
export const coinsFor = (level: Level, rng: Rng = Math.random): readonly number[] => (level === 'Hard' ? pick(rng, MOON_SETS) : COINS)

export interface Customer { bill: number; paid: number; kind: Kind; wish: Wish | null; big: boolean }
export const changeOf = (c: Pick<Customer, 'bill' | 'paid'>) => c.paid - c.bill

/** Every change a shop can ask for with these coins. The Market leaves out multiples of 5, so the subtraction is real. */
export function changes(level: Level, coins: readonly number[], big = false): number[] {
  const s = big ? SPECS[level].big : SPECS[level], out: number[] = []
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
export function deal(level: Level, coins: readonly number[], prev = 0, rng: Rng = Math.random, kind: Kind = 'plain', big = false): Customer {
  const all = changes(level, coins, big).filter(a => a !== prev)
  const suits = kind === 'plain' ? [] : all.filter(a => hasWish(kind, coins, a))
  const regular = suits.length > 0
  let pool = regular ? suits : all
  if (level === 'Hard') {
    const want = rng() < TRAP_RATE
    const fit = all.filter(a => isTrap(coins, a) === want)
    if (fit.length) pool = fit
  }
  const change = pick(rng, pool)
  const paid = pick(rng, (big ? SPECS[level].big : SPECS[level]).notes.filter(n => n > change))
  return { bill: paid - change, paid, kind: regular ? kind : 'plain', wish: regular ? pick(rng, wishesFor(kind, coins, change)) : null, big }
}

export const levelTag = (level: Level) => `shop:${level}`
export const bestKey = (level: Level) => `shop:${level}`

// ---------- serving ----------

/** Customers in a shift. */
export const SHIFT = 10
/** Which places in the shift have a wish. They're the same every shift, so a perfect shift always scores the same. */
export const WISH_SPOTS: readonly number[] = [1, 3, 4, 5, 7, 8, 9]
/** Which places have a big order: every third one after the first. */
export const BIG_SPOTS: readonly number[] = [3, 6, 9]
/** Who takes the wish places: Pip first (a number of coins is the quickest wish to get), these in any order, then the Queen to close the shift. */
const REGULARS: Kind[] = ['rider', 'fuss', 'nana', 'twins', 'magpie']

/** Who comes to the shop, in order. The Moon market has its own traps, so nobody there has a wish. */
export function lineUp(level: Level, rng: Rng = Math.random): Kind[] {
  const out = Array<Kind>(SHIFT).fill('plain')
  if (level === 'Hard') return out
  const regulars: Kind[] = ['kid', ...shuffle(rng, REGULARS), 'queen']
  WISH_SPOTS.forEach((spot, k) => { out[spot] = regulars[k] })
  return out
}
/** How long a customer waits, in ms: longer when the change needs more coins, and longer in the Market, where you work the change out first, and longer for a wish or a big order. */
export const patienceMs = (level: Level, parCoins: number, wish = false, big = false) => (level === 'Medium' ? 12000 : 8000) + (wish ? 8000 : 0) + (big ? 6000 : 0) + 2500 * parCoins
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

/** Tips: 10 at par (15 when biggest-first would lose: a trap, or a wish), 5 more for a big order, times the combo multiplier; 3 over par, nothing if they walk off. */
export function points(v: Verdict, combo: number, trap: boolean, big = false): number {
  if (v === 'par') return ((trap ? 15 : 10) + (big ? 5 : 0)) * comboMult(combo)
  return v === 'over' ? 3 : 0
}

export function xpFor(v: Verdict, combo: number, ms: number): number {
  if (v === 'par') return xpForAnswer(combo, ms)
  return v === 'over' ? 5 : 0
}

