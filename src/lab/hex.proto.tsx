import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented } from '../components/ui'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import type { HowToStep, Shot } from '../lib/howto'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Hex prototype (roadmap Next up #7): a duel against Pi on a board of
 * hexagons. You are yellow and link the top side to the bottom; Pi is purple
 * and links left to right. You always go first, which in Hex means a win
 * always exists (the strategy-stealing argument), and the board can never end
 * in a draw.
 *
 * Throwaway lab page: the rules and Pi live in this file and move to
 * src/lib/hex.ts with tests when the mode is built. Nothing here touches
 * storage, XP or the real game list.
 *
 * Three looks to compare:
 * - Honeycomb: just the board, the sides and Pi.
 * - Race: a dotted line shows your shortest way through, and a meter counts
 *   how many more hexes each side needs.
 * - Bridges: your "bridges" (two hexes with two empty gaps between them) are
 *   drawn as dotted links; when Pi takes one gap, the other one glows.
 *
 * Pi is beatable on purpose. The ladder grows the board from 3×3 to 7×7, and
 * Pi plays a looser move less often at each step. Checked out of tree in 400
 * simulated games per board: a careful player that saves its bridges wins
 * about 91% on 3×3 and 69% on 7×7; a decent one 85% down to 57%.
 */

/** A cell: empty, yours (sun, top to bottom) or Pi's (violet, left to right). */
type Who = 1 | 2
type Cell = 0 | Who
const YOU: Who = 1, PI: Who = 2

/** Cell i is row floor(i / n), column i % n, on an n-by-n rhombus. */
const DIRS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]] as const
function nbrs(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n, out: number[] = []
  for (const [dr, dc] of DIRS) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc) }
  return out
}
/** Whether cell i touches who's first or second side: you own top and bottom rows, Pi the left and right columns. */
const onSide = (n: number, i: number, who: Who, end: 0 | 1) => {
  const k = who === YOU ? Math.floor(i / n) : i % n
  return k === (end ? n - 1 : 0)
}

/**
 * How many more hexes `who` needs to link its two sides, and one route that
 * does it: a 0-1 search where your own hex costs 0, an empty one 1, and the
 * other player's can't be crossed. Infinity when the other player has cut you off.
 */
function race(n: number, cells: readonly Cell[], who: Who): { need: number; route: number[] } {
  const cost = (i: number) => (cells[i] === who ? 0 : cells[i] === 0 ? 1 : Infinity)
  const dist = new Array<number>(n * n).fill(Infinity), prev = new Array<number>(n * n).fill(-1)
  const dq: number[] = []
  for (let i = 0; i < n * n; i++) if (onSide(n, i, who, 0) && cost(i) < Infinity) {
    dist[i] = cost(i); if (cost(i) === 0) dq.unshift(i); else dq.push(i)
  }
  while (dq.length) {
    const i = dq.shift()!
    for (const j of nbrs(n, i)) {
      const w = cost(j); if (w === Infinity) continue
      if (dist[i] + w < dist[j]) { dist[j] = dist[i] + w; prev[j] = i; if (w === 0) dq.unshift(j); else dq.push(j) }
    }
  }
  let best = -1
  for (let i = 0; i < n * n; i++) if (onSide(n, i, who, 1) && dist[i] < (best < 0 ? Infinity : dist[best])) best = i
  if (best < 0) return { need: Infinity, route: [] }
  const route: number[] = []
  for (let i = best; i >= 0; i = prev[i]) route.push(i)
  return { need: dist[best], route: route.reverse() }
}

/** Who has linked their sides, if anyone. Hex can't end in a draw: a full board always has exactly one. */
function winner(n: number, cells: readonly Cell[]): Cell {
  if (race(n, cells, YOU).need === 0) return YOU
  if (race(n, cells, PI).need === 0) return PI
  return 0
}

/** The shortest chain of the winner's own hexes from side to side, for the win glow. */
const chain = (n: number, cells: readonly Cell[], who: Who) => race(n, cells, who).route

