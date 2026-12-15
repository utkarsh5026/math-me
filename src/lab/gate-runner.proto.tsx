import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { Btn, Card, Chip, CountUp, PageTitle, PALETTE, Segmented, Tile, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useImmersive } from '../lib/immersive'

/**
 * Gate Runner prototype (design stage only, see .claude/commands/prototype-mode.md).
 *
 * A crowd of Pis runs up a track of gates. Each row has one gate per lane; you
 * can stay in your lane or step one lane sideways, and the crowd passes through
 * that gate. At the top a wall needs a crowd of at least N.
 *
 * "Pick the bigger gate" must not be the strategy: with only + and × gates and
 * free choice it is provably optimal (every gate is increasing), so the hard
 * levels add structure that breaks it:
 * - lanes: the big gate now can carry you away from a ×3 two rows later;
 * - traps: − and ÷ (stragglers left behind) and n², whose worth depends on the crowd;
 * - pick-two rows: take two of three gates, and the order matters.
 * From Medium up every wall sits above what "bigger every time" reaches and at
 * or below par (checked by the exact search below).
 *
 * Three directions: A Track (loud arcade runner), B Board (calm puzzle board),
 * C Plan & run (plan the whole route in your head, then watch it run).
 *
 * Fake, hand-made levels only; nothing is stored. The tiny solver here is
 * prototype-only; the real one goes in src/lib/gateRunner.ts with tests.
 */

// ---------- Rules (prototype copy) ----------

type OpK = '+' | '-' | 'x' | '/' | '^'
type Op = readonly [OpK, number]
type Row = { g: Op[]; pick2?: undefined } | { pick2: Op[]; g?: undefined }
type Choice = number | readonly [number, number]
type LevelKey = 'easy' | 'medium' | 'hard' | 'expert'
interface Level { key: LevelKey; name: string; blurb: string; lanes: 2 | 3; start: number; wall: number; rows: Row[] }

const LEVELS: Record<LevelKey, Level> = {
  easy: { key: 'easy', name: 'Easy', blurb: 'Two lanes, + and ×. Learn when × beats +.', lanes: 2, start: 10, wall: 300,
    rows: [{ g: [['+', 20], ['x', 2]] }, { g: [['x', 2], ['+', 20]] }, { g: [['+', 40], ['x', 2]] }, { g: [['x', 3], ['+', 100]] }] },
  medium: { key: 'medium', name: 'Medium', blurb: 'Three lanes, one step sideways. The biggest gate isn’t always best.', lanes: 3, start: 10, wall: 250,
    rows: [{ g: [['x', 2], ['+', 5], ['+', 15]] }, { g: [['+', 60], ['x', 2], ['+', 30]] }, { g: [['x', 3], ['+', 20], ['+', 10]] }, { g: [['+', 50], ['+', 10], ['x', 2]] }] },
  hard: { key: 'hard', name: 'Hard', blurb: 'Traps: − and ÷ shrink the crowd, n² can make it explode.', lanes: 3, start: 10, wall: 4000,
    rows: [{ g: [['+', 20], ['x', 2], ['-', 5]] }, { g: [['^', 2], ['+', 30], ['x', 3]] }, { g: [['-', 40], ['/', 2], ['+', 10]] },
      { g: [['x', 2], ['+', 50], ['/', 3]] }, { g: [['-', 60], ['/', 2], ['x', 3]] }, { g: [['+', 40], ['x', 2], ['-', 30]] }] },
  expert: { key: 'expert', name: 'Expert', blurb: 'Pick-two rows: take two gates. The order matters.', lanes: 3, start: 6, wall: 25000,
    rows: [{ g: [['+', 4], ['x', 2], ['+', 9]] }, { pick2: [['x', 3], ['+', 10], ['-', 5]] }, { g: [['/', 2], ['^', 2], ['+', 60]] },
      { g: [['-', 50], ['+', 20], ['/', 3]] }, { pick2: [['+', 40], ['x', 2], ['/', 2]] }, { g: [['x', 3], ['-', 100], ['+', 200]] }] },
}

const ap = (x: number, [o, v]: Op) =>
  o === '+' ? x + v : o === '-' ? Math.max(0, x - v) : o === 'x' ? x * v : o === '/' ? Math.floor(x / v) : x * x
const label = ([o, v]: Op) => (o === '+' ? `+${v}` : o === '-' ? `−${v}` : o === 'x' ? `×${v}` : o === '/' ? `÷${v}` : 'n²')
const TONE: Record<OpK, Tone> = { '+': 'sky', x: 'sun', '^': 'pink', '-': 'coral', '/': 'orange' }
const startLane = (L: Level) => (L.lanes === 3 ? 1 : 0)
const reach = (L: Level, from: number, to: number) => L.lanes === 2 || Math.abs(from - to) <= 1
const gatesOf = (row: Row) => (row.pick2 ?? row.g) as Op[]

/** Exact search: the biggest crowd reachable from row r in `lane` with crowd x, and the route. */
function best(L: Level, r: number, lane: number, x: number): { v: number; path: Choice[] } {
  if (x <= 0) return { v: 0, path: [] }
  if (r === L.rows.length) return { v: x, path: [] }
  const row = L.rows[r]
  let out = { v: -1, path: [] as Choice[] }
  if (row.pick2) {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) {
      const s = best(L, r + 1, b, ap(ap(x, row.pick2[a]), row.pick2[b]))
      if (s.v > out.v) out = { v: s.v, path: [[a, b] as const, ...s.path] }
    }
  } else {
    for (let j = 0; j < L.lanes; j++) if (reach(L, lane, j)) {
      const s = best(L, r + 1, j, ap(x, row.g[j]))
      if (s.v > out.v) out = { v: s.v, path: [j, ...s.path] }
    }
  }
  return out
}

