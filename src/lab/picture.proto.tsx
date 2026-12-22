import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import { HintBtn } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Picture logic prototype (ROADMAP row 13, nonograms). Nothing is saved, no XP.
 * The numbers by a row or column are its runs of filled cells, in order.
 *
 * Three looks: Jelly (candy squares, loud), Sliders (the same board plus a
 * workbench where a line's runs are real bars you push about) and Stitch
 * (cross-stitch on cloth, calm).
 */

// ---------- maths (the real mode moves this to src/lib with tests) ----------

const BLANK = 0, FILL = 1, CROSS = 2
type Cell = 0 | 1 | 2
interface Line { idx: number[]; clue: number[]; name: string; row: boolean; n: number }
interface Pic { name: string; w: number; h: number; art: string; tones: Record<string, Tone>; sol: boolean[]; lines: Line[]; rounds: number; left: number }

function runs(line: readonly boolean[]): number[] {
  const out: number[] = []
  let r = 0
  for (const on of [...line, false]) if (on) r++; else if (r) { out.push(r); r = 0 }
  return out
}
/** Every way to lay a clue in a line that agrees with what is already there. */
function layouts(clue: readonly number[], cells: readonly Cell[]): boolean[][] {
  const n = cells.length, out: boolean[][] = [], row: boolean[] = Array(n).fill(false)
  const go = (k: number, at: number) => {
    if (k === clue.length) { if (cells.every((c, i) => c === BLANK || (c === FILL) === row[i])) out.push(row.slice()); return }
    const rest = clue.slice(k).reduce((s, c) => s + c + 1, -1)
    for (let p = at; p + rest <= n; p++) {
      if (p > at && cells[p - 1] === FILL) break
      for (let i = p; i < p + clue[k]; i++) row[i] = true
      go(k + 1, p + clue[k] + 1)
      for (let i = p; i < p + clue[k]; i++) row[i] = false
    }
  }
  go(0, 0)
  return out
}
/** The blank cells a single line settles, and what they must be. */
function forced(line: Line, cells: readonly Cell[]): [number, Cell][] {
  const ways = layouts(line.clue, line.idx.map(i => cells[i]))
  if (!ways.length) return []
  return line.idx.flatMap((i, j) => (cells[i] === BLANK && ways.every(w => w[j] === ways[0][j]) ? [[i, ways[0][j] ? FILL : CROSS] as [number, Cell]] : []))
}
/** Solve one line at a time, never guessing. `left` > 0 means the board is thrown away. */
function lineSolve(w: number, h: number, lines: Line[]) {
  const cells: Cell[] = Array(w * h).fill(BLANK)
  let rounds = 0
  for (let moved = true; moved; ) {
    moved = false
    for (const l of lines) for (const [i, v] of forced(l, cells)) { cells[i] = v; moved = true }
    if (moved) rounds++
  }
  return { rounds, left: cells.filter(c => c === BLANK).length }
}
function pic(name: string, text: string, tones: Record<string, Tone>): Pic {
  const rows = text.trim().split('\n'), h = rows.length, w = rows[0].length, art = rows.join(''), sol = [...art].map(c => c !== '.')
  const line = (row: boolean, n: number): Line => {
    const idx = Array.from({ length: row ? w : h }, (_, j) => (row ? n * w + j : j * w + n))
    return { idx, clue: runs(idx.map(i => sol[i])), name: `${row ? 'Row' : 'Column'} ${n + 1}`, row, n }
  }
  const lines = [...Array.from({ length: h }, (_, y) => line(true, y)), ...Array.from({ length: w }, (_, x) => line(false, x))]
  return { name, w, h, art, tones, sol, lines, ...lineSolve(w, h, lines) }
}
/** A made-up symmetric creature: keep drawing until one can be solved line by line. */
function critter(): Pic {
  const n = 10
  for (;;) {
    const on: boolean[] = Array(n * n).fill(false)
    for (let y = 0; y < n; y++) for (let x = 0; x < n / 2; x++) on[y * n + x] = on[y * n + n - 1 - x] = Math.random() < 1.05 - (Math.hypot(x - 4.5, y - 4.5) / 5.5) * 0.75
    const seen = new Set<number>(), todo = [44]
    while (todo.length) {
      const i = todo.pop()!, x = i % n
      if (!on[i] || seen.has(i)) continue
      seen.add(i)
      if (x) todo.push(i - 1)
      if (x < n - 1) todo.push(i + 1)
      if (i >= n) todo.push(i - n)
      if (i < n * (n - 1)) todo.push(i + n)
    }
    if (seen.size < 45) continue
    const text = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (!seen.has(y * n + x) ? '.' : Math.hypot(x - 4.5, y - 5) < 3 ? 'b' : 'a')).join('')).join('\n')
    const [a, b] = ([['mint', 'lime'], ['violet', 'lilac'], ['orange', 'sun'], ['sky', 'lilac'], ['coral', 'pink']] as [Tone, Tone][])[Math.floor(Math.random() * 5)]
    const p = pic('a wild critter', text, { a, b })
    if (!p.left && p.rounds >= 2) return p
  }
}

