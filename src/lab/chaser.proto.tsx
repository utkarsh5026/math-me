import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Pill, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'
import { starsFor } from '../lib/puzzle'

/**
 * Chaser prototypes (ROADMAP: "Chaser (logic maze)"). Throwaway: fake progress,
 * nothing is saved, no XP.
 *
 * The rule: you take one step (or wait), then Pi takes two. Each of Pi's steps
 * is greedy and always the same: close the left-right gap first; if that's
 * already closed or a wall is in the way, close the up-down gap; if that's
 * blocked too, Pi stands still for that step. Reach the door to escape. If Pi
 * lands on you, you're caught (Undo is free). Pi is twice as fast, so you
 * can't outrun it: you win by luring Pi behind a wall where its greedy step
 * gets it stuck.
 *
 * Three looks, switched at the top:
 * - Garden: hedge maze on grass, you are a bee, Pi in a sun hat leaves muddy
 *   prints; hedges shake when Pi bumps one. Calm.
 * - Candy: licorice walls on a pink baking tray, you are a gumdrop, Pi with a
 *   bib hops with squash and stretch and drops crumbs; licorice wobbles. Loud.
 * - Night: dark board, you carry a lantern that lights a circle, Pi wears a
 *   monster costume and leaves glowing prints; walls flash when bumped. Spooky
 *   but friendly.
 *
 * Boards are fixed here, made by a scratch generator and checked by an exact
 * breadth-first search over (your cell, Pi's cell), which also gives par and
 * the hint moves. On each, walking straight to the door gets you caught, and
 * the best route gets Pi stuck at least once.
 */

type Look = 'garden' | 'candy' | 'night'
type Lv = 'Learn' | 'Easy' | 'Hard'
type Out = 'play' | 'caught' | 'won'

interface Board { n: number; walls: number[]; you: number; pi: number; exit: number; par: number }

/** walls[cell]: 1 up, 2 right, 4 down, 8 left. The border is walled except the door. */
const BOARDS: Record<Lv, Board> = {
  Learn: { n: 4, walls: [9, 1, 1, 3, 12, 4, 0, 2, 9, 1, 0, 2, 14, 12, 4, 6], you: 10, pi: 8, exit: 3, par: 5 },
  Easy: { n: 5, walls: [9, 1, 1, 1, 7, 8, 0, 0, 0, 3, 8, 6, 8, 0, 2, 12, 3, 10, 10, 14, 13, 4, 4, 4, 7], you: 17, pi: 9, exit: 19, par: 8 },
  Hard: { n: 6, walls: [9, 1, 1, 1, 5, 3, 8, 0, 0, 2, 13, 2, 8, 0, 2, 8, 1, 6, 8, 2, 8, 6, 12, 3, 10, 12, 0, 3, 9, 2, 12, 5, 4, 4, 6, 14], you: 8, pi: 25, exit: 32, par: 12 },
}

// ---------- Engine (moves to src/lib/chaser.ts when built) ----------

const D = [[-1, 0, 1], [0, 1, 2], [1, 0, 4], [0, -1, 8]] as const
const WAIT = 4
function canGo(n: number, walls: readonly number[], cell: number, d: number) {
  if (walls[cell] & D[d][2]) return false
  const r = Math.floor(cell / n) + D[d][0], c = (cell % n) + D[d][1]
  return r >= 0 && r < n && c >= 0 && c < n
}
const go = (n: number, cell: number, d: number) => cell + D[d][0] * n + D[d][1]

/** One greedy step of Pi's, and the side it bumped (if it wanted to move and couldn't). */
function piStep(n: number, walls: readonly number[], pi: number, you: number): { to: number; bump: number | null } {
  const pr = Math.floor(pi / n), pc = pi % n, yr = Math.floor(you / n), yc = you % n
  let bump: number | null = null
  if (yc !== pc) { const d = yc > pc ? 1 : 3; if (canGo(n, walls, pi, d)) return { to: go(n, pi, d), bump: null }; bump = d }
  if (yr !== pr) { const d = yr > pr ? 2 : 0; if (canGo(n, walls, pi, d)) return { to: go(n, pi, d), bump: null }; bump ??= d }
  return { to: pi, bump }
}

