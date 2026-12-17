import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Btn, Card, PageTitle, Segmented, type Tone, PALETTE } from '../components/ui'
import { CELL, centre, R, TargetCard, TrailBoard, type Floater } from '../components/SumTrailPieces'
import { PopTile, blast } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { N, neighbours, pickTarget, step } from '../lib/sumtrail'
import { comboMult } from '../lib/game'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: Sum Trail with a longest-trail par, scarce targets and a hint ladder.
 *
 * The mix chosen from the first round of directions:
 *   - Classic: today's timed game and today's targets, plus par dots and a
 *     PAR! bonus (+10) for a trail that uses the most numbers possible.
 *   - Par: ten targets, the clock counts up, stars against par. Targets 1–9
 *     climb from many longest trails to two or three; target 10 has exactly one
 *     and is held until you find it (or take the stars of a shorter trail).
 * Both get the same three-step hint ladder, opened by an overshoot or 20 s on
 * one target: rule out numbers, where to start, the first step.
 *
 * Fake data only: nothing is saved and no XP is awarded. The solver below is a
 * throwaway copy of what would move into src/lib/sumtrail.ts once approved.
 *
 * Why scarcity counts longest trails: on a 4×4 board of 1–9 every target has
 * dozens to hundreds of trails, but a typical board has about four targets with
 * only one trail of par length.
 */

// ---------------------------------------------------------------------------
// Throwaway solver
// ---------------------------------------------------------------------------
const CAP = 45
const NB = Array.from({ length: N * N }, (_, i) => neighbours(i))
const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const newBoard = () => Array.from({ length: N * N }, () => rnd(1, 9))

/** Every total a trail of 3+ numbers can make (never one a pair or a single number makes), with how many distinct longest trails reach it. */
function totals(board: readonly number[]) {
  const out = new Map<number, { par: number; sets: Set<number> }>()
  const pairs = new Set<number>()
  const path: number[] = []
  const dfs = (mask: number, s: number) => {
    if (path.length === 2) pairs.add(s)
    if (path.length >= 3) {
      let e = out.get(s)
      if (!e || path.length > e.par) { e = { par: path.length, sets: new Set() }; out.set(s, e) }
      if (path.length === e.par) e.sets.add(mask)
    }
    for (const j of NB[path[path.length - 1]]) {
      if (mask >> j & 1 || s + board[j] > CAP) continue
      path.push(j); dfs(mask | 1 << j, s + board[j]); path.pop()
    }
  }
  for (let i = 0; i < N * N; i++) { path.push(i); dfs(1 << i, board[i]); path.pop() }
  const res = new Map<number, number>()
  for (const [s, e] of out) if (!pairs.has(s) && !board.includes(s)) res.set(s, e.sets.size)
  return res
}

/**
 * Everything about one target: par (most numbers), how many distinct longest
 * trails, a random longest trail (what hints 2 and 3 point at), and the cells
 * in no longest trail (hint 1 fades them). Fading cells in no trail at all was
 * tried first, but on 4×4 nearly every number is in some trail (nothing faded
 * on 89% of boards); cells in no longest trail fade on 87% of boards, 5 of 16
 * at the median.
 */
function solve(board: readonly number[], target: number) {
  let par = 0, usable = 0, seen = 0 // usable: cells in some longest trail
  let sets = new Set<number>(), trail: number[] = []
  const path: number[] = []
  const dfs = (mask: number, s: number) => {
    if (s === target && path.length >= 2) {
      if (path.length > par) { par = path.length; sets = new Set(); seen = 0; usable = 0 }
      if (path.length === par) { usable |= mask; sets.add(mask); if (Math.random() < 1 / ++seen) trail = [...path] }
      return
    }
    for (const j of NB[path[path.length - 1]]) {
      if (mask >> j & 1 || s + board[j] > target) continue
      path.push(j); dfs(mask | 1 << j, s + board[j]); path.pop()
    }
  }
  for (let i = 0; i < N * N; i++) { path.push(i); dfs(1 << i, board[i]); path.pop() }
  const dead = board.map((_, i) => i).filter(i => !(usable >> i & 1))
  return { par, parWays: sets.size, trail, dead }
}

