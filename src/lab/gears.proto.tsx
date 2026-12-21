import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'

/**
 * Gears prototype (/lab/gears). Throwaway: fake boards, no storage, no XP.
 *
 * The idea: a motor turns one gear. Link gears from the tray across a pegboard
 * so the output axle turns the way the goal asks, at the speed it asks. Gears
 * mesh when their rims just touch (distance = r1 + r2); two meshed gears turn
 * opposite ways, and speed scales by teeth (small 8, medium 16, large 24).
 * A closed loop with an odd number of gears can't turn at all: it jams.
 *
 * Three looks share one engine: Workshop, Candy, Blueprint.
 */

// ---------------------------------------------------------------- engine

type Size = 1 | 2 | 3
type Kind = 'motor' | 'out' | 'free'
interface Gear { id: string; x: number; y: number; r: Size; kind: Kind; locked?: boolean }
/** Angle over time: θ = a·τ + b, with τ the motor's angle. a is the speed relative to the motor (sign = way). */
interface Spin { a: number; b: number }
interface Analysis {
  spin: Map<string, Spin>
  /** Way each reached gear would turn before any jam: +1 clockwise, −1 anticlockwise. */
  way: Map<string, number>
  jam: null | { loop: string[]; clash: [string, string] }
  meshes: [string, string][]
}

const W = 14, H = 14
const teeth = (r: Size) => 8 * r
const pitch = (r: Size) => (2 * Math.PI) / teeth(r)
const NAMES: Record<Size, string> = { 1: 'Small', 2: 'Medium', 3: 'Large' }
const TARGET = { x: 11, y: 8 }
const MOTOR: Gear = { id: 'motor', x: 3, y: 3, r: 2, kind: 'motor', locked: true }

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
const meshing = (a: Gear, b: Gear) => Math.abs(dist(a, b) - (a.r + b.r)) < 1e-9

function analyse(gs: Gear[]): Analysis {
  const byId = new Map(gs.map(g => [g.id, g]))
  const meshes: [string, string][] = []
  const nb = new Map<string, string[]>(gs.map(g => [g.id, []]))
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) if (meshing(gs[i], gs[j])) {
    meshes.push([gs[i].id, gs[j].id]); nb.get(gs[i].id)!.push(gs[j].id); nb.get(gs[j].id)!.push(gs[i].id)
  }
  const spin = new Map<string, Spin>([['motor', { a: 1, b: 0 }]])
  const parent = new Map<string, string>()
  let clash: [string, string] | null = null
  const q = ['motor']
  while (q.length) {
    const u = q.shift()!, gu = byId.get(u)!, su = spin.get(u)!
    for (const v of nb.get(u)!) {
      const gv = byId.get(v)!
      if (!spin.has(v)) {
        // Teeth interlock: the child's gap sits where the parent's tooth is (see the proto's notes).
        const ap = Math.atan2(gv.y - gu.y, gv.x - gu.x), ac = ap + Math.PI, k = gu.r / gv.r
        spin.set(v, { a: -su.a * k, b: ac - pitch(gv.r) / 2 + k * (ap - su.b) })
        parent.set(v, u); q.push(v)
      } else if (!clash && Math.sign(spin.get(v)!.a) === Math.sign(su.a)) clash = [u, v]
    }
  }
  const way = new Map([...spin].map(([id, s]) => [id, Math.sign(s.a)]))
  if (!clash) return { spin, way, jam: null, meshes }
  // The odd loop: both clashing gears' paths back to the motor, joined where they meet.
  const up = (id: string) => { const p = [id]; while (parent.has(p[p.length - 1])) p.push(parent.get(p[p.length - 1])!); return p }
  const pu = up(clash[0]), pv = up(clash[1])
  const meet = pu.find(id => pv.includes(id))!
  const loop = [...pu.slice(0, pu.indexOf(meet) + 1), ...pv.slice(0, pv.indexOf(meet)).reverse()]
  for (const [id, s] of spin) spin.set(id, { a: 0, b: s.b })
  return { spin, way, jam: { loop, clash }, meshes }
}

