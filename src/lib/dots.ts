import type { Rng } from './rng'

/**
 * Dots: find a group of cards in which every colour shows up an even number of times.
 *
 * With k colours, a card is a non-empty set of colours, stored as a k-bit number:
 * bit c is set when the card has colour c. The deck is every such card once, so it
 * holds 2^k − 1 cards. A pile of cards has every colour even exactly when the XOR
 * of its numbers is 0 (XOR adds bits mod 2: two of a colour cancel).
 *
 * Why a group always exists: the table holds k + 1 cards. They can be picked in
 * 2^(k+1) ways (counting the empty pick), but a pick's XOR is one of only 2^k
 * patterns. More picks than patterns, so two different picks A and B share a
 * pattern (the pigeonhole principle). Put them together and drop the cards they
 * share: a shared card would appear twice and cancel anyway, so what is left
 * XORs to 0, and it is not empty because A ≠ B. In algebra: k + 1 vectors in a
 * k-dimensional space over the numbers mod 2 are always linearly dependent.
 *
 * Why the last cards are a group: each colour is on exactly 2^(k−1) cards of the
 * deck, an even number, so the whole deck XORs to 0. Every group removed XORs to
 * 0 too, so the cards still in play (table plus deck) always XOR to 0. When the
 * deck runs out, everything left on the table is one group.
 */

