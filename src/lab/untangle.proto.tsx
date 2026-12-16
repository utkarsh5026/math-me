import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'

/**
 * Untangle prototypes (ROADMAP "Next up" row 2, Phase 7): drag the dots until
 * no two lines cross. Some networks can't be untangled; a right "Can't be
 * done" counts the lines against what a flat drawing can hold.
 *
 * Three looks over the same rules:
 * - Bands: candy dots on rubber bands that thin as they stretch, twang on
 *   release, and glow coral where they cross.
 * - Stars: a night sky; crossings throw sparks, and a solve lights up the
 *   constellation line by line.
 * - Yarn: push pins and coloured yarn; each crossing is a little knot that
 *   pops loose when you pull the lines apart.
 *
 * Fake data only: hand-made boards, a local crossing check and a local sound
 * helper. Nothing here writes to storage or awards XP.
 */

type P = { x: number; y: number }
type Edge = readonly [number, number]
type Look = 'bands' | 'stars' | 'yarn'
type Board = {
  id: string; name: string; sub: string; n: number; edges: Edge[]
  /** Can't be done: the reason the reveal counts. */
  cant?: { teams?: number[]; limit: number; formula: string; why: string }
}

// ---------------------------------------------------------------- boards

const ring = (k: number, off = 0): Edge[] => Array.from({ length: k }, (_, i) => [off + i, off + ((i + 1) % k)] as const)
const BOARDS: Board[] = [
  { id: 'prism', name: 'Warm-up', sub: '6 dots', n: 6, edges: [...ring(3), ...ring(3, 3), [0, 3], [1, 4], [2, 5]] },
  { id: 'cube', name: 'Cube', sub: '8 dots', n: 8, edges: [...ring(4), ...ring(4, 4), [0, 4], [1, 5], [2, 6], [3, 7]] },
  {
    id: 'ladder', name: 'Ladder', sub: '10 dots', n: 10,
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 9], [0, 5], [1, 6], [2, 7], [3, 8], [4, 9], [0, 6], [6, 2], [2, 8], [8, 4]],
  },
  {
    id: 'k5', name: 'Five friends', sub: "can't be done", n: 5,
    edges: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]],
    cant: { limit: 9, formula: '3 × 5 − 6 = 9', why: 'A flat drawing with 5 dots has room for at most 9 lines. This one has 10.' },
  },
  {
    id: 'k33', name: 'Houses', sub: "can't be done", n: 6,
    edges: [[0, 3], [0, 4], [0, 5], [1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5]],
    cant: { teams: [0, 0, 0, 1, 1, 1], limit: 8, formula: '2 × 6 − 4 = 8', why: 'Every line joins a sky dot to an orange dot. A flat drawing like that has room for at most 8 lines. This one has 9.' },
  },
]

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** The classic Untangle start: every dot on a circle, in a shuffled order that has crossings. */
function scramble(b: Board, seed: number): P[] {
  const r = rng(seed)
  for (;;) {
    const order = Array.from({ length: b.n }, (_, i) => i)
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    const pos: P[] = Array(b.n)
    order.forEach((v, k) => { const a = (k / b.n) * Math.PI * 2 - Math.PI / 2; pos[v] = { x: 50 + 38 * Math.cos(a), y: 50 + 38 * Math.sin(a) } })
    if (check(b, pos).count >= Math.min(3, b.edges.length - 1)) return pos
  }
}

// ---------------------------------------------------------------- the rule

const orient = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
function cross(a: P, b: P, c: P, d: P): P | null {
  const d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    const t = d1 / (d1 - d2)
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  }
  return null
}
function distToSeg(p: P, a: P, b: P) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
/** A dot this close to a line it isn't on counts as touching it, so a drawing can't pass by hiding a dot on a line. */
const TOUCH = 2.4