interface Turn { you: number; pi: number; out: Out | 'bad'; path: number[]; bumps: { cell: number; d: number }[] }

function turn(b: Board, you: number, pi: number, m: number): Turn {
  const path = [pi]
  if (m < WAIT) { if (!canGo(b.n, b.walls, you, m)) return { you, pi, out: 'bad', path, bumps: [] }; you = go(b.n, you, m) }
  if (you === pi) return { you, pi, out: 'caught', path, bumps: [] }
  if (you === b.exit) return { you, pi, out: 'won', path, bumps: [] }
  const bumps: { cell: number; d: number }[] = []
  for (let k = 0; k < 2; k++) {
    const s = piStep(b.n, b.walls, pi, you)
    if (s.bump !== null) bumps.push({ cell: pi, d: s.bump })
    pi = s.to; path.push(pi)
    if (pi === you) return { you, pi, out: 'caught', path, bumps }
  }
  return { you, pi, out: 'play', path, bumps }
}

/** Exact fewest moves from (you, pi) to the door, with the moves. */
function solve(b: Board, you0: number, pi0: number): number[] | null {
  const N = b.n * b.n, key = (y: number, p: number) => y * N + p
  const prev = new Map<number, [number, number] | null>([[key(you0, pi0), null]])
  let q: [number, number][] = [[you0, pi0]]
  while (q.length) {
    const nq: [number, number][] = []
    for (const [y, p] of q) for (let m = 0; m <= WAIT; m++) {
      const t = turn(b, y, p, m)
      if (t.out === 'bad' || t.out === 'caught') continue
      if (t.out === 'won') {
        const moves = [m]; let k = key(y, p)
        for (let e = prev.get(k); e; e = prev.get(k)) { moves.unshift(e[1]); k = e[0] }
        return moves
      }
      const k2 = key(t.you, t.pi)
      if (prev.has(k2)) continue
      prev.set(k2, [key(y, p), m]); nq.push([t.you, t.pi])
    }
    q = nq
  }
  return null
}

// ---------- Proposed new sounds (move into sfx when built) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  const c = ac()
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
const sound = {
  /** Your step: a light triangle pip, E6, 50 ms. */
  step() { if (!soundOn()) return; note(1318, 0, 0.05, 'triangle', 0.07) },
  /** Pi's two hops: two low sine thumps gliding down (220→150 Hz), 140 ms apart, timed with the hop animation. */
  hops(count = 2) { if (!soundOn()) return; for (let i = 0; i < count; i++) note(220, i * 0.14, 0.09, 'sine', 0.16, 150) },
  /** Pi bumps a wall: a woody square knock (260 Hz, 60 ms) then a wobbly boing (520→390 Hz sine). */
  bonk(at = 0) { if (!soundOn()) return; note(260, at, 0.06, 'square', 0.06); note(520, at + 0.04, 0.16, 'sine', 0.1, 390) },
  /** Caught: a sliding "wah-wah" down (two sawtooth glides), a bit sillier than sfx.wrong. */
  caught() { if (!soundOn()) return; note(440, 0, 0.22, 'sawtooth', 0.05, 330); note(330, 0.22, 0.32, 'sawtooth', 0.05, 200) },
  /** Escape: a door swings open (sine glide 400→900 Hz) then four triangle notes up C major. */
  escape() { if (!soundOn()) return; note(400, 0, 0.16, 'sine', 0.1, 900); [523, 659, 784, 1046].forEach((f, i) => note(f, 0.18 + i * 0.08, 0.2, 'triangle', 0.13)) },
}

// ---------- Looks ----------

interface Skin {
  name: string
  floor: [string, string]
  wall: string
  wallSide: string
  exit: Tone
  you: Tone
  print: string
  /** Extra drawing on top of the floor (sprinkles, stars). */
  decor: (n: number) => ReactNode
  /** Something Pi wears. */
  hat: ReactNode
  dark?: boolean
}

const dots = (n: number, seed: number, colors: string[], r: number) => {
  const out: ReactNode[] = []
  let s = seed
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < n * n * 2; i++) out.push(<circle key={i} cx={rnd() * n * 100} cy={rnd() * n * 100} r={r} fill={colors[i % colors.length]} opacity={0.55} />)
  return out
}

