import type { Rng } from './rng'
import { boardXp } from './puzzle'

/**
 * Liars: a knights-and-knaves grid. Every person is honest (says only true
 * things) or a liar (says only false things). One honest person starts out
 * marked, with their clue showing. The player marks people honest or liar,
 * but only once the clues showing prove it: a right, proven mark shows that
 * person's clue too, a wrong mark is a mistake, and a mark the clues don't
 * prove yet is refused with "Not proven yet".
 *
 * The idea to discover is that a liar's clue is just as useful as an honest
 * one: flip it and it's true. "Ben says Cleo is honest" and Ben is a liar, so
 * Cleo is a liar. Bigger boards need proof by contradiction: "if Dev were
 * honest, row 2 would have three liars, but Eli says it has one".
 *
 * Checking is exact. A board has at most 20 people, so every honest/liar
 * assignment fits in a 20-bit number (bit i set = person i is a liar). The
 * checker keeps the list of assignments that agree with every mark and every
 * clue showing (true for honest speakers, false for liars) and narrows it as
 * marks land. A person is proven when every assignment left agrees on them.
 *
 * The generator works from a hidden answer. It marks the start person, then
 * keeps choosing one proven person, writing their clue (true if honest, false
 * if a liar) and checking what the new clue proves. It prefers clues that
 * prove one or two more people, so the deductions chain, and never a clue
 * that leaves nobody proven. Proofs only grow as clues appear, so the player
 * can mark proven people in any order and still reach the end, and once
 * everyone is proven there is exactly one answer.
 */

export type Clue =
  | { k: 'is'; t: number; liar: boolean }
  | { k: 'same'; a: number; b: number; same: boolean }
  | { k: 'nb'; t: number; n: number }
  | { k: 'odd'; t: number }
  | { k: 'row'; r: number; n: number }
  | { k: 'col'; c: number; n: number }
export type ClueKind = Clue['k']

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Board size and the clue kinds per level (ROADMAP.md, Phase 5: bigger grids get tough). */
export const RULES: Record<Level, { rows: number; cols: number; kinds: readonly ClueKind[] }> = {
  Learn: { rows: 3, cols: 3, kinds: ['is', 'same', 'nb', 'row', 'col'] },
  Easy: { rows: 4, cols: 4, kinds: ['is', 'same', 'nb', 'row', 'col'] },
  Hard: { rows: 4, cols: 5, kinds: ['is', 'same', 'nb', 'odd', 'row', 'col'] },
}

export interface Board {
  level: Level; rows: number; cols: number
  /** The answer: true = liar. */
  liars: readonly boolean[]
  /** Each person's clue, in their own voice. */
  clues: readonly Clue[]
  /** The honest person who starts marked, with their clue showing. */
  start: number
}

export const NAMES = ['Ada', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lu', 'Mo', 'Nia', 'Oz', 'Pia', 'Quin', 'Rex', 'Sol', 'Tia'] as const
const COLS = 'ABCDE'
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

type Shape = Pick<Board, 'rows' | 'cols'>

/** The up-to-8 people around cell i (rows, columns and diagonals). */
export function nbrs(b: Shape, i: number): number[] {
  const r = Math.floor(i / b.cols), c = i % b.cols, out: number[] = []
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const rr = r + dr, cc = c + dc
    if ((dr || dc) && rr >= 0 && rr < b.rows && cc >= 0 && cc < b.cols) out.push(rr * b.cols + cc)
  }
  return out
}
export const rowCells = (b: Shape, r: number) => Array.from({ length: b.cols }, (_, c) => r * b.cols + c)
export const colCells = (b: Shape, c: number) => Array.from({ length: b.rows }, (_, r) => r * b.cols + c)

/** The people a clue talks about. */
export function refs(b: Shape, cl: Clue): number[] {
  switch (cl.k) {
    case 'is': return [cl.t]
    case 'same': return [cl.a, cl.b]
    case 'nb': case 'odd': return nbrs(b, cl.t)
    case 'row': return rowCells(b, cl.r)
    case 'col': return colCells(b, cl.c)
  }
}