function canPlace(gs: Gear[], x: number, y: number, r: Size) {
  if (x - r < 0 || y - r < 0 || x + r > W || y + r > H) return false
  return gs.every(g => dist(g, { x, y }) >= g.r + r - 1e-9)
}

const SPEED_TXT = (s: number) => Math.abs(s - 2) < 1e-9 ? '×2' : Math.abs(s - 1) < 1e-9 ? '×1' : Math.abs(s - 2 / 3) < 1e-9 ? '×⅔' : `×${+s.toFixed(2)}`
const WAY_TXT = (w: number) => w > 0 ? '↻' : '↺'

// ---------------------------------------------------------------- fake boards

interface Board { name: string; gears: Gear[]; goal: { way: 1 | -1; speed: number }; tray: Record<Size, number>; par: number; impossible?: boolean }
const free = (id: string, x: number, y: number, r: Size): Gear => ({ id, x, y, r, kind: 'free' })
const TRAY: Record<Size, number> = { 1: 3, 2: 2, 3: 1 }
const GOAL_A = { way: -1 as const, speed: 2 }
const PRESETS: Record<string, Board> = {
  empty: { name: 'Empty board', gears: [MOTOR], goal: GOAL_A, tray: TRAY, par: 3 },
  solved: { name: 'Solve it', gears: [MOTOR, free('a', 7, 3, 2), free('b', 7, 8, 3), free('c', 11, 8, 1)], goal: GOAL_A, tray: TRAY, par: 3 },
  jam: { name: 'Odd loop', gears: [MOTOR, free('a', 6, 3, 1), free('b', 6, 7, 3)], goal: GOAL_A, tray: TRAY, par: 3 },
  wrong: { name: 'Wrong way', gears: [MOTOR, free('a', 7, 3, 2), free('b', 11, 3, 2), free('c', 11, 6, 1), free('d', 11, 8, 1)], goal: GOAL_A, tray: TRAY, par: 3 },
  locked: { name: "Can't be done", gears: [MOTOR, { id: 'out', x: 11, y: 8, r: 2, kind: 'out', locked: true }], goal: GOAL_A, tray: TRAY, par: 0, impossible: true },
}

// ---------------------------------------------------------------- sounds (local helper, same style as sound.ts)

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  try { if (!getData().sound) return } catch { return }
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

interface Sounds {
  place(r: Size): void
  remove(): void
  refuse(): void
  /** The output turning, for about a second: the rate (or pitch) follows its speed, so ×2 sounds twice as busy as ×1. */
  run(speed: number): void
  jam(): void
  wrongWay(): void
  solve(): void
}

// ---------------------------------------------------------------- looks

interface Look {
  id: 'workshop' | 'candy' | 'blueprint'
  label: string
  blurb: string
  board: { bg: string; side?: string; peg: string; pegR: number; grid?: string }
  face: Record<Size, string>
  edge: Record<Size, string>
  motor: { face: string; edge: string }
  /** Line art: no fill, thick coloured stroke. */
  line?: boolean
  round?: boolean
  labels?: boolean
  ink: string
  hand: string
  bad: string
  place: Transition
  sounds: Sounds
}

