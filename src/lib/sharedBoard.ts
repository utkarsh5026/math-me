import * as code from './code'
import * as liars from './liars'
import * as loop from './loop'
import * as mines from './mines'
import * as pour from './pour'
import * as wrap from './wrap'
import { DAILY_MODES, planFor, type DailyMode, type Solve } from './dailyPuzzle'
import { hashSeed, pick, seeded } from './rng'

/**
 * Boards that more than one person plays: today's Daily Puzzle, and any board
 * a friend sends as a link.
 *
 * A link carries the board itself, not a seed, so it keeps opening the same
 * board after a generator changes. It also comes from outside, so nothing in
 * it is trusted: par, answers and the solution are worked out again here, and
 * a board that isn't fair (more than one answer, a clue that's false) is
 * refused. The text in a link is scrambled, so the friend's score, or a code's
 * answer, isn't there to be read by accident. That is a courtesy, not a lock.
 */
export type Shared =
  | { mode: 'pour'; level: pour.Level; board: pour.Board }
  | { mode: 'loop'; level: loop.Level; board: loop.Board }
  | { mode: 'code'; level: code.Level; board: code.Board }
  | { mode: 'wrap'; level: wrap.Level; board: wrap.Board }
  | { mode: 'liars'; level: liars.Level; board: liars.Board }
  | { mode: 'mines'; level: mines.Level; board: mines.Board }

/** The day's board: the same for everyone, worked out from the date. */
export function dailyBoard(day: string): Shared {
  const { mode, level } = planFor(day), rng = seeded(hashSeed(`${mode}:${day}`))
  switch (mode) {
    case 'pour': return { mode, level, board: pour.generate(level, rng) }
    case 'loop': return { mode, level, board: loop.generate(level, rng) }
    case 'code': return { mode, level, board: code.generate(level, rng) }
    case 'wrap': return { mode, level, board: wrap.generate(level, rng) }
    case 'liars': { const l = level as liars.Level; return { mode, level: l, board: liars.generate(l, rng) } }
    case 'mines': return { mode, level, board: mines.generate(level, pick(rng, ['touch', 'loners', 'nothree'] as const), rng) }
  }
}

// ---------- a board as text ----------

const c36 = (n: number) => n.toString(36)
const n36 = (s: string) => parseInt(s, 36)
/** Yes/no cells, four to a hex digit. */
const packBits = (b: readonly boolean[]) => {
  let s = ''
  for (let i = 0; i < b.length; i += 4) s += [0, 1, 2, 3].reduce((v, k) => v * 2 + (b[i + k] ? 1 : 0), 0).toString(16)
  return s
}
const openBits = (s: string, n: number): boolean[] | null =>
  /^[0-9a-f]+$/.test(s) && s.length === Math.ceil(n / 4) ? Array.from({ length: n }, (_, i) => !!((parseInt(s[i >> 2], 16) >> (3 - (i % 4))) & 1)) : null

const packClue = (c: liars.Clue): string => {
  switch (c.k) {
    case 'is': return `i${c36(c.t)}${+c.liar}`
    case 'same': return `s${c36(c.a)}${c36(c.b)}${+c.same}`
    case 'nb': return `n${c36(c.t)}${c.n}`
    case 'odd': return `o${c36(c.t)}`
    case 'row': return `r${c.r}${c.n}`
    case 'col': return `c${c.c}${c.n}`
  }
}
function openClues(s: string, rows: number, cols: number): liars.Clue[] | null {
  const parts = s.match(/i[0-9a-z][01]|s[0-9a-z]{2}[01]|n[0-9a-z]\d|o[0-9a-z]|r\d\d|c\d\d/g) ?? [], N = rows * cols
  if (parts.join('') !== s || parts.length !== N) return null
  const out: liars.Clue[] = []
  for (const p of parts) {
    const x = n36(p[1]), y = n36(p[2] ?? '0')
    if (x >= (p[0] === 'r' ? rows : p[0] === 'c' ? cols : N) || (p[0] === 's' && y >= N)) return null
    out.push(p[0] === 'i' ? { k: 'is', t: x, liar: p[2] === '1' } : p[0] === 's' ? { k: 'same', a: x, b: y, same: p[3] === '1' } : p[0] === 'n' ? { k: 'nb', t: x, n: y }
      : p[0] === 'o' ? { k: 'odd', t: x } : p[0] === 'r' ? { k: 'row', r: x, n: y } : { k: 'col', c: x, n: y })
  }
  return out
}