/** Bridges: two of the same player's hexes with two empty hexes between them. The other player can take one gap, never both in time. */
const BRIDGE = [[-2, 1, 0, 1], [-1, 2, 1, 3], [1, 1, 3, 5], [2, -1, 4, 5], [1, -2, 4, 2], [-1, -1, 2, 0]] as const
type Bridge = { a: number; b: number; gaps: [number, number] }
function bridges(n: number, cells: readonly Cell[], who: Who): Bridge[] {
  const out: Bridge[] = []
  for (let i = 0; i < n * n; i++) {
    if (cells[i] !== who) continue
    const r = Math.floor(i / n), c = i % n
    for (const [dr, dc, g1, g2] of BRIDGE) {
      const rr = r + dr, cc = c + dc
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue
      const j = rr * n + cc
      if (j < i || cells[j] !== who) continue
      const x = (r + DIRS[g1][0]) * n + c + DIRS[g1][1], y = (r + DIRS[g2][0]) * n + c + DIRS[g2][1]
      if (cells[x] === 0 && cells[y] === 0) out.push({ a: i, b: j, gaps: [x, y] })
      else if ((cells[x] === 0) !== (cells[y] === 0) && cells[x] !== who && cells[y] !== who) out.push({ a: i, b: j, gaps: cells[x] === 0 ? [x, -1] : [y, -1] })
    }
  }
  return out
}

/** A seeded random source, so a board can be replayed. */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }

/**
 * Pi's move. For every empty hex Pi asks: if I take it, how far are you from
 * linking, and how far am I? It wants you far and itself close. Ties go to
 * the hex nearer the middle. With chance `slip` it plays one of its next few
 * ideas instead, so a careful player can always get ahead.
 */
function piMove(n: number, cells: readonly Cell[], skill: { slip: number; wild: number }, rand: () => number): number {
  const { slip, wild } = skill
  const empty = cells.map((v, i) => (v === 0 ? i : -1)).filter(i => i >= 0)
  const mid = (n - 1) / 2
  const scored = empty.map(i => {
    const next = cells.slice(); next[i] = PI
    const you = race(n, next, YOU).need, pi = race(n, next, PI).need
    if (pi === 0) return { i, s: 1e6 }
    const r = Math.floor(i / n), c = i % n
    const centre = Math.abs(r - mid) + Math.abs(c - mid) + Math.abs(r + c - 2 * mid)
    return { i, s: (you === Infinity ? 50 : you) * 10 - pi * 10 - centre * 0.1 + rand() * 0.05 }
  }).sort((a, b) => b.s - a.s)
  if (scored[0].s >= 1e6) return scored[0].i
  // A wild move: on the first boards Pi sometimes just plays anywhere, even past your winning hex.
  if (rand() < wild) return empty[Math.floor(rand() * empty.length)]
  // Otherwise it never slips past a hex that stops you winning on your very next move.
  if (race(n, cells, YOU).need === 1) return scored[0].i
  if (scored.length > 1 && rand() < slip) return scored[1 + Math.floor(rand() * Math.min(4, scored.length - 1))].i
  return scored[0].i
}

/** The ladder: boards grow and Pi slips less, one small step at a time. */
const LADDER = [
  { n: 3, slip: 0.5, wild: 0.7, name: 'Warm-up' },
  { n: 4, slip: 0.6, wild: 0.35, name: 'Small' },
  { n: 5, slip: 0.55, wild: 0.1, name: 'Medium' },
  { n: 6, slip: 0.45, wild: 0, name: 'Big' },
  { n: 7, slip: 0.3, wild: 0, name: 'Giant' },
] as const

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
const hexSfx = {
  /** Your hex lands: a short wooden clack, falling 420 to 260 Hz, with a bright tick on top. */
  place() { note(420, 0, 0.07, 'sine', 0.14, 260); note(1320, 0, 0.03, 'triangle', 0.04) },
  /** Pi's hex lands: the same clack a fifth lower, so you can hear whose move it was without looking. */
  piPlace() { note(280, 0, 0.08, 'sine', 0.14, 175); note(880, 0, 0.03, 'triangle', 0.035) },
  /** A bridge forms: two quick rising triangle notes, G5 then D6. */
  bridge() { note(784, 0, 0.07, 'triangle', 0.08); note(1175, 0.06, 0.09, 'triangle', 0.08) },
  /** Pi takes one gap of your bridge: a falling two-note "uh-oh" that asks you to answer. */
  cut() { note(988, 0, 0.08, 'triangle', 0.08); note(740, 0.08, 0.12, 'triangle', 0.08) },
}

