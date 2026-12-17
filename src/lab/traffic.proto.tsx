import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi, type Mood } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import type { HowToStep, Shot } from '../lib/howto'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Traffic prototype (roadmap Phase 7, "close behind" the Next up ten): a
 * parking lot of cars and trucks. Slide them along their own lane, forwards
 * or back, until your car can drive out of the exit. One slide counts as one
 * move however far it goes, and par is the fewest moves.
 *
 * Throwaway lab page: the rules live in this file and move to src/lib/traffic.ts
 * with tests when the mode is built. Nothing here touches storage, XP or the
 * real game list.
 *
 * Three directions to compare:
 * - Drag (my pick): drag a car along its lane; it springs to the nearest spot.
 * - Tap spots: tap a car and every place it can stop shows as a ghost; tap one.
 * - Road view: Drag, plus the road to the exit is drawn and every car in its
 *   way glows, with the cars blocking those in a fainter glow.
 *
 * Checked out of tree (the logic section below, run with node): on 360
 * generated boards (120 per level) par matched a separate breadth-first
 * search from the start, following best moves reached the exit in exactly
 * par moves, and no two cars overlapped. Easy par 3-5, Normal 6-9, Hard 10-16.
 */

/* ---------- Logic (moves to src/lib/traffic.ts) ---------- */
// logic:start
export const N = 6, EXIT_ROW = 2, GOAL = N - 2
export type Dir = 'h' | 'v'
/** A car or truck: which way it faces, its length, and its lane (row for 'h', column for 'v'). Its place along the lane is kept apart, in `pos`. */
export type Car = { dir: Dir; len: 2 | 3; lane: number }
export type Rand = () => number
export type Level = 'easy' | 'normal' | 'hard'
/** Your car is always car 0: two long, in the exit's row. */
export const YOU: Car = { dir: 'h', len: 2, lane: EXIT_ROW }

/** The cells a car covers at place p, as row * N + column. */
export function cells(c: Car, p: number): number[] {
  const out: number[] = []
  for (let k = 0; k < c.len; k++) out.push(c.dir === 'h' ? c.lane * N + p + k : (p + k) * N + c.lane)
  return out
}
/** Which car is in each cell (-1 for empty). */
export function grid(cars: readonly Car[], pos: readonly number[]): Int8Array {
  const g = new Int8Array(N * N).fill(-1)
  cars.forEach((c, i) => { for (const x of cells(c, pos[i])) g[x] = i })
  return g
}
/** How far car i can slide back (zero or negative) and forward (zero or positive) from where it is. */
export function room(cars: readonly Car[], pos: readonly number[], i: number, g = grid(cars, pos)): [number, number] {
  const c = cars[i], at = (p: number) => (c.dir === 'h' ? c.lane * N + p : p * N + c.lane)
  let lo = 0, hi = 0
  while (pos[i] + lo - 1 >= 0 && g[at(pos[i] + lo - 1)] < 0) lo--
  while (pos[i] + c.len + hi < N && g[at(pos[i] + c.len + hi)] < 0) hi++
  return [lo, hi]
}
/** A position as one number: car i's place is digit i in base N. */
export const enc = (pos: readonly number[]) => pos.reduce((k, p) => k * N + p, 0)
const dec = (k: number, n: number) => { const pos = new Array<number>(n); for (let i = n - 1; i >= 0; i--) { pos[i] = k % N; k = (k - pos[i]) / N } return pos }
function next(cars: readonly Car[], pos: number[]): number[][] {
  const g = grid(cars, pos), out: number[][] = []
  for (let i = 0; i < cars.length; i++) {
    const [lo, hi] = room(cars, pos, i, g)
    for (let d = lo; d <= hi; d++) if (d) { const q = pos.slice(); q[i] += d; out.push(q) }
  }
  return out
}
/** Your car's nose is at the exit: nothing can stop it driving out. */
export const won = (pos: readonly number[]) => pos[0] === GOAL

/** Par: the fewest slides (one car, any distance) that bring your car to the exit. Breadth-first search, so exact. -1 if it can't be done. */
export function par(cars: readonly Car[], start: readonly number[], cap = 200000): number {
  if (won(start)) return 0
  const seen = new Set([enc(start)])
  let layer = [start.slice()], d = 0
  while (layer.length && seen.size < cap) {
    d++
    const nx: number[][] = []
    for (const p of layer) for (const q of next(cars, p)) {
      const k = enc(q)
      if (seen.has(k)) continue
      if (won(q)) return d
      seen.add(k); nx.push(q)
    }
    layer = nx
  }
  return -1
}

