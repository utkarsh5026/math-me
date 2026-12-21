import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'

/**
 * Kaleidoscope prototype (/lab/kaleidoscope). Throwaway: fake boards, no storage, no XP.
 *
 * The idea: one small tile sits in one of the 8 wedges of a board. Lay mirrors
 * (| — ╲ ╱) and turn pins (¼, ½) on the board and the tile is copied by every
 * move they make together, again and again, the way a real kaleidoscope's
 * mirrors multiply a few beads. Rebuild the target pattern with as few pieces
 * as possible (par).
 *
 * The maths: the pieces generate a subgroup of the square's 8 symmetries (the
 * dihedral group D4). Each symmetry sends the tile's wedge to a different
 * wedge, so the pattern on the board is exactly the group the pieces make.
 * Mirrors flip the tile's handedness and turns never do, which is the reason a
 * board can be impossible: a target with no flipped copies can't use a mirror.
 *
 * Three looks share one engine: Stained glass, Paper cut, Scope.
 */

// ---------------------------------------------------------------- engine

/** A 2×2 matrix [a, b, c, d] sending (x, y) to (a·x + b·y, c·x + d·y), in screen coordinates (y down). */
type M = readonly [number, number, number, number]
type Kind = 'v' | 'h' | 'd' | 'a' | 'q' | 'half'

const PIECES: Record<Kind, { m: M; mirror: boolean; angle: number; label: string; name: string }> = {
  v: { m: [-1, 0, 0, 1], mirror: true, angle: 90, label: '|', name: 'Up-down mirror' },
  h: { m: [1, 0, 0, -1], mirror: true, angle: 0, label: '—', name: 'Side mirror' },
  d: { m: [0, 1, 1, 0], mirror: true, angle: 45, label: '╲', name: 'Slant mirror ╲' },
  a: { m: [0, -1, -1, 0], mirror: true, angle: -45, label: '╱', name: 'Slant mirror ╱' },
  q: { m: [0, -1, 1, 0], mirror: false, angle: 90, label: '¼', name: 'Quarter turn' },
  half: { m: [-1, 0, 0, -1], mirror: false, angle: 180, label: '½', name: 'Half turn' },
}
const ALL: Kind[] = ['v', 'h', 'd', 'a', 'q', 'half']
const ID: M = [1, 0, 0, 1]

const mul = (x: M, y: M): M => [x[0] * y[0] + x[1] * y[2], x[0] * y[1] + x[1] * y[3], x[2] * y[0] + x[3] * y[2], x[2] * y[1] + x[3] * y[3]]
const keyOf = (m: M) => m.join(',')
const det = (m: M) => m[0] * m[3] - m[1] * m[2]
const svgM = (m: M) => `matrix(${m[0]} ${m[2]} ${m[1]} ${m[3]} 0 0)`
/** The mirror whose reflection a matrix is, if it is one. */
const AXIS: Record<string, Kind> = Object.fromEntries((['v', 'h', 'd', 'a'] as Kind[]).map(k => [keyOf(PIECES[k].m), k]))

/** One copy of the tile: the symmetry that made it, and how it got there (from parent, by piece gen). */
interface Copy { key: string; m: M; parent: M; gen: Kind | null; depth: number }

/** Every copy the pieces make together: the closure of the group they generate, found breadth first. */
function closure(kinds: Kind[]): Copy[] {
  const out: Copy[] = [{ key: keyOf(ID), m: ID, parent: ID, gen: null, depth: 0 }]
  const seen = new Set([out[0].key])
  for (let i = 0; i < out.length; i++) for (const k of kinds) {
    const m = mul(PIECES[k].m, out[i].m)
    if (!seen.has(keyOf(m))) { seen.add(keyOf(m)); out.push({ key: keyOf(m), m, parent: out[i].m, gen: k, depth: out[i].depth + 1 }) }
  }
  return out
}
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(k => b.has(k))