const maskOf = (cells: readonly number[]) => cells.reduce((m, i) => m | (1 << i), 0)
function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24)
}

/** The clue as a test on an assignment (bit i set = person i is a liar). */
export function compile(b: Shape, cl: Clue): (m: number) => boolean {
  switch (cl.k) {
    case 'is': { const bit = 1 << cl.t, want = cl.liar ? bit : 0; return m => (m & bit) === want }
    case 'same': {
      const a = cl.a, d = cl.b, same = cl.same
      return m => ((((m >>> a) ^ (m >>> d)) & 1) === 0) === same
    }
    case 'odd': { const mk = maskOf(nbrs(b, cl.t)); return m => (popcount(m & mk) & 1) === 1 }
    default: { const mk = maskOf(refs(b, cl)), n = cl.n; return m => popcount(m & mk) === n }
  }
}

/** Is the clue true when the people marked in `liars` are the liars? */
export const holds = (b: Shape, cl: Clue, liars: readonly boolean[]) => compile(b, cl)(liars.reduce((m, l, i) => (l ? m | (1 << i) : m), 0))

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const whose = (t: number, s: number) => (t === s ? 'my' : `${NAMES[t]}'s`)
/** Row and column names as the board shows them: rows 1, 2, 3…, columns A, B, C… */
export const rowName = (r: number) => `row ${r + 1}`
export const colName = (c: number) => `column ${COLS[c]}`

/** The clue in its speaker's own words. */
export function clueText(b: Shape, cl: Clue, s: number): string {
  switch (cl.k) {
    case 'is': return `${cl.t === s ? 'I am' : `${NAMES[cl.t]} is`} ${cl.liar ? 'a liar' : 'honest'}.`
    case 'same': {
      const [x, y] = cl.a === s ? [NAMES[cl.b], 'I'] : cl.b === s ? [NAMES[cl.a], 'I'] : [NAMES[cl.a], NAMES[cl.b]]
      return `${x} and ${y} are ${cl.same ? 'the same kind' : 'different kinds'}.`
    }
    case 'nb': {
      const all = nbrs(b, cl.t).length
      if (cl.n === 0) return `None of ${whose(cl.t, s)} neighbours is a liar.`
      if (cl.n === all) return `All of ${whose(cl.t, s)} neighbours are liars.`
      return `Exactly ${WORD[cl.n]} of ${whose(cl.t, s)} neighbours ${cl.n === 1 ? 'is a liar' : 'are liars'}.`
    }
    case 'odd': return `${cap(whose(cl.t, s))} neighbours hold an odd number of liars.`
    case 'row': case 'col': {
      const where = cl.k === 'row' ? rowName(cl.r) : colName(cl.c)
      const all = cl.k === 'row' ? b.cols : b.rows
      if (cl.n === 0) return `${cap(where)} has no liars.`
      if (cl.n === all) return `Everyone in ${where} is a liar.`
      return `${cap(where)} has exactly ${WORD[cl.n]} ${cl.n === 1 ? 'liar' : 'liars'}.`
    }
  }
}

/** The clue in a few letters, for the little card its speaker holds up at the end. */
export function cardText(cl: Clue, s: number): string {
  const who = (t: number) => (t === s ? 'me' : NAMES[t])
  switch (cl.k) {
    case 'is': return `${who(cl.t)}: ${cl.liar ? 'liar' : 'honest'}`
    case 'same': return `${who(cl.a)} ${cl.same ? '=' : '≠'} ${who(cl.b)}`
    case 'nb': return `by ${who(cl.t)}: ${cl.n}`
    case 'odd': return `by ${who(cl.t)}: odd`
    case 'row': return `${rowName(cl.r)}: ${cl.n}`
    case 'col': return `col ${COLS[cl.c]}: ${cl.n}`
  }
}