const LEVELS = { pour: pour.LEVELS, loop: loop.LEVELS, code: code.LEVELS, wrap: wrap.LEVELS, liars: liars.LEVELS, mines: mines.LEVELS }

/** A board as short plain text: its game, level and pieces. Two boards are the same board exactly when their codes match. */
export function codeOf(s: Shared): string {
  const at = `${s.mode}.${(LEVELS[s.mode] as readonly string[]).indexOf(s.level)}`
  switch (s.mode) {
    case 'pour': return `${at}.${s.board.join('-')}`
    case 'loop': return `${at}.${s.board.w}.${s.board.h}.${packBits(s.board.inside)}.${packBits(s.board.clues.map(c => c !== null))}`
    case 'code': return `${at}.${s.board.fams.map(c36).join('')}.${s.board.secret}`
    case 'wrap': return `${at}.${s.board.n}.${s.board.tiles.map(c36).join('')}`
    case 'liars': return `${at}.${s.board.rows}.${s.board.cols}.${s.board.start}.${packBits(s.board.liars)}.${s.board.clues.map(packClue).join('')}`
    case 'mines': return `${at}.${s.board.w}.${s.board.h}.${mines.TWISTS.indexOf(s.board.twist)}.${s.board.open}.${packBits(s.board.mines)}`
  }
}

const whole = (s: string | undefined, lo: number, hi: number): number | null => (s !== undefined && /^\d{1,3}$/.test(s) && +s >= lo && +s <= hi ? +s : null)