/** Fewest tray pieces that make exactly the target, or null when no set of them can (an exact search over the tray). */
function parOf(target: Set<string>, tray: Kind[]): number | null {
  let best: number | null = null
  for (let mask = 0; mask < 1 << tray.length; mask++) {
    const pick = tray.filter((_, i) => mask >> i & 1)
    if (best !== null && pick.length >= best) continue
    if (sameSet(new Set(closure(pick).map(c => c.key)), target)) best = pick.length
  }
  return best
}

// ---------------------------------------------------------------- fake boards

interface Board { name: string; target: Kind[]; tray: Kind[]; placed: Kind[]; why?: string }
const PRESETS: Record<string, Board> = {
  start: { name: 'Fresh board', target: ['v', 'h'], tray: ALL, placed: [] },
  one: { name: 'One mirror', target: ['v', 'h'], tray: ALL, placed: ['v'] },
  over: { name: 'Too many', target: ['v', 'h'], tray: ALL, placed: ['v', 'd'] },
  solved: { name: 'Solve it', target: ['v', 'h'], tray: ALL, placed: ['v', 'h'] },
  spin: { name: 'Pinwheel', target: ['q'], tray: ALL, placed: ['q'] },
  full: { name: 'All eight', target: ['v', 'd'], tray: ALL, placed: [] },
  cant: {
    name: "Can't be done", target: ['q'], tray: ['v', 'h', 'half'], placed: [],
    why: 'Every mirror flips the tile, and this pinwheel has no flipped copies, so no mirror can be in it. That leaves the half turn, which makes 2 copies, not 4.',
  },
}

// ---------------------------------------------------------------- sounds (local helper, same style as sound.ts)

let ctx: AudioContext | null = null
const soundOn = () => { try { return !!getData().sound } catch { return false } }
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!soundOn()) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** A short burst of filtered noise: paper folding and snipping. Still synthesized, no audio files. */
function noise(start: number, dur: number, freq: number, q: number, vol: number, to?: number) {
  if (!soundOn()) return
  const c = (ctx ??= new AudioContext())
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  src.buffer = buf; f.type = 'bandpass'; f.Q.value = q
  f.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) f.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + dur * 0.3)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  src.connect(f).connect(g).connect(c.destination)
  src.start(c.currentTime + start)
}
const bell = (f: number, t: number, v: number) => { tone(f, t, 0.7, 'sine', v); tone(f * 2.76, t, 0.25, 'sine', v * 0.3); tone(f * 5.4, t, 0.1, 'sine', v * 0.1) }
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2]

interface Sounds {
  place(k: Kind): void
  remove(): void
  /** The i-th new copy landing: they climb a scale, so a big pattern sounds big. */
  copy(i: number): void
  match(): void
  /** Copies the target doesn't have, or a wrong "Can't be done". */
  extra(): void
}

// ---------------------------------------------------------------- looks

interface Look {
  id: 'glass' | 'paper' | 'scope'
  label: string
  blurb: string
  bg: string
  side: string
  /** Fill of an empty wedge, and the lines between wedges. */
  cell: string
  line: string
  lineW: number
  /** Leaf, dot and diamond of the tile. */
  tile: [string, string, string]
  tileEdge?: string
  mirror: string
  ink: string
  bad: string
  round?: boolean
  glow?: boolean
  sounds: Sounds
}