type Check = { count: number; points: { at: P; key: string }[]; bad: Set<number>; touching: Set<number> }
function check(b: Board, pos: P[]): Check {
  const points: Check['points'] = [], bad = new Set<number>(), touching = new Set<number>()
  b.edges.forEach(([u, v], i) => {
    for (let j = i + 1; j < b.edges.length; j++) {
      const [s, t] = b.edges[j]
      if (u === s || u === t || v === s || v === t) continue
      const at = cross(pos[u], pos[v], pos[s], pos[t])
      if (at) { points.push({ at, key: `${i}-${j}` }); bad.add(i); bad.add(j) }
    }
    for (let w = 0; w < b.n; w++) if (w !== u && w !== v && distToSeg(pos[w], pos[u], pos[v]) < TOUCH) { touching.add(w); bad.add(i) }
  })
  return { count: points.length + touching.size, points, bad, touching }
}

// ---------------------------------------------------------------- sounds (proposed, local)

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t0)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02)
}
const PENTA = [523, 587, 659, 784, 880, 1046, 1175, 1318]
const snd: Record<Look, { grab(): void; drop(): void; clear(k: number): void; tangle(): void; solve(): void }> = {
  bands: {
    grab() { note(500, 0, 0.06, 'sine', 0.08, 640) },
    /** A rubber band let go: a low triangle that wobbles down. */
    drop() { note(220, 0, 0.16, 'triangle', 0.12, 150); note(330, 0.03, 0.1, 'triangle', 0.05, 260) },
    clear(k) { note(PENTA[Math.min(k, 7)], 0, 0.08, 'triangle', 0.1) },
    tangle() { note(260, 0, 0.05, 'square', 0.04, 200) },
    solve() { [523, 659, 784, 1046].forEach((f, i) => note(f, i * 0.07, 0.18, 'triangle', 0.14)); [1046, 1318, 1568].forEach(f => note(f, 0.32, 0.5, 'triangle', 0.08)) },
  },
  stars: {
    grab() { note(1318, 0, 0.12, 'sine', 0.05) },
    drop() { note(880, 0, 0.25, 'sine', 0.05, 990) },
    /** A bell a step higher for each crossing cleared in one drag. */
    clear(k) { note(PENTA[Math.min(k, 7)] * 2, 0, 0.35, 'sine', 0.07) },
    tangle() { note(2093, 0, 0.04, 'sine', 0.03) },
    solve() { PENTA.forEach((f, i) => note(f * 2, i * 0.06, 0.5, 'sine', 0.06)) },
  },
  yarn: {
    grab() { note(300, 0, 0.05, 'triangle', 0.08) },
    drop() { note(180, 0, 0.08, 'sine', 0.12, 120); note(1200, 0.02, 0.03, 'triangle', 0.04) },
    /** A knot pops loose: a quick rising pop. */
    clear(k) { note(400 + k * 60, 0, 0.07, 'sine', 0.12, 900 + k * 80) },
    tangle() { note(160, 0, 0.06, 'triangle', 0.06) },
    solve() { [392, 494, 587, 784].forEach((f, i) => note(f, i * 0.08, 0.2, 'triangle', 0.12)); note(784, 0.34, 0.6, 'sine', 0.08) },
  },
}
/** The reveal's count: one tick per line, rising, and a low thud on the line past the limit. */
function tick(i: number, over: boolean) { if (over) { note(150, 0, 0.3, 'square', 0.08); note(110, 0.1, 0.35, 'square', 0.07) } else note(392 * Math.pow(2, (i * 2) / 12), 0, 0.07, 'triangle', 0.09) }

// ---------------------------------------------------------------- shared play state

type Phase = 'play' | 'solved' | 'reveal' | 'wrong'