const LOOKS: Look[] = [
  {
    id: 'workshop', label: 'Workshop',
    blurb: 'A pegboard on the bench. Square teeth, brass and candy enamel, a chunky 3D edge. Gears clack onto pegs and tick as they turn: the faster the output, the faster the ticks. A jam is a clunk and a creak.',
    board: { bg: 'var(--color-card)', side: 'var(--color-side)', peg: 'var(--color-line)', pegR: 0.11 },
    face: { 1: '#ffc83d', 2: '#ffa76b', 3: '#6fd3ff' }, edge: { 1: '#d99a00', 2: '#d6702e', 3: '#2a9fd6' },
    motor: { face: '#7b61ff', edge: '#4a2fc4' },
    ink: 'var(--color-deep)', hand: '#2a1f5c', bad: '#ff6b6b',
    place: { type: 'spring', stiffness: 700, damping: 30 },
    sounds: {
      place: r => { tone(1500 - r * 200, 0, 0.02, 'square', 0.04); tone(260 - r * 40, 0.01, 0.09, 'sine', 0.14, 140 - r * 20) },
      remove: () => tone(700, 0, 0.1, 'sine', 0.07, 300),
      refuse: () => tone(200, 0, 0.09, 'sine', 0.09, 140),
      run: s => { const n = Math.min(Math.round(6 * s), 14); for (let i = 0; i < n; i++) tone(1900, i / n, 0.012, 'square', 0.025) },
      jam: () => { tone(170, 0, 0.18, 'sine', 0.16, 85); tone(140, 0.08, 0.45, 'sawtooth', 0.025, 95) },
      wrongWay: () => { tone(520, 0, 0.12, 'triangle', 0.09, 390); tone(390, 0.12, 0.14, 'triangle', 0.08, 300) },
      solve: () => { [0, 0.05, 0.1, 0.15].forEach((t, i) => tone(1200 + i * 150, t, 0.015, 'square', 0.03)); [1046, 1318, 1568].forEach((f, i) => tone(f, 0.22 + i * 0.08, 0.3, 'triangle', 0.12)) },
    },
  },
  {
    id: 'candy', label: 'Candy',
    blurb: 'Gummy cookie wheels with round bumpy teeth and sprinkles on a pink tray. Gears drop in with a squash and bounce, plink as they turn, and a jam is a sticky squelch.',
    board: { bg: '#ff8fb8', side: '#d65a8a', peg: 'rgba(255,255,255,.55)', pegR: 0.13 },
    face: { 1: '#c9b8ff', 2: '#22c493', 3: '#6fd3ff' }, edge: { 1: '#9a85e6', 2: '#138a66', 3: '#2a9fd6' },
    motor: { face: '#ffc83d', edge: '#d99a00' },
    round: true, ink: '#2a1f5c', hand: '#2a1f5c', bad: '#ff6b6b',
    place: { type: 'spring', stiffness: 420, damping: 12 },
    sounds: {
      place: r => { const f = 700 - r * 120; tone(f, 0, 0.08, 'sine', 0.13, f * 2) },
      remove: () => tone(900, 0, 0.12, 'sine', 0.07, 380),
      refuse: () => tone(260, 0, 0.12, 'sine', 0.1, 200),
      run: s => { const n = Math.min(Math.round(4 * s), 10); for (let i = 0; i < n; i++) tone(988 + (i % 2) * 330, i / n, 0.05, 'triangle', 0.06) },
      jam: () => { tone(220, 0, 0.16, 'sine', 0.14, 120); tone(700, 0.05, 0.04, 'triangle', 0.04, 400) },
      wrongWay: () => { tone(660, 0, 0.12, 'sine', 0.08, 440); tone(440, 0.14, 0.14, 'sine', 0.07, 330) },
      solve: () => { [659, 784, 988, 1318].forEach((f, i) => tone(f, i * 0.07, 0.18, 'triangle', 0.12)); tone(2093, 0.3, 0.3, 'sine', 0.05) },
    },
  },
  {
    id: 'blueprint', label: 'Blueprint',
    blurb: 'A calm engineer\'s sheet: dark blue grid, gears in glowing line art with their teeth counted. Turning gears hum, and the hum\'s pitch is the output speed (×2 is an octave up). A jam is two notes rubbing against each other.',
    board: { bg: '#2a1f5c', peg: 'rgba(201,184,255,.35)', pegR: 0.06, grid: 'rgba(201,184,255,.14)' },
    face: { 1: '#ffc83d', 2: '#b8f28c', 3: '#6fd3ff' }, edge: { 1: '#ffc83d', 2: '#b8f28c', 3: '#6fd3ff' },
    motor: { face: '#ff8fb8', edge: '#ff8fb8' },
    line: true, labels: true, ink: '#f1ecff', hand: '#f1ecff', bad: '#ff6b6b',
    place: { duration: 0.25, ease: 'easeOut' },
    sounds: {
      place: r => { tone(880 / r, 0, 0.1, 'sine', 0.08); tone(1320 / r, 0.04, 0.08, 'sine', 0.04) },
      remove: () => tone(660, 0, 0.12, 'sine', 0.05, 440),
      refuse: () => tone(233, 0, 0.12, 'sine', 0.08),
      run: s => tone(196 * s, 0, 0.9, 'sine', 0.07, 196 * s * 1.01),
      jam: () => { tone(330, 0, 0.55, 'sine', 0.07); tone(349, 0, 0.55, 'sine', 0.07) },
      wrongWay: () => tone(392, 0, 0.3, 'sine', 0.07, 294),
      solve: () => { tone(330, 0, 0.6, 'sine', 0.07); tone(495, 0.08, 0.6, 'sine', 0.06); tone(660, 0.16, 0.7, 'sine', 0.05) },
    },
  },
]