/** Rungs of the Par climb, by how many longest trails a target has. */
const TIERS: { label: string; short: string; tone: Tone; ways: [number, number]; target: [number, number] }[] = [
  { label: 'Lots of longest trails', short: 'Lots', tone: 'mint', ways: [11, 1e9], target: [14, 24] },
  { label: 'A few longest trails', short: 'A few', tone: 'sky', ways: [4, 10], target: [18, 30] },
  { label: 'Only 2 or 3', short: '2 or 3', tone: 'sun', ways: [2, 3], target: [20, 38] },
  { label: 'Only one longest trail', short: 'One', tone: 'coral', ways: [1, 1], target: [22, 45] },
]
const tierOf = (i: number) => (i < 3 ? 0 : i < 6 ? 1 : i < 9 ? 2 : 3)
const tierForWays = (w: number) => TIERS.findIndex(t => w >= t.ways[0] && w <= t.ways[1])

function scarceTarget(board: readonly number[], tier: number) {
  const all = [...totals(board)]
  for (let t = tier; t >= 0; t--) {
    const { ways, target } = TIERS[t]
    const ok = all.filter(([s, w]) => s >= target[0] && s <= target[1] && w >= ways[0] && w <= ways[1])
    if (ok.length) return ok[rnd(0, ok.length - 1)][0]
  }
  return all[0][0]
}

/** Stars for one target in Par: 3 at par, 2 one short, 1 otherwise, capped by the hints used. */
const starsFor = (len: number, par: number, hint: number) => Math.min(len >= par ? 3 : len === par - 1 ? 2 : 1, hint >= 3 ? 1 : hint >= 2 ? 2 : 3)

// ---------------------------------------------------------------------------
// Proposed sounds (local, same style as sound.ts; they join `sfx` when built)
// ---------------------------------------------------------------------------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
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
const proto = {
  /** A trail at par: four quick triangle notes up G major (G5 B5 D6 G6), then a soft high sparkle. */
  par() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.12)); tone(2093, 0.22, 0.3, 'sine', 0.06) },
  /** The climb steps up a rung: a low square tick, then a triangle note a fourth higher, like a ratchet clicking. */
  tighten() { tone(330, 0, 0.06, 'square', 0.05); tone(440, 0.08, 0.16, 'triangle', 0.1) },
  /** The line reaches par length: a tiny bright ding (once per line). */
  reach() { tone(1318, 0, 0.07, 'triangle', 0.06) },
}

// ---------------------------------------------------------------------------
// New pieces
// ---------------------------------------------------------------------------
/** Under the MAKE card: the rarity badge (Par only) on the left, the par dots on the right. */
function ParStrip({ parWays, par, len, wobble }: { parWays?: number; par: number; len: number; wobble: number }) {
  const t = parWays !== undefined ? TIERS[Math.max(0, tierForWays(parWays))] : null
  return (
    <div className="mt-3 flex min-h-7 items-center justify-between gap-2">
      {t && parWays !== undefined ? (
        <motion.div key={wobble} initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: parWays === 1 ? [0, -6, 6, -3, 0] : 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold" style={{ background: PALETTE[t.tone][0], color: PALETTE[t.tone][2], boxShadow: `0 3px 0 ${PALETTE[t.tone][1]}` }}>
          <Icon name="target" size={14} />{parWays === 1 ? 'Only 1 longest' : `${parWays} longest`}
        </motion.div>
      ) : <span />}
      <div className="flex items-center gap-1" aria-label={`Par ${par} numbers, line has ${len}`}>
        <span className="mr-1 text-xs font-extrabold tracking-widest text-lilac-d">PAR</span>
        {Array.from({ length: par }, (_, i) => (
          <motion.span key={i} animate={{ scale: i < len ? [1, 1.35, 1] : 1 }} transition={{ duration: 0.18 }}
            className={`${par > 8 ? "size-2" : "size-3"} rounded-full`} style={{ background: i < len ? (len >= par ? '#ffc83d' : '#7b61ff') : 'var(--color-line)', boxShadow: i < len && len >= par ? '0 0 0 2px #d99a00' : undefined }} />
        ))}
        <span className="num ml-1 text-sm font-bold text-muted">{par}</span>
      </div>
    </div>
  )
}