/** What a liar's clue really tells you: its opposite, in the narrator's words. */
export function truthText(b: Shape, cl: Clue): string {
  switch (cl.k) {
    case 'is': return `${NAMES[cl.t]} is ${cl.liar ? 'honest' : 'a liar'}.`
    case 'same': return `${NAMES[cl.a]} and ${NAMES[cl.b]} are ${cl.same ? 'different kinds' : 'the same kind'}.`
    case 'odd': return `${NAMES[cl.t]}'s neighbours hold an even number of liars.`
    default: {
      const where = cl.k === 'nb' ? `${NAMES[cl.t]}'s neighbours` : cap(cl.k === 'row' ? rowName(cl.r) : colName(cl.c))
      const all = cl.k === 'nb' ? nbrs(b, cl.t).length : cl.k === 'row' ? b.cols : b.rows
      const verb = cl.k === 'nb' ? 'include' : 'has'
      if (cl.n === 0) return `${where} ${verb} at least one liar.`
      if (cl.n === all) return `${where} ${verb} at least one honest person.`
      if (cl.k === 'nb') return `Not exactly ${WORD[cl.n]} of ${NAMES[cl.t]}'s neighbours ${cl.n === 1 ? 'is a liar' : 'are liars'}.`
      return `${where} doesn't have exactly ${WORD[cl.n]} ${cl.n === 1 ? 'liar' : 'liars'}.`
    }
  }
}

// ---------- The exact checker ----------

/** What the player knows: each person's mark (-1 unmarked, 0 honest, 1 liar) and every assignment still possible. */
export interface Know { marks: Int8Array; cands: Int32Array }

/** The assignments in `cands` where `cell` is a liar (or honest), and its clue is false (or true) to match. */
function narrow(b: Shape, cands: Int32Array, cell: number, liar: boolean, cl: Clue): Int32Array {
  const test = compile(b, cl), bit = 1 << cell, want = liar ? bit : 0
  const out = new Int32Array(cands.length)
  let n = 0
  for (let k = 0; k < cands.length; k++) {
    const m = cands[k]
    if ((m & bit) === want && test(m) !== liar) out[n++] = m
  }
  return out.slice(0, n)
}

/** The start of a board: only the start person marked (honest) and their clue showing. */
export function begin(b: Pick<Board, 'rows' | 'cols' | 'clues' | 'start'>): Know {
  const N = b.rows * b.cols, bit = 1 << b.start, test = compile(b, b.clues[b.start])
  const buf = new Int32Array(1 << (N - 1))
  let n = 0
  for (let m = 0; m < 1 << N; m++) if (!(m & bit) && test(m)) buf[n++] = m
  const marks = new Int8Array(N).fill(-1)
  marks[b.start] = 0
  return { marks, cands: buf.slice(0, n) }
}

/** What the clues showing prove about each person: -1 not proven, 0 honest, 1 liar. Marked people count as proven. */
export function proven(know: Know): Int8Array {
  const N = know.marks.length, out = new Int8Array(N).fill(-1)
  if (!know.cands.length) return out
  let all1 = -1, all0 = -1
  for (let k = 0; k < know.cands.length; k++) { all1 &= know.cands[k]; all0 &= ~know.cands[k] }
  for (let i = 0; i < N; i++) out[i] = (all1 >>> i) & 1 ? 1 : (all0 >>> i) & 1 ? 0 : -1
  return out
}

/** Can `cell` be marked `liar` right now? 'right' if proven so, 'wrong' if proven the other way, 'unproven' otherwise. */
export function judge(know: Know, cell: number, liar: boolean): 'right' | 'wrong' | 'unproven' {
  const p = proven(know)[cell]
  return p === -1 ? 'unproven' : (p === 1) === liar ? 'right' : 'wrong'
}