const SKINS: Record<Look, Skin> = {
  garden: {
    name: 'Garden', floor: ['#c8f2a4', '#b8e890'], wall: '#3f9e3a', wallSide: '#24702a', exit: 'sun', you: 'sun', print: '#8a5a2b',
    decor: n => dots(n, 7, ['#ffffff', '#ffc83d', '#ff8fb8'], 3),
    hat: <svg viewBox="0 0 100 40" className="absolute -top-[22%] left-[5%] w-[90%]"><ellipse cx="50" cy="30" rx="48" ry="9" fill="#ffd56b" stroke="#d99a00" strokeWidth="3" /><path d="M28 30c0-18 44-18 44 0z" fill="#ffd56b" stroke="#d99a00" strokeWidth="3" /><rect x="28" y="22" width="44" height="6" fill="#ff8fb8" /></svg>,
  },
  candy: {
    name: 'Candy', floor: ['#ffe3ee', '#ffd3e4'], wall: '#3b1f2b', wallSide: '#1c0d14', exit: 'sky', you: 'mint', print: '#d99a00',
    decor: n => dots(n, 3, ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff'], 2.5),
    hat: <svg viewBox="0 0 100 50" className="absolute -bottom-[12%] left-[18%] w-[64%]"><path d="M10 6h80l-8 34c-2 7-62 7-64 0z" fill="#ffffff" stroke="#d65a8a" strokeWidth="3" /><circle cx="50" cy="24" r="6" fill="#ff8fb8" /></svg>,
  },
  night: {
    name: 'Night', floor: ['#2a2350', '#251f48'], wall: '#c9b8ff', wallSide: '#7b61ff', exit: 'sun', you: 'sky', print: '#b8f28c', dark: true,
    decor: n => dots(n, 11, ['#ffffff', '#c9b8ff'], 1.6),
    hat: <svg viewBox="0 0 100 40" className="absolute -top-[16%] left-[8%] w-[84%]"><path d="M18 34 8 4l26 22zM82 34 92 4 66 26z" fill="#9a85e6" stroke="#4a2fc4" strokeWidth="3" strokeLinejoin="round" /></svg>,
  },
}

// ---------- Pieces ----------

function YouToken({ skin, look, mood }: { skin: Skin; look: Look; mood: 'ok' | 'scared' | 'happy' }) {
  const [face, side] = PALETTE[skin.you]
  const eyeY = mood === 'scared' ? 44 : 46
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
      {look === 'garden' && <><ellipse cx="30" cy="30" rx="16" ry="11" fill="#ffffff" opacity=".85" /><ellipse cx="70" cy="30" rx="16" ry="11" fill="#ffffff" opacity=".85" /></>}
      {look === 'night' && <g><line x1="78" y1="44" x2="88" y2="62" stroke="#4a2c00" strokeWidth="4" /><rect x="80" y="60" width="16" height="18" rx="5" fill="#ffc83d" stroke="#d99a00" strokeWidth="3" /></g>}
      <path d={look === 'candy' ? 'M18 78c0-40 14-58 32-58s32 18 32 58z' : 'M50 20c20 0 32 15 32 33S70 84 50 84 18 71 18 53s12-33 32-33z'} fill={face} stroke={side} strokeWidth="4" />
      {look === 'garden' && <><path d="M24 52h52M27 64h46" stroke="#4a2c00" strokeWidth="6" opacity=".7" /></>}
      {look === 'candy' && <path d="M30 40c6-6 14-8 20-8" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity=".7" fill="none" />}
      <circle cx="40" cy={eyeY} r={mood === 'scared' ? 6 : 5} fill="#1d1640" /><circle cx="60" cy={eyeY} r={mood === 'scared' ? 6 : 5} fill="#1d1640" />
      {mood === 'happy' ? <path d="M40 58c5 7 15 7 20 0" stroke="#1d1640" strokeWidth="4" fill="none" strokeLinecap="round" />
        : mood === 'scared' ? <ellipse cx="50" cy="61" rx="5" ry="6" fill="#1d1640" />
          : <path d="M43 59h14" stroke="#1d1640" strokeWidth="4" strokeLinecap="round" />}
    </svg>
  )
}

