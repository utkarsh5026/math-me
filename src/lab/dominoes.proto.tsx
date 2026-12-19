import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: Dominoes (tiling with holes). Cover every square of a board with
 * holes in it using dominoes, or show that it can't be done.
 *
 * The idea to discover: colour the board like a chessboard and every domino
 * covers one dark and one light square. So a board with more of one colour
 * can't be covered. Later boards are balanced but still can't be done: some
 * dark squares only touch a few light ones (Hall's theorem), and the reveal
 * lights that corner up.
 *
 * Three directions, switched at the top:
 * - Claim: "Can't be done" is one tap; Pi then paints the colours and counts.
 * - Prove it: to say it can't be done you mark the area that can't be covered;
 *   the game paints your area and counts. A guess doesn't pass.
 * - Colours on: the chessboard colours show from the start, with live counts.
 *
 * Lab only: the logic lives in this file (it moves to src/lib/dominoes.ts with
 * tests when the mode is built), nothing is saved and no XP is given.
 */

// ================================================================ logic (moves to src/lib/dominoes.ts)

type Rng = () => number
/** A board w × h; cell i is row floor(i / w), column i % w. */
interface Board { w: number; h: number; hole: boolean[] }
type Open = (i: number) => boolean
/** Chessboard colour: dark when row + column is even. */
const isDark = (b: Board, i: number) => (Math.floor(i / b.w) + (i % b.w)) % 2 === 0

function nbrs(b: Board, i: number, open: Open = j => !b.hole[j]): number[] {
  const r = Math.floor(i / b.w), c = i % b.w, out: number[] = []
  if (r > 0 && open(i - b.w)) out.push(i - b.w)
  if (c < b.w - 1 && open(i + 1)) out.push(i + 1)
  if (r < b.h - 1 && open(i + b.w)) out.push(i + b.w)
  if (c > 0 && open(i - 1)) out.push(i - 1)
  return out
}

/** A largest set of dominoes on the open cells (augmenting paths from the dark cells). mate[i] is i's partner, or -1. */
function matching(b: Board, open: Open): number[] {
  const n = b.w * b.h, mate = new Array<number>(n).fill(-1)
  const augment = (u: number, seen: boolean[]): boolean => {
    for (const v of nbrs(b, u, open)) {
      if (seen[v]) continue
      seen[v] = true
      if (mate[v] < 0 || augment(mate[v], seen)) { mate[v] = u; mate[u] = v; return true }
    }
    return false
  }
  for (let u = 0; u < n; u++) if (open(u) && isDark(b, u) && mate[u] < 0) augment(u, new Array(n).fill(false))
  return mate
}

/**
 * Why the open cells can't be covered, or null when they can.
 * `many` are cells of one colour, `few` every cell of the other colour that
 * touches them, and few is shorter: each of `many` needs its own partner from
 * `few`, so some are always left over.
 * - count: the whole board has more of one colour.
 * - pocket: a cut-off area with more of one colour.
 * - neck: an area whose `many` cells can only reach the rest through `few`.
 */
type Proof = { kind: 'count' | 'pocket' | 'neck'; dark: boolean; many: number[]; few: number[] }
function proof(b: Board, open: Open = i => !b.hole[i]): Proof | null {
  const cells = [...Array(b.w * b.h).keys()].filter(open)
  const D = cells.filter(i => isDark(b, i)), L = cells.filter(i => !isDark(b, i))
  if (D.length !== L.length) { const d = D.length > L.length; return { kind: 'count', dark: d, many: d ? D : L, few: d ? L : D } }
  const mate = matching(b, open)
  let best: Proof | null = null
  for (const u of cells.filter(i => mate[i] < 0)) {
    // Every cell reachable from u by alternating paths: its colour in many, the other in few (König).
    const seen = new Set([u]), queue = [u], many = [u], few: number[] = []
    while (queue.length) {
      for (const y of nbrs(b, queue.shift()!, open)) {
        if (seen.has(y)) continue
        seen.add(y); few.push(y)
        const m = mate[y]
        if (m >= 0 && !seen.has(m)) { seen.add(m); many.push(m); queue.push(m) }
      }
    }
    if (best && best.many.length + best.few.length <= many.length + few.length) continue
    const inside = new Set([...many, ...few])
    const pocket = few.every(y => nbrs(b, y, open).every(z => inside.has(z)))
    best = { kind: pocket ? 'pocket' : 'neck', dark: isDark(b, u), many, few }
  }
  return best
}

/** A player's "it can't be done here": in the marked area, one colour's cells outnumber every cell they touch. */
function judge(b: Board, marked: ReadonlySet<number>, open: Open) {
  let best: { dark: boolean; many: number[]; few: number[] } | null = null
  for (const d of [true, false]) {
    const many = [...marked].filter(i => open(i) && isDark(b, i) === d)
    if (!many.length) continue
    const few = new Set<number>()
    many.forEach(i => nbrs(b, i, open).forEach(j => few.add(j)))
    const s = { dark: d, many, few: [...few] }
    if (!best || s.many.length - s.few.length > best.many.length - best.few.length) best = s
  }
  return best && { ...best, proves: best.many.length > best.few.length }
}

/** A careful player: forced dominoes first, else a random one on the most squeezed cell. How often they finish. */
function carefulFinish(b: Board, rng: Rng, tries = 40): number {
  const n = b.w * b.h
  let ok = 0
  for (let t = 0; t < tries; t++) {
    const used = new Set<number>(), open: Open = i => !b.hole[i] && !used.has(i)
    for (;;) {
      let at = -1, opts: number[] = []
      for (let i = 0; i < n; i++) if (open(i)) { const o = nbrs(b, i, open); if (at < 0 || o.length < opts.length) { at = i; opts = o } }
      if (at < 0 || !opts.length) break
      used.add(at); used.add(opts[Math.floor(rng() * opts.length)])
    }
    if (used.size === b.hole.filter(x => !x).length) ok++
  }
  return ok / tries
}

const LEVELS = ['Learn', 'Easy', 'Hard'] as const
type Level = (typeof LEVELS)[number]
/**
 * Board size and holes; how often a board can't be done and how many of those
 * are plain colour counts; the most often a careful player may finish a board
 * that can be done (lower = more traps); the smallest proof area.
 */
const RULES: Record<Level, { w: number; h: number; holes: number; cant: number; countShare: number; maxFinish: number; minProof: number }> = {
  Learn: { w: 4, h: 4, holes: 2, cant: 0.35, countShare: 1, maxFinish: 1, minProof: 0 },
  Easy: { w: 5, h: 6, holes: 6, cant: 0.35, countShare: 0.5, maxFinish: 0.9, minProof: 3 },
  Hard: { w: 7, h: 7, holes: 9, cant: 0.35, countShare: 0, maxFinish: 0.6, minProof: 5 },
}

/** Holes laid as short walls (1 to 3 cells), then single holes so that open dark minus open light is `shift`. */
function wallBoard(w: number, h: number, holes: number, shift: number, rng: Rng): Board | null {
  const b: Board = { w, h, hole: new Array(w * h).fill(false) }
  let k = 0
  while (k < holes - 2) {
    const len = 1 + Math.floor(rng() * 3), across = rng() < 0.5
    let r = Math.floor(rng() * h), c = Math.floor(rng() * w)
    for (let s = 0; s < len && k < holes - 2; s++) {
      if (r < h && c < w && !b.hole[r * w + c]) { b.hole[r * w + c] = true; k++ }
      if (across) c++; else r++
    }
  }
  const diff = () => { let d = 0; for (let i = 0; i < w * h; i++) if (!b.hole[i]) d += isDark(b, i) ? 1 : -1; return d }
  for (let t = 0; t < 400 && k < holes; t++) {
    const need = diff() - shift, i = Math.floor(rng() * w * h)
    if (b.hole[i]) continue
    const want = need > 0 ? true : need < 0 ? false : k % 2 === 0
    if (isDark(b, i) === want) { b.hole[i] = true; k++ }
  }
  return k === holes && diff() === shift ? b : null
}

type Deal = { board: Board; proof: Proof | null }
function deal(level: Level, rng: Rng = Math.random): Deal {
  const R = RULES[level], even = (R.w * R.h - R.holes) % 2
  const cant = rng() < R.cant, count = cant && rng() < R.countShare
  for (;;) {
    const b = wallBoard(R.w, R.h, R.holes, count ? even + (rng() < 0.5 ? 2 : -2) : even, rng)
    if (!b) continue
    const p = proof(b)
    if (count) return { board: b, proof: p }
    if (cant) { if (p && p.many.length + p.few.length >= R.minProof) return { board: b, proof: p }; continue }
    if (p) continue
    if (R.maxFinish < 1 && carefulFinish(b, rng) > R.maxFinish) continue
    return { board: b, proof: null }
  }
}

// ================================================================ sounds (proposed; move to sfx when built)

let actx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  try { if (!getData().sound) return } catch { return }
  const c = (actx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
const snd = {
  /** A domino lands: a wooden click and a low knock, a step higher as the board fills. */
  clack(filled = 0) { const p = Math.pow(2, Math.min(filled, 12) / 24); note(1900 * p, 0, 0.018, 'square', 0.035); note(260 * p, 0.008, 0.08, 'sine', 0.15, 170 * p) },
  /** A domino lifted off: a soft upward slide. */
  lift() { note(420, 0, 0.09, 'sine', 0.08, 760) },
  /** A square is left with no partner: two falling notes. */
  stuck() { note(392, 0, 0.1, 'triangle', 0.08); note(311, 0.1, 0.16, 'triangle', 0.08) },
  /** The chessboard colours wash in: a quick rising shimmer. */
  paint() { [523, 659, 784, 1046].forEach((f, i) => note(f, i * 0.05, 0.12, 'sine', 0.06)) },
  /** Counting one square of the proof; past the partners it can have, a thud. */
  tally(i: number, over: boolean) { if (over) note(170, 0, 0.14, 'sine', 0.16, 90); else note(523 * Math.pow(2, (Math.min(i, 14) * 2) / 12), 0, 0.07, 'triangle', 0.08) },
}

// ================================================================ the board

type Dir = 'claim' | 'prove' | 'colours'
type Domino = { a: number; b: number; id: number; tone: Tone }
const TONES: Tone[] = ['sky', 'pink', 'lime', 'orange', 'lilac', 'mint', 'sun']
/** What the board highlights after a proof: cells of the bigger colour, and their partners. */
type Lit = { many: ReadonlySet<number>; few: ReadonlySet<number> } | null

function BoardView({ board, dominoes, pending, colours, lit, marked, stuck, dim, onDown, onMove, onUp, onKey, boardRef }: {
  board: Board; dominoes: Domino[]; pending: number | null; colours: boolean; lit: Lit; marked: ReadonlySet<number> | null; stuck: ReadonlySet<number>; dim: boolean
  onDown: (e: ReactPointerEvent) => void; onMove: (e: ReactPointerEvent) => void; onUp: (e: ReactPointerEvent) => void; onKey: (i: number) => void
  boardRef: RefObject<HTMLDivElement | null>
}) {
  const reduce = !!useReducedMotion()
  const { w, h } = board
  const pct = (x: number, of: number) => `${(x / of) * 100}%`
  return (
    <div ref={boardRef} className="relative mx-auto touch-none select-none" style={{ aspectRatio: `${w} / ${h}`, maxWidth: w * 58 }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {board.hole.map((hole, i) => {
        const r = Math.floor(i / w), c = i % w, d = isDark(board, i)
        const inMany = lit?.many.has(i), inFew = lit?.few.has(i), faded = lit && !inMany && !inFew
        return (
          <div key={i} className="absolute p-[3px]" style={{ left: pct(c, w), top: pct(r, h), width: pct(1, w), height: pct(1, h) }}>
            {hole
              ? <div className="size-full rounded-xl opacity-60" style={{ background: 'repeating-linear-gradient(45deg, var(--color-line) 0 4px, transparent 4px 9px)' }} />
              : <motion.button type="button" tabIndex={0} aria-label={`Square row ${r + 1} column ${c + 1}`}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onKey(i) } }}
                  className="relative size-full rounded-xl bg-soft shadow-[inset_0_3px_0_var(--color-side)] outline-offset-2"
                  animate={{ opacity: faded || dim ? 0.35 : 1 }}>
                  <motion.span className="absolute inset-0 rounded-xl" initial={false}
                    animate={{ opacity: colours ? 1 : 0 }} transition={{ delay: colours && !reduce ? (r + c) * 0.035 : 0, duration: 0.2 }}
                    style={{ background: d ? 'color-mix(in srgb, var(--color-violet) 42%, transparent)' : 'color-mix(in srgb, var(--color-sun) 28%, transparent)' }} />
                  {marked?.has(i) && <motion.span initial={reduce ? false : { scale: 0.5 }} animate={{ scale: 1 }} className="absolute inset-1 rounded-lg border-[3px] border-dashed border-coral" />}
                  {pending === i && <motion.span initial={reduce ? false : { scale: 0.6 }} animate={{ scale: 1 }} className="absolute inset-0 rounded-xl border-4 border-violet" />}
                  {stuck.has(i) && <motion.span initial={reduce ? false : { rotate: -12 }} animate={{ rotate: [12, -8, 0] }} transition={{ duration: 0.4 }}
                    className="absolute inset-0 grid place-items-center text-2xl" aria-hidden>😟</motion.span>}
                  {inMany && <span className="absolute inset-0 rounded-xl border-4 border-coral" />}
                  {inFew && <span className="absolute inset-0 rounded-xl border-4 border-dashed border-sun-d" />}
                </motion.button>}
          </div>
        )
      })}
      <AnimatePresence>
        {dominoes.map(d => {
          const a = Math.min(d.a, d.b), across = Math.abs(d.a - d.b) === 1
          const r = Math.floor(a / w), c = a % w
          const [face, side] = PALETTE[d.tone]
          const darkFirst = isDark(board, a)
          return (
            <motion.div key={d.id} className="pointer-events-none absolute p-[3px]"
              style={{ left: pct(c, w), top: pct(r, h), width: pct(across ? 2 : 1, w), height: pct(across ? 1 : 2, h) }}
              initial={reduce ? { opacity: 0 } : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { scale: 0.7, opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
              <div className={`relative flex size-full overflow-hidden rounded-xl ${across ? 'flex-row' : 'flex-col'}`} style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
                {[darkFirst, !darkFirst].map((dk, k) => (
                  <motion.span key={k} className="relative grid flex-1 place-items-center" initial={false}
                    animate={{ background: colours && dk ? 'rgba(42,31,92,0.38)' : 'rgba(42,31,92,0)' }}
                    transition={{ delay: colours && !reduce ? (r + c) * 0.035 + 0.1 : 0 }}>
                    <span className="size-2 rounded-full bg-white/80" />
                  </motion.span>
                ))}
                <span className={`absolute bg-black/15 ${across ? 'inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2' : 'inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2'}`} />
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

// ================================================================ the page

type Phase = 'play' | 'mark' | 'proving' | 'won' | 'proved'

export default function DominoesProto() {
  const [dir, setDir] = useState<Dir>('prove')
  const [level, setLevel] = useState<Level>('Learn')
  const [run, setRun] = useState(() => ({ deal: deal('Learn'), n: 1, key: 0 }))
  const next = (l = level, fresh = false) => { setLevel(l); setRun(r => ({ deal: deal(l), n: fresh ? 1 : r.n + 1, key: r.key + 1 })) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Dominoes" sub="Cover every square with dominoes." back="/lab" />
      <Card className="mb-4">
        <div className="mb-2 font-display text-lg font-bold">Direction</div>
        <Segmented value={dir} onChange={d => { setDir(d); next(level, true) }}
          options={[{ v: 'claim', label: 'A · Claim' }, { v: 'prove', label: 'B · Prove it' }, { v: 'colours', label: 'C · Colours on' }]} />
        <p className="mt-2 text-sm font-semibold text-muted">
          {dir === 'claim' ? '"Can\'t be done" is one tap. Pi paints the colours and counts.'
            : dir === 'prove' ? 'To say it can\'t be done, mark the area that can\'t be covered. The game paints it and counts. A guess doesn\'t pass.'
            : 'The chessboard colours show from the start, with live counts. "Can\'t be done" is one tap.'}
        </p>
      </Card>
      <LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} onNew={() => next()}
        info={<span className="whitespace-nowrap">{RULES[level].w}×{RULES[level].h} · {RULES[level].holes} holes · some can't be done</span>} />
      <Game key={run.key} dir={dir} level={level} n={run.n} d={run.deal} onNext={() => next()} />
    </div>
  )
}

function Game({ dir, level, n, d, onNext }: { dir: Dir; level: Level; n: number; d: Deal; onNext: () => void }) {
  const reduce = !!useReducedMotion()
  const { board } = d
  const [dominoes, setDominoes] = useState<Domino[]>([])
  const [pending, setPending] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('play')
  const [misses, setMisses] = useState(0)
  const [claimSpent, setClaimSpent] = useState(false)
  const [marked, setMarked] = useState<Set<number>>(new Set())
  const [lit, setLit] = useState<Lit>(null)
  const [tally, setTally] = useState<{ many: number; few: number; dark: boolean; kind: Proof['kind'] | 'yours' } | null>(null)
  const [painted, setPainted] = useState(false)
  const [note2, setNote2] = useState<string | null>(null)
  const [pi, react] = usePi('think')
  const boardRef = useRef<HTMLDivElement>(null)
  const ids = useRef(0)
  const started = useRef<number | null>(null)
  const [ms, setMs] = useState(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, t: number) => { timers.current.push(window.setTimeout(fn, t)) }

  useEffect(() => {
    if (phase !== 'play' && phase !== 'mark') return
    const id = window.setInterval(() => started.current !== null && setMs(performance.now() - started.current), 1000)
    return () => clearInterval(id)
  }, [phase])

  const owner = useMemo(() => { const m = new Map<number, Domino>(); dominoes.forEach(x => { m.set(x.a, x); m.set(x.b, x) }); return m }, [dominoes])
  const open: Open = i => !board.hole[i] && !owner.has(i)
  const freeCount = board.hole.filter(x => !x).length
  const left = freeCount - dominoes.length * 2
  const stuck = useMemo(() => new Set([...Array(board.w * board.h).keys()].filter(i => open(i) && nbrs(board, i, open).length === 0)), [dominoes])
  const openDark = [...Array(board.w * board.h).keys()].filter(i => open(i) && isDark(board, i)).length
  const showColours = dir === 'colours' || painted
  const stars = Math.max(1, 3 - misses)

  const begin = () => { if (started.current === null) started.current = performance.now() }

  const place = (a: number, b: number) => {
    begin()
    const next = [...dominoes, { a, b, id: ids.current++, tone: TONES[ids.current % TONES.length] }]
    setDominoes(next); setPending(null); setNote2(null)
    snd.clack(next.length); buzz(8)
    const own = new Set(next.flatMap(x => [x.a, x.b]))
    const op: Open = i => !board.hole[i] && !own.has(i)
    const nowStuck = [...Array(board.w * board.h).keys()].some(i => op(i) && nbrs(board, i, op).length === 0)
    if (nowStuck && !stuck.size) { later(() => snd.stuck(), 120); react('oops') }
    if (own.size === freeCount) win()
  }
  const lift = (x: Domino) => { setDominoes(ds => ds.filter(y => y !== x)); snd.lift(); setPending(null) }

  const tap = (i: number) => {
    if (phase === 'mark') { toggleMark(i); return }
    if (phase !== 'play' || board.hole[i]) return
    const o = owner.get(i)
    if (o) { lift(o); return }
    if (pending === null || pending === i) { setPending(pending === i ? null : i); sfx.tap(); return }
    if (nbrs(board, pending, open).includes(i)) place(pending, i)
    else { setPending(i); sfx.tap() }
  }

  // Drag across two squares to lay a domino; a press without a drag is a tap.
  const drag = useRef<{ from: number; done: boolean; adding: boolean } | null>(null)
  const cellAt = (e: ReactPointerEvent) => {
    const r = boardRef.current!.getBoundingClientRect()
    const c = Math.floor(((e.clientX - r.left) / r.width) * board.w), row = Math.floor(((e.clientY - r.top) / r.height) * board.h)
    return c < 0 || row < 0 || c >= board.w || row >= board.h ? -1 : row * board.w + c
  }
  const onDown = (e: ReactPointerEvent) => {
    const i = cellAt(e)
    if (i < 0 || board.hole[i]) return
    boardRef.current?.setPointerCapture?.(e.pointerId)
    drag.current = { from: i, done: false, adding: !marked.has(i) }
    if (phase === 'mark') toggleMark(i, drag.current.adding)
  }
  const onMove = (e: ReactPointerEvent) => {
    const g = drag.current
    if (!g || g.done) return
    const i = cellAt(e)
    if (i < 0 || i === g.from) return
    if (phase === 'mark') { if (!board.hole[i]) toggleMark(i, g.adding); return }
    if (phase === 'play' && open(g.from) && nbrs(board, g.from, open).includes(i)) { g.done = true; place(g.from, i) }
  }
  const onUp = (e: ReactPointerEvent) => {
    const g = drag.current
    drag.current = null
    if (!g || g.done || phase === 'mark') return
    if (cellAt(e) === g.from) tap(g.from)
  }
  const toggleMark = (i: number, on?: boolean) => {
    if (board.hole[i]) return
    setMarked(m => { const s = new Set(m); const add = on ?? !s.has(i); if (add === s.has(i)) return m; if (add) s.add(i); else s.delete(i); snd.tally(s.size, false); return s })
  }

  const win = () => {
    setPhase('won'); react('party'); sfx.win(); buzz(40)
    if (started.current !== null) setMs(performance.now() - started.current)
    later(() => { setPainted(true); snd.paint() }, reduce ? 0 : 450)
    later(() => blast(0.7), reduce ? 0 : 900)
  }

  /** Plays a proof: paint the colours, light the area, count the bigger colour against its partners. */
  const reveal = (p: { many: number[]; few: number[]; dark: boolean }, kind: Proof['kind'] | 'yours', good: boolean) => {
    setPhase('proving'); setPending(null); setPainted(true); snd.paint(); react('aha')
    later(() => setLit({ many: new Set(p.many), few: new Set(p.few) }), reduce ? 0 : 600)
    const steps = Math.max(p.many.length, p.few.length), gap = reduce ? 60 : 140
    for (let k = 1; k <= steps; k++) later(() => {
      setTally({ many: Math.min(k, p.many.length), few: Math.min(k, p.few.length), dark: p.dark, kind })
      snd.tally(k, k > p.few.length)
    }, 900 + k * gap)
    later(() => {
      if (good) { setPhase('proved'); sfx.proved(); react('proud'); blast(0.6) }
      else {
        setMisses(m => m + 1); sfx.wrong(); react('oops'); setPhase('play'); setLit(null); setTally(null); setPainted(false); setMarked(new Set())
        setNote2(`Your area: ${p.many.length} ${p.dark ? 'dark' : 'light'} squares touch ${p.few.length} ${p.dark ? 'light' : 'dark'} ones. Enough partners, so that doesn't prove it.`)
      }
    }, 900 + steps * gap + 700)
  }

  const claim = () => {
    begin()
    if (dir === 'prove') { setPhase('mark'); setPending(null); setMarked(new Set()); return }
    if (!d.proof) { setClaimSpent(true); setMisses(m => m + 1); sfx.wrong(); react('oops'); setNote2('It can be done. Keep going. Max 2 stars now.'); return }
    reveal(d.proof, d.proof.kind, true)
  }
  const check = () => {
    const j = judge(board, marked, i => !board.hole[i])
    if (!j) return
    reveal(j, 'yours', j.proves)
  }
  const solveForMe = () => {
    const mate = matching(board, i => !board.hole[i]), out: Domino[] = []
    for (let i = 0; i < mate.length; i++) if (mate[i] > i) out.push({ a: i, b: mate[i], id: ids.current++, tone: TONES[ids.current % TONES.length] })
    setDominoes(out)
    if (out.length * 2 === freeCount) win()
  }

  const kindWords = (t: NonNullable<typeof tally>) => {
    const big = t.dark ? 'dark' : 'light', small = t.dark ? 'light' : 'dark'
    return t.kind === 'count' ? `${t.many} ${big} squares, ${t.few} ${small}. Every domino needs one of each.`
      : `${t.many} ${big} squares here touch only ${t.few} ${small} ones. Each needs its own partner.`
  }
  const msg = phase === 'won' ? 'Covered! See the colours? Every domino sits on one dark and one light square.'
    : phase === 'proved' && tally ? `Proved it! ${kindWords(tally)}`
    : phase === 'proving' ? 'Let\'s colour it like a chessboard and count…'
    : phase === 'mark' ? 'Mark the squares that can\'t all be covered, then Check. Sure it\'s the whole board? Tap "Whole board".'
    : note2 ?? (stuck.size ? 'That square has no partner left. Tap a domino to lift it.'
      : dominoes.length === 0 ? 'Drag across two squares to lay a domino.'
      : left <= 4 ? 'Nearly there!' : 'Fill the tight spots first.')

  return (
    <div>
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">{level.toUpperCase()} · BOARD {n}</span>
        {dir === 'colours'
          ? <span className="text-sm font-extrabold text-muted">Left <b className="num font-display text-lg text-violet">{openDark}</b> dark · <b className="num font-display text-lg text-sun-d">{left - openDark}</b> light</span>
          : <span className="text-sm font-extrabold text-muted">Left <b className="num font-display text-lg text-ink">{left}</b></span>}
        <span className="text-sm font-extrabold text-muted">Time <b className="num font-display text-lg text-ink">{clock(ms)}</b></span>
      </div>

      <div className="mt-3 rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
        <BoardView board={board} dominoes={dominoes} pending={pending} colours={showColours} lit={lit} marked={phase === 'mark' || (phase === 'proving' && tally?.kind === 'yours') ? marked : null}
          stuck={phase === 'play' ? stuck : new Set()} dim={phase === 'proving' && !lit} boardRef={boardRef}
          onDown={onDown} onMove={onMove} onUp={onUp} onKey={tap} />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className={`min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold ${note2 && phase === 'play' ? 'text-bad' : ''}`} aria-live="polite">{msg}</p>
      </div>

      {tally && (phase === 'proving' || phase === 'proved') && <Card className="mt-3">
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-2xl p-2" style={{ background: 'color-mix(in srgb, var(--color-coral) 22%, transparent)' }}>
            <div className="text-xs font-extrabold text-muted">{tally.dark ? 'DARK' : 'LIGHT'}{tally.kind === 'count' ? '' : ' HERE'}</div>
            <motion.div key={tally.many} initial={reduce ? false : { scale: 1.5 }} animate={{ scale: 1 }} className="num font-display text-4xl font-bold">{tally.many}</motion.div>
          </div>
          <div className="rounded-2xl p-2" style={{ background: 'color-mix(in srgb, var(--color-sun) 28%, transparent)' }}>
            <div className="text-xs font-extrabold text-muted">{tally.kind === 'count' ? (tally.dark ? 'LIGHT' : 'DARK') : 'PARTNERS THEY TOUCH'}</div>
            <motion.div key={tally.few} initial={reduce ? false : { scale: 1.5 }} animate={{ scale: 1 }} className="num font-display text-4xl font-bold">{tally.few}</motion.div>
          </div>
        </div>
      </Card>}

      {phase === 'play' && <div className="mt-4 grid grid-cols-2 gap-3">
        <CantBtn disabled={dir !== 'prove' && claimSpent} onClick={claim} />
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { setDominoes([]); snd.lift() }} disabled={!dominoes.length}>Clear</Btn>
      </div>}
      {phase === 'mark' && <div className="mt-4 grid grid-cols-3 gap-2">
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { setPhase('play'); setMarked(new Set()) }}>Back</Btn>
        <Btn tone="sky" depth={5} className="px-2 text-base" onClick={() => setMarked(new Set([...Array(board.w * board.h).keys()].filter(i => !board.hole[i])))}>Whole board</Btn>
        <Btn tone="coral" depth={5} className="px-2 text-base" disabled={!marked.size} onClick={check}>Check</Btn>
      </div>}
      {(phase === 'won' || phase === 'proved') && <Card className="mt-4 text-center">
        <div className="font-display text-2xl font-bold">{phase === 'won' ? 'Covered!' : 'Proved it!'}</div>
        <div className="mt-1 text-lg">{'★'.repeat(stars)}<span className="opacity-30">{'★'.repeat(3 - stars)}</span> · {clock(ms)}</div>
        <p className="mt-1 text-sm font-semibold text-muted">Lab: the real mode shows the usual results screen with XP here.</p>
        <Btn tone="violet" className="mt-3 w-full" onClick={onNext}>Next board</Btn>
      </Card>}

      <Card className="mt-6">
        <div className="font-display text-lg font-bold">Lab controls</div>
        <p className="text-sm font-semibold text-muted">This board {d.proof ? `can't be done (${d.proof.kind})` : 'can be done'}.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip on={false} onClick={solveForMe}>Fill it for me</Chip>
          {d.proof && <Chip on={false} onClick={() => reveal(d.proof!, d.proof!.kind, true)}>Show the proof</Chip>}
          <Chip on={false} tone="mint" onClick={() => snd.clack(3)}>Sound: clack</Chip>
          <Chip on={false} tone="mint" onClick={() => snd.lift()}>lift</Chip>
          <Chip on={false} tone="mint" onClick={() => snd.stuck()}>stuck</Chip>
          <Chip on={false} tone="mint" onClick={() => snd.paint()}>paint</Chip>
          <Chip on={false} tone="mint" onClick={() => { [1, 2, 3, 4].forEach(k => later(() => snd.tally(k, k > 3), k * 140)) }}>count</Chip>
        </div>
      </Card>

      <Card className="mt-4">
        <div className="font-display text-lg font-bold">How to play (proposed steps)</div>
        <ol className="mt-1 list-decimal pl-5 text-sm font-semibold text-body">
          <li>Drag across two squares to lay a domino. (A ghost hand lays one on a tiny 2×3 board.)</li>
          <li>Cover every square. Tap a domino to lift it. (Fills the board, lifts one, puts it back.)</li>
          <li>{dir === 'prove' ? 'Sure it can\'t be done? Mark the area and Check.' : 'Sure it can\'t be done? Tap Can\'t be done.'} (A 2×4 with two dark corners gone: the colours wash in, 2 dark against 4 light.)</li>
        </ol>
      </Card>
    </div>
  )
}

const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
