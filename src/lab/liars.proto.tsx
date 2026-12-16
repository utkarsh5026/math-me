import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Liars prototype (knights and knaves grid), three looks to pick from:
 *   Portraits: candy faces, a halo or horns when marked, clues in a feed below.
 *   Ledger: compact name tiles with the clue written inside; tap a clue to light up who it talks about.
 *   Stamps: case cards; a verdict stamp slams down and a liar's clue is turned into what is really true.
 *
 * Rules (from ROADMAP.md, Phase 5): every person is honest (says only true things) or a liar
 * (says only false things). One honest person starts revealed with a clue. Mark someone only
 * when the revealed clues prove it; a right mark reveals that person's clue, a wrong one costs a
 * mistake, and an unproven one is refused with "Not proven yet". Forced marks are checked here by
 * brute force over every honest/liar assignment, the same exact search the real mode will use.
 *
 * Fake data only: two fixed boards, generated offline and checked to be solvable one proven step
 * at a time with a single solution. Nothing is saved and no XP is given.
 */

// ---------- Boards and clues (local to the prototype) ----------

type Clue =
  | { k: 'is'; t: number; liar: boolean }
  | { k: 'same'; a: number; b: number; same: boolean }
  | { k: 'nb'; t: number; n: number }
  | { k: 'odd'; t: number }
  | { k: 'row'; r: number; n: number }
  | { k: 'col'; c: number; n: number }

type Board = { rows: number; cols: number; sol: number; start: number; clues: Clue[] }

const BOARDS = {
  '3×3': {
    rows: 3, cols: 3, sol: 34, start: 4, clues: [
      { k: 'row', r: 2, n: 0 }, { k: 'col', c: 2, n: 0 }, { k: 'same', a: 2, b: 0, same: true },
      { k: 'nb', t: 0, n: 1 }, { k: 'is', t: 8, liar: false }, { k: 'nb', t: 4, n: 3 },
      { k: 'col', c: 0, n: 0 }, { k: 'is', t: 8, liar: false }, { k: 'same', a: 8, b: 2, same: true },
    ],
  },
  '4×4': {
    rows: 4, cols: 4, sol: 34973, start: 14, clues: [
      { k: 'col', c: 1, n: 1 }, { k: 'nb', t: 6, n: 4 }, { k: 'nb', t: 2, n: 1 }, { k: 'nb', t: 3, n: 3 },
      { k: 'col', c: 0, n: 1 }, { k: 'row', r: 1, n: 2 }, { k: 'nb', t: 6, n: 4 }, { k: 'is', t: 2, liar: false },
      { k: 'odd', t: 8 }, { k: 'odd', t: 9 }, { k: 'row', r: 3, n: 1 }, { k: 'nb', t: 14, n: 0 },
      { k: 'nb', t: 12, n: 0 }, { k: 'col', c: 3, n: 4 }, { k: 'is', t: 13, liar: false }, { k: 'odd', t: 14 },
    ],
  },
} satisfies Record<string, Board>
type Size = keyof typeof BOARDS

const NAMES = ['Ada', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lu', 'Mo', 'Nia', 'Oz', 'Pia']
const TONES: Tone[] = ['sky', 'sun', 'pink', 'lime', 'orange', 'lilac', 'sky', 'pink', 'sun', 'lime', 'lilac', 'orange', 'pink', 'sun', 'sky', 'lime']
const COLS = 'ABCD'
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

const bit = (m: number, i: number) => (m >> i) & 1
function nbrs(b: Board, i: number) {
  const r = Math.floor(i / b.cols), c = i % b.cols, out: number[] = []
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue
    const rr = r + dr, cc = c + dc
    if (rr >= 0 && rr < b.rows && cc >= 0 && cc < b.cols) out.push(rr * b.cols + cc)
  }
  return out
}
const rowCells = (b: Board, r: number) => Array.from({ length: b.cols }, (_, c) => r * b.cols + c)
const colCells = (b: Board, c: number) => Array.from({ length: b.rows }, (_, r) => r * b.cols + c)

/** The people a clue talks about, for the Ledger's highlight. */
function refs(b: Board, cl: Clue): number[] {
  switch (cl.k) {
    case 'is': return [cl.t]
    case 'same': return [cl.a, cl.b]
    case 'nb': case 'odd': return nbrs(b, cl.t)
    case 'row': return rowCells(b, cl.r)
    case 'col': return colCells(b, cl.c)
  }
}