/** The board a code stands for, or null if it is damaged or isn't a fair board. */
export function fromCode(text: string): Shared | null {
  const [m, l, ...f] = text.split('.'), mode = m as DailyMode
  if (!DAILY_MODES.includes(mode)) return null
  const level = whole(l, 0, LEVELS[mode].length - 1)
  if (level === null) return null
  switch (mode) {
    case 'pour': {
      const b = (f[0] ?? '').split('-').map(x => whole(x, 1, 30))
      // Every set of jugs is fair (either it can be done or the gcd says no), as long as the target isn't simply a full jug or bigger than all of them.
      if (f.length !== 1 || (b.length !== 3 && b.length !== 4) || b.includes(null)) return null
      const board = b as number[], caps = pour.capsOf(board), target = pour.targetOf(board)
      if (new Set(caps).size !== caps.length || caps.includes(target) || target > Math.max(...caps)) return null
      return { mode, level: pour.LEVELS[level], board }
    }
    case 'loop': {
      const w = whole(f[0], 3, 9), h = whole(f[1], 3, 9)
      if (f.length !== 4 || w === null || h === null) return null
      const inside = openBits(f[2], w * h), shown = openBits(f[3], w * h)
      if (!inside || !shown || !loop.isLoopRegion(w, h, inside)) return null
      const clues = loop.cluesOf(w, h, inside).map((c, i) => (shown[i] ? c : null))
      if (loop.countSolutions(w, h, clues).count !== 1) return null
      return { mode, level: loop.LEVELS[level], board: { w, h, level: loop.LEVELS[level], clues, inside, loop: loop.loopOf(w, h, inside) } }
    }
    case 'code': {
      const secret = whole(f[1], 0, 124)
      if (f.length !== 2 || secret === null || !/^[0-9a-z]{3,6}$/.test(f[0])) return null
      const fams = [...f[0]].map(n36)
      if (new Set(fams).size !== fams.length || fams.some(x => x >= code.FAMILIES.length)) return null
      const truth = fams.map(x => code.FAMILIES[x].of(code.digits(secret)))
      if (!code.fair(fams, truth)) return null
      const worlds = code.worldsOf(fams), all = worlds.map((_, i) => i), { can } = code.solver({ fams, worlds })
      let par = 0
      while (!can(all, par)) par++
      return { mode, level: code.LEVELS[level], board: { level: code.LEVELS[level], fams, truth, secret, worlds, codes: new Set(worlds.map(x => x.code)).size, par } }
    }
    case 'wrap': {
      const n = whole(f[0], 3, 5)
      if (f.length !== 2 || n === null || f[1].length !== n * n || !/^[0-9a-z]+$/.test(f[1])) return null
      const tiles = [...f[1]].map(n36)
      if (new Set(tiles).size !== n * n || tiles.some(t => t >= n * n) || wrap.isSolved(tiles)) return null
      const lv = wrap.LEVELS[level], base = { level: lv, n, tiles, swapped: null }
      if (!wrap.solvable(tiles, n)) return { mode, level: lv, board: { ...base, par: null, solution: [] } }
      // No level goes past 8 moves, and looking much further takes too long.
      const sol = wrap.solve(tiles, n, 8)
      return sol && { mode, level: lv, board: { ...base, par: sol.par, solution: sol.moves } }
    }
    case 'liars': {
      const rows = whole(f[0], 2, 5), cols = whole(f[1], 2, 5)
      if (f.length !== 5 || rows === null || cols === null || rows * cols > 20) return null
      const start = whole(f[2], 0, rows * cols - 1), who = openBits(f[3], rows * cols), clues = openClues(f[4], rows, cols)
      if (start === null || !who || !clues || who[start]) return null
      const b: liars.Board = { level: liars.LEVELS[level], rows, cols, liars: who, clues, start }
      // Honest clues true, liars' clues false, and everyone can be proven step by step.
      if (clues.some((c, i) => liars.holds(b, c, who) === who[i]) || !liars.waves(b)) return null
      return { mode, level: b.level, board: b }
    }
    case 'mines': {
      const w = whole(f[0], 3, 9), h = whole(f[1], 3, 9), twist = mines.TWISTS[whole(f[2], 0, mines.TWISTS.length - 1) ?? -1]
      if (f.length !== 5 || w === null || h === null || !twist) return null
      const open = whole(f[3], 0, w * h - 1), at = openBits(f[4], w * h)
      if (open === null || !at || at[open] || mines.numberAt(w, h, at, open) !== 0 || !at.includes(true) || !mines.keepsTwist(w, h, at, twist)) return null
      const b: mines.Board = { w, h, mines: at, twist, total: at.filter(Boolean).length, open, grade: 0 }
      const chain = mines.solve(b)
      if (!chain) return null
      return { mode, level: mines.LEVELS[level], board: { ...b, grade: Math.max(...chain.map(s => s.level)) } }
    }
  }
}

// ---------- a board as a link ----------

/** XOR with a fixed stream: the same call scrambles and unscrambles. */
const scramble = (s: string) => {
  const rng = seeded(hashSeed('mathme:link'))
  return [...s].map(ch => String.fromCharCode(ch.charCodeAt(0) ^ Math.floor(rng() * 256))).join('')
}
const sum = (s: string) => (hashSeed(s) % 1296).toString(36).padStart(2, '0')

/** The last part of a challenge link: `pour-` and then the board and the sender's result. */
export function toLink(s: Shared, r: Solve): string {
  const text = `1~${codeOf(s)}~${r.stars}.${Math.floor(r.ms / 1000)}.${r.moves ?? ''}.${r.proved ? 1 : 0}`
  return `${s.mode}-${btoa(scramble(sum(text) + text)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

/** Opens a challenge link. Null for one that is cut short, changed, or doesn't hold a fair board. */
export function fromLink(link: string): { shared: Shared; friend: Solve } | null {
  let all: string
  try { all = scramble(atob(link.slice(link.indexOf('-') + 1).replace(/-/g, '+').replace(/_/g, '/'))) } catch { return null }
  const text = all.slice(2), [version, board, result] = text.split('~')
  if (all.slice(0, 2) !== sum(text) || version !== '1') return null
  const r = /^([123])\.(\d{1,7})\.(\d{0,4})\.([01])$/.exec(result ?? ''), shared = r && fromCode(board)
  if (!r || !shared) return null
  return { shared, friend: { stars: +r[1], ms: +r[2] * 1000, ...(r[3] ? { moves: +r[3] } : {}), ...(r[4] === '1' ? { proved: true } : {}) } }
}