const LOOKS: Look[] = [
  {
    id: 'glass', label: 'Stained glass',
    blurb: 'A church window in candy colours: jewel glass held in dark lead. A mirror lands as a bright glint across the window and each new pane rings like a little glass bell, climbing a scale. A match rings a full chord of bells.',
    bg: '#2a1f5c', side: '#14102b', cell: 'rgba(201,184,255,.16)', line: '#14102b', lineW: 0.035,
    tile: ['#ff8fb8', '#ffc83d', '#6fd3ff'], tileEdge: '#14102b', mirror: '#ffffff', ink: '#f1ecff', bad: '#ff6b6b',
    sounds: {
      place: k => PIECES[k].mirror ? bell(1568, 0, 0.08) : (bell(1175, 0, 0.07), bell(1568, 0.09, 0.06)),
      remove: () => tone(900, 0, 0.15, 'sine', 0.06, 500),
      copy: i => bell(1047 * PENTA[i % 8], 0, 0.05),
      match: () => [1047, 1319, 1568, 2093].forEach((f, i) => bell(f, i * 0.06, 0.06)),
      extra: () => { tone(330, 0, 0.25, 'triangle', 0.08); tone(349, 0, 0.25, 'triangle', 0.08) },
    },
  },
  {
    id: 'paper', label: 'Paper cut',
    blurb: 'The paper snowflake you make by folding and cutting. Mirrors are fold lines, and a copy folds over the crease like paper with a soft swish. Copies pluck softly; a match is a little marimba chord.',
    bg: '#6fd3ff', side: '#2a9fd6', cell: 'transparent', line: 'rgba(255,255,255,.55)', lineW: 0.014,
    tile: ['var(--color-bg)', 'var(--color-bg)', 'var(--color-bg)'], mirror: '#2a1f5c', ink: '#063a52', bad: '#ff6b6b',
    sounds: {
      place: k => PIECES[k].mirror ? noise(0, 0.2, 2200, 0.7, 0.18, 4000) : noise(0, 0.3, 1200, 0.9, 0.14, 3000),
      remove: () => { noise(0, 0.05, 5000, 2, 0.14); noise(0.07, 0.05, 5500, 2, 0.12) },
      copy: i => tone(523 * PENTA[i % 8], 0, 0.14, 'triangle', 0.08),
      match: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.3, 'triangle', 0.1)),
      extra: () => tone(220, 0, 0.18, 'triangle', 0.1, 170),
    },
  },
  {
    id: 'scope', label: 'Scope',
    blurb: 'Looking down a real kaleidoscope: a round eyepiece, glowing beads on black, silver mirror strips. Beads rattle when you lay a piece, a turn whooshes, copies twinkle in, and a match is a sparkling run of notes.',
    bg: '#14102b', side: '#4a2fc4', cell: 'rgba(123,97,255,.08)', line: 'rgba(201,184,255,.18)', lineW: 0.01,
    tile: ['#b8f28c', '#ff8fb8', '#6fd3ff'], mirror: '#e8e4ff', ink: '#f1ecff', bad: '#ff6b6b', round: true, glow: true,
    sounds: {
      place: k => {
        if (!PIECES[k].mirror) tone(300, 0, 0.3, 'sine', 0.06, 900)
        for (let i = 0; i < 5; i++) tone(2000 + Math.random() * 1500, Math.random() * 0.15, 0.015, 'triangle', 0.05)
      },
      remove: () => tone(1200, 0, 0.15, 'sine', 0.05, 500),
      copy: i => { tone(1319 * PENTA[i % 8], 0, 0.1, 'sine', 0.05); tone(1319 * PENTA[i % 8] * 1.005, 0, 0.1, 'sine', 0.03) },
      match: () => [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => { tone(f, i * 0.05, 0.3, 'sine', 0.06); tone(f * 1.006, i * 0.05, 0.3, 'sine', 0.03) }),
      extra: () => { tone(392, 0, 0.3, 'sine', 0.07, 370); tone(415, 0, 0.3, 'sine', 0.06, 392) },
    },
  },
]

// ---------------------------------------------------------------- drawing

/** The tile's own wedge: from the centre, between the right-hand axis and the ╲ diagonal. */
const WEDGE = [[0, 0], [1, 0], [1, 1]] as const
const wedgePts = (m: M) => WEDGE.map(([x, y]) => `${m[0] * x + m[1] * y},${m[2] * x + m[3] * y}`).join(' ')