export type Board = {
  cars: Car[]
  pos: number[]
  par: number
  /** Slides to the exit from any position this traffic can reach (-1 if none). */
  left: (pos: readonly number[]) => number
}

/** One best next slide from here, as [car, new place], or null when there is none (solved). */
export function bestMove(b: Board, pos: readonly number[]): [number, number] | null {
  const d = b.left(pos)
  if (d <= 0) return null
  for (const q of next(b.cars, pos.slice())) if (b.left(q) === d - 1) { const i = q.findIndex((v, j) => v !== pos[j]); return [i, q[i]] }
  return null
}

const RANGE: Record<Level, { cars: [number, number]; trucks: [number, number]; par: [number, number] }> = {
  easy: { cars: [4, 6], trucks: [0, 1], par: [3, 5] },
  normal: { cars: [6, 8], trucks: [1, 2], par: [6, 9] },
  hard: { cars: [7, 9], trucks: [2, 3], par: [10, 16] },
}
const int = (r: Rand, a: number, b: number) => a + Math.floor(r() * (b - a + 1))

/**
 * A board for a level. Place your car and some random traffic, then map every
 * position that traffic can reach and how many slides each is from the exit
 * (breadth-first from all the solved positions at once; a slide can always be
 * slid back, so distances run both ways). Start from one of the furthest
 * positions, so par is exact and the board is as tangled as that traffic allows.
 */
export function makeBoard(level: Level, rand: Rand): Board {
  const R = RANGE[level]
  for (let tries = 0; tries < 400; tries++) {
    const cars: Car[] = [YOU], pos = [int(rand, 0, 2)]
    const g = new Int8Array(N * N).fill(-1)
    for (const x of cells(YOU, pos[0])) g[x] = 0
    const want = [...Array<2 | 3>(int(rand, ...R.trucks)).fill(3), ...Array<2 | 3>(int(rand, ...R.cars)).fill(2)]
    for (const len of want) {
      for (let t = 0; t < 30; t++) {
        const dir: Dir = rand() < 0.55 ? 'v' : 'h'
        const lane = int(rand, 0, N - 1)
        if (dir === 'h' && lane === EXIT_ROW) continue // a car across your row could never get out of your way
        const c: Car = { dir, len, lane }, p = int(rand, 0, N - len)
        const cs = cells(c, p)
        if (cs.some(x => g[x] >= 0)) continue
        cs.forEach(x => (g[x] = cars.length)); cars.push(c); pos.push(p)
        break
      }
    }
    // Every position this traffic can reach, numbered as found.
    const n = cars.length, W = cars.map((_, i) => N ** (n - 1 - i))
    const k0 = enc(pos)
    const idx = new Map<number, number>([[k0, 0]]), keys: number[] = [k0], adj: number[][] = []
    const at = new Int8Array(n), occ = new Int8Array(N * N)
    let big = false
    for (let h = 0; h < keys.length; h++) {
      if (keys.length > 40000) { big = true; break }
      let k = keys[h]
      for (let i = n - 1; i >= 0; i--) { at[i] = k % N; k = (k - at[i]) / N }
      occ.fill(-1)
      for (let i = 0; i < n; i++) { const c = cars[i]; for (let s = 0; s < c.len; s++) occ[c.dir === 'h' ? c.lane * N + at[i] + s : (at[i] + s) * N + c.lane] = i }
      const a: number[] = []
      for (let i = 0; i < n; i++) {
        const c = cars[i], step = c.dir === 'h' ? 1 : N, base = c.dir === 'h' ? c.lane * N : c.lane
        for (let p = at[i] - 1; p >= 0 && occ[base + p * step] < 0; p--) a.push(keys[h] + (p - at[i]) * W[i])
        for (let p = at[i] + 1; p + c.len - 1 < N && occ[base + (p + c.len - 1) * step] < 0; p++) a.push(keys[h] + (p - at[i]) * W[i])
      }
      for (let m = 0; m < a.length; m++) {
        let j = idx.get(a[m])
        if (j === undefined) { j = keys.length; idx.set(a[m], j); keys.push(a[m]) }
        a[m] = j
      }
      adj.push(a)
    }
    if (big) continue
    // Slides to the exit from every position.
    const dist = new Int32Array(keys.length).fill(-1), q: number[] = []
    keys.forEach((k, j) => { if (Math.floor(k / W[0]) === GOAL) { dist[j] = 0; q.push(j) } })
    if (!q.length) continue
    for (let h = 0; h < q.length; h++) for (const j of adj[q[h]]) if (dist[j] < 0) { dist[j] = dist[q[h]] + 1; q.push(j) }
    let top = 0
    for (const d of dist) if (d > top) top = d
    const aim = Math.min(top, R.par[1])
    if (aim < R.par[0]) continue
    const far: number[] = []
    dist.forEach((d, j) => { if (d === aim) far.push(j) })
    const start = dec(keys[far[Math.floor(rand() * far.length)]], n)
    const left = (p: readonly number[]) => { const j = idx.get(enc(p)); return j === undefined ? -1 : dist[j] }
    return { cars, pos: start, par: aim, left }
  }
  throw new Error('Traffic: no board found')
}
/** The cars in the way of your road to the exit, and the cars in the way of those. */
export function blockers(cars: readonly Car[], pos: readonly number[]): { first: number[]; second: number[] } {
  const g = grid(cars, pos), first: number[] = [], second: number[] = []
  for (let c = pos[0] + 2; c < N; c++) { const i = g[EXIT_ROW * N + c]; if (i > 0 && !first.includes(i)) first.push(i) }
  for (const i of first) {
    const c = cars[i]
    if (c.dir !== 'v') continue
    // To clear the road it must end above row EXIT_ROW (top at most EXIT_ROW - len) or below it (top at least EXIT_ROW + 1).
    const spans = [[EXIT_ROW - c.len, pos[i]], [pos[i] + c.len, EXIT_ROW + c.len]]
    for (const [a, b] of spans) for (let r = Math.max(a, 0); r < Math.min(b, N); r++) {
      const j = g[r * N + c.lane]
      if (j >= 0 && j !== i && !first.includes(j) && !second.includes(j)) second.push(j)
    }
  }
  return { first, second }
}
// logic:end