const HEART = pic('a heart', `
.c.c.
ccccc
ccccc
.ccc.
..c..`, { c: 'coral' })
const UMBRELLA = pic('an umbrella', `
....c.....
..cccscc..
.ccsccscc.
ccsccccscc
cc..cc..cc
....o.....
....o.....
....o.....
.o..o.....
.oooo.....`, { c: 'pink', s: 'sun', o: 'violet' })
const CAT = pic('a cat', `
o......o..
oo....oo..
oooooooo..
o.oooo.o.y
oooppooo.y
.oo..oo..y
..oooo..yy
.ooyyooyy.
.ooyyooyy.
.oo.oo.oo.`, { o: 'orange', y: 'sun', p: 'pink' })
const DUCK = pic('a duck', `
...sss....
..sssss...
..s.sss...
oosssss...
..ssss...s
...sssssss
..sssyyyss
..sss..sss
...ssssss.
....o..o..`, { s: 'sun', y: 'orange', o: 'orange' })
const ROCKET = pic('a rocket', `
.......c.......
......ccc......
.....ccccc.....
.....vvvvv.....
....vvvvvvv....
....vv...vv....
....vv.b.vv....
....vv...vv....
....vvvvvvv....
...cvvvvvvvc...
..ccvvvvvvvcc..
.cccvvvvvvvccc.
.cc..sssss..cc.
......sss......
.......s.......`, { c: 'coral', v: 'violet', b: 'sky', s: 'sun' })
const BOARDS = { heart: HEART, umbrella: UMBRELLA, cat: CAT, duck: DUCK, rocket: ROCKET }
type BoardId = keyof typeof BOARDS | 'critter'
const LABEL: Record<BoardId, string> = { heart: 'Easy 5×5', umbrella: 'Medium 10×10', cat: 'Medium 2', duck: 'Medium 3', rocket: 'Hard 15×15', critter: 'Critter (generated)' }

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(f: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** A cross goes down: two dry pencil flicks. */
const flick = () => { note(1900, 0, 0.025, 'square', 0.018, 1200); note(1500, 0.035, 0.025, 'square', 0.018, 900) }
/** A line matches its numbers: a quick four-note zip up, higher as more lines are done. */
const zip = (done: number) => { const b = 440 * 2 ** (Math.min(done, 24) / 24); [1, 1.25, 1.5, 2].forEach((r, i) => note(b * r, i * 0.035, 0.09, 'triangle', 0.09)) }
/** The picture colours in: a harp run up two octaves of C pentatonic. */
const unveil = () => [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047].forEach((f, i) => note(f, i * 0.06, 0.35, 'triangle', 0.08))

// ---------- one game, shared by the looks ----------

type Tool = 'fill' | 'cross'
interface Stroke { from: number; to: number; was: Cell; put: Cell }
type LineState = 'open' | 'done' | 'broken'

function lineState(l: Line, cells: readonly Cell[]): LineState {
  const mine = l.idx.map(i => cells[i])
  if (runs(mine.map(c => c === FILL)).join() === l.clue.join()) return 'done'
  return layouts(l.clue, mine).length ? 'open' : 'broken'
}
/** The cells a stroke covers: straight along whichever way it has gone further. */
function strokeCells(p: Pic, s: Stroke) {
  const x0 = s.from % p.w, y0 = (s.from / p.w) | 0, x1 = s.to % p.w, y1 = (s.to / p.w) | 0
  const across = Math.abs(x1 - x0) >= Math.abs(y1 - y0), a = across ? x0 : y0, b = across ? x1 : y1, out: number[] = []
  for (let k = Math.min(a, b); k <= Math.max(a, b); k++) out.push(across ? y0 * p.w + k : k * p.w + x0)
  return out
}

function useGame(p: Pic) {
  const reduce = !!useReducedMotion()
  const [cells, setCells] = useState<Cell[]>(() => Array(p.w * p.h).fill(BLANK))
  const [past, setPast] = useState<Cell[][]>([])
  const [stroke, setStroke] = useState<Stroke | null>(null)
  const [tool, setTool] = useState<Tool>('fill')
  const [breaks, setBreaks] = useState(0)
  const [hint, setHint] = useState(0)
  const [hintAt, setHintAt] = useState<Line | null>(null)
  const [capped, setCapped] = useState(false)
  const [won, setWon] = useState(false)
  const [msg, setMsg] = useState('')
  const [pi, react] = usePi('focus')
  const shake = useAnimationControls()
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  const apply = (base: Cell[], s: Stroke) => { const n = base.slice(); for (const i of strokeCells(p, s)) if (n[i] === s.was) n[i] = s.put; return n }
  const view = stroke ? apply(cells, stroke) : cells
  const states = p.lines.map(l => lineState(l, cells))

  const commit = (next: Cell[]) => {
    if (won || next.every((c, i) => c === cells[i])) return
    const after = p.lines.map(l => lineState(l, next))
    const done = after.filter((s, i) => s === 'done' && states[i] !== 'done').length
    const broke = after.findIndex((s, i) => s === 'broken' && states[i] !== 'broken')
    setPast(h => [...h, cells]); setCells(next)
    if (hintAt && !forced(hintAt, next).length) { setHint(0); setHintAt(null) }
    if (after.every(s => s === 'done')) {
      setWon(true); setMsg(''); buzz(40); react('starstruck'); unveil()
      later(() => { sfx.win(); react('party') }, reduce ? 0 : 1100)
    } else if (broke >= 0) {
      setBreaks(b => b + 1); sfx.wrong(); buzz(60); react('oops')
      setMsg(`${p.lines[broke].name} can't fit its numbers any more.`)
      if (!reduce) void shake.start({ x: [0, -7, 7, -4, 4, 0], transition: { duration: 0.3 } })
    } else {
      setMsg('')
      if (done) { zip(after.filter(s => s === 'done').length); buzz(15); if (done > 1) react('correct') }
    }
  }
  const begin = (i: number, alt = false) => {
    if (won) return
    const put: Cell = (tool === 'fill') !== alt ? FILL : CROSS
    const was = cells[i], s: Stroke = { from: i, to: i, was, put: was === BLANK ? put : BLANK }
    setStroke(s); feel(s)
  }
  const feel = (s: Stroke) => { if (s.put === FILL) sfx.plink(strokeCells(p, s).length - 1); else if (s.put === CROSS) flick(); else sfx.retract(); buzz(4) }
  const move = (i: number) => { if (!stroke || i === stroke.to) return; const s = { ...stroke, to: i }; if (strokeCells(p, s).length !== strokeCells(p, stroke).length) feel(s); setStroke(s) }
  const end = () => { if (!stroke) return; commit(apply(cells, stroke)); setStroke(null) }
  const put = (i: number, v: Cell) => { if (won) return; const s: Stroke = { from: i, to: i, was: cells[i], put: cells[i] === BLANK ? v : BLANK }; feel(s); commit(apply(cells, s)) }
  const undo = () => { if (won || !past.length) return; sfx.retract(); setCells(past[past.length - 1]); setPast(past.slice(0, -1)); setMsg('') }
  /** Tap a finished line's numbers to cross off what is left in it. */
  const tidy = (l: Line) => {
    if (won || lineState(l, cells) !== 'done') { if (!won) sfx.bump(); return }
    flick(); commit(cells.map((c, i) => (c === BLANK && l.idx.includes(i) ? CROSS : c)) as Cell[])
  }
  const takeHint = () => {
    if (cells.some((c, i) => c !== BLANK && (c === FILL) !== p.sol[i])) { setMsg('Something on the board is already wrong. Undo a little, or check your last few lines.'); react('shrug'); return }
    if (hint === 0 || !hintAt) {
      const best = p.lines.map(l => ({ l, n: forced(l, cells).length })).sort((a, b) => b.n - a.n)[0]
      setHintAt(best.l); setHint(1); return
    }
    if (hint === 1) { setHint(2); return }
    setCapped(true); setHint(0); setHintAt(null); sfx.pick()
    const n = cells.slice(), [i, v] = forced(hintAt, cells).sort((a, b) => a[1] - b[1])[0]
    n[i] = v
    commit(n)
  }
  /** Lab only: solve everything but one cell, or put a cell where it can't go. */
  const almost = () => { const last = p.sol.lastIndexOf(true); commit(p.sol.map((s, i) => (i === last ? BLANK : s ? FILL : CROSS)) as Cell[]) }
  const smash = () => { const l = p.lines.find((l, i) => states[i] !== 'broken' && l.clue.length && l.clue[0] < l.idx.length && l.idx.some(i => !p.sol[i])); if (l) commit(cells.map((c, i) => (l.idx.includes(i) ? FILL : c)) as Cell[]) }
  const stars = Math.min(capped ? 2 : 3, breaks === 0 ? 3 : breaks <= 2 ? 2 : 1)
  return { p, cells, view, stroke, tool, setTool, states, breaks, hint, hintAt, won, msg, pi, shake, reduce, stars, past, begin, move, end, put, undo, tidy, takeHint, almost, smash }
}
type Game = ReturnType<typeof useGame>

// ---------- the board ----------

type Look = 'jelly' | 'sliders' | 'stitch'

/** One cross stitch, drawn thread by thread. */
function Stitch({ tone, go }: { tone: Tone; go: boolean }) {
  const [face, side] = PALETTE[tone]
  const t = { duration: go ? 0.12 : 0 }
  return (
    <svg viewBox="0 0 20 20" className="absolute inset-0 size-full" aria-hidden="true">
      <g fill="none" strokeLinecap="round">
        <motion.path d="M3.5 16.5 16.5 3.5" stroke={side} strokeWidth="6" initial={{ pathLength: go ? 0 : 1 }} animate={{ pathLength: 1 }} transition={t} />
        <motion.path d="M3.5 3.5 16.5 16.5" stroke={face} strokeWidth="6" initial={{ pathLength: go ? 0 : 1 }} animate={{ pathLength: 1 }} transition={{ ...t, delay: go ? 0.09 : 0 }} />
        <path d="M6 5 15 14" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      </g>
    </svg>
  )
}

function Board({ g, look, picked, onPick }: { g: Game; look: Look; picked?: Line; onPick?: (l: Line) => void }) {
  const { p } = g, big = p.w > 10, stitch = look === 'stitch'
  const root = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState(0)
  const at = (e: PointerEvent) => { const v = (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]') as HTMLElement | null)?.dataset.i; return v === undefined ? -1 : Number(v) }
  const key = (e: KeyboardEvent, i: number) => {
    const x = i % p.w, y = (i / p.w) | 0
    const to = e.key === 'ArrowLeft' && x ? i - 1 : e.key === 'ArrowRight' && x < p.w - 1 ? i + 1 : e.key === 'ArrowUp' && y ? i - p.w : e.key === 'ArrowDown' && y < p.h - 1 ? i + p.w : -1
    if (to >= 0) { e.preventDefault(); setFocus(to); root.current?.querySelector<HTMLElement>(`[data-i="${to}"]`)?.focus() }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); g.put(i, FILL) }
    else if (e.key.toLowerCase() === 'x') g.put(i, CROSS)
  }
  const covered = g.stroke ? strokeCells(p, g.stroke) : []
  const live = new Set(covered.flatMap(i => [`r${(i / p.w) | 0}`, `c${i % p.w}`]))
  const lit = g.hint >= 2 ? g.hintAt : picked
  const clue = (l: Line, k: number) => {
    const s = g.states[k], hot = lit === l || (g.stroke && covered.length === 1 && live.has(`${l.row ? 'r' : 'c'}${l.n}`))
    return (
      <motion.button key={l.name} type="button" tabIndex={onPick ? 0 : -1} onClick={() => (onPick ? onPick(l) : g.tidy(l))}
        aria-label={`${l.name}: ${l.clue.join(' ') || '0'}${s === 'done' ? ', done' : s === 'broken' ? ', does not fit' : ''}`}
        initial={false} animate={g.won ? { opacity: 0 } : s === 'broken' && !g.reduce ? { opacity: 1, x: [0, -3, 3, -2, 0] } : { opacity: 1, x: 0, scale: s === 'done' && !g.reduce ? [1, 1.18, 1] : 1 }} transition={{ duration: 0.25 }}
        className={`num flex items-center justify-end font-bold leading-none transition-colors ${big ? `${l.row ? 'gap-[7px]' : 'gap-[3px]'} text-[11px]` : `${l.row ? 'gap-2.5' : 'gap-1.5'} text-[15px]`} ${l.row ? 'rounded-l-lg pl-1 pr-1.5' : 'flex-col rounded-t-lg pb-1.5 pt-1'} ${s === 'done' ? 'bg-mint text-deep' : s === 'broken' ? 'bg-coral text-deep' : hot ? 'bg-sun text-deep' : 'text-ink'}`}
        style={l.row ? { gridColumn: 1, gridRow: l.n + 2 } : { gridColumn: l.n + 2, gridRow: 1 }}>
        {(l.clue.length ? l.clue : [0]).map((c, i) => <span key={i}>{c}</span>)}
      </motion.button>
    )
  }
  return (
    <motion.div ref={root} animate={g.shake} className="relative mx-auto w-full max-w-[440px]">
      <div className="grid w-full touch-none select-none rounded-3xl p-2.5"
        style={{ gridTemplateColumns: `auto repeat(${p.w}, minmax(0, 1fr))`, background: stitch ? PALETTE.orange[0] : 'var(--color-card)', boxShadow: `0 6px 0 ${stitch ? PALETTE.orange[1] : 'var(--color-side)'}` }}
        role="grid" aria-label={`Picture board, ${p.w} by ${p.h}`} onContextMenu={e => e.preventDefault()}
        onPointerDown={e => { const i = at(e); if (i >= 0) { e.currentTarget.setPointerCapture(e.pointerId); setFocus(i); g.begin(i, e.button === 2) } }}
        onPointerMove={e => { if (g.stroke) { const i = at(e); if (i >= 0) g.move(i) } }}
        onPointerUp={g.end} onPointerCancel={g.end}>
        {stitch && <div className="rounded-2xl bg-card" style={{ gridColumn: `1 / span ${p.w + 1}`, gridRow: `1 / span ${p.h + 1}`, margin: -3 }} />}
        {p.lines.map(clue)}
        {g.view.map((c, i) => {
          const x = i % p.w, y = (i / p.w) | 0, on = c === FILL, block = ((x / 5) | 0) + ((y / 5) | 0)
          const tone = g.won && on ? p.tones[p.art[i]] : 'violet', [face, side] = PALETTE[tone]
          const wave = g.reduce ? 0 : (x + (p.h - y)) * (0.7 / (p.w + p.h))
          const inLit = lit?.idx.includes(i)
          return (
            <button key={i} type="button" data-i={i} tabIndex={i === focus ? 0 : -1} onKeyDown={e => key(e, i)} onFocus={() => setFocus(i)}
              aria-label={`Row ${y + 1}, column ${x + 1}, ${on ? 'filled' : c === CROSS ? 'crossed' : 'blank'}`}
              className="relative aspect-square min-w-0 outline-offset-[-2px]" style={{ gridColumn: x + 2, gridRow: y + 2, padding: big ? 0.5 : 1.5 }}>
              <span className={`block size-full transition-colors duration-300 ${stitch ? '' : big ? 'rounded-[3px]' : 'rounded-md'}`}
                style={{ background: g.won ? 'transparent' : inLit ? 'color-mix(in srgb, #ffc83d 45%, var(--color-card))' : block % 2 ? 'color-mix(in srgb, var(--color-line) 72%, var(--color-ink) 6%)' : 'var(--color-line)' }} />
              {stitch && !g.won && [0, 1, 2, 3].map(k => <span key={k} aria-hidden="true" className="absolute size-[3px] rounded-full bg-card" style={{ left: k % 2 ? 'calc(100% - 1.5px)' : -1.5, top: k > 1 ? 'calc(100% - 1.5px)' : -1.5 }} />)}
              <AnimatePresence initial={false}>
                {on && (stitch
                  ? <motion.span key="s" className="absolute" style={{ inset: 0 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.1 }}
                      animate={g.won && !g.reduce ? { scale: [1, 1.25, 1], transition: { delay: wave, duration: 0.35 } } : { scale: 1 }}><Stitch key={g.won ? 'w' : 'p'} tone={tone} go={!g.won && !g.reduce} /></motion.span>
                  : <motion.span key="j" className={`absolute ${big ? 'inset-[0.5px] rounded-[4px]' : 'inset-[1.5px] rounded-md'}`}
                      initial={g.reduce ? false : { scale: 0.3 }} exit={{ scale: 0, opacity: 0, transition: { duration: 0.1 } }}
                      animate={g.won && !g.reduce ? { scale: 1, y: [0, -9, 0], backgroundColor: face, boxShadow: `inset 0 ${big ? -2 : -4}px 0 ${side}`, transition: { delay: wave, duration: 0.38 } } : { scale: 1, y: 0, backgroundColor: face, boxShadow: `inset 0 ${big ? -2 : -4}px 0 ${side}`, transition: { type: 'spring', stiffness: 650, damping: 18 } }}>
                      <span className="absolute left-[16%] top-[12%] h-[16%] w-[34%] rounded-full bg-white/50" />
                    </motion.span>)}
                {c === CROSS && !g.won && <motion.span key="x" aria-hidden="true" className="absolute inset-0 grid place-items-center text-muted" initial={g.reduce ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ duration: 0.09 }}>
                  {stitch ? <span className="size-[24%] rounded-full bg-muted" /> : <Icon name="x" size={big ? 9 : 14} />}
                </motion.span>}
              </AnimatePresence>
            </button>
          )
        })}
      </div>
      {/* How long the stroke is, so nobody has to count cells under a thumb. */}
      <AnimatePresence>{g.stroke && covered.length > 1 && <motion.span key="n" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 700, damping: 26 }}
        className="num absolute left-2 top-2 grid h-11 min-w-11 place-items-center rounded-2xl bg-sun px-2 text-2xl font-bold text-deep shadow-[0_4px_0_#d99a00]">{covered.length}</motion.span>}</AnimatePresence>
    </motion.div>
  )
}