// ---------------------------------------------------------------- drawing

function gearPath(r: Size, round?: boolean) {
  const T = teeth(r), p = (2 * Math.PI) / T, h = 0.17
  const pt = (a: number, d: number) => `${(d * Math.cos(a)).toFixed(3)} ${(d * Math.sin(a)).toFixed(3)}`
  let s = `M ${pt(-0.5 * p, r - h)}`
  for (let i = 0; i < T; i++) {
    const c = i * p
    s += round
      ? ` L ${pt(c - 0.3 * p, r - h)} Q ${pt(c, r + 2.1 * h)} ${pt(c + 0.3 * p, r - h)} L ${pt(c + 0.5 * p, r - h)}`
      : ` L ${pt(c - 0.24 * p, r - h)} L ${pt(c - 0.13 * p, r + h)} L ${pt(c + 0.13 * p, r + h)} L ${pt(c + 0.24 * p, r - h)} L ${pt(c + 0.5 * p, r - h)}`
  }
  return s + ' Z'
}

function GearArt({ g, look, deg, out }: { g: Gear; look: Look; deg: number; out?: boolean }) {
  const face = g.kind === 'motor' ? look.motor.face : look.face[g.r]
  const edge = g.kind === 'motor' ? look.motor.edge : look.edge[g.r]
  const d = useMemo(() => gearPath(g.r, look.round), [g.r, look.round])
  const hub = g.r === 1 ? 0.28 : 0.42
  return <>
    {!look.line && <g transform={`translate(0 0.2) rotate(${deg})`}><path d={d} fill={edge} /></g>}
    <g transform={`rotate(${deg})`}>
      <path d={d} fill={look.line ? 'rgba(255,255,255,.04)' : face} stroke={look.line ? face : edge} strokeWidth={look.line ? 0.09 : 0.05} strokeLinejoin="round" />
      {/* Holes, sprinkles or construction lines: they turn with the gear, so the eye can follow the spin. */}
      {look.id === 'workshop' && g.r > 1 && [0, 1, 2].map(i => {
        const a = (i * 2 * Math.PI) / 3
        return <circle key={i} cx={(g.r * 0.55) * Math.cos(a)} cy={(g.r * 0.55) * Math.sin(a)} r={g.r * 0.17} fill={edge} />
      })}
      {look.id === 'workshop' && g.r === 1 && <rect x={0.32} y={-0.07} width={0.3} height={0.14} rx={0.07} fill={edge} />}
      {look.id === 'candy' && Array.from({ length: 3 * g.r }, (_, i) => {
        const a = i * 2.4, rr = (0.45 + (i % 3) * 0.17) * g.r * 0.8
        return <rect key={i} x={rr * Math.cos(a) - 0.12} y={rr * Math.sin(a) - 0.04} width={0.24} height={0.08} rx={0.04} fill={['#fff', '#ff6b6b', '#ffc83d', '#7b61ff'][i % 4]} transform={`rotate(${(a * 57) % 180} ${rr * Math.cos(a)} ${rr * Math.sin(a)})`} />
      })}
      {look.id === 'blueprint' && <>
        <circle r={g.r - 0.45} fill="none" stroke={face} strokeWidth={0.03} strokeDasharray="0.15 0.12" />
        <line x1={-(g.r - 0.45)} x2={g.r - 0.45} stroke={face} strokeWidth={0.03} />
        <line y1={-(g.r - 0.45)} y2={g.r - 0.45} stroke={face} strokeWidth={0.03} />
      </>}
      {out && <path d={`M 0 ${-hub * 0.6} L ${g.r - 0.35} 0 L 0 ${hub * 0.6} Z`} fill={look.hand} opacity={0.9} />}
    </g>
    <circle r={hub} fill={look.line ? look.board.bg : g.kind === 'motor' ? '#fff' : edge} stroke={look.line ? face : 'none'} strokeWidth={0.06} />
    {g.kind === 'motor' && <path d="M 0.06 -0.28 L -0.14 0.04 L 0.02 0.04 L -0.06 0.28 L 0.16 -0.06 L 0 -0.06 Z" fill={look.line ? face : look.motor.face} />}
    {look.labels && g.kind !== 'motor' && <text y={g.r === 1 ? 0.62 : g.r - 0.75} textAnchor="middle" fontSize={0.42} fontWeight={700} fill={face} className="font-display">{teeth(g.r)}</text>}
    {look.labels && g.kind === 'motor' && <text y={1.25} textAnchor="middle" fontSize={0.42} fontWeight={700} fill={face} className="font-display">16</text>}
  </>
}