/** Is the clue true when `m` marks the liars? */
function holds(b: Board, cl: Clue, m: number): boolean {
  const liars = (idx: number[]) => idx.reduce((s, i) => s + bit(m, i), 0)
  switch (cl.k) {
    case 'is': return bit(m, cl.t) === (cl.liar ? 1 : 0)
    case 'same': return (bit(m, cl.a) === bit(m, cl.b)) === cl.same
    case 'nb': return liars(nbrs(b, cl.t)) === cl.n
    case 'odd': return liars(nbrs(b, cl.t)) % 2 === 1
    case 'row': return liars(rowCells(b, cl.r)) === cl.n
    case 'col': return liars(colCells(b, cl.c)) === cl.n
  }
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const whose = (t: number, s: number) => (t === s ? 'my' : `${NAMES[t]}'s`)

/** The clue in the speaker's own words. */
function clueText(b: Board, cl: Clue, s: number): string {
  switch (cl.k) {
    case 'is': return `${NAMES[cl.t]} is ${cl.liar ? 'a liar' : 'honest'}.`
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
      const where = cl.k === 'row' ? `row ${cl.r + 1}` : `column ${COLS[cl.c]}`
      const all = cl.k === 'row' ? b.cols : b.rows
      if (cl.n === 0) return `${cap(where)} has no liars.`
      if (cl.n === all) return `Everyone in ${where} is a liar.`
      return `${cap(where)} has exactly ${WORD[cl.n]} ${cl.n === 1 ? 'liar' : 'liars'}.`
    }
  }
}

/** What a liar's clue really tells you: its opposite, said by the narrator (Stamps). */
function truthText(b: Board, cl: Clue): string {
  switch (cl.k) {
    case 'is': return `${NAMES[cl.t]} is ${cl.liar ? 'honest' : 'a liar'}.`
    case 'same': return `${NAMES[cl.a]} and ${NAMES[cl.b]} are ${cl.same ? 'different kinds' : 'the same kind'}.`
    case 'odd': return `${NAMES[cl.t]}'s neighbours hold an even number of liars.`
    case 'nb': case 'row': case 'col': {
      const where = cl.k === 'nb' ? `${NAMES[cl.t]}'s neighbours` : cl.k === 'row' ? `Row ${cl.r + 1}` : `Column ${COLS[cl.c]}`
      const all = cl.k === 'nb' ? nbrs(b, cl.t).length : cl.k === 'row' ? b.cols : b.rows
      if (cl.n === 0) return `${where} ${cl.k === 'nb' ? 'include' : 'has'} at least one liar.`
      if (cl.n === all) return `${where} ${cl.k === 'nb' ? 'include' : 'has'} at least one honest person.`
      if (cl.k === 'nb') return `Not exactly ${WORD[cl.n]} of ${NAMES[cl.t]}'s neighbours ${cl.n === 1 ? 'is a liar' : 'are liars'}.`
      return `${where} doesn't have exactly ${WORD[cl.n]} ${cl.n === 1 ? 'liar' : 'liars'}.`
    }
  }
}

type Known = Record<number, 0 | 1>

/**
 * The exact check: every assignment that agrees with the marks so far and with every revealed
 * clue (true for honest speakers, false for liars). A cell is proven when all of them agree on it.
 */
function proven(b: Board, known: Known): Map<number, 0 | 1> {
  const N = b.rows * b.cols
  let mask = 0, val = 0
  const speakers = Object.keys(known).map(Number)
  for (const i of speakers) { mask |= 1 << i; if (known[i]) val |= 1 << i }
  let all1 = (1 << N) - 1, all0 = (1 << N) - 1, any = false
  for (let m = 0; m < 1 << N; m++) {
    if ((m & mask) !== val) continue
    if (!speakers.every(i => holds(b, b.clues[i], m) === (known[i] === 0))) continue
    any = true; all1 &= m; all0 &= ~m
  }
  const out = new Map<number, 0 | 1>()
  if (!any) return out
  for (let i = 0; i < N; i++) if (!(i in known)) { if (bit(all1, i)) out.set(i, 1); else if (bit(all0, i)) out.set(i, 0) }
  return out
}