function Exit({ skin, look }: { skin: Skin; look: Look }) {
  const [face, side] = PALETTE[skin.exit]
  return (
    <motion.svg viewBox="0 0 100 100" className="h-full w-full" animate={look === 'night' ? { opacity: [0.75, 1, 0.75] } : undefined} transition={{ repeat: Infinity, duration: 1.8 }}>
      {look === 'garden'
        ? <><path d="M22 90V44a28 28 0 0 1 56 0v46" fill="none" stroke={side} strokeWidth="10" />{[[22, 50], [34, 24], [50, 16], [66, 24], [78, 50]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8" fill={i % 2 ? '#ff8fb8' : face} />)}</>
        : <><rect x="24" y="18" width="52" height="72" rx="10" fill={face} stroke={side} strokeWidth="5" /><circle cx="64" cy="56" r="5" fill={side} />{look === 'night' && <rect x="24" y="18" width="52" height="72" rx="10" fill="#ffe07a" opacity=".35" />}</>}
    </motion.svg>
  )
}

type Bump = { cell: number; d: number; id: number }

function Walls({ b, skin, look, bump, glow }: { b: Board; skin: Skin; look: Look; bump: Bump | null; glow: { cell: number; d: number } | null }) {
  const n = b.n, segs: { cell: number; d: number; x1: number; y1: number; x2: number; y2: number }[] = []
  const door = doorSide(b)
  for (let cell = 0; cell < n * n; cell++) {
    const r = Math.floor(cell / n), c = cell % n
    const w = b.walls[cell]
    const open = (d: number) => cell === b.exit && d === door
    if (w & 1 && r === 0 && !open(0)) segs.push({ cell, d: 0, x1: c * 100, y1: 0, x2: c * 100 + 100, y2: 0 })
    if (w & 8 && c === 0 && !open(3)) segs.push({ cell, d: 3, x1: 0, y1: r * 100, x2: 0, y2: r * 100 + 100 })
    if (w & 2 && !open(1)) segs.push({ cell, d: 1, x1: c * 100 + 100, y1: r * 100, x2: c * 100 + 100, y2: r * 100 + 100 })
    if (w & 4 && !open(2)) segs.push({ cell, d: 2, x1: c * 100, y1: r * 100 + 100, x2: c * 100 + 100, y2: r * 100 + 100 })
  }
  // A wall seen from the other side matches too.
  const same = (s: { cell: number; d: number }, q: { cell: number; d: number } | null) => {
    if (!q) return false
    if (s.cell === q.cell && s.d === q.d) return true
    return canGoIgnoringWall(n, q.cell, q.d) && go(n, q.cell, q.d) === s.cell && (q.d + 2) % 4 === s.d
  }
  const width = look === 'garden' ? 22 : look === 'candy' ? 16 : 9
  return (
    <g strokeLinecap="round">
      {segs.map((s, i) => {
        const hit = same(s, bump)
        const lit = same(s, glow)
        const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2
        return (
          <motion.g key={`${i}-${hit ? bump!.id : 0}`} style={{ originX: `${cx}px`, originY: `${cy}px` }}
            animate={hit ? (look === 'night' ? { opacity: [1, 0.3, 1, 0.5, 1] } : { rotate: [0, -6, 5, -3, 0], scale: [1, 1.06, 1] }) : undefined}
            transition={{ duration: 0.4 }}>
            {lit && <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#ffc83d" strokeWidth={width + 14} opacity=".6" />}
            {look === 'night' && <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={skin.wallSide} strokeWidth={width + 8} opacity=".35" />}
            <line x1={s.x1} y1={s.y1 + (look === 'night' ? 0 : 4)} x2={s.x2} y2={s.y2 + (look === 'night' ? 0 : 4)} stroke={skin.wallSide} strokeWidth={width} />
            <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={hit && look === 'night' ? '#ffffff' : skin.wall} strokeWidth={width} />
            {look === 'garden' && <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#6cc35a" strokeWidth={6} strokeDasharray="2 14" />}
            {look === 'candy' && <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#ff6b6b" strokeWidth={4} strokeDasharray="8 10" />}
          </motion.g>
        )
      })}
    </g>
  )
}
/** The border side the door opens through: top or bottom row first, else left or right. */
function doorSide(b: Board) {
  const r = Math.floor(b.exit / b.n), c = b.exit % b.n
  return r === 0 ? 0 : r === b.n - 1 ? 2 : c === 0 ? 3 : 1
}
function canGoIgnoringWall(n: number, cell: number, d: number) {
  const r = Math.floor(cell / n) + D[d][0], c = (cell % n) + D[d][1]
  return r >= 0 && r < n && c >= 0 && c < n
}

const LINES: Record<Out | 'stuck' | 'start', string[]> = {
  start: ['Two steps for every one of yours!', 'I always come straight at you.', "You can't outrun me."],
  play: ['Here I come!', 'Closer…', 'Nowhere to run!'],
  stuck: ['Hey! Who put a wall here?', 'Bonk.', "I can't get round!"],
  caught: ['Tag, you\'re it!', 'Got you!', 'Too slow!'],
  won: ['How did you get past me?', 'Walls, my only weakness.', 'Rematch!'],
}

// ---------- Page ----------

export default function ChaserProto() {
  const [look, setLook] = useState<Look>('candy')
  const [lv, setLv] = useState<Lv>('Learn')
  const b = BOARDS[lv]
  const skin = SKINS[look]
  const [hist, setHist] = useState<{ you: number; pi: number }[]>([{ you: b.you, pi: b.pi }])
  const [out, setOut] = useState<Out>('play')
  const [path, setPath] = useState<number[]>([b.pi])
  const [prints, setPrints] = useState<{ cell: number; id: number }[]>([])
  const [bump, setBump] = useState<Bump | null>(null)
  const [hint, setHint] = useState(0)
  const [line, setLine] = useState(LINES.start[0])
  const [pi, react] = usePi('smug')
  const [hop, setHop] = useState(0)

  const cur = hist[hist.length - 1]
  const moves = hist.length - 1

  const reset = useCallback((bd: Board) => {
    setHist([{ you: bd.you, pi: bd.pi }]); setOut('play'); setPath([bd.pi]); setPrints([]); setBump(null); setHint(0)
    setLine(LINES.start[Math.floor(Math.random() * 3)])
  }, [])
  useEffect(() => reset(b), [b, reset])

  const best = useMemo(() => (out === 'play' ? solve(b, cur.you, cur.pi) : null), [b, cur, out])
  const waitTurn = useMemo(() => turn(b, cur.you, cur.pi, WAIT), [b, cur])
  /** Hint 2: the wall the best route gets Pi stuck on next. */
  const trapWall = useMemo(() => {
    if (!best) return null
    let y = cur.you, p = cur.pi
    for (const m of best) { const t = turn(b, y, p, m); if (t.bumps.length) return t.bumps[0]; y = t.you; p = t.pi }
    return null
  }, [b, best, cur])

  const move = useCallback((m: number) => {
    if (out !== 'play') return
    const t = turn(b, cur.you, cur.pi, m)
    if (t.out === 'bad') { buzz(20); return }
    sound.step()
    setHist(h => [...h, { you: t.you, pi: t.pi }])
    setPath(t.path)
    setHint(0)
    const id = Date.now()
    setPrints(t.path.slice(0, -1).filter(c => c !== t.pi).map((cell, i) => ({ cell, id: id + i })))
    if (t.out === 'won') { setOut('won'); sound.escape(); react('impressed'); setLine(LINES.won[Math.floor(Math.random() * 3)]); return }
    const hops = t.path.slice(1).filter((c, i) => c !== t.path[i]).length
    if (hops) window.setTimeout(() => sound.hops(hops), 60)
    setHop(h => h + 1)
    if (t.bumps.length) {
      const bp = t.bumps[0]
      window.setTimeout(() => { setBump({ ...bp, id }); sound.bonk() }, 120 + hops * 140)
      react('oops'); setLine(LINES.stuck[Math.floor(Math.random() * 3)])
    } else setLine(LINES.play[Math.floor(Math.random() * 3)])
    if (t.out === 'caught') {
      window.setTimeout(() => { setOut('caught'); sound.caught(); buzz(120); react('party'); setLine(LINES.caught[Math.floor(Math.random() * 3)]) }, 320)
    }
  }, [b, cur, out, react])

  const undo = () => { if (hist.length < 2) return; setHist(h => h.slice(0, -1)); setOut('play'); setPath([hist[hist.length - 2].pi]); setPrints([]); setBump(null) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = KEYS[e.key]
      if (k !== undefined) { e.preventDefault(); move(k) }
      if (e.key === 'z' || e.key === 'Backspace') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const tapCell = (cell: number) => {
    if (cell === cur.you) return move(WAIT)
    for (let d = 0; d < 4; d++) if (canGoIgnoringWall(b.n, cur.you, d) && go(b.n, cur.you, d) === cell) return move(d)
  }

  const n = b.n
  const pct = (cell: number) => ({ x: `${(cell % n) * 100}%`, y: `${Math.floor(cell / n) * 100}%` })
  const piKeys = path.map(pct)
  const youMood = out === 'won' ? 'happy' : out === 'caught' ? 'scared' : manhattan(n, cur.you, cur.pi) <= 2 ? 'scared' : 'ok'
  const stars = out === 'won' ? starsFor(moves, b.par, false) : 0

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Chaser" sub="Pi takes two steps for every one of yours. Trap it behind a wall." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'garden', label: 'Garden' }, { v: 'candy', label: 'Candy' }, { v: 'night', label: 'Night' }]} />
        <Segmented value={lv} onChange={setLv} options={(['Learn', 'Easy', 'Hard'] as Lv[]).map(v => ({ v, label: v }))} />
      </div>

      <div className="mb-3 flex items-center gap-3">
        <Mascot mood={pi.mood} rest={pi.rest} play={pi.play} size={64} />
        <AnimatePresence mode="wait">
          <motion.div key={line} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl bg-card px-3 py-2 font-display font-semibold shadow-[0_3px_0_var(--color-side)]">{line}</motion.div>
        </AnimatePresence>
        <div className="ml-auto flex gap-2">
          <Pill icon="target" color="var(--color-ink)"><span className="num">{moves}</span><span className="text-muted">/ par {b.par}</span></Pill>
        </div>
      </div>

      {/* Board */}
      <motion.div className="relative mx-auto aspect-square w-full max-w-[380px] select-none overflow-visible rounded-3xl p-3"
        style={{ background: skin.dark ? '#1a1538' : 'var(--color-card)', boxShadow: `0 6px 0 ${skin.dark ? '#0e0a24' : 'var(--color-side)'}` }}
        animate={out === 'caught' ? { x: [0, -8, 7, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
        <div className="relative h-full w-full">
          <svg viewBox={`-12 -12 ${n * 100 + 24} ${n * 100 + 24}`} className="absolute overflow-visible" style={{ left: `-${12 / n}%`, top: `-${12 / n}%`, width: `${100 + 24 / n}%`, height: `${100 + 24 / n}%` }}>
            <defs>
              <radialGradient id="lantern">
                <stop offset="0%" stopColor="#000" stopOpacity="0" />
                <stop offset="60%" stopColor="#000" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#000" stopOpacity="0.62" />
              </radialGradient>
            </defs>
            {Array.from({ length: n * n }, (_, i) => (
              <rect key={i} x={(i % n) * 100} y={Math.floor(i / n) * 100} width={100} height={100} fill={((i % n) + Math.floor(i / n)) % 2 ? skin.floor[1] : skin.floor[0]} />
            ))}
            {skin.decor(n)}
            {hint >= 1 && waitTurn.path.slice(1).map((c, i) => (
              <circle key={`g${i}`} cx={(c % n) * 100 + 50} cy={Math.floor(c / n) * 100 + 50} r={14} fill="none" stroke="#ff6b6b" strokeWidth={5} strokeDasharray="6 6" />
            ))}
            {hint >= 3 && best && best[0] !== WAIT && (() => {
              const to = go(n, cur.you, best[0])
              return <line x1={(cur.you % n) * 100 + 50} y1={Math.floor(cur.you / n) * 100 + 50} x2={(to % n) * 100 + 50} y2={Math.floor(to / n) * 100 + 50} stroke="#22c493" strokeWidth={12} strokeLinecap="round" opacity=".8" />
            })()}
            <Walls b={b} skin={skin} look={look} bump={bump} glow={hint >= 2 ? trapWall : null} />
            {look === 'night' && (
              <motion.circle r={n * 100} fill="url(#lantern)" initial={false}
                animate={{ cx: (cur.you % n) * 100 + 50, cy: Math.floor(cur.you / n) * 100 + 50 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
            )}
          </svg>

          {/* Door */}
          <div className="pointer-events-none absolute left-0 top-0" style={{ width: `${100 / n}%`, height: `${100 / n}%`, transform: `translate(${(b.exit % n) * 100}%, ${Math.floor(b.exit / n) * 100}%)` }}>
            <Exit skin={skin} look={look} />
          </div>

          {/* Pi's prints */}
          <AnimatePresence>
            {prints.map(p => (
              <motion.div key={p.id} className="pointer-events-none absolute left-0 top-0 grid place-items-center"
                style={{ width: `${100 / n}%`, height: `${100 / n}%`, x: pct(p.cell).x, y: pct(p.cell).y }}
                initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 0.7, scale: 1 }} exit={{ opacity: 0 }} transition={{ delay: 0.12, duration: 0.2 }}>
                <Prints look={look} color={skin.print} />
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Tap targets */}
          {Array.from({ length: n * n }, (_, i) => (
            <button key={i} type="button" aria-label={`cell ${i}`} onClick={() => tapCell(i)} className="absolute left-0 top-0"
              style={{ width: `${100 / n}%`, height: `${100 / n}%`, transform: `translate(${(i % n) * 100}%, ${Math.floor(i / n) * 100}%)` }} />
          ))}

          {/* You */}
          <motion.div className="pointer-events-none absolute left-0 top-0 p-[8%]" style={{ width: `${100 / n}%`, height: `${100 / n}%` }}
            initial={false} animate={{ ...pct(cur.you), scale: out === 'won' ? [1, 1.3, 0] : 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 26, scale: { duration: 0.5 } }}>
            <YouToken skin={skin} look={look} mood={youMood} />
          </motion.div>

          {/* Pi: two hops, squash and stretch in Candy */}
          <motion.div key={`pi-${hop}-${look}`} className="pointer-events-none absolute left-0 top-0" style={{ width: `${100 / n}%`, height: `${100 / n}%` }}
            initial={piKeys[0]} animate={{
              x: piKeys.map(k => k.x), y: piKeys.map(k => k.y),
              scaleY: look === 'candy' && piKeys.length > 1 ? [1, 1.15, 0.85, 1.15, 0.85, 1] : 1,
              scale: out === 'caught' ? 1.35 : 1,
            }}
            transition={{ duration: piKeys.length > 1 ? 0.28 : 0, delay: 0.08, ease: 'easeInOut', scale: { type: 'spring', stiffness: 400, damping: 14 } }}>
            <div className="relative h-full w-full">
              <div className="absolute inset-[4%]"><Mascot mood={pi.mood} rest={pi.rest} play={pi.play} size={200} className="!h-full !w-full" /></div>
              {skin.hat}
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Result / caught banner, inline, never a modal */}
      <AnimatePresence>
        {out !== 'play' && (
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Card tone={out === 'won' ? 'mint' : 'coral'} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-bold">{out === 'won' ? `Escaped in ${moves} moves` : 'Pi caught you!'}</p>
                <p className="font-semibold opacity-80">{out === 'won' ? (moves <= b.par ? 'Exactly par. Pi never stood a chance.' : `Par is ${b.par}. Can you lose Pi sooner?`) : 'Undo is free. Where could Pi get stuck?'}</p>
                {out === 'won' && <div className="mt-1 flex gap-1">{[0, 1, 2].map(i => <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.12, type: 'spring', stiffness: 500, damping: 14 }}><Icon name="star" size={24} className={i < stars ? 'text-[#ffb400]' : 'opacity-30'} /></motion.span>)}</div>}
              </div>
              {out === 'caught' ? <Btn tone="white" onClick={undo}>Undo</Btn> : <Btn tone="white" onClick={() => reset(b)}>Again</Btn>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Controls */}
      <div className="mt-5 flex items-center justify-center gap-5">
        <div className="grid grid-cols-3 gap-2">
          <span /><Arrow d={0} onClick={() => move(0)} /><span />
          <Arrow d={3} onClick={() => move(3)} />
          <Btn tone="white" depth={4} className="!px-2 !py-2 text-sm" onClick={() => move(WAIT)} aria-label="Wait">Wait</Btn>
          <Arrow d={1} onClick={() => move(1)} />
          <span /><Arrow d={2} onClick={() => move(2)} /><span />
        </div>
        <div className="grid gap-2">
          <Btn tone="white" depth={4} className="!py-2 text-base" onClick={undo} disabled={moves === 0}>Undo</Btn>
          <Btn tone="white" depth={4} className="!py-2 text-base" onClick={() => reset(b)}>Restart</Btn>
          <Btn tone="sun" depth={4} className="!py-2 text-base" onClick={() => setHint(h => Math.min(3, h + 1))} disabled={out !== 'play'}>Hint {hint ? `${hint}/3` : ''}</Btn>
        </div>
      </div>
      {hint > 0 && out === 'play' && (
        <p className="mt-3 text-center font-semibold text-muted">
          {hint === 1 && 'Dashed rings: where Pi goes if you wait. Pi closes the side-to-side gap first, then up and down.'}
          {hint === 2 && 'The glowing wall is where Pi gets stuck on the best route.'}
          {hint === 3 && (best?.[0] === WAIT ? 'Best move: wait a turn.' : 'The green line is the best next step.')}
        </p>
      )}

      {/* Try the moments */}
      <Card className="mt-6">
        <p className="mb-2 font-display font-bold">Hear the proposed sounds</p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="lilac" depth={4} className="!py-2 text-sm" onClick={() => sound.step()} silent>Your step</Btn>
          <Btn tone="lilac" depth={4} className="!py-2 text-sm" onClick={() => sound.hops()} silent>Pi's two hops</Btn>
          <Btn tone="lilac" depth={4} className="!py-2 text-sm" onClick={() => { sound.bonk(); react('oops') }} silent>Pi bumps a wall</Btn>
          <Btn tone="lilac" depth={4} className="!py-2 text-sm" onClick={() => { sound.caught(); react('party') }} silent>Caught</Btn>
          <Btn tone="lilac" depth={4} className="!py-2 text-sm" onClick={() => { sound.escape(); react('impressed') }} silent>Escape</Btn>
        </div>
        <p className="mt-3 text-sm font-semibold text-muted">Move with the arrows, arrow keys, or by tapping a square next to you. Tap yourself or press space to wait. Z undoes.</p>
      </Card>
    </div>
  )
}

const KEYS: Record<string, number> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, ' ': WAIT }
const manhattan = (n: number, a: number, b: number) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))

function Arrow({ d, onClick }: { d: number; onClick: () => void }) {
  return (
    <Btn tone="violet" depth={4} className="grid h-12 w-12 place-items-center !p-0" onClick={onClick} aria-label={['Up', 'Right', 'Down', 'Left'][d]}>
      <svg viewBox="0 0 24 24" width="22" height="22" style={{ transform: `rotate(${d * 90}deg)` }}><path d="M12 5l7 8h-4v6H9v-6H5z" fill="currentColor" /></svg>
    </Btn>
  )
}

function Prints({ look, color }: { look: Look; color: string }) {
  if (look === 'candy') return <svg viewBox="0 0 100 100" className="h-1/2 w-1/2">{[[30, 40], [60, 30], [50, 62], [72, 64]].map(([x, y], i) => <rect key={i} x={x} y={y} width="10" height="10" rx="2" fill={color} transform={`rotate(${i * 30} ${x} ${y})`} />)}</svg>
  return (
    <svg viewBox="0 0 100 100" className="h-1/2 w-1/2" style={look === 'night' ? { filter: `drop-shadow(0 0 4px ${color})` } : undefined}>
      <ellipse cx="38" cy="58" rx="10" ry="14" fill={color} /><ellipse cx="64" cy="44" rx="10" ry="14" fill={color} />
    </svg>
  )
}