function usePlay(board: Board, look: Look, seed: number) {
  const [pos, setPos] = useState(() => scramble(board, seed))
  const [drag, setDrag] = useState<number | null>(null)
  const [drags, setDrags] = useState(0)
  const [phase, setPhase] = useState<Phase>('play')
  const [claimed, setClaimed] = useState(false)
  const [revealed, setRevealed] = useState(0)
  /** Where the last drop was, for the twang. */
  const [twang, setTwang] = useState<{ v: number; n: number } | null>(null)
  const chk = useMemo(() => check(board, pos), [board, pos])
  const last = useRef(chk.count), cleared = useRef(0)
  const [pi, react] = usePi('think')

  useEffect(() => {
    if (drag === null) { last.current = chk.count; return }
    if (chk.count < last.current) { snd[look].clear(cleared.current++) } else if (chk.count > last.current) snd[look].tangle()
    last.current = chk.count
  }, [chk.count, drag, look])

  const grab = (v: number) => { if (phase === 'reveal' || phase === 'solved') return; setDrag(v); cleared.current = 0; snd[look].grab() }
  const move = (p: P) => { if (drag === null) return; setPos(ps => ps.map((q, i) => (i === drag ? { x: Math.max(4, Math.min(96, p.x)), y: Math.max(4, Math.min(96, p.y)) } : q))) }
  const drop = () => {
    if (drag === null) return
    const v = drag
    setDrag(null); setDrags(d => d + 1); setTwang(t => ({ v, n: (t?.n ?? 0) + 1 })); snd[look].drop()
    if (chk.count === 0 && !board.cant) solve()
  }
  const nudge = (v: number, dx: number, dy: number) => {
    if (phase === 'reveal' || phase === 'solved') return
    const next = pos.map((q, i) => (i === v ? { x: Math.max(4, Math.min(96, q.x + dx)), y: Math.max(4, Math.min(96, q.y + dy)) } : q))
    setPos(next); setDrags(d => d + 1)
    if (check(board, next).count === 0 && !board.cant) solve()
  }
  const solve = () => { setPhase('solved'); snd[look].solve(); react('party'); blast(0.8) }
  const claim = () => {
    setClaimed(true)
    if (!board.cant) { setPhase('wrong'); react('oops'); note(180, 0, 0.18, 'square', 0.08); return }
    setPhase('reveal'); react('aha'); setRevealed(0)
  }
  // The reveal counts the lines one by one.
  useEffect(() => {
    if (phase !== 'reveal' || !board.cant) return
    if (revealed > board.edges.length) return
    const t = window.setTimeout(() => {
      if (revealed > 0) tick(revealed - 1, revealed > board.cant!.limit)
      if (revealed === board.edges.length) { react('proud'); blast(0.6) }
      setRevealed(r => r + 1)
    }, revealed === 0 ? (board.cant.teams ? 900 : 300) : 220)
    return () => clearTimeout(t)
  }, [phase, revealed, board, react])

  return { pos, drag, drags, phase, setPhase, claimed, revealed, twang, chk, pi, grab, move, drop, nudge, claim, solve }
}
type Play = ReturnType<typeof usePlay>

/** Pointer and keyboard handling for the board's SVG (viewBox 0..100). */
function useSvgDrag(play: Play) {
  const ref = useRef<SVGSVGElement>(null)
  const toP = (e: { clientX: number; clientY: number }): P => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }
  const svgProps = {
    ref, viewBox: '0 0 100 100', className: 'block w-full touch-none select-none',
    onPointerMove: (e: PointerEvent) => play.move(toP(e)),
    onPointerUp: play.drop, onPointerCancel: play.drop,
  }
  const dotProps = (v: number) => ({
    tabIndex: 0, role: 'button', 'aria-label': `Dot ${v + 1}. Drag, or use the arrow keys.`,
    onPointerDown: (e: PointerEvent) => { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); play.grab(v) },
    onPointerUp: play.drop,
    onKeyDown: (e: KeyboardEvent) => {
      const k: Record<string, [number, number]> = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }
      if (k[e.key]) { e.preventDefault(); play.nudge(v, ...k[e.key]) }
    },
    style: { cursor: play.drag === v ? 'grabbing' : 'grab', outline: 'none' },
  })
  return { svgProps, dotProps }
}