export const LEVELS = ['Learn', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Colours per card and cards on the table. The table always has one more card than there are colours. */
export const SPEC: Record<Level, { colours: number; table: number }> = {
  Learn: { colours: 4, table: 5 },
  Medium: { colours: 5, table: 6 },
  Hard: { colours: 6, table: 7 },
}

/** Seconds added to the clock for each hint step. */
export const HINT_MS = 5000

export const has = (card: number, colour: number) => ((card >> colour) & 1) === 1

/** The colours on a card, lowest first. */
export const coloursOf = (card: number, k: number) => Array.from({ length: k }, (_, c) => c).filter(c => has(card, c))

/** XOR of some cards: the bit for each colour is 1 where that colour is odd. */
export const xorOf = (cards: readonly number[]) => cards.reduce((a, c) => a ^ c, 0)

/** Every card with k colours: 1 … 2^k − 1. */
export const fullDeck = (k: number) => Array.from({ length: (1 << k) - 1 }, (_, i) => i + 1)

/** A valid group: at least one card, all different, and every colour even. */
export function isGroup(cards: readonly number[]): boolean {
  return cards.length > 0 && new Set(cards).size === cards.length && cards.every(c => c > 0) && xorOf(cards) === 0
}

/** One game: cards still to deal, the table (null where a slot is empty after the deck ran out), and the picked slots. */
export interface Run {
  level: Level
  deck: number[]
  table: (number | null)[]
  sel: number[]
  /** Groups cleared. */
  groups: number
  /** Groups in a row found without untapping a card or taking a hint. */
  combo: number
  best: number
  /** Hint steps taken over the whole run. */
  hints: number
  /** The hint step shown for the current table: 0 (none) to 3. */
  step: 0 | 1 | 2 | 3
}

/** Shuffle the full deck and lay out the first cards. */
export function deal(rng: Rng, level: Level): Run {
  const { colours, table } = SPEC[level]
  const deck = fullDeck(colours)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return { level, deck: deck.slice(table), table: deck.slice(0, table), sel: [], groups: 0, combo: 0, best: 0, hints: 0, step: 0 }
}

const filled = (table: readonly (number | null)[]) => table.flatMap((c, i) => (c === null ? [] : [i]))

/** Every valid group on the table, as lists of slots, smallest first. Exhaustive: at most 2^7 − 1 picks. */
export function groups(table: readonly (number | null)[]): number[][] {
  const slots = filled(table)
  const out: number[][] = []
  for (let pick = 1; pick < 1 << slots.length; pick++) {
    const g = slots.filter((_, j) => has(pick, j))
    if (xorOf(g.map(s => table[s]!)) === 0) out.push(g)
  }
  return out.sort((a, b) => a.length - b.length || a[0] - b[0])
}

export const isOver = (r: Run) => r.table.every(c => c === null)

/** What a tap did, so the page can play the right sound and animation. */
export interface TapResult {
  run: Run
  kind: 'pick' | 'unpick' | 'clear' | 'none'
  /** Colours that became even with this pick (two of them cancelled). */
  cancelled: number[]
  /** Colours that became odd with this pick. */
  turnedOdd: number[]
  /** The slots of the group just cleared. */
  cleared: number[]
  /** True when this clear used up the deck while cards are still on the table. */
  deckEmptied: boolean
}

/**
 * Tap the card in a slot. Picking adds it; tapping a picked card takes it back and
 * breaks the combo (backtracking is allowed but costs the streak). As soon as the
 * picked cards make a group it clears: the cards leave, new cards are dealt into
 * the same slots while the deck lasts, and the combo grows.
 */
export function tap(r: Run, slot: number): TapResult {
  const none: TapResult = { run: r, kind: 'none', cancelled: [], turnedOdd: [], cleared: [], deckEmptied: false }
  const card = r.table[slot]
  if (card === null || card === undefined) return none
  const k = SPEC[r.level].colours
  if (r.sel.includes(slot)) return { ...none, run: { ...r, sel: r.sel.filter(s => s !== slot), combo: 0 }, kind: 'unpick' }

  const before = xorOf(r.sel.map(s => r.table[s]!))
  const after = before ^ card
  const cancelled = coloursOf(card, k).filter(c => !has(after, c))
  const turnedOdd = coloursOf(card, k).filter(c => has(after, c))
  const sel = [...r.sel, slot]
  if (after !== 0) return { ...none, run: { ...r, sel }, kind: 'pick', cancelled, turnedOdd }

  const deck = r.deck.slice()
  const table = r.table.map((c, i) => (sel.includes(i) ? deck.shift() ?? null : c))
  const combo = r.combo + 1
  const run: Run = { ...r, deck, table, sel: [], groups: r.groups + 1, combo, best: Math.max(r.best, combo), step: 0 }
  return { run, kind: 'clear', cancelled, turnedOdd, cleared: sel, deckEmptied: r.deck.length > 0 && deck.length === 0 && !isOver(run) }
}

/** Take the next hint step (up to 3). Each step breaks the combo; the page adds HINT_MS to the clock. */
export function nextHint(r: Run): Run {
  if (r.step === 3 || isOver(r)) return r
  return { ...r, step: (r.step + 1) as 1 | 2 | 3, hints: r.hints + 1, combo: 0 }
}

/**
 * The hint for the current table, in three steps that go from a way of looking to a move:
 * 1. a fact to look for: a colour on only one card (that card can never be in a group),
 *    or else a colour on exactly two cards (take both or neither);
 * 2. a card that is in no group, if there is one, which the page fades;
 * 3. one card of the smallest group, which the page highlights.
 */
export function hintFor(table: readonly (number | null)[], k: number) {
  const cards = filled(table).map(s => table[s]!)
  const counts = Array.from({ length: k }, (_, c) => cards.filter(m => has(m, c)).length)
  const all = groups(table)
  const inSome = new Set(all.flat())
  return {
    lonely: counts.some(n => n === 1),
    paired: counts.some(n => n === 2),
    /** A slot whose card is in no group, or −1. */
    ruledOut: filled(table).find(s => !inSome.has(s)) ?? -1,
    /** A slot from the smallest group, or −1 if the table is empty. */
    start: all[0]?.[0] ?? -1,
  }
}

/** XP for clearing the deck, as in Nim and Balance: 30, plus 20/40/70 by level, plus 20 for a clear with no hints. */
export const xpForClear = (level: Level, hints: number) => 30 + { Learn: 20, Medium: 40, Hard: 70 }[level] + (hints === 0 ? 20 : 0)

/** Best (fastest) time per level, hint penalties included. */
export const bestKey = (level: Level) => `dots:${level}`