/* ---------- The board ---------- */

const SQ3 = Math.sqrt(3)
const R = 20 // hex radius in board units
const PAD = 10
const YOU_C = PALETTE.sun, PI_C = PALETTE.violet
const centre = (n: number, i: number) => {
  const r = Math.floor(i / n), c = i % n
  return { x: PAD + (SQ3 * R) / 2 + SQ3 * R * (c + r / 2), y: PAD + R + 1.5 * R * r }
}
const size = (n: number) => ({ w: PAD * 2 + SQ3 * R * (n + (n - 1) / 2), h: PAD * 2 + 2 * R + 1.5 * R * (n - 1) + 4 })
/** Corner k of a pointy-top hex: 0 upper right, then clockwise (1 lower right, 2 bottom, 3 lower left, 4 upper left, 5 top). */
const corner = (x: number, y: number, k: number, r = R) => { const a = (Math.PI / 180) * (60 * k - 30); return [x + r * Math.cos(a), y + r * Math.sin(a)] as const }
const hexPts = (x: number, y: number, r = R - 1.2) => Array.from({ length: 6 }, (_, k) => corner(x, y, k, r).join(',')).join(' ')

/** The coloured sides: yours along the top and bottom rows, Pi's down the left and right columns. */
function Sides({ n }: { n: number }) {
  const seg: { a: readonly [number, number]; b: readonly [number, number]; col: string }[] = []
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, { x, y } = centre(n, i)
    const add = (k1: number, k2: number, col: string) => seg.push({ a: corner(x, y, k1, R + 2), b: corner(x, y, k2, R + 2), col })
    if (r === 0) { add(4, 5, YOU_C[1]); add(5, 0, YOU_C[1]) }
    if (r === n - 1) { add(1, 2, YOU_C[1]); add(2, 3, YOU_C[1]) }
    if (c === 0) { add(3, 4, PI_C[0]); if (r < n - 1) add(2, 3, PI_C[0]) }
    if (c === n - 1) { add(0, 1, PI_C[0]); if (r > 0) add(5, 0, PI_C[0]) }
  }
  return <g strokeLinecap="round" strokeWidth={6}>{seg.map((s, k) => <line key={k} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={s.col} />)}</g>
}

type BoardProps = {
  n: number
  cells: readonly Cell[]
  onTap?: (i: number) => void
  /** Hexes of a finished chain, lit one after another. */
  chainOf?: number[]
  chainWho?: Who
  /** Empty hexes on your shortest route (the Race look). */
  route?: number[]
  /** Your bridges (the Bridges look). */
  links?: Bridge[]
  /** A gap to answer right now: Pi took the other one. */
  hot?: number | null
  /** The hex Pi is about to take. */
  aiming?: number | null
  /** Hexes the How to play hand can point at. */
  anchor?: (i: number) => ((el: HTMLElement | null) => void) | undefined
  still?: boolean
}