// ---------- look B: the workbench ----------

/** One line, big, with its runs as real bars on a rail. Bars push each other but nothing is marked for you. */
function Bench({ g, line }: { g: Game; line: Line }) {
  const n = line.idx.length, box = useRef<HTMLDivElement>(null)
  const packed = (right: boolean) => { let at = right ? n - line.clue.reduce((s, c) => s + c + 1, -1) : 0; return line.clue.map(c => { const s = at; at += c + 1; return s }) }
  const [at, setAt] = useState(() => packed(false))
  const drag = useRef<{ k: number; x: number; from: number[] } | null>(null)
  const push = (from: number[], k: number, to: number) => {
    const lo = packed(false), hi = packed(true), next = from.slice()
    next[k] = Math.max(lo[k], Math.min(hi[k], to))
    for (let j = k + 1; j < next.length; j++) next[j] = Math.max(next[j], next[j - 1] + line.clue[j - 1] + 1)
    for (let j = k - 1; j >= 0; j--) next[j] = Math.min(next[j], next[j + 1] - line.clue[j] - 1)
    return next
  }
  const set = (next: number[]) => { if (next.join() !== at.join()) { sfx.plink(next[0]); buzz(4); setAt(next) } }
  const ends = (right: boolean) => { const p = packed(right); if (p.join() !== at.join()) { sfx.bump(); setAt(p) } }
  return (
    <Card className="!p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-display text-lg font-bold">{line.name}</span>
        <div className="flex gap-2"><Chip on={false} tone="lilac" onClick={() => ends(false)}>Push left</Chip><Chip on={false} tone="lilac" onClick={() => ends(true)}>Push right</Chip></div>
      </div>
      <div ref={box} className="relative h-12 touch-none rounded-2xl bg-soft">
        {line.clue.map((c, k) => (
          <motion.div key={k} role="slider" tabIndex={0} aria-label={`Bar of ${c}`} aria-valuemin={1} aria-valuemax={n - c + 1} aria-valuenow={at[k] + 1}
            initial={false} animate={{ left: `${(at[k] / n) * 100}%` }} transition={{ type: 'spring', stiffness: 700, damping: 34 }}
            onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); set(push(at, k, at[k] + d)) } }}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { k, x: e.clientX, from: at } }}
            onPointerMove={e => { const d = drag.current; if (d && box.current) set(push(d.from, d.k, d.from[d.k] + Math.round((e.clientX - d.x) / (box.current.clientWidth / n)))) }}
            onPointerUp={() => { drag.current = null }}
            className="absolute inset-y-1 cursor-grab px-[2px]" style={{ width: `${(c / n) * 100}%` }}>
            <span className="num grid size-full place-items-center rounded-xl text-lg font-bold" style={{ background: PALETTE.lilac[0], color: PALETTE.lilac[2], boxShadow: `inset 0 -5px 0 ${PALETTE.lilac[1]}` }}>{c}</span>
          </motion.div>
        ))}
      </div>
      <div className="mt-2 grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {line.idx.map((i, j) => {
          const c = g.view[i], [face, side] = PALETTE.violet
          return <button key={j} type="button" onClick={() => g.put(i, g.tool === 'fill' ? FILL : CROSS)} aria-label={`Cell ${j + 1}, ${c === FILL ? 'filled' : c === CROSS ? 'crossed' : 'blank'}`} className="h-12 px-[2px]">
            <motion.span key={c} initial={g.reduce ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 650, damping: 20 }} className="grid size-full place-items-center rounded-lg text-muted"
              style={{ background: c === FILL ? face : 'var(--color-line)', boxShadow: c === FILL ? `inset 0 -4px 0 ${side}` : undefined }}>{c === CROSS && <Icon name="x" size={16} />}</motion.span>
          </button>
        })}
      </div>
    </Card>
  )
}