/** "Pick the bigger gate every time", the strategy the hard levels are built to beat. */
function greedy(L: Level) {
  let x = L.start, lane = startLane(L)
  for (const row of L.rows) {
    if (row.pick2) {
      const g = row.pick2, a = [0, 1, 2].sort((p, q) => ap(x, g[q]) - ap(x, g[p]))[0]
      const y = ap(x, g[a]), b = [0, 1, 2].filter(i => i !== a).sort((p, q) => ap(y, g[q]) - ap(y, g[p]))[0]
      x = ap(y, g[b]); lane = b; continue
    }
    let bj = lane, bv = -1
    for (let j = 0; j < L.lanes; j++) if (reach(L, lane, j)) { const v = ap(x, row.g[j]); if (v > bv || (v === bv && j === lane)) { bv = v; bj = j } }
    x = bv; lane = bj
  }
  return x
}

interface Run { r: number; lane: number; x: number; path: Choice[]; first: number | null; xs: number[] }
type Kind = 'grow' | 'shrink' | 'square' | 'same'
interface Ev { kind: Kind; from: number; to: number; offPar: boolean; done: boolean; wiped: boolean; op: Op; lane: number }

const fresh = (L: Level): Run => ({ r: 0, lane: startLane(L), x: L.start, path: [], first: null, xs: [] })

/** Is par still reachable from this state? */
function aliveFrom(L: Level, s: Run, par: number) {
  if (s.first !== null) {
    const row = L.rows[s.r]
    return [0, 1, 2].some(b => b !== s.first && best(L, s.r + 1, b, ap(s.x, row.pick2![b])).v >= par)
  }
  return best(L, s.r, s.lane, s.x).v >= par
}

/** One tap on lane j. Null when the move isn't allowed (the page bumps). */
function step(L: Level, s: Run, j: number, par: number): { s: Run; ev: Ev } | null {
  if (s.r >= L.rows.length || s.x <= 0) return null
  const row = L.rows[s.r]
  const wasAlive = aliveFrom(L, s, par)
  let n: Run
  const op = gatesOf(row)[j]
  if (row.pick2) {
    if (s.first === j) return null
    const x = ap(s.x, op)
    n = s.first === null ? { ...s, x, first: j } : { ...s, x, lane: j, first: null, r: s.r + 1, path: [...s.path, [s.first, j] as const], xs: [...s.xs, x] }
  } else {
    if (!reach(L, s.lane, j)) return null
    const x = ap(s.x, op)
    n = { ...s, x, lane: j, r: s.r + 1, path: [...s.path, j], xs: [...s.xs, x] }
  }
  const kind: Kind = op[0] === '^' && n.x > s.x ? 'square' : n.x > s.x ? 'grow' : n.x < s.x ? 'shrink' : 'same'
  return { s: n, ev: { kind, from: s.x, to: n.x, offPar: wasAlive && !aliveFrom(L, n, par), done: n.r === L.rows.length, wiped: n.x <= 0, op, lane: j } }
}

// ---------- Proposed sounds (local; move into sfx when built) ----------

let ctx: AudioContext | null = null
const on = () => { try { return getData().sound } catch { return false } }
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  const c = (ctx ??= new AudioContext())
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
const gsfx = {
  /** The crowd grows through a gate: a quick rising pair, a fifth for + and an octave for ×, so you hear which grew more. */
  grow(mult = false) { if (!on()) return; note(523, 0, 0.08, 'triangle', 0.11); note(mult ? 1046 : 784, 0.06, 0.12, 'triangle', 0.11) },
  /** The crowd shrinks: a falling glide, then a few tiny ticks as stragglers drop off. */
  shrink() { if (!on()) return; note(620, 0, 0.18, 'sine', 0.1, 260); [880, 760, 640].forEach((f, i) => note(f, 0.1 + i * 0.045, 0.03, 'triangle', 0.04)) },
  /** n²: a power-up jump of two octaves. */
  square() { if (!on()) return; [392, 784, 1568].forEach((f, i) => note(f, i * 0.05, 0.1, 'triangle', 0.12)) },
  /** The wall breaks: a low boom and a crumble of short knocks. sfx.win plays after it. */
  crumble() { if (!on()) return; note(130, 0, 0.25, 'sine', 0.2, 55); [300, 240, 280, 200, 260].forEach((f, i) => note(f, 0.05 + i * 0.04, 0.04, 'square', 0.035)) },
}

/** Every feedback moment in one place, so all three directions sound and feel the same. */
function useJuice() {
  const [pi, react] = usePi('focus')
  const fx = useCallback((ev: Ev) => {
    if (ev.kind === 'square') { gsfx.square(); react('impressed') }
    else if (ev.kind === 'grow') gsfx.grow(ev.op[0] === 'x')
    else if (ev.kind === 'shrink') { gsfx.shrink(); buzz(40) }
    if (ev.offPar) { sfx.bump(); react('shrug') }
  }, [react])
  const wall = useCallback((cleared: boolean, par: boolean) => {
    if (cleared) {
      gsfx.crumble(); setTimeout(() => (par ? sfx.levelUp() : sfx.win()), 260); react(par ? 'party' : 'cheer')
      confetti({ particleCount: par ? 140 : 70, spread: 80, origin: { y: 0.25 }, disableForReducedMotion: true })
    } else { sfx.wrong(); buzz(120); react('oops') }
  }, [react])
  return { pi, react, fx, wall }
}