/** The knowledge after a right mark: the person marked and their clue showing. Never changes its input. */
export function learn(b: Pick<Board, 'rows' | 'cols' | 'clues'>, know: Know, cell: number, liar: boolean): Know {
  const marks = know.marks.slice()
  marks[cell] = liar ? 1 : 0
  return { marks, cands: narrow(b, know.cands, cell, liar, b.clues[cell]) }
}

export const unmarked = (know: Know) => know.marks.reduce((s, v) => s + (v === -1 ? 1 : 0), 0)

/**
 * The waves of a solve: who is proven at the start, then who is proven once
 * all of those are marked, and so on. Null if the board gets stuck.
 */
export function waves(b: Board): number[][] | null {
  let know = begin(b)
  const out: number[][] = []
  for (;;) {
    const p = proven(know), wave: number[] = []
    for (let i = 0; i < p.length; i++) if (know.marks[i] === -1 && p[i] !== -1) wave.push(i)
    if (!wave.length) return unmarked(know) ? null : out
    for (const i of wave) know = learn(b, know, i, p[i] === 1)
    out.push(wave)
  }
}

// ---------- The board maker ----------

const pickOf = <T,>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]

/** A random clue for speaker s: true if s is honest, false if s is a liar. */
function randomClue(b: Shape, rng: Rng, kinds: readonly ClueKind[], s: number, liars: number): Clue {
  const N = b.rows * b.cols, near = nbrs(b, s)
  for (;;) {
    const k = pickOf(rng, kinds)
    let cl: Clue
    if (k === 'is') cl = { k, t: rng() < 0.6 ? pickOf(rng, near) : Math.floor(rng() * N), liar: rng() < 0.5 }
    else if (k === 'same') cl = { k, a: rng() < 0.5 ? s : pickOf(rng, near), b: Math.floor(rng() * N), same: rng() < 0.5 }
    else if (k === 'nb' || k === 'odd') {
      const t = rng() < 0.6 ? s : pickOf(rng, near)
      cl = k === 'odd' ? { k, t } : { k, t, n: Math.floor(rng() * (Math.min(nbrs(b, t).length, 4) + 1)) }
    } else if (k === 'row') cl = { k, r: Math.floor(rng() * b.rows), n: Math.floor(rng() * (b.cols + 1)) }
    else cl = { k: 'col', c: Math.floor(rng() * b.cols), n: Math.floor(rng() * (b.rows + 1)) }
    if (cl.k === 'is' && cl.t === s) continue // "I am honest" says nothing
    if (cl.k === 'same' && cl.a === cl.b) continue
    if (compile(b, cl)(liars) === !((liars >>> s) & 1)) return cl
  }
}

/** How many clues the maker tries for each person before taking the best. */
const CLUE_TRIES = 14

/**
 * How much the maker likes each kind of clue. "Ben is a liar" names one
 * person, so a board of only those is a plain chain; counting clues make the
 * player combine two clues, which is where the fun is.
 */
const KIND_WEIGHT: Record<ClueKind, number> = { is: 0.7, same: 0.8, nb: 1.2, odd: 1.2, row: 1.15, col: 1.15 }

/**
 * A clue's score from how many more people it proves (`fresh`), whether it
 * narrows the answers at all, and its kind. Below 0 means it leaves nobody to
 * mark, which the maker never takes.
 */
function clueScore(cl: Clue, fresh: number, ready: number, narrows: boolean, last: boolean): number {
  if (last) return 1
  if (ready === 0) return -1
  const base = fresh === 1 ? 3 : fresh === 2 ? 2.6 : fresh > 2 ? 4 / fresh : narrows ? 2.2 : 0.2
  return base * KIND_WEIGHT[cl.k]
}