// ---------- the idea, after a solve ----------

/** Slide the board's best line hard left, then hard right. The cells covered both times were certain from the start. */
function Why({ p, reduce }: { p: Pic; reduce: boolean }) {
  const best = useMemo(() => p.lines.map(l => { const spare = l.idx.length - l.clue.reduce((s, c) => s + c + 1, -1); return { l, spare, sure: l.clue.reduce((s, c) => s + Math.max(0, c - spare), 0) } }).filter(x => x.spare > 0 && x.sure > 0).sort((a, b) => a.l.clue.length - b.l.clue.length || b.spare - a.spare)[0], [p])
  const [right, setRight] = useState(false)
  useEffect(() => { if (reduce) return; const t = window.setInterval(() => setRight(r => !r), 1100); return () => clearInterval(t) }, [reduce])
  if (!best) return null
  const { l, spare } = best, n = l.idx.length, one = l.clue.length === 1, long = Math.max(...l.clue)
  const lefts = l.clue.map((_, k) => l.clue.slice(0, k).reduce((s, c) => s + c + 1, 0))
  const cell = (j: number) => l.clue.some((c, k) => j >= lefts[k] + spare && j < lefts[k] + c)
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">You never had to guess</h2>
      <p className="mt-1 font-semibold leading-relaxed text-body">{l.name} says <b className="text-ink">{l.clue.join(' ')}</b> in {n} cells. That leaves only <b className="text-ink">{spare}</b> to spare, so slide it as far as you like:</p>
      <div className="relative mt-3 h-10">
        {l.clue.map((c, k) => <motion.span key={k} className="absolute inset-y-0 px-[2px]" style={{ width: `${(c / n) * 100}%` }} initial={false} animate={{ left: `${((lefts[k] + (right ? spare : 0)) / n) * 100}%` }} transition={{ type: 'spring', stiffness: 160, damping: 20 }}>
          <span className="num grid size-full place-items-center rounded-xl text-lg font-bold" style={{ background: PALETTE.lilac[0], color: PALETTE.lilac[2], boxShadow: `inset 0 -5px 0 ${PALETTE.lilac[1]}` }}>{c}</span></motion.span>)}
      </div>
      <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {l.idx.map((_, j) => <span key={j} className="h-8 px-[2px]"><span className="block size-full rounded-lg" style={cell(j) ? { background: PALETTE.sun[0], boxShadow: `inset 0 -4px 0 ${PALETTE.sun[1]}` } : { background: 'var(--color-line)' }} /></span>)}
      </div>
      <p className="mt-3 font-semibold leading-relaxed text-body">{one ? `The ${long - spare > 1 ? `middle ${long - spare} are` : 'middle one is'} covered every time: ${long} − ${spare} = ${long - spare}.` : `Any run longer than ${spare} keeps some cells wherever it sits: run − ${spare}.`} Gold cells were certain before you filled anything.</p>
    </Card>
  )
}