function HexBoard({ n, cells, onTap, chainOf = [], chainWho = YOU, route = [], links = [], hot = null, aiming = null, anchor, still = false }: BoardProps) {
  const { w, h } = size(n)
  const lit = new Map(chainOf.map((i, k) => [i, k]))
  const onRoute = new Set(route)
  const label = (i: number) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}, ${cells[i] === YOU ? 'yours' : cells[i] === PI ? "Pi's" : 'empty'}`
  return (
    <div className="relative mx-auto w-full" style={{ maxWidth: Math.min(w * 1.25, 560) }}>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full touch-manipulation select-none" role="group" aria-label={`Hex board, ${n} by ${n}`}>
        <Sides n={n} />
        {cells.map((v, i) => {
          const { x, y } = centre(n, i)
          const tone = v === YOU ? YOU_C : v === PI ? PI_C : null
          const k = lit.get(i)
          const can = !!onTap && v === 0
          return (
            <g key={i} role={onTap ? 'button' : undefined} tabIndex={can ? 0 : undefined} aria-label={onTap ? label(i) : undefined} aria-disabled={onTap && !can ? true : undefined}
              onClick={can ? () => onTap!(i) : undefined}
              onKeyDown={can ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap!(i) } } : undefined}
              className={can ? 'cursor-pointer outline-none [&:focus-visible>polygon:first-child]:stroke-[var(--color-violet)]' : undefined}>
              <polygon points={hexPts(x, y)} fill="var(--color-soft)" stroke={onRoute.has(i) && v === 0 ? YOU_C[1] : 'var(--color-line)'}
                strokeWidth={onRoute.has(i) && v === 0 ? 2.2 : 1.5} strokeDasharray={onRoute.has(i) && v === 0 ? '3 3' : undefined} />
              {tone && (
                <motion.g key={`s${v}`} initial={still ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
                  <polygon points={hexPts(x, y + 2.5, R - 3)} fill={tone[1]} />
                  <polygon points={hexPts(x, y, R - 3)} fill={tone[0]} />
                  {k !== undefined && (
                    <motion.polygon points={hexPts(x, y, R - 3)} fill="none" stroke={chainWho === YOU ? '#ffffff' : '#ffc83d'} strokeWidth={3}
                      initial={still ? false : { opacity: 0 }} animate={still ? { opacity: 1 } : { opacity: [0, 1, 0.75] }} transition={{ delay: k * 0.07, duration: 0.35 }} />
                  )}
                </motion.g>
              )}
              {i === hot && v === 0 && (
                <motion.polygon points={hexPts(x, y, R - 4)} fill={YOU_C[0]} fillOpacity={0.35} stroke={YOU_C[1]} strokeWidth={2.5}
                  animate={still ? undefined : { opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity }} />
              )}
              {i === aiming && (
                <motion.polygon points={hexPts(x, y, R - 3)} fill={PI_C[0]} fillOpacity={0.3} stroke={PI_C[0]} strokeWidth={2.5}
                  initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.6, 1] }} transition={{ duration: 0.45 }} />
              )}
            </g>
          )
        })}
        {links.map(b => {
          const p = centre(n, b.a), q = centre(n, b.b)
          return <line key={`${b.a}-${b.b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={b.gaps[1] < 0 ? '#ff6b6b' : YOU_C[1]} strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" pointerEvents="none" />
        })}
      </svg>
      {anchor && cells.map((_, i) => {
        const { x, y } = centre(n, i)
        return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }} />
      })}
    </div>
  )
}

/** "You need 3 more · Pi needs 4", as two rows of pips (the Race look). */
function RaceMeter({ you, pi, n }: { you: number; pi: number; n: number }) {
  const row = (label: string, k: number, tone: readonly [string, string, string]) => (
    <div className="flex items-center gap-2">
      <span className="w-20 text-right text-sm font-extrabold text-muted">{label}</span>
      <div className="flex gap-1">
        {Array.from({ length: n }, (_, j) => (
          <motion.span key={j} layout className="block size-3.5 rounded-full" animate={{ scale: j < k ? 1 : 0.7 }}
            style={{ background: j < k ? tone[0] : 'var(--color-line)', boxShadow: j < k ? `0 2px 0 ${tone[1]}` : undefined }} />
        ))}
      </div>
      <b className="num font-display text-lg">{k === Infinity ? '∞' : k}</b>
    </div>
  )
  return (
    <div className="mt-3 grid justify-center gap-1.5 rounded-2xl bg-soft px-3 py-2" aria-label={`You need ${you} more hexes, Pi needs ${pi}`}>
      {row('You need', you, YOU_C)}
      {row('Pi needs', pi, PI_C)}
    </div>
  )
}

/* ---------- How to play ---------- */