/** A short wobble after a drop, for the lines on the dot that was let go. Off with reduced motion. */
function useWobble(twang: Play['twang']) {
  const reduce = useReducedMotion()
  const [t, setT] = useState(1)
  useEffect(() => {
    if (!twang || reduce) return
    const t0 = performance.now(); let id = 0
    const step = () => { const e = (performance.now() - t0) / 1000; setT(e); if (e < 0.5) id = requestAnimationFrame(step) }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [twang, reduce])
  /** Sideways offset of an edge's middle, in board units. */
  return (e: Edge) => (twang && !reduce && t < 0.5 && (e[0] === twang.v || e[1] === twang.v) ? 3.2 * Math.exp(-t / 0.12) * Math.sin(t * 42) : 0)
}
function bent(a: P, b: P, off: number) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1
  return `M${a.x} ${a.y} Q${mx - (dy / l) * off * 2} ${my + (dx / l) * off * 2} ${b.x} ${b.y}`
}
const len = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)

// ---------------------------------------------------------------- look A: Bands

const CANDY: Tone[] = ['violet', 'mint', 'sun', 'pink', 'sky', 'orange', 'lime', 'lilac', 'coral', 'violet']

function BandsBoard({ board, play }: { board: Board; play: Play }) {
  const { svgProps, dotProps } = useSvgDrag(play)
  const wob = useWobble(play.twang)
  const reduce = useReducedMotion()
  const { pos, chk, phase, revealed } = play
  const done = phase === 'solved'
  return (
    <div className="rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
      <svg {...svgProps}>
        {board.edges.map((e, i) => {
          const a = pos[e[0]], b = pos[e[1]]
          // Bands thin as they stretch: 2.6 at rest length, down to 1.1.
          const w = Math.max(1.1, Math.min(2.6, 2.6 * (22 / Math.max(len(a, b), 1))))
          const counted = phase === 'reveal' && i < revealed
          const over = counted && board.cant && i >= board.cant.limit
          const col = done ? 'var(--color-mint)' : over ? 'var(--color-coral)' : counted ? 'var(--color-sun)' : chk.bad.has(i) ? 'var(--color-coral)' : 'var(--color-lilac-d)'
          return <path key={i} d={bent(a, b, wob(e))} fill="none" stroke={col} strokeWidth={counted ? 2.8 : w} strokeLinecap="round" style={{ transition: 'stroke 160ms' }} />
        })}
        {phase !== 'reveal' && !done && chk.points.map(p => (
          <g key={p.key} transform={`translate(${p.at.x} ${p.at.y})`}>
            <motion.circle r={2.6} fill="none" stroke="var(--color-coral)" strokeWidth={0.8}
              initial={{ scale: 0.4, opacity: 0 }} animate={reduce ? { scale: 1, opacity: 0.9 } : { scale: [1, 1.35, 1], opacity: [0.9, 0.5, 0.9] }}
              transition={reduce ? { duration: 0 } : { duration: 1.1, repeat: Infinity }} />
            <circle r={1.1} fill="var(--color-coral)" />
          </g>
        ))}
        {pos.map((p, v) => {
          const tone: Tone = board.cant?.teams && phase === 'reveal' ? (board.cant.teams[v] ? 'orange' : 'sky') : CANDY[v % CANDY.length]
          const [face, side] = PALETTE[tone]
          const held = play.drag === v
          return (
            <motion.g key={v} {...dotProps(v)} animate={{ scale: held ? 1.25 : 1 }} transition={{ type: 'spring', stiffness: 600, damping: 20, delay: done && !reduce ? v * 0.04 : 0 }}
              style={{ ...dotProps(v).style, transformOrigin: `${p.x}px ${p.y}px`, transformBox: 'view-box' }}>
              <circle cx={p.x} cy={p.y + 1.1} r={4.2} fill={side} />
              <circle cx={p.x} cy={p.y} r={4.2} fill={face} stroke={chk.touching.has(v) && !done ? 'var(--color-coral)' : 'none'} strokeWidth={1} />
              <circle cx={p.x - 1.3} cy={p.y - 1.4} r={1.1} fill="#fff" opacity={0.55} />
            </motion.g>
          )
        })}
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------- look B: Stars

function StarsBoard({ board, play }: { board: Board; play: Play }) {
  const { svgProps, dotProps } = useSvgDrag(play)
  const reduce = useReducedMotion()
  const { pos, chk, phase, revealed } = play
  const done = phase === 'solved'
  const bg = useMemo(() => { const r = rng(7); return Array.from({ length: 40 }, () => ({ x: r() * 100, y: r() * 100, s: 0.15 + r() * 0.35, d: r() * 3 })) }, [])
  return (
    <div className="overflow-hidden rounded-3xl p-2 shadow-[0_5px_0_#140c3a]" style={{ background: 'radial-gradient(circle at 30% 20%, #3b2a8f, #1d1450 70%)' }}>
      <svg {...svgProps}>
        {bg.map((s, i) => (
          <motion.circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#fff" animate={reduce ? undefined : { opacity: [0.2, 0.8, 0.2] }} transition={{ duration: 2.5, repeat: Infinity, delay: s.d }} opacity={0.4} />
        ))}
        {board.edges.map((e, i) => {
          const a = pos[e[0]], b = pos[e[1]]
          const counted = phase === 'reveal' && i < revealed
          const over = counted && board.cant && i >= board.cant.limit
          const col = over ? '#ff6b6b' : counted || done ? '#ffc83d' : chk.bad.has(i) ? '#c9b8ff' : '#6fd3ff'
          return (
            <motion.line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeLinecap="round"
              strokeWidth={done || counted ? 1.1 : 0.7} opacity={chk.bad.has(i) && !done ? 0.55 : 0.95}
              initial={false} animate={done && !reduce ? { pathLength: [0, 1] } : { pathLength: 1 }} transition={{ duration: 0.35, delay: done ? i * 0.06 : 0 }}
              style={{ filter: done || counted ? 'drop-shadow(0 0 1.2px #ffc83d)' : undefined }} />
          )
        })}
        {phase !== 'reveal' && !done && chk.points.map(p => (
          <motion.path key={p.key} d="M0 -2.4 L0.5 -0.5 L2.4 0 L0.5 0.5 L0 2.4 L-0.5 0.5 L-2.4 0 L-0.5 -0.5 Z" fill="#fff"
            transform={`translate(${p.at.x} ${p.at.y})`}
            animate={reduce ? undefined : { rotate: [0, 90], scale: [0.7, 1.15, 0.7] }} transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
        ))}
        {pos.map((p, v) => {
          const team = board.cant?.teams && phase === 'reveal' ? board.cant.teams[v] : null
          const col = team === 1 ? '#ffa76b' : team === 0 ? '#6fd3ff' : '#ffe9a6'
          const held = play.drag === v
          return (
            <g key={v} {...dotProps(v)}>
              <circle cx={p.x} cy={p.y} r={held ? 7 : 5} fill={col} opacity={0.18} style={{ transition: 'r 120ms' }} />
              <circle cx={p.x} cy={p.y} r={held ? 3.4 : 2.8} fill={col} stroke={chk.touching.has(v) && !done ? '#ff6b6b' : 'none'} strokeWidth={0.8} style={{ transition: 'r 120ms', filter: 'drop-shadow(0 0 1.5px #fff6)' }} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------- look C: Yarn

const YARN = ['#ff6b6b', '#7b61ff', '#22c493', '#2a9fd6', '#d6702e', '#d65a8a']

function YarnBoard({ board, play }: { board: Board; play: Play }) {
  const { svgProps, dotProps } = useSvgDrag(play)
  const wob = useWobble(play.twang)
  const reduce = useReducedMotion()
  const { pos, chk, phase, revealed } = play
  const done = phase === 'solved'
  return (
    <div className="rounded-3xl p-2 shadow-[0_5px_0_#c98a4b]" style={{ background: 'repeating-radial-gradient(circle at 20% 30%, #f3c98f 0 2px, #eab879 2px 5px)' }}>
      <svg {...svgProps}>
        {board.edges.map((e, i) => {
          const a = pos[e[0]], b = pos[e[1]], d = bent(a, b, wob(e))
          const counted = phase === 'reveal' && i < revealed
          const over = counted && board.cant && i >= board.cant.limit
          const col = over ? '#ff6b6b' : YARN[i % YARN.length]
          return (
            <g key={i} opacity={phase === 'reveal' && !counted ? 0.35 : 1}>
              <path d={d} fill="none" stroke="#0003" strokeWidth={2.2} strokeLinecap="round" transform="translate(0.5 0.9)" />
              <path d={d} fill="none" stroke={col} strokeWidth={2} strokeLinecap="round" />
              {/* The twist of the yarn. */}
              <path d={d} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="0.6 1.4" strokeLinecap="butt" />
            </g>
          )
        })}
        <AnimatePresence>
          {phase !== 'reveal' && !done && chk.points.map(p => (
            <motion.g key={p.key} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={reduce ? { opacity: 0 } : { scale: 1.8, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
              <circle cx={p.at.x} cy={p.at.y} r={2.2} fill="#5c2400" />
              <path d={`M${p.at.x - 1.3} ${p.at.y - 0.4} q1.3 -1.6 2.6 0 q-1.3 1.6 -2.6 0`} fill="none" stroke="#ffc83d" strokeWidth={0.6} />
            </motion.g>
          ))}
        </AnimatePresence>
        {pos.map((p, v) => {
          const team = board.cant?.teams && phase === 'reveal' ? board.cant.teams[v] : null
          const head = team === 1 ? '#ffa76b' : team === 0 ? '#6fd3ff' : '#ff8fb8'
          const held = play.drag === v
          return (
            <g key={v} {...dotProps(v)}>
              <ellipse cx={p.x + (held ? 2.2 : 0.9)} cy={p.y + (held ? 3.2 : 1.5)} rx={3.4} ry={2.4} fill="#0003" />
              <circle cx={p.x} cy={p.y - (held ? 1.5 : 0)} r={3.6} fill={head} stroke={chk.touching.has(v) && !done ? '#c22f2f' : '#0002'} strokeWidth={0.8} />
              <circle cx={p.x - 1.1} cy={p.y - 1.2 - (held ? 1.5 : 0)} r={0.9} fill="#fff" opacity={0.6} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------- the page

const LOOKS: { v: Look; label: string }[] = [{ v: 'bands', label: 'Bands' }, { v: 'stars', label: 'Stars' }, { v: 'yarn', label: 'Yarn' }]
const BOARD_VIEW: Record<Look, typeof BandsBoard> = { bands: BandsBoard, stars: StarsBoard, yarn: YarnBoard }
const WORDS: Record<Look, { bad: (n: number) => string; done: string }> = {
  bands: { bad: n => `${n} crossing${n === 1 ? '' : 's'}`, done: 'Untangled!' },
  stars: { bad: n => `${n} spark${n === 1 ? '' : 's'}`, done: 'A clear constellation' },
  yarn: { bad: n => `${n} knot${n === 1 ? '' : 's'}`, done: 'All the knots are out' },
}

export default function UntangleProto() {
  const [look, setLook] = useState<Look>('bands')
  const [bi, setBi] = useState(0)
  const [seed, setSeed] = useState(1)
  const board = BOARDS[bi]
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Untangle" sub="Drag the dots until no lines cross." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {BOARDS.map((b, i) => <Chip key={b.id} on={i === bi} tone={b.cant ? 'coral' : 'sky'} onClick={() => { setBi(i); setSeed(s => s + 1) }}>{b.name}</Chip>)}
      </div>
      <Game key={`${look}:${board.id}:${seed}`} look={look} board={board} seed={seed} onNew={() => setSeed(s => s + 1)} />
      <Notes />
    </div>
  )
}

function Game({ look, board, seed, onNew }: { look: Look; board: Board; seed: number; onNew: () => void }) {
  const play = usePlay(board, look, seed)
  const View = BOARD_VIEW[look]
  const { phase, chk } = play
  const w = WORDS[look]
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <Mascot size={64} {...play.pi} />
        <div className="min-w-0 flex-1 font-display text-lg font-bold">
          <AnimatePresence mode="wait">
            <motion.div key={phase === 'play' ? `p${chk.count === 0}` : phase} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.15 }}>
              {phase === 'solved' ? w.done
                : phase === 'reveal' ? 'Count the lines with me…'
                : phase === 'wrong' ? <span className="text-bad">It can be done. Max 2 stars now.</span>
                : chk.count === 0 ? (board.cant ? 'Hmm, still one crossing somewhere?' : 'Let go to check!')
                : <span><span className="num">{w.bad(chk.count)}</span> left</span>}
            </motion.div>
          </AnimatePresence>
          <div className="text-sm font-semibold text-muted">{board.sub} · {board.edges.length} lines · {play.drags} drag{play.drags === 1 ? '' : 's'}</div>
        </div>
      </div>
      <View board={board} play={play} />
      {phase === 'reveal' && board.cant && <Reveal board={board} n={play.revealed} />}
      <div className="mt-5 flex gap-3">
        <CantBtn className="flex-1" disabled={play.claimed || phase === 'solved'} onClick={play.claim} />
        <Btn tone="white" depth={5} className="flex-1 text-base" onClick={onNew}>New start</Btn>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
        <span className="self-center font-bold text-muted">Try the moments:</span>
        <Chip on={false} onClick={() => play.solve()}>Solve</Chip>
        <Chip on={false} onClick={() => snd[look].clear(2)}>Crossing cleared</Chip>
        <Chip on={false} onClick={() => snd[look].tangle()}>New crossing</Chip>
        <Chip on={false} onClick={() => snd[look].drop()}>Let go</Chip>
      </div>
    </div>
  )
}

function Reveal({ board, n }: { board: Board; n: number }) {
  const c = board.cant!
  const shown = Math.min(n, board.edges.length)
  const finished = n > board.edges.length
  return (
    <Card className="mt-4">
      {c.teams && <p className="mb-2 font-semibold text-body">Every line joins a <b className="text-sky-d">sky</b> dot to an <b className="text-orange-d">orange</b> dot.</p>}
      <div className="flex flex-wrap gap-1.5">
        {board.edges.map((_, i) => (
          <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: i < shown ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
            className={`num grid h-8 w-8 place-items-center rounded-xl font-bold ${i >= c.limit ? 'bg-coral text-white' : 'bg-sun text-deep'}`}>{i + 1}</motion.span>
        ))}
      </div>
      <div className="mt-3 font-display text-lg font-bold">At most {c.formula} lines fit flat.</div>
      <AnimatePresence>{finished && <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-1 font-semibold text-body">{c.why}</motion.p>}</AnimatePresence>
    </Card>
  )
}

function Notes() {
  const row = (a: ReactNode, b: ReactNode) => <li className="grid grid-cols-[6.5rem_1fr] gap-2"><b>{a}</b><span>{b}</span></li>
  return (
    <Card className="mt-6 text-sm">
      <div className="mb-2 font-display text-lg font-bold">What to look for</div>
      <ul className="grid gap-1.5 font-semibold text-body">
        {row('Bands', 'Candy dots on rubber bands. Bands thin as they stretch and wobble when let go; crossings pulse coral.')}
        {row('Stars', 'A night sky. Crossings throw spinning sparks; a solve draws the constellation in gold, line by line.')}
        {row('Yarn', 'Push pins and coloured yarn on a cork board. Each crossing is a knot that pops loose when you pull the lines apart.')}
        {row("Can't be done", 'Try it on Five friends or Houses: Pi counts the lines against the most a flat drawing can hold. On a board that can be done it costs a star.')}
        {row('Touching', 'A dot resting on a line it isn’t part of counts as a crossing (ringed), so nobody can hide a dot on a line.')}
        {row('Keyboard', 'Tab to a dot, arrow keys move it.')}
      </ul>
    </Card>
  )
}