// ---------- page ----------

const NOTE: Record<Look, string> = {
  jelly: 'Candy squares pop in as you drag. A finished line zips up mint, and the solve colours in and hops.',
  sliders: 'The same board with a workbench: tap a row or column’s numbers to get its runs as real bars you can push about.',
  stitch: 'Cross-stitch on cloth in a wooden frame. Each fill is sewn, thread by thread. Calmer and quieter.',
}

function Play({ p, look, onNext, onRetry }: { p: Pic; look: Look; onNext: () => void; onRetry: () => void }) {
  const g = useGame(p)
  const [line, setLine] = useState(() => p.lines.filter(l => l.clue[0] < l.idx.length).sort((a, b) => Math.max(0, ...b.clue) - Math.max(0, ...a.clue))[0])
  const hintText = g.hint === 1 ? 'Try the longest numbers. How many cells can they really wiggle by?' : g.hint === 2 && g.hintAt ? `${g.hintAt.name} settles at least one cell right now.` : ''
  const done = g.states.filter(s => s === 'done').length
  const says: ReactNode = g.won ? <>It’s {p.name}!</> : g.msg || hintText || (g.past.length ? `${done} of ${p.lines.length} lines match.` : 'The numbers are runs of filled cells, in order. Drag to fill.')
  return (
    <div className="grid gap-4">
      <Board g={g} look={look} picked={look === 'sliders' && !g.won ? line : undefined} onPick={look === 'sliders' ? l => { sfx.tap(); setLine(l) } : undefined} />
      {look === 'sliders' && !g.won && <Bench key={line.name} g={g} line={line} />}
      <div className="flex items-center gap-3">
        <Mascot {...g.pi} size={68} />
        <p role="status" className={`min-h-12 flex-1 rounded-2xl px-4 py-3 font-display font-bold shadow-[0_4px_0_var(--color-side)] ${g.msg ? 'bg-coral-l' : 'bg-card'}`}>{says}</p>
      </div>
      {!g.won ? (
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="grid grid-cols-2 rounded-2xl bg-soft p-1" role="radiogroup" aria-label="What a drag does">
            {(['fill', 'cross'] as const).map(t => <button key={t} type="button" role="radio" aria-checked={g.tool === t} onClick={() => { sfx.tap(); g.setTool(t) }} className={`relative min-h-12 font-display text-lg font-bold ${g.tool === t ? 'text-deep' : 'text-ink'}`}>
              {g.tool === t && <motion.span layoutId="picture-tool" className="absolute inset-0 rounded-xl bg-sky shadow-[0_3px_0_#2a9fd6]" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />}
              <span className="relative flex items-center justify-center gap-2">{t === 'fill' ? <span className="size-4 rounded bg-violet" /> : <Icon name="x" size={18} />}{t === 'fill' ? 'Fill' : 'Cross'}</span>
            </button>)}
          </div>
          <Btn tone="white" depth={5} silent disabled={!g.past.length} onClick={g.undo} className="px-4 text-base">Undo</Btn>
          <HintBtn className="col-span-2" step={g.hint} ready={g.past.length > 0} unit="move" onHint={g.takeHint} />
        </div>
      ) : (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: g.reduce ? 0 : 1.3 }} className="grid gap-4">
          <div className="grid grid-cols-3 gap-3">
            <PopTile label="SLIPS" tone="sun">{g.breaks}</PopTile>
            <PopTile label="LINES" tone="sky">{p.lines.length}</PopTile>
            <PopTile label="STARS" tone="mint">{g.stars}/3</PopTile>
          </div>
          <Why p={p} reduce={g.reduce} />
          <Btn tone="mint" onClick={onNext}>Next picture</Btn>
        </motion.div>
      )}
      <div className="mt-2 rounded-3xl border-2 border-dashed border-line p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">LAB CONTROLS</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={g.almost}>All but one cell</Chip>
          <Chip on={false} onClick={g.smash}>Break a line</Chip>
          <Chip on={false} onClick={onRetry}>Start over</Chip>
          <Chip on={false} onClick={flick}>Play cross</Chip>
          <Chip on={false} onClick={() => zip(done)}>Play line done</Chip>
          <Chip on={false} onClick={unveil}>Play picture</Chip>
        </div>
        <p className="mt-2 text-xs font-semibold text-muted">{p.left ? `NOT FAIR: ${p.left} cells need a guess.` : `Checked: solvable one line at a time in ${p.rounds} rounds, so it has one answer and needs no guess.`} Right-click or X crosses; arrows and Space fill.</p>
      </div>
    </div>
  )
}