// ---------------------------------------------------------------- the board

const OMEGA = 2 * Math.PI * 0.3 // the motor turns 0.3 times a second

function useClock(run: boolean) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!run) return
    let raf = 0, start = performance.now() - t * 1000
    const loop = (now: number) => { setT((now - start) / 1000); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [run])
  return t
}

function Play({ look }: { look: Look }) {
  const reduce = useReducedMotion()
  const [preset, setPreset] = useState('empty')
  const [board, setBoard] = useState<Board>(PRESETS.empty)
  const [gears, setGears] = useState<Gear[]>(PRESETS.empty.gears)
  const [pick, setPick] = useState<Size>(1)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [refused, setRefused] = useState<{ x: number; y: number; n: number } | null>(null)
  const [claim, setClaim] = useState<null | 'right' | 'wrong'>(null)
  const [pi, react] = usePi('think')
  const svg = useRef<SVGSVGElement>(null)
  const t = useClock(!reduce)
  const tau = t * OMEGA

  const A = useMemo(() => analyse(gears), [gears])
  const out = gears.find(g => g.x === TARGET.x && g.y === TARGET.y)
  const outSpin = out && A.spin.get(out.id)
  const turning = !!outSpin && outSpin.a !== 0
  const now = turning ? { way: Math.sign(outSpin.a), speed: Math.abs(outSpin.a) } : null
  const solved = !!now && now.way === board.goal.way && Math.abs(now.speed - board.goal.speed) < 1e-9
  const placed = gears.filter(g => g.kind === 'free').length
  const left = (r: Size) => board.tray[r] - gears.filter(g => g.kind === 'free' && g.r === r).length

  // Feedback after every change: one sound and one Pi reaction for the new state of the machine.
  const sig = `${A.jam ? 'jam' : ''}|${now ? `${now.way}:${now.speed}` : 'still'}|${solved}`
  const lastSig = useRef(sig)
  useEffect(() => {
    if (sig === lastSig.current) return
    lastSig.current = sig
    if (A.jam) { look.sounds.jam(); react('oops') }
    else if (solved) { look.sounds.run(now!.speed); window.setTimeout(look.sounds.solve, 350); react('party') }
    else if (now) { look.sounds.run(now.speed); if (now.way !== board.goal.way) { window.setTimeout(look.sounds.wrongWay, 300); react('shrug') } }
  }, [sig, A.jam, solved, now, look, react, board.goal.way])

  // New meshes since the last change spark at their contact point.
  const meshSig = A.meshes.map(([a, b]) => `${a}-${b}`).join(',')
  const prevMesh = useRef(new Set<string>())
  const [sparks, setSparks] = useState<{ key: string; x: number; y: number }[]>([])
  useEffect(() => {
    const keys = meshSig ? meshSig.split(',') : []
    const fresh = keys.filter(k => !prevMesh.current.has(k))
    prevMesh.current = new Set(keys)
    if (!fresh.length) return
    const stamp = Date.now()
    setSparks(fresh.map(k => {
      const [a, b] = k.split('-').map(id => gears.find(g => g.id === id)!)
      const f = a.r / (a.r + b.r)
      return { key: `${k}-${stamp}`, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
    }))
    const timer = window.setTimeout(() => setSparks([]), 400)
    return () => clearTimeout(timer)
  }, [meshSig, gears])

  const load = (k: string) => { setPreset(k); setBoard(PRESETS[k]); setGears(PRESETS[k].gears); setClaim(null); lastSig.current = '' }

  const at = (e: RPointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    return { x: Math.round(((e.clientX - b.left) / b.width) * W), y: Math.round(((e.clientY - b.top) / b.height) * H) }
  }
  const tap = (e: RPointerEvent) => {
    const p = at(e)
    const hit = gears.find(g => !g.locked && dist(g, p) < g.r - 0.3)
    if (hit) { setGears(gs => gs.filter(g => g !== hit)); look.sounds.remove(); return }
    if (left(pick) > 0 && canPlace(gears, p.x, p.y, pick)) {
      setGears(gs => [...gs, { id: `g${Date.now()}`, x: p.x, y: p.y, r: pick, kind: 'free' }]); look.sounds.place(pick)
    } else { setRefused({ ...p, n: Date.now() }); look.sounds.refuse() }
  }

  const deg = (g: Gear) => { const s = A.spin.get(g.id); return ((s ? s.a * tau + s.b : 0) * 180) / Math.PI }
  const jamSet = new Set(A.jam ? [...A.spin.keys()] : [])
  const loopSet = new Set(A.jam?.loop ?? [])
  const ghostOk = hover && left(pick) > 0 && canPlace(gears, hover.x, hover.y, pick) && !gears.some(g => !g.locked && dist(g, hover) < g.r - 0.3)

  const cant = () => {
    if (board.impossible) { setClaim('right'); look.sounds.solve(); react('proud') }
    else { setClaim('wrong'); look.sounds.wrongWay(); react('oops') }
  }

  return (
    <div>
      {/* Goal strip */}
      <div className="mb-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <motion.div key={`goal-${solved}`} animate={solved ? { scale: [1, 1.12, 1] } : {}} className="rounded-2xl px-3 py-1.5 font-display text-lg font-bold" style={{ background: solved ? '#22c493' : 'var(--color-card)', color: solved ? '#0b3d2e' : 'var(--color-ink)', boxShadow: `0 4px 0 ${solved ? '#138a66' : 'var(--color-side)'}` }}>
            Goal {WAY_TXT(board.goal.way)} {SPEED_TXT(board.goal.speed)}
          </motion.div>
          <motion.div key={sig} animate={now && !solved ? { x: [0, -5, 5, -3, 0] } : {}} transition={{ duration: 0.3 }} className="num rounded-2xl bg-soft px-3 py-1.5 font-display font-bold text-muted">
            Now {A.jam ? 'jammed' : now ? `${WAY_TXT(now.way)} ${SPEED_TXT(now.speed)}` : 'still'}
          </motion.div>
          <div className="num ml-auto text-sm font-extrabold text-muted">Gears {placed}{board.par ? ` · par ${board.par}` : ''}</div>
        </div>
      </div>

      {/* Board */}
      <div className="rounded-3xl p-2" style={{ background: look.board.bg, boxShadow: look.board.side ? `0 6px 0 ${look.board.side}` : '0 6px 0 #14102b' }}>
        <svg ref={svg} viewBox={`-0.5 -0.5 ${W + 1} ${H + 1}`} className="block w-full touch-none select-none" style={{ aspectRatio: '1' }}
          onPointerDown={tap} onPointerMove={e => setHover(at(e))} onPointerLeave={() => setHover(null)} role="img" aria-label="Gear board">
          {look.board.grid && Array.from({ length: W + 1 }, (_, i) => <g key={i}>
            <line x1={i} x2={i} y1={0} y2={H} stroke={look.board.grid} strokeWidth={i % 2 ? 0.015 : 0.03} />
            <line y1={i} y2={i} x1={0} x2={W} stroke={look.board.grid} strokeWidth={i % 2 ? 0.015 : 0.03} />
          </g>)}
          {Array.from({ length: (W + 1) * (H + 1) }, (_, i) => <circle key={i} cx={i % (W + 1)} cy={Math.floor(i / (W + 1))} r={look.board.pegR} fill={look.board.peg} />)}

          {/* Output axle: a dashed ring until a gear sits on it */}
          <circle cx={TARGET.x} cy={TARGET.y} r={0.55} fill="none" stroke={solved ? '#22c493' : look.ink} strokeWidth={0.07} strokeDasharray="0.18 0.14" opacity={0.7} />

          {/* Ghost of the gear about to be placed */}
          {hover && !reduce && <g transform={`translate(${hover.x} ${hover.y})`} opacity={0.35} pointerEvents="none">
            <path d={gearPath(pick, look.round)} fill={ghostOk ? look.face[pick] : look.bad} />
          </g>}

          {gears.map(g => (
            <motion.g key={g.id} initial={g.kind === 'free' ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={look.place}
              style={{ x: g.x, y: g.y }}>
              <motion.g key={A.jam && jamSet.has(g.id) ? 'jam' : 'ok'} animate={A.jam && jamSet.has(g.id) && !reduce ? { rotate: [0, 7, -6, 4, -2, 0] } : {}} transition={{ duration: 0.4 }}>
                <GearArt g={g} look={look} deg={deg(g)} out={g === out} />
              </motion.g>
              {loopSet.has(g.id) && <circle r={g.r + 0.32} fill="none" stroke={look.bad} strokeWidth={0.12} strokeDasharray="0.3 0.18" />}
            </motion.g>
          ))}

          {/* Sparks where two gears just started to mesh */}
          <AnimatePresence>
            {sparks.map(sp => <motion.circle key={sp.key} cx={sp.x} cy={sp.y} initial={{ r: 0.1, opacity: 1 }} animate={{ r: 0.7, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} fill="none" stroke={look.ink} strokeWidth={0.08} />)}
          </AnimatePresence>

          {/* Jam reveal: each gear in the loop shows the way it is pushed; the clash is where two neighbours want the same way */}
          {A.jam && A.jam.loop.map((id, i) => {
            const g = gears.find(x => x.id === id)!
            return <motion.g key={id} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.35 + i * 0.18, type: 'spring', stiffness: 500, damping: 20 }} style={{ x: g.x, y: g.y - g.r - 0.55 }}>
              <circle r={0.48} fill={look.bad} />
              <text y={0.18} textAnchor="middle" fontSize={0.6} fontWeight={800} fill="#fff">{WAY_TXT(A.way.get(id)!)}</text>
            </motion.g>
          })}
          {A.jam && (() => {
            const [a, b] = A.jam.clash.map(id => gears.find(g => g.id === id)!)
            const f = a.r / (a.r + b.r), cx = a.x + (b.x - a.x) * f, cy = a.y + (b.y - a.y) * f
            return <motion.g initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} transition={{ delay: reduce ? 0 : 0.35 + A.jam.loop.length * 0.18, duration: 0.3 }} style={{ x: cx, y: cy }}>
              <path d="M -0.5 -0.1 L -0.15 -0.35 L 0 0.05 L 0.2 -0.3 L 0.5 0.1" fill="none" stroke={look.bad} strokeWidth={0.16} strokeLinecap="round" strokeLinejoin="round" />
            </motion.g>
          })()}

          {/* Reduced motion: no spinning, an arrow on every turning gear instead */}
          {reduce && gears.map(g => { const s = A.spin.get(g.id); return s && s.a !== 0
            ? <text key={`w${g.id}`} x={g.x} y={g.y + 0.25} textAnchor="middle" fontSize={0.8} fontWeight={800} fill={look.ink}>{WAY_TXT(s.a)}</text> : null })}

          <AnimatePresence>{refused && <motion.circle key={refused.n} cx={refused.x} cy={refused.y} r={0.35} fill={look.bad} initial={{ opacity: 0.8 }} animate={{ opacity: 0 }} transition={{ duration: 0.4 }} />}</AnimatePresence>
        </svg>
      </div>

      {/* Messages under the board */}
      <AnimatePresence mode="wait">
        {(A.jam || solved || claim || (now && now.way !== board.goal.way)) && (
          <motion.div key={`${sig}-${claim}`} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Card tone={solved || claim === 'right' ? 'mint' : A.jam || claim === 'wrong' ? 'coral' : 'sun'} className="text-sm font-bold">
              {claim === 'right' ? <>Right, it can't be done. The motor has 16 teeth and so does the output, so the output always turns at ×1. Gears in between only flip the way, never the speed. ★★★</>
                : claim === 'wrong' ? <>It can be done: 3 gears from here. Max 2 stars now.</>
                : A.jam ? <>Jammed! These {A.jam.loop.length} gears make a loop. Going round it, each gear has to turn the other way from the last, and with an odd number you come back to a gear that must turn both ways at once.</>
                : solved ? <>It runs! {WAY_TXT(board.goal.way)} {SPEED_TXT(board.goal.speed)} with {placed} gears{placed <= board.par ? ', right on par. ★★★' : `. Par is ${board.par}.`}</>
                : <>The output turns {now!.way > 0 ? 'clockwise' : 'anticlockwise'}. Each mesh flips the way, so you need one more gear in the chain, or one less.</>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tray */}
      <div className="mt-4 flex items-end justify-center gap-3">
        {([1, 2, 3] as Size[]).map(r => (
          <motion.button key={r} type="button" onClick={() => setPick(r)} whileTap={{ scale: 0.92 }} aria-pressed={pick === r}
            className="flex flex-col items-center rounded-2xl px-3 pb-2 pt-3" style={{ background: pick === r ? 'var(--color-soft)' : 'transparent', outline: pick === r ? '3px solid #7b61ff' : 'none', opacity: left(r) > 0 ? 1 : 0.4 }}>
            <svg viewBox={`${-r - 0.5} ${-r - 0.5} ${2 * r + 1} ${2 * r + 1.2}`} width={22 + r * 16} height={22 + r * 16} style={{ background: look.line ? look.board.bg : undefined, borderRadius: 12 }}>
              <GearArt g={{ id: 'tray', x: 0, y: 0, r, kind: 'free' }} look={look} deg={0} />
            </svg>
            <span className="mt-1 font-display text-sm font-bold">{NAMES[r]} · {teeth(r)}</span>
            <span className="num text-xs font-extrabold text-muted">{left(r)} left</span>
          </motion.button>
        ))}
      </div>
      <div className="mt-4 flex gap-3">
        <Btn tone="white" className="flex-1" onClick={() => load(preset === 'locked' ? 'locked' : 'empty')}>Clear</Btn>
        <CantBtn className="flex-1" onClick={cant} disabled={!!claim} />
      </div>

      {/* Prototype controls */}
      <div className="mt-6 rounded-3xl bg-soft p-4">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">PROTOTYPE: LOAD A MOMENT</div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRESETS).map(([k, b]) => <Chip key={k} on={preset === k} onClick={() => load(k)}>{b.name}</Chip>)}
        </div>
        <div className="mb-2 mt-4 text-xs font-extrabold tracking-wider text-muted">PLAY A SOUND</div>
        <div className="flex flex-wrap gap-2">
          {([['Place', () => look.sounds.place(pick)], ['Remove', look.sounds.remove], ['Refuse', look.sounds.refuse], ['Run ×1', () => look.sounds.run(1)], ['Run ×2', () => look.sounds.run(2)], ['Jam', look.sounds.jam], ['Wrong way', look.sounds.wrongWay], ['Solve', look.sounds.solve]] as [string, () => void][])
            .map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}
        </div>
      </div>
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-sm font-semibold text-body">{children}</p>
}

export default function GearsProto() {
  const [id, setId] = useState<Look['id']>('workshop')
  const look = LOOKS.find(l => l.id === id)!
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Gears" sub="Prototype: link gears so the output turns the right way at the right speed." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={id} onChange={setId} options={LOOKS.map(l => ({ v: l.id, label: l.label }))} /></div>
      <Note>{look.blurb}</Note>
      <Note>Pick a gear size below, then tap a peg to place it; tap a gear to take it back. The motor (⚡) turns clockwise. Make the output axle (dashed ring) match the goal.</Note>
      <Play key={id} look={look} />
    </div>
  )
}