function useClock(running: boolean) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!running) return
    const t0 = Date.now() - t * 1000
    const id = setInterval(() => setT((Date.now() - t0) / 1000), 200)
    return () => clearInterval(id)
  }, [running])
  return t
}

function useLater() {
  const ids = useRef<number[]>([])
  useEffect(() => () => ids.current.forEach(clearTimeout), [])
  return useCallback((fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)) }, [])
}

const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

// ---------- Shared pieces ----------

/** A gate: a candy arch with the operation on it, a darker side like the 3D buttons. */
function Gate({ op, state, badge, onClick, rewind, w = 74, h = 54 }: { op: Op; state: 'open' | 'locked' | 'passed' | 'taken' | 'ahead'; badge?: ReactNode; onClick?: () => void; rewind?: boolean; w?: number; h?: number }) {
  const [face, side, text] = PALETTE[TONE[op[0]]]
  const reduce = useReducedMotion()
  return (
    <motion.button type="button" onClick={onClick} disabled={state !== 'open' && !rewind} tabIndex={state === 'open' || rewind ? 0 : -1} aria-label={`Gate ${label(op)}`}
      whileTap={state === 'open' ? { y: 4, boxShadow: `0 1px 0 ${side}` } : undefined}
      animate={state === 'open' && !reduce ? { y: [0, -2, 0] } : { y: 0 }}
      transition={state === 'open' ? { y: { repeat: Infinity, duration: 1.6, ease: 'easeInOut' } } : { type: 'spring', stiffness: 700, damping: 30 }}
      className="num relative grid place-items-center font-bold"
      style={{ width: w, height: h, borderRadius: `${w / 2}px ${w / 2}px 14px 14px`, background: face, color: text, fontSize: op[0] === '^' ? 22 : 24,
        boxShadow: `0 5px 0 ${side}`, opacity: state === 'locked' ? 0.3 : state === 'passed' ? 0.35 : state === 'ahead' ? 0.9 : 1, filter: state === 'locked' || state === 'passed' ? 'saturate(.5)' : undefined,
        outline: state === 'taken' ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
      <span className="absolute inset-x-2.5 bottom-0 top-3 rounded-t-full" style={{ background: 'rgba(255,255,255,.22)' }} />
      <span className="relative">{label(op)}</span>
      {badge}
    </motion.button>
  )
}

const ORDER_BADGE = (n: number) => <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink text-sm text-bg">{n}</span>

/** The crowd: a cluster of little Pis that grows with the log of the count, and the count on top. */
function Crowd({ n, pulse, kind }: { n: number; pulse: number; kind: Kind | null }) {
  const reduce = useReducedMotion()
  const dots = Math.max(1, Math.min(16, Math.round(Math.log2(n + 1) * 2)))
  const [pink, pinkSide] = PALETTE.pink
  return (
    <div className="relative grid size-[64px] place-items-center">
      {Array.from({ length: dots }, (_, i) => {
        const a = i * 2.4, rr = 7 + 3.2 * Math.sqrt(i)
        return <motion.span key={i} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18, delay: reduce ? 0 : i * 0.012 }}
          className="absolute size-[13px] rounded-full" style={{ left: 32 + Math.cos(a) * rr - 6.5, top: 32 + Math.sin(a) * rr - 6.5, background: pink, boxShadow: `inset 0 -2px 0 ${pinkSide}` }} />
      })}
      {/* n²: a ring bursts out. */}
      <AnimatePresence>{kind === 'square' && !reduce && <motion.span key={`sq${pulse}`} initial={{ scale: 0.5, opacity: 0.9 }} animate={{ scale: 2, opacity: 0 }} transition={{ duration: 0.4 }} className="absolute inset-0 rounded-full border-4 border-pink" />}</AnimatePresence>
      {/* Shrinking: stragglers drop off and fade. */}
      <AnimatePresence>{kind === 'shrink' && !reduce && Array.from({ length: 4 }, (_, i) => (
        <motion.span key={`dr${pulse}${i}`} initial={{ x: (i - 1.5) * 14, y: 10, opacity: 1 }} animate={{ x: (i - 1.5) * 22, y: 46, opacity: 0 }} transition={{ duration: 0.42, ease: 'easeIn' }}
          className="absolute size-[11px] rounded-full" style={{ background: pink }} />
      ))}</AnimatePresence>
      <motion.span key={pulse} initial={reduce ? false : { scale: kind === 'shrink' ? 0.8 : 1.35 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
        className="num relative z-10 rounded-full bg-card px-2.5 py-0.5 text-lg font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{n.toLocaleString()}</motion.span>
    </div>
  )
}

/** The boss wall: chunky violet bricks and the crowd it needs. Breaks apart when cleared, shakes when not. */
function Wall({ need, state, compact }: { need: number; state: 'up' | 'broken' | 'held'; compact?: boolean }) {
  const reduce = useReducedMotion()
  const [face, side] = PALETTE.violet
  const bricks = 8
  return (
    <motion.div animate={state === 'held' && !reduce ? { x: [0, -8, 7, -5, 3, 0] } : { x: 0 }} transition={{ duration: 0.4 }} className={`relative ${compact ? 'h-12' : 'h-16'} w-full`}>
      <div className="absolute inset-0 grid grid-cols-4 gap-1">
        {Array.from({ length: bricks }, (_, i) => (
          <motion.span key={i} className="rounded-lg" style={{ background: face, boxShadow: `inset 0 -4px 0 ${side}` }}
            animate={state === 'broken' ? (reduce ? { opacity: 0.15 } : { x: (i % 4 - 1.5) * 40, y: i < 4 ? -50 : -20, rotate: (i % 2 ? 1 : -1) * 40, opacity: 0 }) : { x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }} />
        ))}
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="num rounded-full bg-card px-3 py-0.5 text-lg font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
          {state === 'broken' ? 'Smashed!' : <>Wall <span className="text-violet-d">{need.toLocaleString()}</span></>}
        </span>
      </div>
    </motion.div>
  )
}

function Hud({ t, alive, onQuit, extra }: { t: number; alive: boolean; onQuit: () => void; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <button type="button" onClick={() => { sfx.tap(); onQuit() }} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={20} /></button>
      <div className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-extrabold text-ink shadow-[0_3px_0_var(--color-side)]"><Icon name="clock" size={18} /><span className="num">{fmtTime(t)}</span></div>
      <motion.div animate={{ scale: alive ? 1 : [1.15, 1] }} title={alive ? 'Par is still in reach' : 'Par is out of reach on this run'}
        className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-extrabold shadow-[0_3px_0_var(--color-side)]" style={{ color: alive ? 'var(--color-sun-d)' : 'var(--color-muted)' }}>
        <Icon name="star" size={18} fill={alive ? 'currentColor' : 'none'} /><span className="text-sm">{alive ? 'Par in reach' : 'Off par'}</span>
      </motion.div>
      <div className="ml-auto">{extra}</div>
    </div>
  )
}

export interface Result { level: LevelKey; path: Choice[]; final: number; time: number; cleared: boolean }

/** Drives a run: taps, keys, swipes, the clock, the wall at the end, and "watch Pi's way". */
function useRunner(L: Level, onEnd: (r: Result) => void, auto?: Choice[]) {
  const par = best(L, 0, startLane(L), L.start).v
  const [s, setS] = useState(() => fresh(L))
  const [last, setLast] = useState<{ kind: Kind | null; pulse: number; ev?: Ev }>({ kind: null, pulse: 0 })
  const [alive, setAlive] = useState(true)
  const [wall, setWall] = useState<'up' | 'broken' | 'held'>('up')
  const [floater, setFloater] = useState<{ id: number; text: string; lane: number; r: number } | null>(null)
  const done = s.r >= L.rows.length || s.x <= 0
  const t = useClock(!done)
  const juice = useJuice()
  const later = useLater()
  const sRef = useRef(s); sRef.current = s
  const busy = useRef(false)

  const tap = useCallback((j: number) => {
    if (busy.current) return
    const cur = sRef.current
    const out = step(L, cur, j, par)
    if (!out) { sfx.bump(); return }
    sRef.current = out.s
    setS(out.s)
    setLast(p => ({ kind: out.ev.kind, pulse: p.pulse + 1, ev: out.ev }))
    setFloater({ id: Date.now(), text: `${label(out.ev.op)} → ${out.ev.to.toLocaleString()}`, lane: j, r: cur.r })
    if (out.ev.offPar) setAlive(false)
    juice.fx(out.ev)
    if (out.ev.done || out.ev.wiped) {
      busy.current = true
      const cleared = out.s.x >= L.wall
      later(() => { setWall(cleared ? 'broken' : 'held'); juice.wall(cleared, out.s.x >= par) }, 450)
      later(() => onEnd({ level: L.key, path: out.s.path, final: out.s.x, time: t, cleared }), 1900)
    }
  }, [L, par, juice, later, onEnd, t])

  // Watch Pi's way: play the best route, one tap every 650 ms.
  useEffect(() => {
    if (!auto) return
    const taps = auto.flatMap(c => (typeof c === 'number' ? [c] : [c[0], c[1]]))
    taps.forEach((j, i) => later(() => tap(j), 700 + i * 650))
  }, [])

  // Keys: ← ↑ → move left, straight, right (on a pick-two row, the left, middle and right gate).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const cur = sRef.current, row = L.rows[cur.r]
      if (!row) return
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? 0 : null
      if (d === null) return
      e.preventDefault()
      if (row.pick2) tap(d + 1)
      else if (L.lanes === 2) tap(d === 0 ? cur.lane : d < 0 ? 0 : 1)
      else tap(Math.max(0, Math.min(2, cur.lane + d)))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [L, tap])

  return { s, par, last, alive, wall, floater, t, juice, tap, done }
}

// ---------- Direction A: Track ----------

const ROWH = 76, WALLH = 64, START = 92

function TrackPlay({ L, onEnd, onQuit, auto }: { L: Level; onEnd: (r: Result) => void; onQuit: () => void; auto?: Choice[] }) {
  const { s, last, alive, wall, floater, t, juice, tap } = useRunner(L, onEnd, auto)
  const reduce = useReducedMotion()
  const n = L.rows.length
  const H = WALLH + 18 + n * ROWH + START
  const laneX = (j: number) => (L.lanes === 3 ? [16.7, 50, 83.3][j] : [27, 73][j])
  const gateY = (i: number) => WALLH + 18 + (n - 1 - i) * ROWH + ROWH / 2
  // The crowd stands on the gate it just went through (or the start, or under the wall).
  const crowdY = s.r === 0 && s.first === null ? H - START / 2 - 6 : s.r >= n ? WALLH + 26 : gateY(s.first !== null ? s.r : s.r - 1)
  const crowdLane = s.first !== null ? s.first : s.lane
  const swipe = useRef<number | null>(null)

  return (
    <div>
      <Hud t={t} alive={alive} onQuit={onQuit} extra={auto && <span className="rounded-full bg-sun px-3 py-1.5 text-sm font-extrabold text-deep">Pi’s way</span>} />
      <div className="relative mx-auto w-full max-w-[380px] touch-none select-none overflow-hidden rounded-3xl bg-soft shadow-[inset_0_0_0_2px_var(--color-line)]" style={{ height: H }}
        onPointerDown={e => { swipe.current = e.clientX }}
        onPointerUp={e => {
          if (swipe.current === null) return
          const dx = e.clientX - swipe.current; swipe.current = null
          if (Math.abs(dx) < 40) return
          const row = L.rows[s.r]; if (!row || row.pick2) return
          tap(L.lanes === 2 ? (dx < 0 ? 0 : 1) : Math.max(0, Math.min(2, s.lane + (dx < 0 ? -1 : 1))))
        }}>
        {/* Lane lines */}
        {Array.from({ length: L.lanes - 1 }, (_, i) => (
          <div key={i} className="absolute bottom-3 top-3 border-l-[3px] border-dashed border-line" style={{ left: `${L.lanes === 3 ? (i + 1) * 33.33 : 50}%` }} />
        ))}
        {/* Wall */}
        <div className="absolute inset-x-3 top-3"><Wall need={L.wall} state={wall} /></div>
        {/* Rows of gates */}
        {L.rows.map((row, i) => {
          const gs = gatesOf(row)
          return (
            <div key={i}>
              {row.pick2 && <span className="absolute left-1.5 z-10 -translate-y-1/2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-bg" style={{ top: gateY(i) - 34 }}>PICK 2</span>}
              {gs.map((op, j) => {
                const taken = s.path[i] !== undefined && (typeof s.path[i] === 'number' ? s.path[i] === j : (s.path[i] as readonly number[]).includes(j))
                const firstHere = i === s.r && s.first === j
                const st = i < s.r ? (taken ? 'taken' : 'passed') : i === s.r ? (row.pick2 ? (firstHere ? 'taken' : 'open') : reach(L, s.lane, j) ? 'open' : 'locked') : 'locked'
                const order = row.pick2 ? (firstHere ? 1 : typeof s.path[i] === 'object' ? (s.path[i] as readonly number[]).indexOf(j) + 1 : 0) : 0
                return (
                  <div key={j} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${laneX(j)}%`, top: gateY(i) }}>
                    <Gate op={op} state={i > s.r ? 'ahead' : st} onClick={() => i === s.r && tap(j)} badge={order > 0 ? ORDER_BADGE(order) : undefined} />
                  </div>
                )
              })}
            </div>
          )
        })}
        {/* Start line and Pi */}
        <div className="absolute inset-x-3 border-t-[3px] border-line" style={{ top: H - START + 8 }} />
        <div className="pointer-events-none absolute bottom-1 left-1"><Mascot {...juice.pi} size={54} /></div>
        {/* The crowd */}
        <motion.div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2" initial={false}
          animate={{ left: `${laneX(crowdLane)}%`, top: wall === 'broken' && !reduce ? -40 : crowdY }}
          transition={wall === 'broken' ? { duration: 0.5, ease: 'easeIn' } : { type: 'spring', stiffness: 420, damping: 28 }}>
          <Crowd n={s.x} pulse={last.pulse} kind={last.kind} />
        </motion.div>
        {/* What that gate did, floating up like the +XP in Drill */}
        <AnimatePresence>
          {floater && (
            <motion.div key={floater.id} initial={{ opacity: 0, y: 0 }} animate={{ opacity: [0, 1, 1, 0], y: -34 }} transition={{ duration: reduce ? 0.01 : 0.9 }}
              className="num pointer-events-none absolute z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-bold text-deep"
              style={{ left: `${laneX(floater.lane)}%`, top: gateY(floater.r) - 48, background: PALETTE[TONE[gatesOf(L.rows[floater.r])[floater.lane][0]]][0] }}>
              {floater.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-3 text-center text-sm font-bold text-muted">{L.rows[s.r]?.pick2 ? 'Tap two gates, in the order to run them' : 'Tap a gate or swipe. ← ↑ → on a keyboard'}</p>
    </div>
  )
}

// ---------- Directions B and C: Board ----------

function BoardPlay({ L, onEnd, onQuit, auto, plan }: { L: Level; onEnd: (r: Result) => void; onQuit: () => void; auto?: Choice[]; plan?: boolean }) {
  const live = useRunner(L, onEnd, plan ? undefined : auto)
  // Plan & run: build a route without seeing the crowd, then run it.
  const [route, setRoute] = useState<Choice[]>(() => (plan && auto ? auto : []))
  const [pending, setPending] = useState<number | null>(null)
  const [running, setRunning] = useState(false)
  const later = useLater()
  const planning = plan && !running
  const routeLane = (k: number) => { let lane = startLane(L); for (let i = 0; i < Math.min(k, route.length); i++) { const c = route[i]; lane = typeof c === 'number' ? c : c[1] } return lane }

  const tapPlan = (i: number, j: number) => {
    if (i < route.length) { sfx.tap(); setRoute(route.slice(0, i)); setPending(null); return } // rewind to that row
    if (i !== route.length) return
    const row = L.rows[i]
    if (row.pick2) {
      if (pending === null) { sfx.tap(); setPending(j); return }
      if (pending === j) { setPending(null); return }
      sfx.tap(); setRoute([...route, [pending, j] as const]); setPending(null); return
    }
    if (!reach(L, routeLane(i), j)) { sfx.bump(); return }
    sfx.tap(); setRoute([...route, j])
  }
  const run = () => {
    setRunning(true)
    route.flatMap(c => (typeof c === 'number' ? [c] : [c[0], c[1]])).forEach((j, k) => later(() => live.tap(j), 350 + k * 520))
  }

  const s = live.s
  const shownRow = planning ? route.length : s.r
  const shownX = planning ? null : s.x

  return (
    <div>
      <Hud t={live.t} alive={planning ? true : live.alive} onQuit={onQuit} />
      <Card className="mb-3 flex items-center gap-3 !p-3">
        <Mascot {...live.juice.pi} size={56} />
        <div className="flex-1">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">CROWD</div>
          <div className="num text-4xl font-bold leading-none text-ink">
            {shownX === null ? <span className="text-muted">?</span> : <CountUp key={live.last.pulse} from={live.last.ev?.from ?? L.start} to={shownX} duration={0.35} />}
          </div>
        </div>
        <div className="text-right"><div className="text-[11px] font-extrabold tracking-widest text-muted">WALL</div><div className="num text-2xl font-bold text-violet-d">{L.wall.toLocaleString()}</div></div>
      </Card>
      <div className="grid gap-2">
        {L.rows.map((row, i) => {
          const gs = gatesOf(row)
          const chosen = planning ? route[i] : s.path[i]
          const lane = planning ? routeLane(i) : s.lane
          const isNow = i === shownRow
          return (
            <motion.div key={i} layout className="flex items-center gap-2 rounded-2xl p-2" animate={{ backgroundColor: isNow ? 'var(--color-card)' : 'rgba(0,0,0,0)' }}
              style={{ boxShadow: isNow ? '0 4px 0 var(--color-side)' : undefined }}>
              <span className="num w-6 text-center text-sm font-bold text-muted">{row.pick2 ? '2×' : i + 1}</span>
              <div className={`grid flex-1 place-items-center gap-2 ${L.lanes === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {gs.map((op, j) => {
                  const taken = chosen !== undefined && (typeof chosen === 'number' ? chosen === j : (chosen as readonly number[]).includes(j))
                  const firstHere = isNow && (planning ? pending === j : s.first === j)
                  const open = isNow && !running ? (row.pick2 ? !firstHere : reach(L, lane, j)) : isNow && running ? false : false
                  const st = taken || firstHere ? 'taken' : open ? 'open' : i < shownRow ? 'passed' : isNow ? 'locked' : 'ahead'
                  const order = row.pick2 ? (firstHere ? 1 : typeof chosen === 'object' ? (chosen as readonly number[]).indexOf(j) + 1 : 0) : 0
                  return <Gate key={j} op={op} w={64} h={46} state={planning && i < route.length ? (taken ? 'taken' : 'passed') : st} rewind={planning && i < route.length}
                    onClick={() => (planning ? tapPlan(i, j) : isNow && !plan && live.tap(j))} badge={order > 0 ? ORDER_BADGE(order) : undefined} />
                })}
              </div>
            </motion.div>
          )
        })}
      </div>
      <div className="mt-3"><Wall need={L.wall} state={live.wall} compact /></div>
      {plan && !running && (
        <div className="mt-4">
          <Btn tone="mint" className="w-full py-4 text-2xl" disabled={route.length < L.rows.length} onClick={run}>RUN!</Btn>
          <p className="mt-2 text-center text-sm font-bold text-muted">Plan the whole route in your head. Tap a row you’ve picked to change it.</p>
        </div>
      )}
    </div>
  )
}

// ---------- Setup, results, moments, Home card ----------

function Setup({ level, setLevel, onStart }: { level: LevelKey; setLevel: (k: LevelKey) => void; onStart: () => void }) {
  const L = LEVELS[level]
  return (
    <div>
      <PageTitle title="Gate Runner" back="/lab" sub="Lead your crowd through the gates and smash the wall. Practises order of operations and planning ahead." />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(LEVELS) as LevelKey[]).map(k => <Chip key={k} tone="mint" on={k === level} onClick={() => setLevel(k)}>{LEVELS[k].name}</Chip>)}
      </div>
      <Card className="mt-4 flex items-center gap-3">
        <Mascot mood="think" size={64} />
        <div>
          <div className="font-display text-lg font-bold">{L.name}</div>
          <p className="text-sm font-semibold text-body">{L.blurb}</p>
        </div>
      </Card>
      <Btn tone="mint" className="mt-5 w-full py-4 text-2xl" onClick={onStart}>START</Btn>
    </div>
  )
}

function Results({ r, onRetry, onWatch, onSetup }: { r: Result; onRetry: () => void; onWatch: () => void; onSetup: () => void }) {
  const L = LEVELS[r.level]
  const opt = best(L, 0, startLane(L), L.start)
  const g = greedy(L)
  const stars = !r.cleared ? 0 : r.final >= opt.v ? 3 : r.final >= opt.v * 0.8 ? 2 : 1
  // Where your route and Pi's first split, and what that gate did on each.
  const split = r.path.findIndex((c, i) => JSON.stringify(c) !== JSON.stringify(opt.path[i]))
  const crowdBefore = (path: Choice[], k: number) => {
    let x = L.start
    for (let i = 0; i < k; i++) { const row = L.rows[i], c = path[i]; x = typeof c === 'number' ? ap(x, row.g![c]) : ap(ap(x, row.pick2![c[0]]), row.pick2![c[1]]) }
    return x
  }
  const say = (c: Choice, row: Row) => (typeof c === 'number' ? label(row.g![c]) : `${label(row.pick2![c[0]])} then ${label(row.pick2![c[1]])}`)
  let note: ReactNode = null
  if (split >= 0) {
    const row = L.rows[split], x0 = crowdBefore(r.path, split)
    const mine = r.path[split], pis = opt.path[split]
    const after = (c: Choice) => (typeof c === 'number' ? ap(x0, row.g![c]) : ap(ap(x0, row.pick2![c[0]]), row.pick2![c[1]]))
    note = row.pick2
      ? <>Row {split + 1}: you ran <b>{say(mine, row)}</b> ({after(mine).toLocaleString()}). Pi ran <b>{say(pis, row)}</b> ({after(pis).toLocaleString()}). Same gates, different order.</>
      : after(pis) < after(mine)
        ? <>Row {split + 1}: you took <b>{say(mine, row)}</b> ({after(mine).toLocaleString()}). Pi took the smaller <b>{say(pis, row)}</b> ({after(pis).toLocaleString()}), because of what that lane leads to.</>
        : <>Row {split + 1}: you took <b>{say(mine, row)}</b>. Pi took <b>{say(pis, row)}</b> ({after(pis).toLocaleString()}).</>
  }
  return (
    <div className="text-center">
      <Mascot mood={stars === 3 ? 'party' : r.cleared ? 'cheer' : 'encourage'} loop size={96} className="mx-auto" />
      <h2 className="mt-2 font-display text-3xl font-bold">{stars === 3 ? 'Par!' : r.cleared ? 'Wall smashed!' : 'The wall held'}</h2>
      <div className="mt-2 flex justify-center gap-1 text-sun-d">
        {[0, 1, 2].map(i => (
          <motion.span key={i} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 15, delay: 0.2 + i * 0.15 }}>
            <Icon name="star" size={38} fill={i < stars ? 'currentColor' : 'none'} className={i < stars ? '' : 'text-line'} />
          </motion.span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Tile label="CROWD" tone="pink"><CountUp to={r.final} /></Tile>
        <Tile label="PAR" tone="sun">{opt.v.toLocaleString()}</Tile>
        <Tile label="TIME" tone="sky">{fmtTime(r.time)}</Tile>
      </div>
      {note && <Card className="mt-4 text-left"><div className="text-[11px] font-extrabold tracking-widest text-mint-d">WHERE IT SPLIT</div><p className="mt-1 font-semibold text-body">{note}</p></Card>}
      <p className="mt-3 text-sm font-bold text-muted">Picking the bigger gate every time reaches {g.toLocaleString()}{g < L.wall ? `: not enough for the wall (${L.wall.toLocaleString()}).` : '.'}</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Btn tone="white" onClick={onWatch}>Watch Pi’s way</Btn>
        <Btn tone="mint" onClick={onRetry}>Run again</Btn>
      </div>
      <button type="button" onClick={onSetup} className="mt-3 text-sm font-extrabold text-muted underline">Change level</button>
    </div>
  )
}

/** Buttons for every feedback moment, on a little stage, with sound. */
function Moments() {
  const juice = useJuice()
  const [n, setN] = useState(40)
  const [pulse, setPulse] = useState(0)
  const [kind, setKind] = useState<Kind | null>(null)
  const [wall, setWall] = useState<'up' | 'broken' | 'held'>('up')
  const [alive, setAlive] = useState(true)
  const later = useLater()
  const ev = (k: Kind, to: number, op: Op, offPar = false): Ev => ({ kind: k, from: n, to, offPar, done: false, wiped: false, op, lane: 0 })
  const go = (k: Kind, to: number, op: Op, offPar = false) => { juice.fx(ev(k, to, op, offPar)); setKind(k); setN(to); setPulse(p => p + 1); if (offPar) setAlive(false) }
  const btns: [string, () => void][] = [
    ['Grow (+20)', () => go('grow', n + 20, ['+', 20])],
    ['Grow (×3)', () => go('grow', n * 3, ['x', 3])],
    ['n²', () => go('square', n * n, ['^', 2])],
    ['Shrink (÷2)', () => go('shrink', Math.floor(n / 2), ['/', 2])],
    ['Off par', () => go('shrink', Math.max(0, n - 20), ['-', 20], true)],
    ['Locked gate', () => sfx.bump()],
    ['Wall smashed', () => { setWall('broken'); juice.wall(true, false); later(() => setWall('up'), 1600) }],
    ['Par!', () => { setWall('broken'); juice.wall(true, true); later(() => setWall('up'), 1600) }],
    ['Wall held', () => { setWall('held'); juice.wall(false, false); later(() => setWall('up'), 700) }],
    ['Reset', () => { setN(40); setKind(null); setAlive(true); setWall('up') }],
  ]
  return (
    <div>
      <Hud t={0} alive={alive} onQuit={() => undefined} />
      <div className="relative rounded-3xl bg-soft p-3 shadow-[inset_0_0_0_2px_var(--color-line)]">
        <Wall need={500} state={wall} />
        <div className="mt-4 flex items-end justify-between">
          <Mascot {...juice.pi} size={60} />
          <Crowd n={n} pulse={pulse} kind={kind} />
          <div className="w-[60px]" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {btns.map(([t, f]) => <Btn key={t} tone="white" depth={4} className="!py-2.5 !text-base" silent onClick={f}>{t}</Btn>)}
      </div>
      <p className="mt-3 text-sm font-semibold text-muted">New sounds: grow (+ a fifth, × an octave), shrink (falling glide and straggler ticks), n² (two-octave jump), wall crumble (low boom and knocks, then the usual win / level-up). Reused: <code>tap</code>, <code>bump</code>, <code>wrong</code>, <code>win</code>, <code>levelUp</code>, <code>buzz</code>, confetti.</p>
    </div>
  )
}

/** The proposed Training banner: mint (the one tone Training doesn't use yet), a new "gate" icon, two little arches as its picture. */
function HomeCard() {
  const [face, side, text] = PALETTE.mint
  const arch = (t: Tone, s: string) => (
    <span className="num grid h-[30px] w-[26px] place-items-center text-[11px] font-bold" style={{ background: PALETTE[t][0], color: PALETTE[t][2], borderRadius: '13px 13px 6px 6px', boxShadow: `0 2px 0 ${PALETTE[t][1]}` }}>{s}</span>
  )
  return (
    <div>
      <h2 className="mb-3 font-display text-2xl font-bold">Training</h2>
      <div className="rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
        <div className="flex items-center gap-4 rounded-3xl p-4" style={{ background: face, color: text }}>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40">
            <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 21V10a7 7 0 0 1 14 0v11" /><path d="M9 21v-9a3 3 0 0 1 6 0v9" /><path d="M3 21h18" />
            </svg>
          </span>
          <span className="flex flex-1 flex-col">
            <span className="font-display text-2xl font-bold leading-tight">Gate Runner</span>
            <span className="text-sm font-bold opacity-80">Grow your crowd, smash the wall</span>
          </span>
          <span className="mr-1 flex items-end gap-1">{arch('sun', '×3')}{arch('sky', '+40')}</span>
        </div>
      </div>
      <p className="mt-4 text-sm font-semibold text-muted">New icon <code>gate</code>: an arch with an inner arch and a ground line, drawn in the same 24-px stroke style as <code>icons.tsx</code>.</p>
    </div>
  )
}

// ---------- The lab page ----------

type Dir = 'A' | 'B' | 'C'
type Screen = 'setup' | 'play' | 'results' | 'moments' | 'home'

export default function GateRunnerProto() {
  const [dir, setDir] = useState<Dir>('A')
  const [screen, setScreen] = useState<Screen>('setup')
  const [level, setLevel] = useState<LevelKey>('medium')
  const [run, setRun] = useState(0)
  const [auto, setAuto] = useState<Choice[] | undefined>()
  const [result, setResult] = useState<Result>({ level: 'medium', path: [2, 2, 1, 2], final: 150, time: 21, cleared: false })
  useImmersive(screen === 'play')

  const L = LEVELS[level]
  const start = (a?: Choice[]) => { setAuto(a); setRun(r => r + 1); setScreen('play') }
  const end = useCallback((r: Result) => { setResult(r); setScreen('results') }, [])
  const quit = () => setScreen('setup')

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 grid gap-2">
        <Segmented value={dir} onChange={d => { setDir(d); if (screen === 'play') setScreen('setup') }} options={[{ v: 'A', label: 'A Track' }, { v: 'B', label: 'B Board' }, { v: 'C', label: 'C Plan & run' }]} />
        <div className="flex flex-wrap gap-2">
          {(['setup', 'play', 'results', 'moments', 'home'] as Screen[]).map(sc => (
            <Chip key={sc} on={screen === sc} onClick={() => (sc === 'play' ? start() : setScreen(sc))}>{sc[0].toUpperCase() + sc.slice(1)}</Chip>
          ))}
        </div>
      </div>
      {screen === 'setup' && <Setup level={level} setLevel={setLevel} onStart={() => start()} />}
      {screen === 'play' && (dir === 'A'
        ? <TrackPlay key={`${run}${level}`} L={L} onEnd={end} onQuit={quit} auto={auto} />
        : <BoardPlay key={`${run}${level}${dir}`} L={L} onEnd={end} onQuit={quit} auto={auto} plan={dir === 'C'} />)}
      {screen === 'results' && <Results r={result} onSetup={() => setScreen('setup')} onRetry={() => { setLevel(result.level); start() }}
        onWatch={() => { const RL = LEVELS[result.level]; setLevel(result.level); start(best(RL, 0, startLane(RL), RL.start).path) }} />}
      {screen === 'moments' && <Moments />}
      {screen === 'home' && <HomeCard />}
    </div>
  )
}