export default function PictureProto() {
  const [look, setLook] = useState<Look>('jelly')
  const [id, setId] = useState<BoardId>('umbrella')
  const [wild, setWild] = useState(critter)
  const [run, setRun] = useState(0)
  const ids = Object.keys(LABEL) as BoardId[]
  const go = (b: BoardId) => { if (b === 'critter') setWild(critter()); setId(b); setRun(r => r + 1) }
  const [face, side, ink] = PALETTE.violet
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Picture logic" sub="Crack the numbers, find the picture." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={v => { setLook(v); setRun(r => r + 1) }} options={[{ v: 'jelly', label: 'Jelly' }, { v: 'sliders', label: 'Sliders' }, { v: 'stitch', label: 'Stitch' }]} /></div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">{NOTE[look]}</p>
      <div className="mb-4 flex flex-wrap justify-center gap-2">{ids.map(b => <Chip key={b} on={b === id} tone="sky" onClick={() => go(b)}>{LABEL[b]}</Chip>)}</div>
      <Play key={`${look}${run}`} p={id === 'critter' ? wild : BOARDS[id]} look={look} onNext={() => go(ids[(ids.indexOf(id) + 1) % ids.length])} onRetry={() => setRun(r => r + 1)} />
      <h2 className="mb-2 mt-6 text-xs font-extrabold tracking-wider text-muted">HOME CARD</h2>
      <div className="grid w-36 gap-2 rounded-3xl p-3.5" style={{ background: face, color: ink, boxShadow: `0 6px 0 ${side}` }}>
        <svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true">{[...HEART.art].map((c, i) => <rect key={i} x={(i % 5) * 4.6 + 0.8} y={((i / 5) | 0) * 4.6 + 0.8} width="4" height="4" rx="1.1" opacity={c === '.' ? 0.3 : 1} />)}</svg>
        <span className="font-display text-lg font-bold leading-tight">Picture logic</span>
        <span className="text-xs font-bold leading-tight">Crack the numbers, find the picture</span>
      </div>
    </div>
  )
}