/** A step-by-step solvable board for the level, from `rng`. */
export function generate(level: Level, rng: Rng = Math.random): Board {
  const { rows, cols, kinds } = RULES[level], shape = { rows, cols }, N = rows * cols
  for (;;) {
    let liars = 0
    for (let i = 0; i < N; i++) if (rng() < 0.42) liars |= 1 << i
    const nLiars = popcount(liars)
    if (nLiars < Math.ceil(N / 4) || nLiars > Math.floor(N * 0.6)) continue
    const honest = Array.from({ length: N }, (_, i) => i).filter(i => !((liars >>> i) & 1))
    const start = pickOf(rng, honest)
    const clues: Clue[] = new Array(N)
    const board = { rows, cols, clues, start }
    // Only the start is known at first: honest, by the rules. Every assignment with them honest is open.
    const all = new Int32Array(1 << (N - 1))
    for (let m = 0, n = 0; m < 1 << N; m++) if (!((m >>> start) & 1)) all[n++] = m
    let know: Know = { marks: new Int8Array(N).fill(-1), cands: all }
    // Reveal proven people one at a time, the start first, writing each clue as they appear.
    while (unmarked(know)) {
      const p = proven(know)
      const ready = Array.from({ length: N }, (_, i) => i).filter(i => know.marks[i] === -1 && p[i] !== -1)
      const cell = pickOf(rng, ready), liar = p[cell] === 1
      const before = ready.length - 1, last = unmarked(know) === 1
      // One sure step among the choices: "Gus is a liar" about someone not proven yet always proves them.
      const tries = Array.from({ length: CLUE_TRIES }, () => randomClue(shape, rng, kinds, cell, liars))
      const unsure = Array.from({ length: N }, (_, i) => i).filter(i => i !== cell && p[i] === -1)
      if (unsure.length) { const t = pickOf(rng, unsure); tries.push({ k: 'is', t, liar: !!((liars >>> t) & 1) !== liar }) }
      let pick = { cl: tries[0], score: -Infinity }
      for (const cl of tries) {
        // Who would be proven with this clue showing, without building the narrowed list.
        const test = compile(shape, cl)
        let n = 0, all1 = -1, all0 = -1
        for (let k = 0; k < know.cands.length; k++) {
          const m = know.cands[k]
          if (test(m) !== liar) { n++; all1 &= m; all0 &= ~m }
        }
        let ready2 = 0
        for (let i = 0; i < N; i++) if (i !== cell && know.marks[i] === -1 && ((all1 | all0) >>> i) & 1) ready2++
        const score = clueScore(cl, ready2 - before, ready2, n < know.cands.length, last)
        if (score > pick.score) pick = { cl, score }
      }
      clues[cell] = pick.cl
      know = learn(board, know, cell, liar)
    }
    return { level, rows, cols, liars: Array.from({ length: N }, (_, i) => !!((liars >>> i) & 1)), clues: [...clues], start }
  }
}

// ---------- What people say when they're marked ----------

/** What an honest person says once they're proven honest. */
export const HONEST_LINES = ['Told you so!', 'Cross my heart!', 'Truth wins!', 'Nothing to hide!', 'Honest, always!', 'Knew you would!'] as const
/** What a liar says once they're caught. Some are caught out, and some are one last lie. */
export const LIAR_LINES = ['Busted…', 'Who, me?', "I'm totally honest!", 'Rats!', 'Never lied once!', 'You got me…'] as const
/** What someone says to a mark the clues don't prove yet. */
export const PROVE_LINE = 'Prove it!'
/** What someone says to a wrong mark. */
export const WRONG_LINE = 'Nope!'

/** The line for the nth person marked, so lines vary through a solve. */
export const lineFor = (liar: boolean, n: number) => (liar ? LIAR_LINES : HONEST_LINES)[n % (liar ? LIAR_LINES.length : HONEST_LINES.length)]

// ---------- Scoring ----------

/** Stars by mistakes, like Mines: 3 with none, one fewer per mistake, never below 1. */
export const starsFor = (mistakes: number) => Math.max(1, 3 - mistakes)

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `liars:${level}`