/* ---------- Proposed sounds (a local helper in sound.ts's style; they move into sfx when the mode is built) ---------- */

let actx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  let on = false
  try { on = getData().sound } catch { on = false }
  if (!on || typeof window === 'undefined') return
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
const trafficSfx = {
  /** Your car drives out: a low engine that revs 110 to 330 Hz over 0.4 s, and a two-note toot at the end. */
  vroom() { note(110, 0, 0.4, 'sawtooth', 0.04, 330); note(880, 0.3, 0.07, 'triangle', 0.08); note(1046, 0.4, 0.1, 'triangle', 0.08) },
  /** A car comes to rest: a soft tyre squeak, 1500 to 1100 Hz in 50 ms (plays with the existing slide sound). */
  park() { note(1500, 0, 0.05, 'sine', 0.035, 1100) },
}

/* ---------- Pieces ---------- */

const TONES: Tone[] = ['sun', 'sky', 'mint', 'lilac', 'pink', 'lime', 'orange']
const toneOf = (i: number, c: Car): Tone => (i === 0 ? 'coral' : c.len === 3 ? (['violet', 'sky', 'mint'] as Tone[])[i % 3] : TONES[i % TONES.length])

/** One car or truck, drawn in the app's candy style: face, darker side, windscreens; trucks get a cab line. */
function CarBody({ c, tone, you }: { c: Car; tone: Tone; you: boolean }) {
  const [face, side] = PALETTE[tone]
  const h = c.dir === 'h'
  const glass = 'rgb(255 255 255 / .55)'
  return (
    <div className="relative size-full rounded-xl" style={{ background: face, boxShadow: `inset 0 -4px 0 ${side}` }}>
      {/* windscreen (front) and rear window */}
      <div className="absolute rounded-md" style={h ? { right: '14%', top: '18%', bottom: '24%', width: c.len === 3 ? '9%' : '14%', background: glass } : { bottom: '14%', left: '18%', right: '18%', height: c.len === 3 ? '9%' : '14%', background: glass }} />
      {c.len === 2 && <div className="absolute rounded-md" style={h ? { left: '14%', top: '22%', bottom: '28%', width: '10%', background: glass } : { top: '14%', left: '22%', right: '22%', height: '10%', background: glass }} />}
      {c.len === 3 && <div className="absolute" style={h ? { right: '32%', top: '10%', bottom: '14%', width: 3, background: side, opacity: 0.6 } : { bottom: '32%', left: '10%', right: '10%', height: 3, background: side, opacity: 0.6 }} />}
      {you && <div className="absolute inset-0 grid place-items-center"><span className="font-display text-xs font-bold" style={{ color: PALETTE.coral[2] }}>YOU</span></div>}
    </div>
  )
}