// ---------- Proposed sounds (local; they move into sfx when the mode is built) ----------

let actx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  const c = (actx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const snd = {
  /** A clue appears: a paper flick (triangle 1400→700 Hz, 50 ms) and a soft 660 Hz note. */
  flick() { if (!soundOn()) return; note(1400, 0, 0.05, 'triangle', 0.05, 700); note(660, 0.03, 0.08, 'sine', 0.06) },
  /** Not proven yet: a gentle "hm-mm", G then a slide from E up a little. Never harsh: it isn't a mistake. */
  hmm() { if (!soundOn()) return; note(392, 0, 0.12, 'sine', 0.08); note(330, 0.14, 0.18, 'sine', 0.08, 370) },
  /** Stamps: the verdict lands, a low thud (130→55 Hz) with a dry click. */
  stamp() { if (!soundOn()) return; note(130, 0, 0.14, 'sine', 0.22, 55); note(260, 0, 0.03, 'square', 0.05); note(1800, 0.01, 0.02, 'triangle', 0.03) },
  /** A liar caught: like sfx.correct but falling a minor third, so liars sound sly; rises with the chain. */
  sly(run = 0) { if (!soundOn()) return; const f = 520 * Math.pow(2, Math.min(run, 12) / 12); note(f * 1.5, 0, 0.1, 'triangle', 0.11); note(f * 1.26, 0.07, 0.14, 'triangle', 0.1) },
  /** Replay of the chain after a solve: one soft note per person in the order they were proven. */
  step(i = 0) { if (!soundOn()) return; note(392 * Math.pow(2, (Math.min(i, 14) * 2) / 12), 0, 0.1, 'triangle', 0.08) },
}

// ---------- Game state ----------

type Fb = { cell: number; kind: 'right' | 'wrong' | 'unproven'; n: number }

function useLiars(b: Board) {
  const N = b.rows * b.cols
  const [known, setKnown] = useState<Known>({ [b.start]: 0 })
  const [order, setOrder] = useState<number[]>([b.start])
  const [mistakes, setMistakes] = useState(0)
  const [run, setRun] = useState(0)
  const [fb, setFb] = useState<Fb | null>(null)
  const fbN = useRef(0)
  const [pi, react] = usePi('focus')
  const forced = useMemo(() => proven(b, known), [b, known])
  const done = order.length === N

  const [secs, setSecs] = useState(0)
  useEffect(() => { if (done) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [done])

  const mark = useCallback((cell: number, liar: boolean) => {
    if (cell in known || done) return
    const f = forced.get(cell)
    const n = ++fbN.current
    if (f === undefined) { snd.hmm(); react('shrug'); setFb({ cell, kind: 'unproven', n }); return }
    if ((f === 1) !== liar) { sfx.wrong(); buzz(); react('oops'); setMistakes(m => m + 1); setRun(0); setFb({ cell, kind: 'wrong', n }); return }
    const r = run + 1
    if (liar) snd.sly(r); else sfx.correct(r)
    setTimeout(() => snd.flick(), 160)
    setRun(r)
    setKnown(k => ({ ...k, [cell]: f }))
    setOrder(o => [...o, cell])
    setFb({ cell, kind: 'right', n })
    if (order.length + 1 === N) { setTimeout(() => { sfx.win(); blast(0.8); react('party') }, 350) }
    else react(r >= 3 ? 'cheer' : 'correct')
  }, [known, done, forced, run, order.length, N, react])

  /** Buttons that trigger each moment without hunting for a cell. */
  const demo = (kind: Fb['kind']) => {
    const unknown = [...Array(N).keys()].filter(i => !(i in known))
    if (kind === 'unproven') { const c = unknown.find(i => !forced.has(i)); if (c !== undefined) mark(c, false); return }
    const c = unknown.find(i => forced.has(i)); if (c === undefined) return
    mark(c, kind === 'right' ? forced.get(c) === 1 : forced.get(c) !== 1)
  }
  const [auto, setAuto] = useState(false)
  useEffect(() => {
    if (!auto || done) return
    const t = setTimeout(() => demo('right'), 280)
    return () => clearTimeout(t)
  })

  const stars = mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1
  return { b, N, known, order, mistakes, run, fb, forced, done, secs, stars, pi, mark, demo, solve: () => setAuto(true) }
}
type G = ReturnType<typeof useLiars>

// ---------- Shared pieces ----------

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Header({ g }: { g: G }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <Mascot {...g.pi} size={56} />
      <div className="flex flex-1 flex-wrap items-center gap-2 text-sm font-extrabold">
        <span className="num rounded-full bg-card px-3 py-1.5 shadow-[0_3px_0_var(--color-side)]">{mmss(g.secs)}</span>
        <span className="num rounded-full bg-card px-3 py-1.5 shadow-[0_3px_0_var(--color-side)]">{g.order.length}/{g.N} proven</span>
        <span className="flex items-center gap-1 rounded-full bg-card px-3 py-1.5 shadow-[0_3px_0_var(--color-side)]" aria-label={`${g.mistakes} mistakes`}>
          {[0, 1].map(i => <motion.span key={i} animate={{ scale: g.mistakes > i ? [1, 1.5, 1] : 1 }} className={`h-3 w-3 rounded-full ${g.mistakes > i ? 'bg-coral' : 'bg-soft'}`} />)}
          <span className="ml-1 text-muted">{g.mistakes ? `${g.mistakes} wrong` : 'no slips'}</span>
        </span>
      </div>
    </div>
  )
}

/** The grid with row numbers and column letters, since clues name rows and columns. */
function Frame({ b, gap = 8, cell }: { b: Board; gap?: number; cell: (i: number) => ReactNode }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `14px repeat(${b.cols}, minmax(0, 1fr))`, gap }}>
      <div />
      {Array.from({ length: b.cols }, (_, c) => <div key={c} className="text-center font-display text-xs font-bold text-muted">{COLS[c]}</div>)}
      {Array.from({ length: b.rows }, (_, r) => [
        <div key={`r${r}`} className="grid place-items-center font-display text-xs font-bold text-muted">{r + 1}</div>,
        ...rowCells(b, r).map(i => <div key={i} className="relative min-w-0">{cell(i)}</div>),
      ])}
    </div>
  )
}

