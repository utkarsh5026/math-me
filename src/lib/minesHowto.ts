import type { Frame, HowToStep } from './howto'
import { flood, opening, type Board } from './mines'
import type { Tell } from './minesRound'

/**
 * Mines' How to play: three self-playing steps (dig and flag, solving a board
 * by logic, a twist). Plain data, so minesHowto.test.ts can replay every demo
 * against the real rules: every dig is a safe cell that could be proved safe,
 * every flag a mine that could be proved a mine, and the twist step needs the
 * twist. The board that draws it is src/components/MinesHowTo.tsx.
 */

/** The hand points at cells by index: c0, c1, ... */
export type MinesTarget = `c${number}`

export type MinesDemo = {
  /** Open cells, in the order they opened. */
  open: readonly number[]
  flags: readonly number[]
  /** The cell being pressed and held: the ring fills round it. */
  held: number | null
  /** The cell just dug: the mole pushes its sod up. */
  dug: number | null
  /** Every safe cell is open: the bombs turn into sweets and hop into the basket. */
  won: boolean
  /** The twist step: the rule card lights up while it decides a cell. */
  rule: boolean
  /** A cell ringed green: safe, the moment before it's dug. */
  safe: number | null
  pi: 'idle' | 'think' | 'aha' | 'cheer' | 'party'
}

export type MinesStep = HowToStep<MinesDemo, MinesTarget> & { board: Board }

/** What happened between two moments of a demo, for the garden: a dig or a flag, 'again' when the loop starts over, or null. */
export function tellOf(a: MinesDemo, z: MinesDemo): Tell | 'again' | null {
  if (z.open.length < a.open.length || z.flags.length < a.flags.length) return 'again'
  if (z.open.length > a.open.length) return { k: 'open', from: z.dug!, cells: z.open.slice(a.open.length), streak: 1, lucky: false, won: z.won }
  return z.flags.length > a.flags.length ? { k: 'flag', i: z.flags[z.flags.length - 1] } : null
}

const GLIDE = 650, TAP = 600, HOLD = 450

const cell = (i: number): MinesTarget => `c${i}`

/** The board as the game deals it: the opening already flooded open. */
function startOf(b: Board): MinesDemo {
  const k = opening(b)
  return { open: [...k.keys()].filter(i => k[i] === 0), flags: [], held: null, dug: null, won: false, rule: false, safe: null, pi: 'idle' }
}

/**
 * Writes a demo the way a player would play it: tap to dig, press and hold to
 * flag. Digging floods open with the game's own flood, and the last safe cell
 * wins, as in the game.
 */
function script(b: Board) {
  const frames: Frame<MinesDemo, MinesTarget>[] = []
  const k = opening(b), open = [...k.keys()].filter(i => k[i] === 0), flags: number[] = []
  const s = {
    dig(i: number, extra: Partial<MinesDemo> = {}) {
      open.push(...flood(b, k, i).map(([x]) => x))
      const won = b.mines.every((m, j) => m || k[j] === 0)
      frames.push({ hand: cell(i), ms: GLIDE }, { tap: true, set: { open: open.slice(), dug: i, safe: null, won, ...(won ? { pi: 'party' } : {}), ...extra }, ms: TAP })
      return s
    },
    flag(i: number, extra: Partial<MinesDemo> = {}) {
      flags.push(i)
      frames.push({ hand: cell(i), ms: GLIDE }, { tap: true, set: { held: i, dug: null }, ms: HOLD }, { set: { held: null, flags: flags.slice(), ...extra }, ms: 500 })
      return s
    },
    /** A beat with nothing played: Pi thinks, the rule card lights, a safe cell is ringed. */
    look(set: Partial<MinesDemo>, ms: number) { frames.push({ hand: null, set, ms }); return s },
    rest(ms: number) { frames.push({ hand: null, set: { dug: null }, ms }); return s },
    frames,
  }
  return s
}

const mines = (w: number, h: number, at: number[]) => Array.from({ length: w * h }, (_, i) => at.includes(i))

/** A 1 with one hidden cell beside it flags it; that flag fills another 1, so the cells round that one are safe. */
const DIG_FLAG: Board = { w: 4, h: 4, mines: mines(4, 4, [3, 4]), twist: 'classic', total: 2, open: 10, grade: 1 }
/** Five hidden cells, finished in four proved moves. */
const SOLVE: Board = { w: 3, h: 3, mines: mines(3, 3, [0, 5, 8]), twist: 'classic', total: 3, open: 6, grade: 2 }
/** All mines touch: once two are flagged, only the twist says the corner is safe. */
const TWIST: Board = { w: 4, h: 3, mines: mines(4, 3, [4, 8, 9]), twist: 'touch', total: 3, open: 3, grade: 3 }

export const MINES_HOWTO: MinesStep[] = [
  {
    board: DIG_FLAG,
    caption: 'Tap to dig, hold to flag',
    sub: 'A number counts the candy bombs in the 8 cells around it.',
    start: startOf(DIG_FLAG),
    frames: script(DIG_FLAG).flag(4).dig(1).rest(1600).frames,
    still: { open: [...startOf(DIG_FLAG).open, 1], flags: [4] },
  },
  {
    board: SOLVE,
    caption: 'Find every bomb by logic',
    sub: 'No guessing needed. A wrong dig costs a **heart**.',
    start: startOf(SOLVE),
    frames: script(SOLVE).flag(5).flag(8).dig(2).dig(1).rest(2600).frames,
    still: { open: [...startOf(SOLVE).open, 2, 1], flags: [5, 8], won: true, pi: 'party' },
  },
  {
    board: TWIST,
    caption: 'Some boards add a twist',
    sub: 'The rule card says which one. Use it like a number.',
    start: startOf(TWIST),
    frames: script(TWIST).flag(9).flag(8).look({ pi: 'think' }, 700).look({ rule: true, safe: 0, pi: 'aha' }, 1300).dig(0, { rule: false }).rest(2600).frames,
    still: { flags: [9, 8], rule: true, safe: 0, pi: 'aha' },
  },
]