type Glow = 'first' | 'second' | 'pick' | 'hint' | null
const GLOW: Record<Exclude<Glow, null>, string> = { first: '#ffa76b', second: '#c9b8ff', pick: '#7b61ff', hint: '#22c493' }

type View = {
  cars: Car[]; pos: number[]; exited?: boolean; glow?: (i: number) => Glow; road?: boolean
  ghosts?: { car: number; at: number }[]; onGhost?: (car: number, at: number) => void
  drag?: { car: number; px: number } | null
  onDown?: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
  onKey?: (i: number, e: KeyboardEvent<HTMLButtonElement>) => void
  onTap?: (i: number) => void
  aim?: Aim<CarTarget>; size: number; still?: boolean
}
type CarTarget = `c${number}`

/** The lot: a 6 by 6 board with a wall round it and a gap in the right wall where your row leaves. */
function Lot({ cars, pos, exited, glow, road, ghosts, onGhost, drag, onDown, onKey, onTap, aim, size, still }: View) {
  const cs = size / N, pad = 3
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 34 }
  return (
    <div className="relative mx-auto" style={{ width: size + 28, height: size + 12 }}>
      <div className="absolute rounded-3xl bg-soft" style={{ left: 0, top: 0, width: size + 12, height: size + 12, boxShadow: '0 5px 0 var(--color-side)' }} />
      {/* the exit: a gap in the right wall and an arrow out */}
      <div className="absolute bg-soft" style={{ left: size + 4, top: 6 + EXIT_ROW * cs + 4, width: 10, height: cs - 8 }} />
      <div className="absolute font-display text-sm font-bold text-mint-d" style={{ left: size + 13, top: 6 + EXIT_ROW * cs + cs / 2 - 10 }} aria-hidden>›</div>
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {/* parking dots */}
        {Array.from({ length: N * N }, (_, k) => (
          <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: (k % N) * cs + cs / 2 - 3, top: Math.floor(k / N) * cs + cs / 2 - 3 }} />
        ))}
        {road && (
          <div className="absolute rounded-xl" style={{ left: (pos[0] + 2) * cs, top: EXIT_ROW * cs + 4, width: Math.max(0, (N - pos[0] - 2) * cs) + 10, height: cs - 8, background: 'repeating-linear-gradient(90deg, rgb(255 167 107 / .35) 0 10px, transparent 10px 18px)' }} />
        )}
        {ghosts?.map(gh => {
          const c = cars[gh.car], h = c.dir === 'h'
          return (
            <button key={`${gh.car}-${gh.at}`} type="button" aria-label={`Slide here`} onClick={() => onGhost?.(gh.car, gh.at)}
              className="absolute rounded-xl border-2 border-dashed"
              style={{ left: (h ? gh.at : c.lane) * cs + pad, top: (h ? c.lane : gh.at) * cs + pad, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad, borderColor: PALETTE[toneOf(gh.car, c)][1], background: `${PALETTE[toneOf(gh.car, c)][0]}33` }} />
          )
        })}
        {cars.map((c, i) => {
          const h = c.dir === 'h', off = drag?.car === i ? drag.px : 0
          const out = i === 0 && exited
          const x = (h ? pos[i] * cs + off : c.lane * cs) + (out ? 2.6 * cs : 0)
          const y = h ? c.lane * cs : pos[i] * cs + off
          const g = glow?.(i) ?? null
          return (
            <motion.button key={i} type="button" ref={aim?.(`c${i}`)}
              aria-label={i === 0 ? 'Your car' : `${c.len === 3 ? 'Truck' : 'Car'} ${i}, ${h ? 'slides left and right' : 'slides up and down'}`}
              onPointerDown={onDown ? e => onDown(i, e) : undefined} onKeyDown={onKey ? e => onKey(i, e) : undefined} onClick={onTap ? () => onTap(i) : undefined}
              className="absolute touch-none select-none p-0 focus-visible:outline-3 focus-visible:outline-violet"
              initial={false}
              animate={{ x: x + pad, y: y + pad, opacity: out ? 0 : 1 }}
              transition={drag?.car === i ? { duration: 0 } : out ? { duration: still ? 0 : 0.45, ease: [0.5, 0, 0.9, 0.6] } : spring}
              style={{ left: 0, top: 0, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad, cursor: onDown ? 'grab' : 'pointer', zIndex: i === 0 ? 3 : 2,
                filter: g ? `drop-shadow(0 0 0 ${GLOW[g]}) drop-shadow(0 0 6px ${GLOW[g]})` : undefined }}>
              <CarBody c={c} tone={toneOf(i, c)} you={i === 0} />
              {g && <span className="pointer-events-none absolute -inset-1 rounded-2xl border-3" style={{ borderColor: GLOW[g], borderStyle: g === 'second' ? 'dashed' : 'solid' }} />}
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

function useLater() {
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
}
function useWidth(max: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(max)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.min(max, Math.floor(e.contentRect.width) - 30)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [max])
  return [ref, w] as const
}

function Pips({ k, total, stars }: { k: number; total: number; stars: number[] }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Board ${Math.min(k + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, j) => (
        <motion.span key={j} className="block h-2.5 rounded-full" animate={{ width: j === k ? 22 : 10 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          style={{ background: j < k ? (stars[j] === 3 ? '#22c493' : '#ffa76b') : j === k ? '#7b61ff' : 'var(--color-line)' }} />
      ))}
    </div>
  )
}
const starsFor = (moves: number, p: number) => (moves <= p ? 3 : moves <= p + 2 ? 2 : 1)

/* ---------- The game (all three directions share it) ---------- */

const RUN = 5
type Way = 'drag' | 'spots' | 'road'
const rng = (seed: number): Rand => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
/** A move in the history: which car, from where, to where. Two slides of the same car in a row count as one slide. */
type Move = { car: number; from: number; to: number }

function Game({ way, level, onAgain }: { way: Way; level: Level; onAgain: () => void }) {
  const rand = useRef(rng(Date.now() >>> 0)).current
  const reduce = !!useReducedMotion()
  const [k, setK] = useState(0)
  const [board, setBoard] = useState(() => makeBoard(level, rand))
  const [pos, setPos] = useState(board.pos)
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const [hint, setHint] = useState(0)
  const [exited, setExited] = useState(false)
  const [stars, setStars] = useState<number[]>([])
  const [done, setDone] = useState(false)
  const [pi, react] = usePi('think')
  const [said, setSaid] = useState('Slide the cars out of the way, then drive yours out.')
  const later = useLater()
  const [box, size] = useWidth(330)
  useImmersive(!done && (k > 0 || hist.length > 0))
  const moves = hist.length, solved = exited
  // Make the next board while this one is played, so "Next lot" never waits (a Hard board can take a few hundred ms).
  const ahead = useRef<Board | null>(null)
  useEffect(() => { ahead.current = null; const t = window.setTimeout(() => { ahead.current = makeBoard(level, rand) }, 900); return () => clearTimeout(t) }, [k, level, rand])

  function commit(car: number, to: number) {
    if (to === pos[car] || solved) return
    const np = pos.slice(); np[car] = to
    setPos(np); setSel(null); setHint(0)
    sfx.slide(Math.abs(to - pos[car])); trafficSfx.park()
    setHist(h => {
      const last = h[h.length - 1]
      if (last && last.car === car) return last.from === to ? h.slice(0, -1) : [...h.slice(0, -1), { car, from: last.from, to }]
      return [...h, { car, from: pos[car], to }]
    })
    if (won(np)) finish(moves + (hist[hist.length - 1]?.car === car ? 0 : 1))
  }
  function finish(m: number) {
    setExited(true); setDrag(null)
    trafficSfx.vroom()
    const st = starsFor(m, board.par)
    later(() => {
      setStars(s => { const n = s.slice(); n[k] = st; return n })
      if (m <= board.par) { sfx.par(); react('party'); setSaid(`Out in ${m}, that's par!`) }
      else { sfx.correct(0); react('cheer'); setSaid(`Out in ${m}. Par is ${board.par}: can you find a shorter way next time?`) }
    }, reduce ? 0 : 460)
  }
  function undo() {
    const last = hist[hist.length - 1]
    if (!last || solved) return
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); sfx.swish(); setHint(0)
  }
  function restart() { if (solved) return; setPos(board.pos); setHist([]); setSel(null); setHint(0); sfx.swish() }
  function next() {
    if (k + 1 >= RUN) { setDone(true); sfx.win(); blast(0.7); react('party'); return }
    const b = ahead.current ?? makeBoard(level, rand)
    setK(k + 1); setBoard(b); setPos(b.pos); setHist([]); setExited(false); setSel(null); setHint(0)
    setSaid('Next lot. Which car is in your way?')
  }

  /* Drag: the car follows the pointer along its lane, held inside the room it has; let go and it springs to the nearest spot. */
  const dragRef = useRef<{ car: number; start: number; lo: number; hi: number; bumped: boolean; moved: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    if (solved) return
    const [lo, hi] = room(board.cars, pos, i)
    const h = board.cars[i].dir === 'h'
    dragRef.current = { car: i, start: h ? e.clientX : e.clientY, lo, hi, bumped: false, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    const cs = size / N
    const move = (ev: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (Math.abs(raw) > 6) d.moved = true
      const px = Math.max(d.lo * cs, Math.min(d.hi * cs, raw))
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) { d.bumped = true; sfx.bump(); buzz(15) }
      // Your car keeps going once it reaches the exit.
      setDrag({ car: i, px })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragRef.current
      dragRef.current = null
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(raw / cs)))
      setDrag(null)
      if (!d.moved) { setSel(s => (s === i ? null : i)); return }
      if (steps) commit(i, pos[i] + steps)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  /* Keyboard: Tab to a car, arrows slide it one spot (one press after another on the same car is still one move). */
  function onKey(i: number, e: KeyboardEvent<HTMLButtonElement>) {
    const h = board.cars[i].dir === 'h'
    const d = e.key === (h ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (h ? 'ArrowRight' : 'ArrowDown') ? 1 : 0
    if (!d) return
    e.preventDefault()
    const [lo, hi] = room(board.cars, pos, i)
    if ((d < 0 && lo === 0) || (d > 0 && hi === 0)) { sfx.bump(); return }
    commit(i, pos[i] + d)
  }
  /* Tap spots: tap a car to show where it can stop. */
  function onTap(i: number) {
    if (solved) return
    setSel(s => (s === i ? null : i)); sfx.tap()
  }
  const ghosts = useMemo(() => {
    if (way !== 'spots' || sel === null || solved) return []
    const [lo, hi] = room(board.cars, pos, sel)
    const out: { car: number; at: number }[] = []
    for (let d = lo; d <= hi; d++) if (d) out.push({ car: sel, at: pos[sel] + d })
    return out
  }, [way, sel, pos, board, solved])

  /* Hints, in steps, after trying: 1 the cars in your way, 2 the car to move, 3 where it goes. */
  const best = useMemo(() => (hint >= 2 ? bestMove(board, pos) : null), [hint, board, pos])
  const block = useMemo(() => blockers(board.cars, pos), [board, pos])
  const glow = (i: number): Glow => {
    if (best && i === best[0]) return 'hint'
    if (way === 'road' || hint === 1) return block.first.includes(i) ? 'first' : way === 'road' && block.second.includes(i) ? 'second' : null
    if (sel === i) return 'pick'
    return null
  }
  function askHint() {
    if (solved) return
    const n = Math.min(hint + 1, 3)
    setHint(n); sfx.tap(); react('encourage')
    if (n === 1) setSaid(block.first.length ? `${block.first.length === 1 ? 'This car is' : `These ${block.first.length} cars are`} on your road. What's stopping ${block.first.length === 1 ? 'it' : 'them'}?` : 'Your road is clear: drive out!')
    if (n >= 2) { const b = bestMove(board, pos); setSaid(b ? (n === 2 ? 'Try moving the glowing car.' : `Slide it ${slideWord(board.cars[b[0]], b[1] - pos[b[0]])}.`) : 'Your road is clear!') }
  }
  const showGhost = way === 'spots' ? ghosts : hint >= 3 && best ? [{ car: best[0], at: best[1] }] : []

  if (done) {
    const total = stars.reduce((t, s) => t + s, 0)
    return (
      <Card tone="mint" className="text-center">
        <Mascot mood="party" size={84} className="mx-auto" />
        <div className="mt-1 font-display text-3xl font-bold">{total} / {RUN * 3} ★</div>
        <p className="mt-1 font-semibold">{RUN} lots cleared, {stars.filter(s => s === 3).length} of them at par.</p>
        <Btn tone="violet" className="mt-4 w-full" onClick={onAgain}>Play again</Btn>
      </Card>
    )
  }
  const live = moves <= board.par
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold leading-snug" aria-live="polite">{said}</div>
      </div>
      <div className="my-3"><Pips k={k} total={RUN} stars={stars} /></div>
      <div className="mb-2 flex items-center justify-center gap-3 font-display font-bold">
        <span className="num text-2xl">{moves}</span>
        <span className="text-sm text-muted">moves</span>
        <motion.span key={live ? 'in' : 'out'} initial={{ scale: 0.8 }} animate={{ scale: 1 }} className={`rounded-full px-2.5 py-0.5 text-sm ${live ? 'bg-mint text-deep' : 'bg-line text-muted'}`}>par {board.par}</motion.span>
      </div>
      <div ref={box}>
        <Lot cars={board.cars} pos={pos} exited={exited} size={size} still={reduce} road={way === 'road'} glow={glow}
          drag={drag} onDown={way === 'spots' ? undefined : onDown} onKey={onKey} onTap={way === 'spots' ? onTap : undefined}
          ghosts={showGhost} onGhost={(c, a) => commit(c, a)} />
      </div>
      <AnimatePresence mode="wait">
        {solved ? (
          <motion.div key="next" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30, delay: reduce ? 0 : 0.4 }}>
            <div className="mt-3 text-center font-display text-2xl font-bold">{'★'.repeat(starsFor(moves, board.par))}<span className="opacity-30">{'★'.repeat(3 - starsFor(moves, board.par))}</span></div>
            <Btn tone="mint" className="mt-2 w-full" onClick={next}>{k + 1 >= RUN ? 'See how you did' : 'Next lot'}</Btn>
          </motion.div>
        ) : (
          <motion.div key="tools" className="mt-3 grid grid-cols-3 gap-2">
            <Btn tone="white" onClick={undo} disabled={!moves}>Undo</Btn>
            <Btn tone="white" onClick={restart} disabled={!moves}>Restart</Btn>
            <Btn tone="lilac" onClick={askHint}>Hint{hint ? ` ${hint}/3` : ''}</Btn>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}
const slideWord = (c: Car, d: number) => `${c.dir === 'h' ? (d < 0 ? 'left' : 'right') : d < 0 ? 'up' : 'down'} ${Math.abs(d)} ${Math.abs(d) === 1 ? 'spot' : 'spots'}`

/* ---------- How to play ---------- */

// Step 1 and 2: one car sits across your road; slide it up and drive out.
const ONE: Car[] = [YOU, { dir: 'v', len: 2, lane: 3 }, { dir: 'h', len: 2, lane: 4 }]
const ONE_START = [0, 2, 1]
const ONE_CLEAR = [0, 0, 1]
// Step 3: a car blocks the car that blocks you. Par 3: slide the top car left, the blocker up, then drive out.
const TWO: Car[] = [YOU, { dir: 'v', len: 2, lane: 4 }, { dir: 'h', len: 2, lane: 0 }, { dir: 'v', len: 3, lane: 4 }]
const TWO_START = [0, 1, 3, 3]
type TrafficDemo = { cars: Car[]; pos: number[]; exited: boolean; moves: number; mood: Mood }
type TrafficStep = HowToStep<TrafficDemo, CarTarget>
export const HOWTO: TrafficStep[] = [
  {
    caption: 'Slide cars along their own lane',
    sub: 'Cars go forwards and back, **never sideways**.',
    start: { cars: ONE, pos: ONE_START, exited: false, moves: 0, mood: 'think' },
    frames: [{ hand: 'c1', ms: 700 }, { tap: true, set: { pos: ONE_CLEAR, moves: 1 }, ms: 900 }, { hand: null, ms: 900 }],
    still: { pos: ONE_CLEAR, moves: 1, hand: 'c1' },
  },
  {
    caption: 'Drive your car out the exit',
    sub: 'When your road is clear, slide it to the gap.',
    start: { cars: ONE, pos: ONE_CLEAR, exited: false, moves: 1, mood: 'think' },
    frames: [{ hand: 'c0', ms: 700 }, { tap: true, set: { pos: [GOAL, 0, 1], moves: 2 }, ms: 450 }, { hand: null, set: { exited: true, mood: 'party' }, ms: 1400 }],
    still: { pos: [GOAL, 0, 1], moves: 2, exited: true, mood: 'party' },
  },
  {
    caption: 'Clear the way in the fewest moves',
    sub: 'One slide is **one move**, however far it goes. Match par.',
    start: { cars: TWO, pos: TWO_START, exited: false, moves: 0, mood: 'think' },
    frames: [
      { hand: 'c2', ms: 700 }, { tap: true, set: { pos: [0, 1, 1, 3], moves: 1 }, ms: 700 },
      { hand: 'c1', ms: 500 }, { tap: true, set: { pos: [0, 0, 1, 3], moves: 2 }, ms: 700 },
      { hand: 'c0', ms: 500 }, { tap: true, set: { pos: [GOAL, 0, 1, 3], moves: 3 }, ms: 450 },
      { hand: null, set: { exited: true, mood: 'party' }, ms: 1400 },
    ],
    still: { pos: [0, 0, 1, 3], moves: 2, hand: 'c0' },
  },
]
function HowBoard(_: TrafficStep, { demo: d }: Shot<TrafficDemo, CarTarget>, aim: Aim<CarTarget>, still: boolean) {
  const p = d.cars === TWO ? 3 : 2
  return (
    <div style={{ minHeight: 280 }}>
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={d.mood} size={44} />
        <span className="font-display text-sm font-bold"><span className="num">{d.moves}</span> moves · par {p}</span>
      </div>
      <Lot cars={d.cars} pos={d.pos} exited={d.exited} size={200} aim={aim} still={still} />
    </div>
  )
}

/* ---------- The page ---------- */

const WAYS: { v: Way; label: string }[] = [{ v: 'drag', label: 'Drag' }, { v: 'spots', label: 'Tap spots' }, { v: 'road', label: 'Road view' }]
const LEVELS: { v: Level; label: string }[] = [{ v: 'easy', label: 'Easy' }, { v: 'normal', label: 'Normal' }, { v: 'hard', label: 'Hard' }]

export default function TrafficProto() {
  const [way, setWay] = useState<Way>('drag')
  const [level, setLevel] = useState<Level>('easy')
  const [howto, setHowto] = useState(true)
  const [game, setGame] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Traffic" back="/lab" sub="Slide the cars and trucks until yours can drive out." action={<HowToBtn onClick={() => setHowto(true)} />} />
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={setWay} options={WAYS} /></div>
      <div className="mb-3 flex items-center justify-center gap-1.5">
        {LEVELS.map(l => <Chip key={l.v} on={level === l.v} tone="orange" onClick={() => { setLevel(l.v); setGame(g => g + 1) }}>{l.label}</Chip>)}
      </div>
      <Game key={`${way}-${level}-${game}`} way={way} level={level} onAgain={() => setGame(g => g + 1)} />
      <Moments />
      <AnimatePresence>{howto && <HowTo<TrafficDemo, CarTarget, TrafficStep> title="Traffic" steps={HOWTO} board={HowBoard} onClose={() => setHowto(false)} />}</AnimatePresence>
    </div>
  )
}

/** Lab only: hear each sound on its own. */
function Moments() {
  const play: [string, () => void][] = [
    ['Car slides (slide)', () => sfx.slide(2)], ['Car parks (new)', () => trafficSfx.park()], ['Blocked (bump)', () => sfx.bump()],
    ['Drive out (new)', () => trafficSfx.vroom()], ['At par (par)', () => sfx.par()], ['Over par (correct)', () => sfx.correct(0)], ['Run done (win)', () => sfx.win()],
  ]
  return (
    <Card className="mt-6">
      <div className="mb-2 font-display text-lg font-bold">Lab: sounds</div>
      <p className="mb-3 text-sm font-semibold text-muted">Two are new and would join sfx when Traffic is built. They follow the sound toggle.</p>
      <div className="flex flex-wrap gap-2">{play.map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}</div>
    </Card>
  )
}