type HexTarget = `h${number}`
type HexDemo = { you: number[]; pi: number[]; aiming: number | null; won: boolean; mood: 'think' | 'worried' | 'party' | 'smug' | 'idle' }
type HexStep = HowToStep<HexDemo, HexTarget>
const demo = (you: number[], pi: number[], extra: Partial<HexDemo> = {}): HexDemo => ({ you, pi, aiming: null, won: false, mood: 'idle', ...extra })
/** Three 3-by-3 boards: claim a hex, link your sides (with two ways in, so Pi can't stop it), block Pi. */
const HOWTO: HexStep[] = [
  {
    caption: 'Tap a hexagon to claim it',
    sub: "You're **yellow**, Pi is **purple**. You take turns, and you go first.",
    start: demo([], []),
    frames: [
      { hand: 'h4', ms: 650 }, { tap: true, set: { you: [4] }, ms: 600 }, { hand: null, set: { mood: 'think' }, ms: 500 },
      { set: { aiming: 7 }, ms: 500 }, { set: { aiming: null, pi: [7], mood: 'idle' }, ms: 1600 },
    ],
    still: { you: [4], pi: [7], hand: 'h4' },
  },
  {
    caption: 'Link top to bottom to win',
    sub: 'Any unbroken **yellow chain** from your top side to your bottom side wins.',
    start: demo([4, 6], [7]),
    frames: [
      { set: { mood: 'think' }, ms: 400 }, { set: { aiming: 1 }, ms: 500 }, { set: { aiming: null, pi: [7, 1], mood: 'idle' }, ms: 500 },
      { hand: 'h2', ms: 650 }, { tap: true, set: { you: [4, 6, 2] }, ms: 300 }, { hand: null, set: { won: true, mood: 'party' }, ms: 2300 },
    ],
    still: { you: [4, 6, 2], pi: [7, 1], won: true, mood: 'party' },
  },
  {
    caption: "Block Pi's chain across",
    sub: 'Pi wins with a **purple chain** from left to right. Blocking it builds your own chain: there are no draws.',
    start: demo([2, 7], [3, 4]),
    frames: [
      { set: { mood: 'smug' }, ms: 500 }, { hand: 'h5', ms: 700 }, { tap: true, set: { you: [2, 7, 5], mood: 'worried' }, ms: 500 },
      { hand: null, set: { won: true }, ms: 2200 },
    ],
    still: { you: [2, 7, 5], pi: [3, 4], won: true, mood: 'worried', hand: 'h5' },
  },
]
const toCells = (d: HexDemo) => { const c: Cell[] = new Array(9).fill(0); d.you.forEach(i => (c[i] = YOU)); d.pi.forEach(i => (c[i] = PI)); return c }
function HowBoard(_: HexStep, { demo: d }: Shot<HexDemo, HexTarget>, aim: Aim<HexTarget>, still: boolean) {
  const cells = toCells(d)
  return (
    <div style={{ minHeight: 300 }}>
      <div className="mb-1 flex min-h-8 items-center"><Mascot mood={d.mood} size={44} /></div>
      <div className="mx-auto w-[min(100%,16rem)]">
        <HexBoard n={3} cells={cells} aiming={d.aiming} still={still} chainOf={d.won ? chain(3, cells, YOU) : []} anchor={i => aim(`h${i}`)} />
      </div>
    </div>
  )
}

/* ---------- The page ---------- */

type Look = 'honeycomb' | 'race' | 'bridges'
const LOOKS: { v: Look; label: string }[] = [{ v: 'honeycomb', label: 'Honeycomb' }, { v: 'race', label: 'Race' }, { v: 'bridges', label: 'Bridges' }]
const PI_THINK_MS = 600
const PI_AIM_MS = 420