/** The tile: a leaf, a dot and a diamond, placed so it has a clear left and right hand (it never looks like its own mirror image). */
function Tile({ look, ghost }: { look: Look; ghost?: boolean }) {
  const [a, b, c] = look.tile
  const p = ghost ? { fill: 'none', stroke: look.ink, strokeWidth: 0.02, strokeDasharray: '0.04 0.03', opacity: 0.55 } : { stroke: look.tileEdge ?? 'none', strokeWidth: 0.025 }
  return <g filter={look.glow && !ghost ? 'url(#kglow)' : undefined}>
    <path d="M 0.26 0.07 Q 0.55 0.0 0.84 0.1 Q 0.56 0.27 0.26 0.07 Z" fill={a} {...p} />
    <circle cx={0.88} cy={0.5} r={0.09} fill={b} {...p} />
    <path d="M 0.56 0.36 L 0.7 0.42 L 0.66 0.6 L 0.52 0.48 Z" fill={c} {...p} />
  </g>
}

/** rAF progress from 0 to 1 that starts after a delay; −1 before it starts. Only read on mount. */
function useTween(on: boolean, delay: number, dur: number) {
  const [p, setP] = useState(on ? -1 : 1)
  useEffect(() => {
    if (!on) return
    let raf = 0
    const t0 = performance.now() + delay * 1000
    const loop = (now: number) => { const x = (now - t0) / (dur * 1000); setP(x < 0 ? -1 : Math.min(1, x)); if (x < 1) raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return p
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** One copy arriving: it folds over its mirror from the copy it was made from, or swings round the centre for a turn. */
function CopyArt({ c, look, fresh, delay, reduce }: { c: Copy; look: Look; fresh: boolean; delay: number; reduce: boolean }) {
  const p = useTween(fresh && !reduce && !!c.gen, delay, 0.34)
  const fade = useTween(fresh && reduce, delay, 0.2)
  if (p < 0 || fade < 0) return null
  let transform = svgM(c.m)
  if (p < 1 && c.gen) {
    const pc = PIECES[c.gen], e = ease(p)
    transform = pc.mirror
      ? `rotate(${pc.angle}) scale(1 ${1 - 2 * e}) rotate(${-pc.angle}) ${svgM(c.parent)}`
      : `rotate(${pc.angle * e}) ${svgM(c.parent)}`
  }
  return <g transform={transform} opacity={reduce ? fade : 1}><Tile look={look} /></g>
}

function PieceIcon({ k, color, size = 1 }: { k: Kind; color: string; size?: number }) {
  const pc = PIECES[k]
  if (pc.mirror) {
    const r = (pc.angle * Math.PI) / 180, L = k === 'd' || k === 'a' ? 1.42 : 1.06
    return <line x1={-L * Math.cos(r) * size} y1={-L * Math.sin(r) * size} x2={L * Math.cos(r) * size} y2={L * Math.sin(r) * size} stroke={color} strokeWidth={0.06 * size} strokeLinecap="round" />
  }
  const R = 0.2 * size, end = k === 'q' ? 90 : 180, er = (end * Math.PI) / 180
  return <g>
    <path d={`M ${R} 0 A ${R} ${R} 0 0 1 ${R * Math.cos(er)} ${R * Math.sin(er)}`} fill="none" stroke={color} strokeWidth={0.05 * size} strokeLinecap="round" />
    <path d={`M ${R * Math.cos(er) + 0.07 * size} ${R * Math.sin(er) - 0.04 * size} L ${R * Math.cos(er)} ${R * Math.sin(er)} L ${R * Math.cos(er) + 0.02 * size} ${R * Math.sin(er) + 0.09 * size}`}
      fill="none" stroke={color} strokeWidth={0.05 * size} strokeLinecap="round" strokeLinejoin="round" />
    <circle r={0.05 * size} fill={color} />
  </g>
}

/** The board: wedge grid, copies, missing copies as dashed ghosts, extra copies over a red wedge, laid pieces, and the reveal. */
function BoardArt({ look, copies, target, placed, fresh, delays, reveal, mini }: {
  look: Look; copies: Copy[]; target: Copy[]; placed: Kind[]; fresh: Set<string>; delays: Map<string, number>; reveal: boolean; mini?: boolean
}) {
  const reduce = !!useReducedMotion()
  const tKeys = new Set(target.map(c => c.key)), have = new Set(copies.map(c => c.key))
  const clip = mini ? 'kclip-mini' : 'kclip'
  const axes = reveal ? copies.filter(c => det(c.m) < 0).map(c => AXIS[c.key]) : []
  const order = copies.filter(c => det(c.m) > 0).length
  return (
    <svg viewBox="-1.15 -1.15 2.3 2.3" className="block w-full select-none" style={{ aspectRatio: '1' }} role="img" aria-label={mini ? 'Target pattern' : 'Kaleidoscope board'}>
      <defs>
        <clipPath id={clip}>{look.round ? <circle r={1} /> : <rect x={-1} y={-1} width={2} height={2} rx={0.08} />}</clipPath>
        {look.glow && <filter id="kglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.025" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>}
      </defs>
      {look.round
        ? <><circle r={1.1} fill={look.side} /><circle r={1.04} fill="#7b61ff" /><circle r={1} fill={look.bg} /></>
        : <rect x={-1} y={-1} width={2} height={2} rx={0.08} fill={look.bg} />}
      <g clipPath={`url(#${clip})`}>
        {closure(['v', 'd']).map(c => <polygon key={c.key} points={wedgePts(c.m)} fill={tKeys.has(c.key) && !mini && !have.has(c.key) ? 'rgba(255,255,255,.06)' : look.cell} stroke={look.line} strokeWidth={look.lineW} strokeLinejoin="round" />)}
        {!mini && copies.filter(c => !tKeys.has(c.key)).map(c => <polygon key={`x${c.key}`} points={wedgePts(c.m)} fill={look.bad} opacity={0.4} />)}
        {!mini && target.filter(c => !have.has(c.key)).map(c => <g key={`g${c.key}`} transform={svgM(c.m)}><Tile look={look} ghost /></g>)}
        {copies.map(c => <CopyArt key={c.key} c={c} look={look} fresh={fresh.has(c.key)} delay={delays.get(c.key) ?? 0} reduce={reduce} />)}
        {placed.filter(k => PIECES[k].mirror).map(k => (
          <motion.g key={k} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: [0, 1, 0.75] }} transition={{ duration: 0.4 }}>
            <PieceIcon k={k} color={look.mirror} />
          </motion.g>
        ))}
        {reveal && axes.map((k, i) => (
          <motion.g key={`r${k}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.5 + i * 0.15 }}>
            <g strokeDasharray="0.06 0.05"><PieceIcon k={k} color="#22c493" /></g>
          </motion.g>
        ))}
      </g>
      {placed.filter(k => !PIECES[k].mirror).map((k, i) => (
        <motion.g key={k} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} style={{ x: i * 0.05, y: i * 0.05 }}>
          <circle r={0.3} fill={look.round ? '#14102b' : look.bg} stroke={look.mirror} strokeWidth={0.03} />
          <PieceIcon k={k} color={look.mirror} size={1.1} />
        </motion.g>
      ))}
      {reveal && (
        <motion.g initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} transition={{ delay: reduce ? 0 : 0.5 + axes.length * 0.15, duration: 0.35 }}>
          <circle r={0.22} fill="#22c493" stroke="#138a66" strokeWidth={0.03} />
          <text y={0.08} textAnchor="middle" fontSize={0.2} fontWeight={800} fill="#0b3d2e" className="font-display">×{order}</text>
        </motion.g>
      )}
    </svg>
  )
}

// ---------------------------------------------------------------- play

function Play({ look }: { look: Look }) {
  const reduce = !!useReducedMotion()
  const [preset, setPreset] = useState('start')
  const board = PRESETS[preset]
  const [placed, setPlaced] = useState<Kind[]>(board.placed)
  const [claim, setClaim] = useState<null | 'right' | 'wrong'>(null)
  const [pi, react] = usePi('think')

  const target = useMemo(() => closure(board.target), [board])
  const tKeys = useMemo(() => new Set(target.map(c => c.key)), [target])
  const par = useMemo(() => parOf(tKeys, board.tray), [tKeys, board.tray])
  const copies = useMemo(() => closure(placed), [placed])
  const keys = new Set(copies.map(c => c.key))
  const extra = copies.filter(c => !tKeys.has(c.key)).length
  const missing = target.filter(c => !keys.has(c.key)).length
  const solved = extra === 0 && missing === 0

  // Copies that weren't on the board before this change animate in, one wave per step away from the tile.
  const prev = useRef(new Set<string>([keyOf(ID)]))
  const { fresh, delays } = useMemo(() => {
    const f = new Set(copies.filter(c => !prev.current.has(c.key)).map(c => c.key))
    const d0 = Math.min(...copies.filter(c => f.has(c.key)).map(c => c.depth))
    return { fresh: f, delays: new Map(copies.filter(c => f.has(c.key)).map(c => [c.key, reduce ? 0 : (c.depth - d0) * 0.3])) }
  }, [copies, reduce])
  useEffect(() => {
    prev.current = new Set(copies.map(c => c.key))
    const arriving = copies.filter(c => fresh.has(c.key))
    const timers = arriving.map((c, i) => window.setTimeout(() => look.sounds.copy(i), (delays.get(c.key) ?? 0) * 1000 + 280))
    const settle = (Math.max(0, ...arriving.map(c => delays.get(c.key) ?? 0)) * 1000) + (arriving.length ? 420 : 0)
    timers.push(window.setTimeout(() => {
      if (solved) { look.sounds.match(); react('party') }
      else if (extra) { look.sounds.extra(); react('shrug') }
    }, settle))
    return () => timers.forEach(clearTimeout)
  }, [copies]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = (k: string) => { prev.current = new Set([keyOf(ID)]); setPreset(k); setPlaced(PRESETS[k].placed); setClaim(null) }
  const toggle = (k: Kind) => {
    if (claim) return
    if (placed.includes(k)) { setPlaced(p => p.filter(x => x !== k)); look.sounds.remove() }
    else { setPlaced(p => [...p, k]); look.sounds.place(k) }
  }
  const cant = () => {
    if (par === null) { setClaim('right'); look.sounds.match(); react('proud') }
    else { setClaim('wrong'); look.sounds.extra(); react('oops') }
  }
  const empty = new Set<string>()

  return (
    <div>
      {/* Target and counters */}
      <div className="mb-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <motion.div key={`t-${solved}`} animate={solved && !reduce ? { scale: [1, 1.1, 1] } : {}} className="w-24 shrink-0 rounded-2xl p-1.5" style={{ background: solved ? '#22c493' : 'var(--color-card)', boxShadow: `0 4px 0 ${solved ? '#138a66' : 'var(--color-side)'}` }}>
          <BoardArt look={look} copies={target} target={target} placed={[]} fresh={empty} delays={new Map()} reveal={false} mini />
          <div className="text-center font-display text-xs font-bold" style={{ color: solved ? '#0b3d2e' : 'var(--color-muted)' }}>Target</div>
        </motion.div>
        <div className="flex-1 text-right">
          <div className="num font-display text-2xl font-bold">{copies.length}<span className="text-muted">/{target.length}</span></div>
          <div className="text-xs font-extrabold text-muted">copies</div>
          <div className="num mt-1 text-sm font-extrabold text-muted">Pieces {placed.length}{par !== null ? ` · par ${par}` : ''}</div>
        </div>
      </div>

      {/* Board */}
      <div className="rounded-3xl p-2" style={{ background: look.round ? 'transparent' : look.bg, boxShadow: look.round ? 'none' : `0 6px 0 ${look.side}` }}>
        <BoardArt look={look} copies={copies} target={target} placed={placed} fresh={fresh} delays={delays} reveal={solved} />
      </div>

      {/* Messages */}
      <AnimatePresence mode="wait">
        {(claim || solved || extra > 0) && (
          <motion.div key={`${claim}-${solved}-${extra}`} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Card tone={claim === 'right' || solved ? 'mint' : 'coral'} className="text-sm font-bold">
              {claim === 'right' ? <>Right, it can't be done. {board.why} ★★★</>
                : claim === 'wrong' ? <>It can be done, with {par} piece{par === 1 ? '' : 's'}. Max 2 stars now.</>
                : solved ? <>It matches! {copies.length} copies from {placed.length} piece{placed.length === 1 ? '' : 's'}{par !== null && placed.length <= par ? ', right on par. ★★★' : `. Par is ${par}.`} The green lines are every mirror in the pattern, and ×{copies.filter(c => det(c.m) > 0).length} is how many ways it turns onto itself.</>
                : <>{extra} cop{extra === 1 ? 'y' : 'ies'} the target doesn't have (red). Pieces work together: two mirrors make a turn too. Take one away.</>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tray */}
      <div className="mt-4 grid grid-cols-6 gap-2">
        {ALL.map(k => {
          const has = board.tray.includes(k), on = placed.includes(k)
          return (
            <motion.button key={k} type="button" disabled={!has} onClick={() => toggle(k)} whileTap={{ scale: 0.9 }} aria-pressed={on} aria-label={PIECES[k].name}
              className="flex aspect-square items-center justify-center rounded-2xl" style={{ background: on ? '#7b61ff' : 'var(--color-card)', boxShadow: `0 4px 0 ${on ? '#4a2fc4' : 'var(--color-side)'}`, opacity: has ? 1 : 0.25 }}>
              <svg viewBox="-0.6 -0.6 1.2 1.2" className="h-3/4 w-3/4"><PieceIcon k={k} color={on ? '#ffffff' : 'var(--color-ink)'} size={PIECES[k].mirror ? 0.42 : 1.8} /></svg>
            </motion.button>
          )
        })}
      </div>
      <div className="mt-4 flex gap-3">
        <Btn tone="white" className="flex-1" onClick={() => { setPlaced([]); setClaim(null) }}>Clear</Btn>
        <CantBtn className="flex-1" onClick={cant} disabled={!!claim || solved} />
      </div>

      {/* Prototype controls */}
      <div className="mt-6 rounded-3xl bg-soft p-4">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">PROTOTYPE: LOAD A MOMENT</div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRESETS).map(([k, b]) => <Chip key={k} on={preset === k} onClick={() => load(k)}>{b.name}</Chip>)}
        </div>
        <div className="mb-2 mt-4 text-xs font-extrabold tracking-wider text-muted">PLAY A SOUND</div>
        <div className="flex flex-wrap gap-2">
          {([['Mirror', () => look.sounds.place('v')], ['Turn', () => look.sounds.place('q')], ['Remove', look.sounds.remove], ['Copies', () => [0, 1, 2, 3, 4, 5, 6].forEach(i => window.setTimeout(() => look.sounds.copy(i), i * 160))], ['Match', look.sounds.match], ['Extra', look.sounds.extra]] as [string, () => void][])
            .map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}
        </div>
      </div>
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-sm font-semibold text-body">{children}</p>
}

export default function KaleidoscopeProto() {
  const [id, setId] = useState<Look['id']>('glass')
  const look = LOOKS.find(l => l.id === id)!
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Kaleidoscope" sub="Prototype: lay mirrors and turns to copy one tile into the target pattern." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={id} onChange={setId} options={LOOKS.map(l => ({ v: l.id, label: l.label }))} /></div>
      <Note>{look.blurb}</Note>
      <Note>Tap a piece below to lay it on the board, tap it again to lift it. Every piece copies every copy, so two pieces can make more than you expect. Dashed shapes are copies the target still needs; red wedges are copies it doesn't have.</Note>
      <Play key={id} look={look} />
    </div>
  )
}