/** Shake for a wrong mark, a small shrug-tilt for an unproven one; keyed so each one plays again. */
function Jiggle({ g, i, children }: { g: G; i: number; children: ReactNode }) {
  const reduce = useReducedMotion()
  const hit = g.fb && g.fb.cell === i && g.fb.kind !== 'right' ? g.fb : null
  const anim = !hit || reduce ? {} : hit.kind === 'wrong' ? { x: [0, -8, 8, -5, 5, 0] } : { rotate: [0, -3, 3, 0] }
  return <motion.div key={hit ? hit.n : 0} animate={anim} transition={{ duration: hit?.kind === 'wrong' ? 0.3 : 0.35 }}>{children}</motion.div>
}

/** "Not proven yet" floats over a refused card; "Wrong!" over a wrong one. */
function Bubble({ g, i }: { g: G; i: number }) {
  const hit = g.fb && g.fb.cell === i && g.fb.kind !== 'right' ? g.fb : null
  const [shown, setShown] = useState<Fb | null>(null)
  useEffect(() => { if (!hit) return; setShown(hit); const t = setTimeout(() => setShown(null), 1300); return () => clearTimeout(t) }, [hit])
  return (
    <AnimatePresence>
      {shown && (
        <motion.div key={shown.n} initial={{ y: 6, opacity: 0, scale: 0.8 }} animate={{ y: -6, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -14 }}
          transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          className={`pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-extrabold shadow-[0_3px_0_var(--color-side)] ${shown.kind === 'wrong' ? 'bg-coral text-white' : 'bg-card text-muted'}`}>
          {shown.kind === 'wrong' ? 'Not that one' : 'Not proven yet'}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** After a solve: cells get their place in the chain, one by one, with a rising note. */
function useReplay(g: G) {
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (step < 0 || step >= g.order.length) return
    snd.step(step)
    const t = setTimeout(() => setStep(s => s + 1), 260)
    return () => clearTimeout(t)
  }, [step, g.order.length])
  const badge = (i: number) => { const k = g.order.indexOf(i); return step >= 0 && k >= 0 && k <= step ? k + 1 : null }
  return { badge, play: () => setStep(0) }
}

function ChainBadge({ n }: { n: number | null }) {
  return (
    <AnimatePresence>
      {n !== null && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
          className="num absolute -right-1.5 -top-1.5 z-20 grid h-6 w-6 place-items-center rounded-full bg-violet text-xs font-bold text-white shadow-[0_2px_0_#4a2fc4]">{n}</motion.span>
      )}
    </AnimatePresence>
  )
}

function Solved({ g, onReplay }: { g: G; onReplay: () => void }) {
  return (
    <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 24, delay: 0.4 }}>
      <Card tone="sun" className="mt-4 text-center">
        <div className="font-display text-2xl font-bold">Everyone found!</div>
        <div className="mt-1 text-2xl" aria-label={`${g.stars} stars`}>{'★'.repeat(g.stars)}<span className="opacity-30">{'★'.repeat(3 - g.stars)}</span></div>
        <div className="mt-1 font-bold">{mmss(g.secs)} · {g.mistakes ? `${g.mistakes} wrong ${g.mistakes === 1 ? 'mark' : 'marks'}` : 'no wrong marks'}</div>
        <Btn tone="white" className="mt-3 w-full" onClick={onReplay}>Replay the chain</Btn>
      </Card>
    </motion.div>
  )
}