export default function HexProto() {
  const [look, setLook] = useState<Look>('race')
  const [step, setStep] = useState(0)
  const [top, setTop] = useState(0) // the furthest board unlocked this visit
  const [streak, setStreak] = useState(0)
  const [round, setRound] = useState(0)
  const [howto, setHowto] = useState(true)
  const [champ, setChamp] = useState(false)

  const go = (s: number, c = false) => { setStep(s); setChamp(c); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Hex" back="/lab" sub="A duel against Pi. Link your yellow sides before Pi links its purple sides." action={<HowToBtn onClick={() => setHowto(true)} />} />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={look} onChange={setLook} options={LOOKS} />
      </div>
      <div className="mb-3 flex items-center justify-center gap-1.5" aria-label="Boards">
        {LADDER.map((b, k) => (
          <Chip key={k} on={k === step && !champ} tone="sun" onClick={() => { if (k <= top) go(k) }}>
            <span className={k > top ? 'opacity-40' : ''}>{b.n}×{b.n}</span>
          </Chip>
        ))}
      </div>
      <Duel key={round} step={step} look={look} champ={champ} streak={streak}
        onWin={() => { setStreak(s => s + 1); setTop(t => Math.max(t, Math.min(step + 1, LADDER.length - 1))) }}
        onLose={() => setStreak(0)}
        onNext={() => (step < LADDER.length - 1 ? go(step + 1) : go(step, true))}
        onAgain={() => go(step, champ)} />

      <Moments />

      <AnimatePresence>{howto && <HowTo<HexDemo, HexTarget, HexStep> title="Hex" steps={HOWTO} board={HowBoard} onClose={() => setHowto(false)} />}</AnimatePresence>
    </div>
  )
}

