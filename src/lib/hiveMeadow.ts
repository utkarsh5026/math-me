import { isSeven } from './hive'
import { hashSeed, seeded, shuffle } from './rng'

/**
 * Hive's meadow and bee (docs/feel/games-2-lift.md#hive). Every word you find
 * is planted as a flower, taller for a longer word, and a round bee flies from
 * letter to letter as you spell. This file is the plan: where each flower goes,
 * how it looks, and what the bee is doing. It never checks a word; that is
 * `check` in src/lib/hive.ts, and the bee only acts on its answer.
 */

/** The meadow's drawing box, in SVG units. The page scales it to its width. */
export const MEADOW_W = 320
export const MEADOW_H = 96

/**
 * The meadow's rows, back to front: where the ground is, how big a flower
 * stands there (further back is smaller) and how many places it has. 56
 * places in all, so a Hard board's 50 words still each get one of their own.
 */
export const ROWS: readonly { y: number; s: number; n: number }[] = [
  { y: 40, s: 0.6, n: 16 },
  { y: 55, s: 0.72, n: 15 },
  { y: 71, s: 0.86, n: 13 },
  { y: 90, s: 1, n: 12 },
]
/** How many flowers fit before places are used a second time. */
export const PLACES = ROWS.reduce((a, r) => a + r.n, 0)

/** One place in the meadow: its row, and where its stem meets the ground. */
export interface Place { row: number; x: number; y: number; s: number }

/** A small, steady number in [0, 1) from a string, so a word always looks the same. */
const unit = (s: string) => (hashSeed(s) % 10007) / 10007

/**
 * Every place in the meadow, in the order they fill. The order is shuffled by
 * the board, so flowers come up all over instead of in a line, and each place
 * is nudged a little so the rows don't look planted by a machine.
 */
export function places(seed: string): Place[] {
  const all: Place[] = []
  ROWS.forEach((r, row) => {
    const w = MEADOW_W / r.n
    for (let i = 0; i < r.n; i++) {
      const j = unit(`${seed}:${row}:${i}`)
      all.push({ row, x: w * (i + 0.5) + (j - 0.5) * w * 0.5, y: r.y + (unit(`${seed}:${i}:${row}`) - 0.5) * 4, s: r.s })
    }
  })
  return shuffle(seeded(hashSeed(`meadow:${seed}`)), all)
}

/** What grows from a word: a sunflower for a word with all seven letters, a little white daisy for a bonus word, else a flower. */
export type Kind = 'sun' | 'daisy' | 'bloom'
/** A flower's colour, one of the candy tones (`PALETTE` in src/components/ui.tsx). Longer words get the brighter ones, as the old chips did. */
export type FlowerTone = 'sun' | 'pink' | 'sky' | 'mint' | 'lime' | 'white'

/** A planted word, ready to draw: where it stands, how tall, what kind and colour, and the little things that make it its own. */
export interface Plant extends Place {
  word: string
  kind: Kind
  tone: FlowerTone
  /** Stem length at the front row, before the row's scale: longer for a longer word. */
  h: number
  /** Petals round the middle. */
  petals: 5 | 6
  /** How far the stem leans, in units, so no two flowers stand the same. */
  lean: number
}

/** Stem length for a word: 4 letters is short, every letter more adds 4, up to 8 letters. A sunflower stands tallest, a daisy lowest. */
export function stemFor(word: string, bonus: boolean): number {
  if (bonus) return 9
  if (isSeven(word)) return 34
  return 14 + 4 * (Math.min(word.length, 8) - 4)
}

/** A flower's colour by its word, the same rule the word chips use. */
export function toneFor(word: string, bonus: boolean): FlowerTone {
  if (bonus) return 'white'
  if (isSeven(word)) return 'sun'
  return word.length >= 7 ? 'pink' : word.length >= 6 ? 'sky' : word.length === 5 ? 'mint' : 'lime'
}

/**
 * The meadow for the words planted so far, in the order they were found
 * (`order`, everyday and bonus words together). The nth word takes the nth
 * place of `places`, so a flower never moves once it is up. Past the last
 * place, words go round again, half a step to the side.
 */
export function plant(seed: string, order: readonly string[], bonus: ReadonlySet<string> | readonly string[]): Plant[] {
  const spots = places(seed)
  const isBonus = (w: string) => ('has' in bonus ? bonus.has(w) : bonus.includes(w))
  return order.map((word, i) => {
    const p = spots[i % PLACES], lap = Math.floor(i / PLACES), b = isBonus(word)
    const r = unit(word)
    return {
      ...p,
      x: lap ? (p.x + (MEADOW_W / ROWS[p.row].n) * 0.5 * lap) % MEADOW_W : p.x,
      word,
      kind: b ? 'daisy' : isSeven(word) ? 'sun' : 'bloom',
      tone: toneFor(word, b),
      h: stemFor(word, b),
      petals: r < 0.5 ? 5 : 6,
      lean: (r * 10 % 1 - 0.5) * 6,
    }
  })
}

/** Back rows first, so flowers in front are drawn over the ones behind. */
export const byDepth = (ps: readonly Plant[]) => [...ps].sort((a, b) => a.y - b.y || a.x - b.x)

/** The top of a flower's head in meadow units: where the bee hovers to plant it or point at it. */
export const headOf = (p: Plant) => ({ x: p.x + p.lean * p.s, y: p.y - p.h * p.s })

/** Pollen on the bee's legs: one grain per letter typed, up to six (three a leg). */
export const pollenFor = (len: number) => Math.max(0, Math.min(len, 6))

/** What the last Enter did, as far as the bee is concerned: the kinds of `Flash` in src/components/HivePieces.tsx. */
export type Said = 'bad' | 'centre' | 'dup' | 'bonus' | 'good' | 'seven'

/**
 * What the bee is doing now, from what is plain to see.
 * - `letter`: a word is being typed; it hovers on the last letter, with a trail behind it.
 * - `plant`: a word just scored; it carries it down and plants it.
 * - `dance`: a word used all seven letters; it dances over the sunflower.
 * - `point`: the word was found already; it flies to that flower and points at it.
 * - `drop`: not a word (or too short, or a letter that isn't there); the pollen falls off.
 * - `look`: the middle letter was missing; it looks back at the middle.
 * - `rest`: nothing yet.
 * Typing always wins, so a new letter sends the bee back up at once, whatever it was doing.
 */
export type BeeMode = 'letter' | 'plant' | 'dance' | 'point' | 'drop' | 'look' | 'rest'

export function beeMode(word: string, said: Said | null | undefined): BeeMode {
  if (word) return 'letter'
  switch (said) {
    case 'good': case 'bonus': return 'plant'
    case 'seven': return 'dance'
    case 'dup': return 'point'
    case 'bad': return 'drop'
    case 'centre': return 'look'
    default: return 'rest'
  }
}