/** Two choice buttons that spring up over a card (Portraits and Stamps). */
function Choice({ open, onPick, labels }: { open: boolean; onPick: (liar: boolean) => void; labels: [string, string] }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0, y: 8, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 600, damping: 28 }}
          className="absolute inset-x-0 -bottom-3 z-20 flex justify-center gap-1.5">
          <Btn tone="mint" depth={4} className="px-2.5 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(false) }}>{labels[0]}</Btn>
          <Btn tone="coral" depth={4} className="px-2.5 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(true) }}>{labels[1]}</Btn>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** H and L mark the picked person from a keyboard. */
function useKeys(sel: number | null, mark: (i: number, liar: boolean) => void, clear: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel === null) return
      if (e.key === 'h' || e.key === 'H') { mark(sel, false); clear() }
      if (e.key === 'l' || e.key === 'L') { mark(sel, true); clear() }
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel, mark, clear])
}

// ---------- A: Portraits ----------

function Face({ i, status, size }: { i: number; status: 0 | 1 | undefined; size: number }) {
  const [face, side] = PALETTE[TONES[i]]
  const hair = i % 4
  const ink = '#2a1f5c'
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
      <AnimatePresence>
        {status === 0 && <motion.ellipse key="halo" cx={30} cy={7} rx={13} ry={4} fill="none" stroke="#ffc83d" strokeWidth={3.5}
          initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }} />}
        {status === 1 && <motion.g key="horns" initial={{ scale: 0, y: 6 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }} style={{ originX: '30px', originY: '16px' }}>
          <path d="M16 19 L13 6 L24 14 Z" fill="#ff6b6b" stroke="#d64545" strokeWidth={2} strokeLinejoin="round" />
          <path d="M44 19 L47 6 L36 14 Z" fill="#ff6b6b" stroke="#d64545" strokeWidth={2} strokeLinejoin="round" />
        </motion.g>}
      </AnimatePresence>
      <circle cx={30} cy={34} r={20} fill={face} stroke={side} strokeWidth={3} />
      {hair === 0 && <path d="M11 31 Q12 13 30 13 Q48 13 49 31 Q40 20 30 22 Q20 20 11 31 Z" fill={side} />}
      {hair === 1 && <g fill={side}><circle cx={22} cy={15} r={5} /><circle cx={30} cy={13} r={5.5} /><circle cx={38} cy={15} r={5} /></g>}
      {hair === 2 && <g fill={side}><circle cx={30} cy={10} r={6} /><path d="M13 28 Q16 15 30 15 Q44 15 47 28 Q38 21 30 21 Q22 21 13 28 Z" /></g>}
      {hair === 3 && <ellipse cx={23} cy={22} rx={5} ry={2.5} fill="white" opacity={0.5} />}
      {status === 1
        ? <g stroke={ink} strokeWidth={2.6} strokeLinecap="round"><path d="M20 30 L26 32" /><path d="M40 30 L34 32" /><circle cx={23} cy={35} r={1.6} fill={ink} /><circle cx={37} cy={35} r={1.6} fill={ink} /></g>
        : <g fill={ink}><circle cx={23} cy={33} r={2.6} /><circle cx={37} cy={33} r={2.6} /></g>}
      <path d={status === 0 ? 'M22 41 Q30 49 38 41' : status === 1 ? 'M23 44 Q32 46 38 39' : 'M25 43 L35 43'}
        fill="none" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />
    </svg>
  )
}