function Duel({ step, look, champ, streak, onWin, onLose, onNext, onAgain }: {
  step: number; look: Look; champ: boolean; streak: number
  onWin: () => void; onLose: () => void; onNext: () => void; onAgain: () => void
}) {
  const board = LADDER[step]
  const n = board.n
  const skill = champ ? { slip: 0, wild: 0 } : board
  const rand = useRef(rng(Date.now() >>> 0)).current
  const [cells, setCells] = useState<Cell[]>(() => new Array(n * n).fill(0))
  const [turn, setTurn] = useState<'you' | 'pi' | 'won' | 'lost'>('you')
  const [aiming, setAiming] = useState<number | null>(null)
  const [moves, setMoves] = useState(0)
  const [pi, react] = usePi('idle')
  const [said, setSaid] = useState(champ ? 'Full strength. No slips this time.' : step === 0 ? 'You go first. Tap any hexagon.' : `${board.name} board. You go first.`)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moves > 0 && (turn === 'you' || turn === 'pi'))

  const you = race(n, cells, YOU), them = race(n, cells, PI)
  const mine = look === 'bridges' ? bridges(n, cells, YOU) : []
  const hot = mine.find(b => b.gaps[1] < 0)?.gaps[0] ?? null
  const done = turn === 'won' || turn === 'lost'

  function piTurn(cur: Cell[]) {
    setTurn('pi'); setSaid('Pi is thinking…')
    later(() => {
      const m = piMove(n, cur, skill, rand)
      setAiming(m); hexSfx.piPlace()
      later(() => {
        const next = cur.slice(); next[m] = PI
        setCells(next); setAiming(null)
        const before = bridges(n, cur, YOU).filter(b => b.gaps[1] < 0).length
        const broke = bridges(n, next, YOU).filter(b => b.gaps[1] < 0).length > before
        if (winner(n, next) === PI) {
          setTurn('lost'); setSaid('Pi linked left to right!'); react('giggle'); sfx.piWins(); buzz(60); onLose(); return
        }
        setTurn('you')
        const left = race(n, next, PI).need
        if (broke && look === 'bridges') { hexSfx.cut(); setSaid('Pi took one gap of your bridge. Take the other one!') }
        else if (left === 1) setSaid('Careful: Pi needs just one more hex.')
        else setSaid('Your move.')
      }, PI_AIM_MS)
    }, PI_THINK_MS)
  }

  function tap(i: number) {
    if (turn !== 'you' || cells[i] !== 0) return
    const next = cells.slice(); next[i] = YOU
    const newBridge = look === 'bridges' && bridges(n, next, YOU).filter(b => b.gaps[1] < 0 ? false : b.a === i || b.b === i).length > 0
    setCells(next); setMoves(m => m + 1); hexSfx.place()
    if (newBridge) later(() => hexSfx.bridge(), 90)
    if (winner(n, next) === YOU) {
      setTurn('won'); setSaid('You linked top to bottom!'); react('party'); onWin()
      later(() => sfx.ripple(chain(n, next, YOU).length), 120)
      later(() => { sfx.win(); blast(0.7) }, 500)
      return
    }
    if (race(n, next, PI).need > race(n, cells, PI).need) react('oops')
    piTurn(next)
  }

  /** Lab only: play both sides to the end to see the finish. */
  function autoplay() {
    let cur = cells.slice()
    while (!winner(n, cur)) {
      const flip = cur.map(v => (v === YOU ? PI : v === PI ? YOU : 0)) as Cell[]
      // Pi's own idea, played from your side by swapping colours and turning the board.
      const t = new Array(n * n).fill(0) as Cell[]
      for (let i = 0; i < n * n; i++) t[(i % n) * n + Math.floor(i / n)] = flip[i]
      const m = piMove(n, t, { slip: 0.2, wild: 0 }, rand)
      cur[(m % n) * n + Math.floor(m / n)] = YOU
      if (winner(n, cur)) break
      cur[piMove(n, cur, skill, rand)] = PI
    }
    cur = cur.slice(); setCells(cur); setMoves(m => m + 1)
    if (winner(n, cur) === YOU) { setTurn('won'); setSaid('You linked top to bottom!'); react('party'); onWin(); sfx.ripple(chain(n, cur, YOU).length); later(() => { sfx.win(); blast(0.7) }, 400) }
    else { setTurn('lost'); setSaid('Pi linked left to right!'); react('giggle'); sfx.piWins(); onLose() }
  }

  const winWho: Who | null = turn === 'won' ? YOU : turn === 'lost' ? PI : null
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot {...pi} mood={turn === 'pi' && pi.mood === 'idle' ? 'think' : pi.mood} size={60} />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
      </div>
      <div className="mt-2 flex justify-center gap-5 text-sm font-extrabold text-muted">
        <span>{champ ? 'Full strength' : `Board ${step + 1} of ${LADDER.length}`}</span>
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
      </div>
      <div className="mt-3">
        <HexBoard n={n} cells={cells} onTap={turn === 'you' ? tap : undefined} aiming={aiming}
          chainOf={winWho ? chain(n, cells, winWho) : []} chainWho={winWho ?? YOU}
          route={look === 'race' && !done ? you.route.filter(i => cells[i] === 0) : []}
          links={done ? [] : mine} hot={done ? null : hot} />
      </div>
      {look === 'race' && !done && <RaceMeter you={you.need} pi={them.need} n={n} />}

      <AnimatePresence>
        {done && (
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
            <Card tone={turn === 'won' ? 'mint' : 'lilac'} className="p-4 text-center">
              <div className="font-display text-2xl font-bold">{turn === 'won' ? 'You beat Pi!' : 'Pi got through'}</div>
              <p className="mt-1 font-semibold">{turn === 'won'
                ? step < LADDER.length - 1 || champ ? `${moves} moves. The next board is one size bigger.` : 'You beat every board. Try Pi at full strength?'
                : 'Tip: two of your hexes with two empty hexes between them can’t be cut. If Pi takes one gap, take the other.'}</p>
              <div className="mt-3 flex gap-3">
                {turn === 'won'
                  ? <Btn tone="sun" className="flex-1" onClick={onNext}>{step < LADDER.length - 1 || champ ? 'Next board' : 'Full strength'}</Btn>
                  : <Btn tone="violet" className="flex-1" onClick={onAgain}>Try again</Btn>}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {!done && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={onAgain}>New board</Btn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={turn !== 'you'} onClick={autoplay}>Lab: play it out</Btn>
        </div>
      )}
    </Card>
  )
}

/** Lab only: hear each proposed sound on its own. */
function Moments() {
  const play: [string, () => void][] = [
    ['Your hex', hexSfx.place], ["Pi's hex", hexSfx.piPlace], ['Bridge', hexSfx.bridge], ['Bridge cut', hexSfx.cut],
    ['Chain lights (ripple)', () => sfx.ripple(5)], ['Pi wins', () => sfx.piWins()],
  ]
  return (
    <Card className="mt-6">
      <div className="mb-2 font-display text-lg font-bold">Lab: sounds</div>
      <p className="mb-3 text-sm font-semibold text-muted">The first four are new and would join sfx when Hex is built. They follow the sound toggle.</p>
      <div className="flex flex-wrap gap-2">{play.map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}</div>
    </Card>
  )
}