type StampData = { len: number; par: number; stars?: number }
/** Over the MAKE card after a clear: PAR! in gold, or how far short (and the stars, in Par). */
function Stamp({ s }: { s: StampData | null }) {
  return (
    <AnimatePresence>
      {s && (
        <motion.div initial={{ scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} exit={{ opacity: 0, scale: 0.8 }}
          transition={{ type: 'spring', stiffness: 520, damping: 20 }} className="pointer-events-none absolute top-3 right-3 z-20" aria-live="polite">
          <div className={`rounded-2xl px-3 py-1 font-display text-2xl font-bold ${s.len >= s.par ? 'bg-sun text-[#4a2c00] shadow-[0_4px_0_#d99a00]' : 'bg-card text-ink shadow-[0_4px_0_var(--color-side)]'}`}>
            {s.len >= s.par ? 'PAR!' : `${s.len} of ${s.par}`}
            {s.stars !== undefined && <span className="ml-2 text-sun-d">{'★'.repeat(s.stars)}<span className="text-line">{'★'.repeat(3 - s.stars)}</span></span>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Par's progress: ten slots, each filling with that target's stars. Slot 10, the hunt, wears a target icon. */
function TenSlots({ stars, at }: { stars: number[]; at: number }) {
  return (
    <div className="mt-4 mb-2 grid grid-cols-10 gap-1">
      {Array.from({ length: 10 }, (_, i) => {
        const t = TIERS[tierOf(i)], done = stars[i] !== undefined
        return (
          <motion.div key={i} animate={{ y: i === at ? -3 : 0 }} className="flex h-9 flex-col items-center justify-center rounded-lg text-[10px] font-extrabold leading-none"
            style={{ background: done ? PALETTE[t.tone][0] : i === 9 ? PALETTE.coral[0] + '33' : 'var(--color-soft)', boxShadow: i === at ? '0 0 0 2px #7b61ff' : `0 3px 0 ${done ? PALETTE[t.tone][1] : 'var(--color-line)'}`, color: done ? PALETTE[t.tone][2] : 'var(--color-muted)' }}>
            {done ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>{'★'.repeat(stars[i])}</motion.span> : i === 9 ? <Icon name="target" size={16} /> : i + 1}
          </motion.div>
        )
      })}
    </div>
  )
}

/**
 * The hint layer, drawn over the board in the same coordinates.
 * Step 1 fades every number that is in no trail making the target.
 * Step 2 rings where a (longest) trail starts. Step 3 adds a ghost line to its second number.
 */
function HintLayer({ step: h, dead, trail, chain }: { step: number; dead: number[]; trail: number[]; chain: number[] }) {
  const size = N * CELL
  const a = centre(trail[0]), b = centre(trail[1])
  // The ghost line runs between the two rings, so it never covers a number.
  const d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, gap = R + 10
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-x-2 top-7 bottom-2" aria-hidden="true">
      <AnimatePresence>
        {h >= 1 && dead.filter(i => !chain.includes(i)).map(i => {
          const c = centre(i)
          return <motion.circle key={`d${i}`} cx={c.x} cy={c.y + 2} r={R + 7} fill="var(--color-soft)" initial={{ opacity: 0 }} animate={{ opacity: 0.78 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, delay: (i % N) * 0.03 }} />
        })}
        {h >= 3 && (
          <motion.line key="ghost" x1={a.x + ux * gap} y1={a.y + uy * gap} x2={b.x - ux * gap} y2={b.y - uy * gap} stroke="#ffc83d" strokeWidth={10} strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} />
        )}
        {h >= 2 && (
          <motion.circle key="ring" cx={a.x} cy={a.y} r={R + 9} fill="none" stroke="#ffc83d" strokeWidth={7}
            initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: [1, 1.1, 1] }} exit={{ opacity: 0 }}
            transition={{ scale: { duration: 1.2, repeat: Infinity }, opacity: { duration: 0.2 } }} style={{ originX: `${a.x}px`, originY: `${a.y}px` }} />
        )}
        {h >= 3 && <motion.circle key="ring2" cx={b.x} cy={b.y} r={R + 9} fill="none" stroke="#ffc83d" strokeWidth={5} strokeDasharray="10 8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
      </AnimatePresence>
    </svg>
  )
}

const HINTS = [
  { btn: 'Rule out', say: (t: number) => `Faded numbers aren't in any longest trail for ${t}.` },
  { btn: 'Where to start', say: () => 'A longest trail starts on the ringed number.' },
  { btn: 'First step', say: () => 'That trail goes here next. The rest is yours.' },
]
const hintCost = (mode: Mode, next: number) =>
  mode === 'classic' ? (next === 1 ? 'free' : 'resets the combo') : (next === 1 ? 'free' : next === 2 ? 'max ★★ on this target' : 'max ★ on this target')

// ---------------------------------------------------------------------------
// The playable board
// ---------------------------------------------------------------------------
type Mode = 'classic' | 'par'
const SIZE = N * CELL
const HINT_AFTER = 20
let nextId = 0

interface Round { board: number[]; ids: number[]; target: number; tier: number; par: number; parWays: number; trail: number[]; dead: number[] }
function makeRound(mode: Mode, index: number, board = newBoard(), ids = board.map(() => ++nextId), force?: number): Round {
  const tier = force ?? tierOf(index)
  const target = mode === 'classic' ? pickTarget(Math.random, board, 'small').target : scarceTarget(board, tier)
  return { board, ids, target, tier, ...solve(board, target) }
}

function Game({ mode, moment, onFinish }: { mode: Mode; moment: { kind: string; n: number }; onFinish: () => void }) {
  const [index, setIndex] = useState(0)
  const [round, setRound] = useState<Round>(() => makeRound(mode, 0))
  const [chain, setChainS] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [stamp, setStamp] = useState<StampData | null>(null)
  const [found, setFound] = useState<number[] | null>(null)
  const [stars, setStars] = useState<number[]>([])
  const [run, setRun] = useState(0)
  const [parCount, setParCount] = useState(0)
  const [rung, setRung] = useState<string | null>(null)
  const [wobble, setWobble] = useState(0)
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [left, setLeft] = useState(90)
  const [hint, setHint] = useState(0)
  const [hintOpen, setHintOpen] = useState(false)
  const [onTarget, setOnTarget] = useState(0)
  const [pi, react] = usePi(mode === 'classic' && left < 10 ? 'nervous' : hintOpen && hint === 0 ? 'think' : 'focus')
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const reached = useRef(false)
  const svg = useRef<SVGSVGElement>(null)
  const card = useAnimationControls(), shake = useAnimationControls()
  const fid = useRef(0)
  const seenMoment = useRef(moment.n)

  const hunt = mode === 'par' && index === 9
  const setChain = (c: number[]) => { chainRef.current = c; setChainS(c) }
  const sum = chain.reduce((a, i) => a + round.board[i], 0)

  // One clock: the countdown in Classic, and the seconds on this target (hints open at 20).
  useEffect(() => {
    const id = setInterval(() => {
      if (mode === 'classic') setLeft(l => (l > 0 ? l - 1 : 90))
      setOnTarget(s => s + 1)
    }, 1000)
    return () => clearInterval(id)
  }, [mode])
  useEffect(() => { if (onTarget >= HINT_AFTER) setHintOpen(true) }, [onTarget])

  const float = (text: string, color: string) => {
    const id = ++fid.current
    setFloaters(f => [...f, { id, text, color }])
    setTimeout(() => setFloaters(f => f.filter(x => x.id !== id)), 900)
  }
  const showStamp = (s: StampData) => { setStamp(s); setTimeout(() => setStamp(null), 900) }

  const startTarget = (r: Round) => {
    setRound(r); setWobble(w => w + 1); setFound(null)
    setHint(0); setHintOpen(false); setOnTarget(0)
  }

  const advance = (cells: number[], gained?: number) => {
    const n = index + 1
    if (gained !== undefined) setStars(s => [...s, gained])
    if (mode === 'par' && n >= 10) { setTimeout(onFinish, 700); return }
    const gone = new Set(cells)
    const board = round.board.map((v, i) => (gone.has(i) ? rnd(1, 9) : v))
    const ids = round.ids.map((id, i) => (gone.has(i) ? ++nextId : id))
    const next = makeRound(mode, n, board, ids)
    if (mode === 'par' && next.tier > round.tier) {
      proto.tighten(); react('aha')
      setRung(n === 9 ? 'The hunt: only one longest trail' : `Next rung: ${TIERS[next.tier].label.toLowerCase()}`)
      setTimeout(() => setRung(null), 1300)
    }
    setIndex(n); startTarget(next)
  }

  const land = (cells: number[]) => {
    const len = cells.length, atPar = len >= round.par
    if (hunt && !atPar) {
      sfx.retract(); react('aha'); setFound(cells); showStamp({ len, par: round.par, stars: starsFor(len, round.par, hint) })
      return
    }
    if (atPar) { proto.par(); react('cheer'); blast(0.6); setParCount(c => c + 1) } else { sfx.correct(run + 1); react('correct') }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    if (mode === 'classic') {
      const r = run + 1
      setRun(r)
      const xp = 5 * len * comboMult(r) + (atPar ? 10 : 0)
      float(`+${xp}`, atPar ? '#d99a00' : '#138a66')
      showStamp({ len, par: round.par })
      advance(cells)
    } else {
      const s = starsFor(len, round.par, hint)
      showStamp({ len, par: round.par, stars: s })
      advance(cells, s)
    }
  }

  const overshoot = () => {
    sfx.wrong(); buzz(); react('oops'); setOver(true); setRun(0); setHintOpen(true)
    shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setOver(false); setChain([]); setTip(null) }, 420)
  }

  const takeHint = () => {
    const next = hint + 1
    sfx.tap(); setHint(next)
    if (mode === 'classic' && next >= 2 && run > 0) { setRun(0); float('combo reset', '#d64545') }
  }

  // Buttons in the moments panel play each moment on demand.
  useEffect(() => {
    if (moment.n === seenMoment.current) return
    seenMoment.current = moment.n
    const k = moment.kind
    if (k === 'par') land(round.trail)
    else if (k === 'short') { const len = Math.max(2, round.par - 1); showStamp({ len, par: round.par, stars: mode === 'par' ? starsFor(len, round.par, hint) : undefined }); sfx.correct(1); react('correct') }
    else if (k === 'over') overshoot()
    else if (k === 'hints') { setHintOpen(true); sfx.tap() }
    else if (k === 'tighten' && mode === 'par') { const t = Math.min(3, round.tier + 1); proto.tighten(); react('aha'); setRung(`Next rung: ${TIERS[t].label.toLowerCase()}`); setTimeout(() => setRung(null), 1300); startTarget(makeRound(mode, index, round.board, round.ids, t)) }
    else if (k === 'hunt' && mode === 'par') { proto.tighten(); setStars([3, 3, 2, 3, 2, 3, 3, 1, 2]); setIndex(9); setRung('The hunt: only one longest trail'); setTimeout(() => setRung(null), 1300); startTarget(makeRound(mode, 9, round.board, round.ids, 3)) }
  }, [moment.n]) // eslint-disable-line

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  const hit = (p: { x: number; y: number }) => round.board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== null || over) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault(); active.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId)
    reached.current = false; setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e); setTip(p)
    const i = hit(p); if (i < 0) return
    const r = step(round.board, chainRef.current, i, round.target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; overshoot(); return }
    sfx.plink(r.chain.length - 1)
    if (r.chain.length === round.par && !reached.current) { reached.current = true; proto.reach() }
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    if (c.length >= 2 && c.reduce((a, i) => a + round.board[i], 0) === round.target) land(c)
    else if (c.length) sfx.retract()
    setChain([]); setTip(null)
  }

  const shown = chain.length ? chain : found ?? []
  const mult = comboMult(run)
  return (
    <div className="select-none">
      {/* Top bar */}
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center text-lilac-d"><Icon name="x" size={24} weight={3} /></div>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          {mode === 'classic'
            ? <motion.div className="h-full rounded-full" animate={{ width: `${(left / 90) * 100}%`, backgroundColor: left < 10 ? '#ff6b6b' : '#22c493' }} transition={{ duration: 0.2 }} />
            : <motion.div className="h-full rounded-full bg-lilac" animate={{ width: `${(index / 10) * 100}%` }} />}
        </div>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d">
          {mode === 'classic' ? <>{left}s</> : <><Icon name="clock" size={18} />{Math.floor((40 + index * 18 + onTarget) / 60)}:{String((40 + index * 18 + onTarget) % 60).padStart(2, '0')}</>}
        </div>
      </div>
      {mode === 'classic' && (
        <div className="mt-3 flex justify-center gap-2 text-sm font-extrabold">
          <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-3 py-1 text-[light-dark(#8a5a00,#ffd36b)]">{index} trails · {parCount} at par</span>
          {run > 0 && <span className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]"><Icon name="flame" size={15} />{run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}</span>}
        </div>
      )}
      {mode === 'par' && <TenSlots stars={stars} at={index} />}

      <TargetCard pi={pi} sum={sum} target={round.target} targetKey={`${round.target}-${index}-${wobble}`} parts={chain.map(i => round.board[i])} over={over} card={card} floaters={floaters}>
        <Stamp s={stamp} />
        <AnimatePresence>
          {rung && (
            <motion.div initial={{ y: 10, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="pointer-events-none absolute inset-x-0 -bottom-4 z-20 flex justify-center">
              <div className="flex items-center gap-1 rounded-full bg-violet px-3 py-1 text-sm font-extrabold text-white shadow-[0_3px_0_#4a2fc4]"><Icon name="ladder" size={15} />{rung}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </TargetCard>
      <ParStrip parWays={mode === 'par' ? round.parWays : undefined} par={round.par} len={chain.length} wobble={wobble} />

      {/* flow-root keeps the board's top margin inside, so the hint layer lines up with it. */}
      <div className="relative flow-root">
        <TrailBoard board={round.board} ids={round.ids} chain={shown} over={over} tip={tip} shake={shake} svgRef={svg}
          onDown={down} onMove={move} onUp={up} label={`Make ${round.target}. Par ${round.par}.`} />
        {hint > 0 && <HintLayer step={hint} dead={round.dead} trail={round.trail} chain={chain} />}
      </div>

      {/* The hint row: nothing until an overshoot or 20 s on this target, then one step at a time. */}
      <div className="mt-3 flex min-h-12 flex-col items-center justify-center gap-1">
        <AnimatePresence mode="popLayout">
          {hint > 0 && (
            <motion.p key={`say${hint}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center text-sm font-bold text-ink" aria-live="polite">
              {HINTS[hint - 1].say(round.target)}{hint === 1 && round.dead.length === 0 ? ' (Every number is in a longest trail here.)' : ''}
            </motion.p>
          )}
          {hintOpen && hint < 3 && (
            <motion.div key={`btn${hint}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="flex items-center gap-2">
              <Btn tone="sun" depth={4} className="flex items-center gap-1.5 px-3 py-2 text-sm" silent onClick={takeHint}>
                <Icon name="lightbulb" size={16} />Hint {hint + 1}/3: {HINTS[hint].btn}
              </Btn>
              <span className="text-xs font-bold text-muted">{hintCost(mode, hint + 1)}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {hunt && (
        <div className="mt-1 flex min-h-11 items-center justify-center gap-2">
          {found
            ? <>
                <span className="text-sm font-bold text-muted">{found.length} of {round.par}: a longer one exists</span>
                <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => { const f = found; sfx.correct(1); advance(f, starsFor(f.length, round.par, hint)) }}>Take {'★'.repeat(starsFor(found.length, round.par, hint))}</Btn>
              </>
            : <span className="text-sm font-bold text-muted">The hunt: make it with {round.par} numbers. Shorter trails stay on the board.</span>}
        </div>
      )}
      {mode === 'classic' && <div className="mt-1 flex justify-center"><button className="rounded-xl px-3 py-2 font-extrabold text-muted">Skip target</button></div>}
      <p className="mt-3 text-center text-xs font-bold text-muted">Prototype cheat: a longest trail is {round.trail.map(i => round.board[i]).join(' + ')}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Setup and results mocks
// ---------------------------------------------------------------------------
const BLURB: Record<Mode, string> = {
  classic: 'Today\'s timed game and targets. New: par dots, and a trail that uses the most numbers possible earns a PAR! stamp and +10.',
  par: 'Ten targets, the clock counts up, stars against par. Targets 1–9 climb from many longest trails to two or three. Target 10 has only one, and it stays until you find it or take a shorter trail\'s stars.',
}

function Setup({ mode, setMode, onStart }: { mode: Mode; setMode: (m: Mode) => void; onStart: () => void }) {
  return (
    <div>
      <Card className="space-y-4">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Game</div>
          <Segmented value={mode} onChange={setMode} options={[{ v: 'classic', label: 'Classic' }, { v: 'par', label: 'Par' }]} />
        </div>
        {mode === 'classic'
          ? <div><div className="mb-2 font-display text-lg font-semibold">Time</div><Segmented value={90} onChange={() => {}} options={[{ v: 60, label: '60s' }, { v: 90, label: '90s' }, { v: 0, label: 'Calm' }]} /></div>
          : (
            <div>
              <div className="mb-2 font-display text-lg font-semibold">The climb</div>
              <div className="grid grid-cols-4 gap-2">
                {TIERS.map((t, i) => (
                  <div key={i} className="rounded-2xl py-2 text-center text-xs font-extrabold" style={{ background: PALETTE[t.tone][0], color: PALETTE[t.tone][2], boxShadow: `0 4px 0 ${PALETTE[t.tone][1]}` }}>
                    <div className="num text-lg">{['1–3', '4–6', '7–9', '10'][i]}</div>{i === 3 ? 'The hunt' : t.short}
                  </div>
                ))}
              </div>
            </div>
          )}
        <p className="text-sm font-semibold text-muted">Par is the most numbers any trail can use to make the target. Stuck? A hint appears after a miss or 20 seconds.</p>
      </Card>
      <Btn tone="mint" onClick={onStart} className="mt-4 w-full py-4 text-2xl">START</Btn>
    </div>
  )
}

function Results({ mode }: { mode: Mode }) {
  const tiles = mode === 'classic'
    ? [['TRAILS', 'mint', 14], ['AT PAR', 'sun', 5], ['BEST', 'sky', 16]] as const
    : [['STARS', 'sun', '24/30'], ['AT PAR', 'mint', '6/10'], ['TIME', 'sky', '3:42']] as const
  return (
    <div className="text-center">
      <div className="text-sm font-extrabold tracking-widest text-lilac-d">{mode === 'classic' ? 'SUM TRAIL' : 'SUM TRAIL · PAR'}</div>
      <div className="font-display text-4xl font-bold">{mode === 'classic' ? '14 trails!' : '24 stars!'}</div>
      <div className="mt-1 font-bold text-muted">{mode === 'classic' ? '5 at par · 1 hint' : 'You found the only longest trail on target 10 · 2 hints'}</div>
      <motion.div initial="h" animate="s" transition={{ staggerChildren: 0.08 }} className="mt-5 grid grid-cols-3 gap-3">
        {tiles.map(([l, t, v]) => <PopTile key={l} label={l} tone={t}>{v}</PopTile>)}
      </motion.div>
      {mode === 'par' && (
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why the longest trail is hard</div>
          <p className="mt-1 text-sm font-semibold text-body">Small numbers stretch a trail; big ones end it. The longest trail strings together the smallest numbers it can reach, and the last few must land exactly. Ruling out numbers first, as hint 1 does, shrinks the search.</p>
        </Card>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The lab page
// ---------------------------------------------------------------------------
export default function SumTrailParProto() {
  const [mode, setMode] = useState<Mode>('par')
  const [screen, setScreen] = useState<'setup' | 'play' | 'done'>('play')
  const [moment, setMoment] = useState({ kind: '', n: 0 })
  const [game, setGame] = useState(0)
  const fire = (kind: string) => setMoment(m => ({ kind, n: m.n + 1 }))
  const moments: [string, string][] = [['par', 'Clear at par'], ['short', 'Clear 1 short'], ['over', 'Overshoot'], ['hints', 'Open hints now'],
    ...(mode === 'par' ? [['tighten', 'Next rung'], ['hunt', 'Jump to the hunt']] as [string, string][] : [])]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sum Trail: par" sub="Par, scarce targets and hints." back="/lab" />
      <div className="space-y-2">
        <Segmented value={mode} onChange={m => { setMode(m); setGame(g => g + 1) }} options={[{ v: 'classic', label: 'Classic + par' }, { v: 'par', label: 'Par (ten + hunt)' }]} />
        <Segmented value={screen} onChange={s => { setScreen(s); setGame(g => g + 1) }} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'done', label: 'Results' }]} />
      </div>
      <p className="mt-3 text-sm font-semibold text-muted">{BLURB[mode]}</p>
      <div className="mt-4">
        {screen === 'setup' && <Setup mode={mode} setMode={setMode} onStart={() => setScreen('play')} />}
        {screen === 'play' && <Game key={`${mode}-${game}`} mode={mode} moment={moment} onFinish={() => setScreen('done')} />}
        {screen === 'done' && <Results mode={mode} />}
      </div>
      {screen === 'play' && (
        <Card className="mt-6">
          <div className="font-display text-lg font-semibold">Moments</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {moments.map(([k, l]) => <Btn key={k} tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => fire(k)}>{l}</Btn>)}
          </div>
          <div className="mt-3 font-display text-lg font-semibold">New sounds</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn tone="sun" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.par}>par</Btn>
            <Btn tone="violet" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.tighten}>tighten</Btn>
            <Btn tone="sky" depth={4} className="px-3 py-2 text-sm" silent onClick={proto.reach}>reach</Btn>
          </div>
        </Card>
      )}
    </div>
  )
}