function Portraits({ g }: { g: G }) {
  const [sel, setSel] = useState<number | null>(null)
  const clear = useCallback(() => setSel(null), [])
  useKeys(sel, g.mark, clear)
  const replay = useReplay(g)
  const big = g.b.cols <= 3
  const feed = [...g.order].reverse()
  return (
    <div>
      <Header g={g} />
      <Frame b={g.b} gap={big ? 10 : 7} cell={i => {
        const st = g.known[i]
        return (
          <Jiggle g={g} i={i}>
            <Bubble g={g} i={i} />
            <ChainBadge n={replay.badge(i)} />
            <motion.button type="button" disabled={st !== undefined}
              onClick={() => { sfx.tap(); setSel(sel === i ? null : i) }}
              animate={{ scale: g.fb?.cell === i && g.fb.kind === 'right' ? [1, 1.08, 1] : 1, y: sel === i ? -3 : 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }}
              className={`flex w-full flex-col items-center rounded-3xl pb-2 pt-1 ${st === 0 ? 'bg-mint-l' : st === 1 ? 'bg-coral-l' : 'bg-card'}`}
              style={{ boxShadow: `0 4px 0 ${st === 0 ? '#22c493' : st === 1 ? '#ff6b6b' : sel === i ? '#7b61ff' : 'var(--color-side)'}`, outline: sel === i ? '3px solid #7b61ff' : undefined }}>
              <Face i={i} status={st} size={big ? 58 : 44} />
              <span className={`font-display font-bold leading-none ${big ? 'text-base' : 'text-sm'}`}>{NAMES[i]}</span>
            </motion.button>
            <Choice open={sel === i} labels={['Honest', 'Liar']} onPick={liar => { g.mark(i, liar); setSel(null) }} />
          </Jiggle>
        )
      }} />
      {g.done && <Solved g={g} onReplay={replay.play} />}
      <div className="mt-5 grid gap-2">
        <AnimatePresence initial={false}>
          {feed.map(i => {
            const liar = g.known[i] === 1
            return (
              <motion.div key={i} layout initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="flex items-start gap-2">
                <div className="shrink-0"><Face i={i} status={g.known[i]} size={34} /></div>
                <div className={`relative flex-1 rounded-2xl px-3 py-2 text-sm font-bold ${liar ? 'bg-coral-l' : 'bg-card'}`} style={{ boxShadow: `0 3px 0 ${liar ? '#ff6b6b' : 'var(--color-side)'}` }}>
                  <span className="font-display">{NAMES[i]}:</span> “{clueText(g.b, g.b.clues[i], i)}”
                  {liar && <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-white">FALSE</span>}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ---------- B: Ledger ----------

function Ledger({ g }: { g: G }) {
  const [sel, setSel] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(g.b.start)
  const clear = useCallback(() => setSel(null), [])
  useKeys(sel, g.mark, clear)
  const replay = useReplay(g)
  const lit = focus !== null ? new Set(refs(g.b, g.b.clues[focus])) : null
  const small = g.b.cols > 3
  const pick = (liar: boolean) => { if (sel === null) return; g.mark(sel, liar); setSel(null) }
  return (
    <div>
      <Header g={g} />
      <p className="mb-2 text-center text-xs font-bold text-muted">Tap a clue to light up who it talks about.</p>
      <Frame b={g.b} gap={6} cell={i => {
        const st = g.known[i]
        const tone = st === 0 ? PALETTE.mint : st === 1 ? PALETTE.coral : null
        const isLit = lit?.has(i)
        return (
          <Jiggle g={g} i={i}>
            <Bubble g={g} i={i} />
            <ChainBadge n={replay.badge(i)} />
            <motion.button type="button"
              onClick={() => { sfx.tap(); if (st !== undefined) { setFocus(focus === i ? null : i); setSel(null) } else setSel(sel === i ? null : i) }}
              animate={{ y: isLit ? -3 : 0, scale: g.fb?.cell === i && g.fb.kind === 'right' ? [1, 1.06, 1] : 1, opacity: lit && !isLit && focus !== i ? 0.55 : 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className={`flex w-full flex-col rounded-2xl p-2 text-left ${small ? 'min-h-[96px]' : 'min-h-[108px]'} ${tone ? '' : 'bg-card'}`}
              style={{
                background: tone?.[0], color: tone ? tone[2] : undefined,
                boxShadow: `0 4px 0 ${tone ? tone[1] : 'var(--color-side)'}`,
                outline: sel === i ? '3px solid #7b61ff' : isLit ? '3px solid #ffc83d' : focus === i ? '3px dashed #7b61ff' : undefined, outlineOffset: 1,
              }}>
              <span className="flex items-center justify-between font-display text-sm font-bold">
                {NAMES[i]}
                <span className="text-[10px] font-extrabold opacity-80">{st === 0 ? 'HONEST' : st === 1 ? 'LIAR' : ''}</span>
              </span>
              {st !== undefined
                ? <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className={`mt-1 font-bold leading-tight ${small ? 'text-[10.5px]' : 'text-xs'}`}>{clueText(g.b, g.b.clues[i], i)}</motion.span>
                : <span className="m-auto font-display text-2xl font-bold text-line">?</span>}
            </motion.button>
          </Jiggle>
        )
      }} />
      <div className="mt-4 flex items-center gap-2">
        <div className="min-w-0 flex-1 font-display text-base font-bold">{sel === null ? <span className="text-muted">Pick someone</span> : NAMES[sel]}</div>
        <Btn tone="mint" depth={5} className="px-4" disabled={sel === null} silent onClick={() => pick(false)}>Honest</Btn>
        <Btn tone="coral" depth={5} className="px-4" disabled={sel === null} silent onClick={() => pick(true)}>Liar</Btn>
      </div>
      {g.done && <Solved g={g} onReplay={replay.play} />}
    </div>
  )
}

// ---------- C: Stamps ----------

function Stamp({ liar }: { liar: boolean }) {
  const reduce = useReducedMotion()
  useEffect(() => { snd.stamp() }, [])
  return (
    <motion.div initial={reduce ? { opacity: 0 } : { scale: 2.4, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: -12 }}
      transition={{ duration: 0.16, ease: [0.3, 0, 0.6, 1] }}
      className={`pointer-events-none absolute right-1.5 top-1.5 rounded-lg border-[3px] px-1.5 py-0.5 font-display text-[11px] font-bold tracking-widest ${liar ? 'border-coral text-coral' : 'border-mint text-mint'}`}
      style={{ background: 'color-mix(in srgb, var(--color-card) 75%, transparent)' }}>
      {liar ? 'LIAR' : 'HONEST'}
    </motion.div>
  )
}

const TILT = [-1.5, 1, -0.5, 1.5, -1, 0.5, 1.2, -1.2, 0.8, -0.8, 1.4, -1.4, 0.3, -0.3, 1.1, -0.6]

function Stamps({ g }: { g: G }) {
  const [sel, setSel] = useState<number | null>(null)
  const clear = useCallback(() => setSel(null), [])
  useKeys(sel, g.mark, clear)
  const replay = useReplay(g)
  const small = g.b.cols > 3
  return (
    <div>
      <Header g={g} />
      <Frame b={g.b} gap={small ? 7 : 9} cell={i => {
        const st = g.known[i]
        const cl = g.b.clues[i]
        return (
          <Jiggle g={g} i={i}>
            <Bubble g={g} i={i} />
            <ChainBadge n={replay.badge(i)} />
            <motion.button type="button" disabled={st !== undefined}
              onClick={() => { sfx.tap(); setSel(sel === i ? null : i) }}
              initial={false}
              animate={{ rotate: TILT[i], y: g.fb?.cell === i && g.fb.kind === 'right' ? [0, 3, 0] : sel === i ? -3 : 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 22 }}
              className={`relative flex w-full flex-col rounded-xl bg-card p-2 text-left ${small ? 'min-h-[104px]' : 'min-h-[118px]'}`}
              style={{ boxShadow: `0 4px 0 var(--color-side)`, borderLeft: `6px solid ${PALETTE[TONES[i]][0]}`, outline: sel === i ? '3px solid #7b61ff' : undefined }}>
              <span className="font-display text-sm font-bold">{NAMES[i]}</span>
              {st === undefined && <span className="m-auto grid h-9 w-9 place-items-center rounded-full border-2 border-dashed border-line font-display font-bold text-muted">?</span>}
              {st !== undefined && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 }} className={`mt-1 font-bold leading-tight ${small ? 'text-[10.5px]' : 'text-xs'}`}>
                  <span className={st === 1 ? 'text-muted line-through decoration-coral decoration-2' : ''}>“{clueText(g.b, cl, i)}”</span>
                  {st === 1 && <div className="mt-1 text-mint-d">So: {truthText(g.b, cl)}</div>}
                </motion.div>
              )}
              {st !== undefined && <Stamp liar={st === 1} />}
            </motion.button>
            <Choice open={sel === i} labels={['Honest', 'Liar']} onPick={liar => { g.mark(i, liar); setSel(null) }} />
          </Jiggle>
        )
      }} />
      {g.done && <Solved g={g} onReplay={replay.play} />}
    </div>
  )
}

// ---------- The lab page ----------

type Look = 'portraits' | 'ledger' | 'stamps'
const LOOKS: { v: Look; label: string }[] = [{ v: 'portraits', label: 'Portraits' }, { v: 'ledger', label: 'Ledger' }, { v: 'stamps', label: 'Stamps' }]
const NOTES: Record<Look, string> = {
  portraits: 'Candy faces. Tap one, pick Honest or Liar. Honest grows a halo and smiles; a liar gets horns and a sly look. Clues pile up in a chat feed under the board, newest on top, liars tagged FALSE.',
  ledger: 'Calm and compact, like a newspaper logic grid. Clues are written inside the tiles, so the whole board reads at once. Tap any revealed clue to light up the people it talks about; pick someone, then Honest or Liar below.',
  stamps: 'Case files on a desk. A verdict stamp slams down with a thud. A liar’s words get crossed out and turned into what is really true (“So: row 3 has at least one liar”), which teaches the flip.',
}

function Game({ look, board }: { look: Look; board: Board }) {
  const g = useLiars(board)
  return (
    <>
      {look === 'portraits' ? <Portraits g={g} /> : look === 'ledger' ? <Ledger g={g} /> : <Stamps g={g} />}
      <Card className="mt-6">
        <div className="mb-2 font-display text-lg font-bold">Try each moment</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => g.demo('right')}>Right mark</Chip>
          <Chip on={false} tone="coral" onClick={() => g.demo('wrong')}>Wrong mark</Chip>
          <Chip on={false} tone="lilac" onClick={() => g.demo('unproven')}>Not proven</Chip>
          <Chip on={false} tone="sun" onClick={g.solve}>Solve it</Chip>
        </div>
        <div className="mb-2 mt-4 font-display text-lg font-bold">New sounds</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => snd.flick()}>Clue appears</Chip>
          <Chip on={false} onClick={() => snd.hmm()}>Not proven</Chip>
          <Chip on={false} onClick={() => snd.sly(2)}>Liar caught</Chip>
          <Chip on={false} onClick={() => snd.stamp()}>Stamp</Chip>
          <Chip on={false} onClick={() => [0, 1, 2, 3, 4].forEach(i => setTimeout(() => snd.step(i), i * 260))}>Chain replay</Chip>
        </div>
        <p className="mt-3 text-sm font-semibold text-body">Keys: pick someone, then H for honest or L for liar.</p>
      </Card>
    </>
  )
}

export default function LiarsProto() {
  const [look, setLook] = useState<Look>('portraits')
  const [size, setSize] = useState<Size>('3×3')
  const [run, setRun] = useState(0)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Liars" back="/lab" sub="Honest people tell the truth, liars never do. Mark someone only when the clues prove it." />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={v => { setLook(v); setRun(r => r + 1) }} options={LOOKS} /></div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={size} onChange={v => { setSize(v); setRun(r => r + 1) }} options={(Object.keys(BOARDS) as Size[]).map(s => ({ v: s, label: s }))} />
        <Chip on={false} tone="sky" onClick={() => setRun(r => r + 1)}>Start over</Chip>
      </div>
      <p className="mb-4 text-center text-sm font-semibold text-muted">{NOTES[look]}</p>
      <Game key={`${look}:${size}:${run}`} look={look} board={BOARDS[size]} />
    </div>
  )
}
