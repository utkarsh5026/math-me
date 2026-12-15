import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { PopTile, blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { starsFor, wrongClaimMsg } from '../lib/puzzle'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * PROTOTYPE: Wrap. Slide whole rows and columns; whatever falls off one edge
 * comes back on the other. Three looks to compare:
 *
 *  A  Candy tiles   Slide's sibling: row-coloured number tiles, chevron nubs.
 *  B  Gumdrop gang  The tiles are critters with faces who ride the rows.
 *  C  Window        Picture pieces, with a faded ring showing what wraps in.
 *
 * Fake data only: boards come from a tiny local scrambler, "par" is the
 * scramble length, and nothing is saved or rewarded. The real mode gets its
 * logic, exact par and tests in src/lib/wrap.ts.
 */

type Skin = 'candy' | 'gum' | 'window'
type Axis = 'row' | 'col'
type Screen = 'play' | 'proof' | 'results'
type Level = 'Learn' | 'Easy' | 'Medium' | 'Hard'
const LEVELS: readonly Level[] = ['Learn', 'Easy', 'Medium', 'Hard']
const LEVEL_INFO: Record<Level, { n: number; par: string; len: number; cant: boolean }> = {
  Learn: { n: 3, par: '2–4', len: 3, cant: false },
  Easy: { n: 3, par: '5–8', len: 6, cant: true },
  Medium: { n: 4, par: '5–7', len: 6, cant: false },
  Hard: { n: 5, par: '6–8', len: 7, cant: true },
}

/** Row colours, as in Slide: face, 3D side, ink. */
const ROW = [PALETTE.sky, PALETTE.pink, PALETTE.sun, PALETTE.mint, PALETTE.lilac] as const
const LOOP_COLOURS = ['#ff6b6b', '#7b61ff', '#22c493', '#d99a00', '#2a9fd6', '#d65a8a']

// ---------- tiny local board logic (the real one moves to src/lib/wrap.ts) ----------

const mod = (a: number, m: number) => ((a % m) + m) % m

/** Shift one line by k cells (k > 0 is right or down), wrapping round. */
function shift(board: number[], n: number, axis: Axis, index: number, k: number) {
  const b = board.slice()
  for (let i = 0; i < n; i++) {
    if (axis === 'row') b[index * n + mod(i + k, n)] = board[index * n + i]
    else b[mod(i + k, n) * n + index] = board[i * n + index]
  }
  return b
}

/** The loops of the permutation, as lists of cells. A loop of k tiles is k − 1 swaps. */
function loops(board: number[]) {
  const seen = board.map(() => false), out: number[][] = []
  board.forEach((t, i) => {
    if (t === i || seen[i]) return
    const loop: number[] = []
    for (let j = i; !seen[j]; j = board[j]) { seen[j] = true; loop.push(j) }
    out.push(loop)
  })
  return out
}
const swapsOf = (board: number[]) => loops(board).reduce((s, l) => s + l.length - 1, 0)
const solved = (board: number[]) => board.every((t, i) => t === i)

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A scramble of `len` single steps; an impossible board then has two tiles swapped by Pi. */
function scramble(n: number, len: number, impossible: boolean, seed: number) {
  const r = rng(seed)
  for (;;) {
    let b = Array.from({ length: n * n }, (_, i) => i), last = ''
    for (let s = 0; s < len; s++) {
      const axis: Axis = r() < 0.5 ? 'row' : 'col', index = Math.floor(r() * n), k = r() < 0.5 ? 1 : -1
      if (last === `${axis}${index}${-k}`) { s--; continue }
      last = `${axis}${index}${k}`
      b = shift(b, n, axis, index, k)
    }
    if (impossible) { const i = Math.floor(r() * n * n); let j = Math.floor(r() * n * n); if (j === i) j = (i + 1) % (n * n); [b[i], b[j]] = [b[j], b[i]] }
    if (!solved(b)) return b
    seed++
  }
}

/** Lines (rows and columns) that are fully home. */
const doneLines = (board: number[], n: number) => {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (Array.from({ length: n }, (_, c) => i * n + c).every(p => board[p] === p)) out.push(`row${i}`)
    if (Array.from({ length: n }, (_, r) => r * n + i).every(p => board[p] === p)) out.push(`col${i}`)
  }
  return out
}

// ---------- proposed sounds (move into sfx in src/lib/sound.ts when built) ----------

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
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** A tile goes over the edge and comes back round: a quick rising "whoop" with a tiny sparkle. */
  wrap() { tone(1100, 0, 0.07, 'sine', 0.06, 1650); tone(1650, 0.05, 0.05, 'triangle', 0.03) },
  /** Direction B: a critter rides round the edge, a little "wheee" (pitch by its row). */
  wheee(row = 0) { const f = 640 + row * 60; tone(f, 0, 0.16, 'triangle', 0.06, f * 2.1) },
  /** The proof lands: low note, a fourth up, then a held fifth, like a lock clicking shut. */
  proved() { tone(392, 0, 0.12, 'triangle', 0.12); tone(523, 0.1, 0.12, 'triangle', 0.12); tone(784, 0.2, 0.4, 'sine', 0.12, 800) },
}

// ---------- the board ----------

interface Drag { axis: Axis; index: number; off: number }
interface Fx { k: number; pops: number[]; lines: string[]; shake: number }

interface BoardProps {
  skin: Skin; n: number; board: number[]; drag: Drag | null; fx: Fx; wave: boolean; nums: boolean
  loopsShown?: number[][] | null; hintNub?: string | null; disabled?: boolean
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
  onNub?: (axis: Axis, index: number, k: number) => void
  cellRef?: (cell: number) => void
}

/**
 * The wrap board. Every tile is drawn at its torus position; the dragged line
 * is drawn three times over, so a tile sliding off one edge is already sliding
 * in at the other, and the board clips the rest.
 */
function Board({ skin, n, board, drag, fx, wave, nums, loopsShown, hintNub, disabled, onDown, onMove, onUp, onNub, cellRef }: BoardProps) {
  const [w, setW] = useState(0)
  const reduce = useReducedMotion()
  const boardEl = useRef<HTMLDivElement>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const set = () => setW(el.clientWidth)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const win = skin === 'window'
  const pad = win ? 0.42 : 0 // the faded ring in C shows this much of each wrapped neighbour
  const cell = w / (n + 2 * pad), o = pad * cell, N = n * cell
  useEffect(() => { if (cell) cellRef?.(cell) }, [cell, cellRef])

  // the wrong-claim shake
  useEffect(() => {
    if (!fx.shake || !boardEl.current || reduce) return
    animate(boardEl.current, { x: [0, -9, 9, -6, 6, 0] }, { duration: 0.4 })
  }, [fx.shake, reduce])

  const lo = win ? -1 : 0, hi = win ? n : n - 1
  const pieces: { key: string; tile: number; x: number; y: number; ghost: boolean; moving: boolean }[] = []
  if (w > 0) {
    const ghostAt = (x: number, y: number) => { const cx = x + cell / 2 - o, cy = y + cell / 2 - o; return cx < 0 || cx > N || cy < 0 || cy > N }
    for (let vr = lo; vr <= hi; vr++) for (let vc = lo; vc <= hi; vc++) {
      const r = mod(vr, n), c = mod(vc, n)
      if (drag && (drag.axis === 'row' ? r === drag.index : c === drag.index)) continue
      const x = o + vc * cell, y = o + vr * cell
      pieces.push({ key: `s${vr}:${vc}`, tile: board[r * n + c], x, y, ghost: ghostAt(x, y), moving: false })
    }
    if (drag) {
      const off = mod(drag.off, N)
      for (let a = lo; a <= hi; a++) {
        if (mod(a, n) !== drag.index) continue
        for (let b = -n - 1; b <= 2 * n; b++) {
          const along = o + b * cell + off - N
          if (along < -cell || along > w) continue
          const tile = drag.axis === 'row' ? board[drag.index * n + mod(b - n, n)] : board[mod(b - n, n) * n + drag.index]
          const x = drag.axis === 'row' ? along : o + a * cell, y = drag.axis === 'row' ? o + a * cell : along
          pieces.push({ key: `d${a}:${b}`, tile, x, y, ghost: ghostAt(x, y), moving: true })
        }
      }
    }
  }
  const look = drag ? (drag.axis === 'row' ? { x: Math.sign(drag.off), y: 0 } : { x: 0, y: Math.sign(drag.off) }) : { x: 0, y: 0 }
  const nubs = !win && onNub
  const nubPx = 26

  return (
    <div className="relative mx-auto w-full max-w-md" style={{ padding: nubs ? nubPx + 4 : 0 }}>
      {/* chevron nubs at the ends of every row and column (A and B) */}
      {nubs && w > 0 && Array.from({ length: n }, (_, i) => (
        (['row', 'col'] as const).flatMap(axis => [-1, 1].map(k => {
          const id = `${axis}${i}${k}`
          const along = nubPx + 4 + i * cell + cell * 0.2, len = cell * 0.6
          const style = axis === 'row'
            ? { top: along, height: len, width: nubPx, [k < 0 ? 'left' : 'right']: 0 }
            : { left: along, width: len, height: nubPx, [k < 0 ? 'top' : 'bottom']: 0 }
          const glyph = axis === 'row' ? (k < 0 ? 'rotate-0' : 'rotate-180') : (k < 0 ? 'rotate-90' : '-rotate-90')
          return (
            <motion.button key={id} type="button" disabled={disabled} aria-label={`Slide ${axis} ${i + 1} ${axis === 'row' ? (k < 0 ? 'left' : 'right') : (k < 0 ? 'up' : 'down')}`}
              onClick={() => onNub!(axis, i, k)} whileTap={{ scale: 0.85 }}
              className={`absolute grid place-items-center text-muted hover:text-ink disabled:opacity-40 ${skin === 'gum' ? 'rounded-full' : 'rounded-xl'} bg-card shadow-[0_3px_0_var(--color-side)]`}
              style={style}>
              {hintNub === id && <motion.span className="absolute -inset-1.5 rounded-2xl border-[3px] border-sun" animate={{ scale: [1, 1.15, 1], opacity: [1, 0.5, 1] }} transition={{ duration: 1, repeat: Infinity }} />}
              <Icon name="back" size={16} className={glyph} />
            </motion.button>
          )
        }))
      ))}
      <div ref={boardEl}
        className={`relative aspect-square w-full touch-none select-none overflow-hidden ${win ? 'rounded-3xl' : 'rounded-2xl bg-soft shadow-[inset_0_3px_0_var(--color-side)]'}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="group" aria-label={`Wrap board, ${n} by ${n}. Drag a row or column; tiles that leave one edge come back on the other.`}>
        <div ref={measure} className="absolute inset-0">
          {/* B: the belts the critters ride on */}
          {skin === 'gum' && w > 0 && Array.from({ length: n }, (_, i) => (
            <div key={i} className="absolute left-1 right-1 rounded-full bg-line/60" style={{ top: i * cell + cell * 0.72, height: cell * 0.14 }} />
          ))}
          {/* C: the real board inside the faded ring */}
          {win && w > 0 && <div className="pointer-events-none absolute rounded-2xl border-[3px] border-dashed border-line" style={{ left: o - 3, top: o - 3, width: N + 6, height: N + 6 }} />}
          {pieces.map(p => {
            const home = board[p.tile] === p.tile && !p.moving
            const hr = Math.floor(p.tile / n), hc = p.tile % n
            return (
              <Piece key={p.key} skin={skin} n={n} tile={p.tile} x={p.x} y={p.y} size={cell} ghost={p.ghost} home={home && !p.ghost} nums={nums}
                look={p.moving ? look : { x: 0, y: 0 }} fxKey={fx.k} pop={!p.ghost && !p.moving && fx.pops.includes(p.tile)}
                wave={wave && !p.ghost ? (hr + hc) * 0.06 : null} />
            )
          })}
          {/* a row or column clicking into place: a shine sweeps along it */}
          {fx.lines.map(l => {
            const row = l.startsWith('row'), i = Number(l.slice(3))
            return (
              <div key={`${fx.k}-${l}`} aria-hidden="true" className="pointer-events-none absolute z-20 overflow-hidden rounded-xl"
                style={row ? { top: o + i * cell, left: o, width: N, height: cell } : { left: o + i * cell, top: o, width: cell, height: N }}>
                <motion.div className={row ? 'h-full w-1/2' : 'h-1/2 w-full'}
                  style={{ background: `linear-gradient(${row ? 100 : 190}deg, transparent, rgba(255,255,255,.85), transparent)` }}
                  initial={row ? { x: '-100%' } : { y: '-100%' }} animate={row ? { x: '220%' } : { y: '220%' }} transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }} />
              </div>
            )
          })}
          {loopsShown && w > 0 && <LoopArrows loops={loopsShown} board={board} n={n} cell={cell} o={o} />}
        </div>
      </div>
    </div>
  )
}

function Piece({ skin, n, tile, x, y, size, ghost, home, nums, look, fxKey, pop, wave }: {
  skin: Skin; n: number; tile: number; x: number; y: number; size: number; ghost: boolean; home: boolean; nums: boolean
  look: { x: number; y: number }; fxKey: number; pop: boolean; wave: number | null
}) {
  const fxRef = useRef<HTMLDivElement>(null), ringRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!pop || !fxRef.current || !ringRef.current) return
    animate(fxRef.current, { scale: [1, 1.12, 1] }, { duration: 0.32 })
    animate(ringRef.current, { opacity: [0.95, 0], scale: [0.9, 1.3] }, { duration: 0.5, ease: 'easeOut' })
  }, [fxKey, pop])
  const [face, side, ink] = ROW[Math.floor(tile / n)]
  const gap = Math.max(3, size * 0.06)
  const font = n === 3 ? 'text-4xl' : n === 4 ? 'text-3xl' : 'text-xl'
  return (
    <div className="absolute top-0 left-0" style={{ transform: `translate(${x}px, ${y}px)`, width: size, height: size, padding: gap / 2, opacity: ghost ? (skin === 'window' ? 0.35 : 0.55) : 1 }}>
      <div ref={fxRef} className="h-full w-full">
        <motion.div className="relative h-full w-full" animate={wave !== null ? { scale: [1, 1.15, 1], rotate: [0, -5, 0] } : { scale: 1, rotate: 0 }} transition={{ delay: wave ?? 0, duration: 0.45 }}>
          {skin === 'candy' && (
            <div className={`num grid h-full w-full place-items-center rounded-xl font-bold leading-none ${font}`} style={{ background: face, color: ink, boxShadow: `0 ${size > 70 ? 5 : 4}px 0 ${side}` }}>{tile + 1}</div>
          )}
          {skin === 'gum' && <Critter tile={tile} home={home} look={look} size={size - gap} face={face} side={side} ink={ink} />}
          {skin === 'window' && (
            <div className="relative h-full w-full overflow-hidden rounded-lg" style={{ boxShadow: home ? 'none' : '0 3px 0 var(--color-side)' }}>
              <svg viewBox={`${(tile % n) * 100} ${Math.floor(tile / n) * 100} 100 100`} className="block h-full w-full" aria-hidden="true">
                <use href={`#wrap-pic-${n}`} />
              </svg>
              {!home && <span className="pointer-events-none absolute inset-0 rounded-lg border-2 border-white/70" />}
              {nums && <span className="num absolute top-1 left-1 rounded-md bg-white/85 px-1 text-xs font-bold text-deep">{tile + 1}</span>}
            </div>
          )}
          <span ref={ringRef} aria-hidden="true" className="pointer-events-none absolute -inset-1 rounded-2xl border-4 border-white opacity-0" />
        </motion.div>
      </div>
    </div>
  )
}

/** Direction B: a gumdrop critter. Eyes look the way its row is moving; at home it smiles with happy eyes. */
function Critter({ tile, home, look, size, face, side, ink }: { tile: number; home: boolean; look: { x: number; y: number }; size: number; face: string; side: string; ink: string }) {
  const lean = look.x * 7
  return (
    <motion.div className="relative h-full w-full" animate={{ rotate: lean, y: home ? [0, -3, 0] : 0 }} transition={home ? { y: { duration: 1.6, repeat: Infinity, delay: (tile % 5) * 0.2 } } : { type: 'spring', stiffness: 500, damping: 20 }}>
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
        <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={side} transform="translate(0 5)" />
        <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={face} />
        <ellipse cx="36" cy="30" rx="10" ry="6" fill="#fff" opacity=".45" />
        {home ? <>
          <path d="M28 50 q7 -8 14 0M58 50 q7 -8 14 0" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" />
          <path d="M40 64 q10 9 20 0" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" />
        </> : <>
          <circle cx="35" cy="50" r="9" fill="#fff" /><circle cx="65" cy="50" r="9" fill="#fff" />
          <circle cx={35 + look.x * 4} cy={50 + look.y * 4} r="4.6" fill={ink} /><circle cx={65 + look.x * 4} cy={50 + look.y * 4} r="4.6" fill={ink} />
          <path d={look.x || look.y ? 'M44 67 q6 5 12 0' : 'M45 66 h10'} fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        </>}
      </svg>
      {size > 44 && <span className="num absolute bottom-[6%] left-1/2 -translate-x-1/2 rounded-full bg-white/80 px-1.5 text-[11px] font-bold leading-4 text-deep">{tile + 1}</span>}
    </motion.div>
  )
}

/** Direction C: one picture split into pieces. Diagonal candy stripes and a ring make every piece different. */
function PictureDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        {[3, 4, 5].map(n => {
          const s = n * 100, band = s / 5
          const cols = ['#6fd3ff', '#ff8fb8', '#ffc83d', '#22c493', '#c9b8ff', '#ffa76b']
          return (
            <g key={n} id={`wrap-pic-${n}`}>
              <rect width={s} height={s} fill="#6fd3ff" />
              {Array.from({ length: 12 }, (_, i) => <polygon key={i} points={`${(i - 5) * band},0 ${(i - 4) * band},0 ${(i - 4) * band + s},${s} ${(i - 5) * band + s},${s}`} fill={cols[i % cols.length]} />)}
              <circle cx={s / 2} cy={s / 2} r={s * 0.33} fill="none" stroke="#ffffff" strokeWidth={s * 0.09} />
              <circle cx={s / 2} cy={s / 2} r={s * 0.33} fill="none" stroke="#7b61ff" strokeWidth={s * 0.04} />
              <circle cx={s / 2} cy={s / 2} r={s * 0.13} fill="#ff6b6b" stroke="#fff" strokeWidth={s * 0.02} />
              {[[0.12, 0.12], [0.88, 0.14], [0.14, 0.86], [0.86, 0.88]].map(([x, y], i) => <circle key={i} cx={x * s} cy={y * s} r={s * 0.05} fill="#fff" stroke="#2a1f5c" strokeWidth={s * 0.012} />)}
            </g>
          )
        })}
      </defs>
    </svg>
  )
}

/** Arrows from each out-of-place tile to its home cell, coloured by loop. */
function LoopArrows({ loops: ls, board, n, cell, o }: { loops: number[][]; board: number[]; n: number; cell: number; o: number }) {
  const c = (p: number) => [o + (p % n) * cell + cell / 2, o + Math.floor(p / n) * cell + cell / 2]
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
      <defs>{LOOP_COLOURS.map((col, i) => (
        <marker key={i} id={`wrap-arrow-${i}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={col} /></marker>
      ))}</defs>
      {ls.map((loop, li) => loop.map((from, k) => {
        const to = board[from], [x1, y1] = c(from), [x2, y2] = c(to)
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1
        const bend = 0.18 * len, mx = (x1 + x2) / 2 - (dy / len) * bend, my = (y1 + y2) / 2 + (dx / len) * bend
        const shrink = cell * 0.28, sx = x1 + (dx / len) * shrink, sy = y1 + (dy / len) * shrink, ex = x2 - (dx / len) * shrink, ey = y2 - (dy / len) * shrink
        const col = LOOP_COLOURS[li % LOOP_COLOURS.length]
        return (
          <motion.path key={`${li}-${k}`} d={`M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}`} fill="none" stroke={col} strokeWidth={Math.max(3, cell * 0.06)} strokeLinecap="round"
            markerEnd={`url(#wrap-arrow-${li % LOOP_COLOURS.length})`} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
            transition={{ delay: 0.3 + li * 0.55 + k * 0.08, duration: 0.35 }}
            style={{ filter: 'drop-shadow(0 1.5px 0 rgba(255,255,255,.9))' }} />
        )
      }))}
    </svg>
  )
}

// ---------- screens ----------

const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Stat({ label, tone, bump, children }: { label: string; tone: 'sun' | 'sky' | 'orange'; bump?: number; children: ReactNode }) {
  const [face, side, ink] = PALETTE[tone]
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 flex h-9 items-center justify-center rounded-xl bg-card text-xl font-bold tabular-nums" style={{ color: `light-dark(${side}, ${face})` }}>
        <motion.span key={bump} className="inline-flex items-center" initial={bump ? { scale: 1.35, y: -2 } : false} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 15 }}>{children}</motion.span>
      </div>
    </div>
  )
}

/** Stars still in reach. When one slips away it tips off and falls. */
function StarMeter({ stars, capped }: { stars: number; capped: boolean }) {
  return (
    <span className="relative inline-flex items-center gap-0.5">
      <AnimatePresence initial={false}>
        {[0, 1, 2].filter(i => i < stars).map(i => (
          <motion.span key={i} exit={{ y: 26, rotate: 50, opacity: 0 }} transition={{ duration: 0.45, ease: 'easeIn' }}><Icon name="star" size={18} className="fill-current" /></motion.span>
        ))}
      </AnimatePresence>
      {capped && <Icon name="lock" size={14} className="ml-0.5 text-muted" />}
    </span>
  )
}

/** What a slide is in swaps, drawn as three (or n) tiles going round once. */
function SlideIsSwaps({ n, skin }: { n: number; skin: Skin }) {
  const [step, setStep] = useState(0)
  const reduce = useReducedMotion()
  useEffect(() => { if (reduce) return; const id = setInterval(() => setStep(s => s + 1), 1300); return () => clearInterval(id) }, [reduce])
  const k = Math.min(n, 5), size = 34
  return (
    <div className="flex flex-col items-center">
      <div className="relative overflow-hidden rounded-xl bg-soft p-1" style={{ width: k * size + 8, height: size + 8 }}>
        {Array.from({ length: k }, (_, i) => {
          const pos = mod(i + step, k)
          const [face, side, ink] = ROW[i % ROW.length]
          return (
            <motion.div key={i} className={`num absolute grid place-items-center font-bold ${skin === 'gum' ? 'rounded-full' : 'rounded-lg'}`}
              style={{ top: 4, left: 4, width: size - 4, height: size - 4, background: face, color: ink, boxShadow: `0 3px 0 ${side}` }}
              initial={false} animate={{ x: pos * size, opacity: pos === 0 && step > 0 ? [0, 1] : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>{i + 1}</motion.div>
          )
        })}
      </div>
      <div className="mt-1.5 text-xs font-extrabold text-muted">{k} tiles round a loop = {k - 1} swaps</div>
    </div>
  )
}

/** The reveal for a correct "Can't be done": loops counted one by one, then why slides can't fix an odd count. */
function Proof({ skin, n, board, nums, onCollect }: { skin: Skin; n: number; board: number[]; nums: boolean; onCollect: () => void }) {
  const ls = useMemo(() => loops(board), [board])
  const total = swapsOf(board)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const ids = ls.map((_, i) => window.setTimeout(() => { setShown(i + 1); sfx.plink(i * 2) }, 500 + i * 550))
    const end = window.setTimeout(() => { setShown(ls.length + 1); proto.proved(); buzz(40) }, 500 + ls.length * 550 + 300)
    return () => { ids.forEach(clearTimeout); clearTimeout(end) }
  }, [ls])
  const fx: Fx = { k: 0, pops: [], lines: [], shake: 0 }
  return (
    <Card className="text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <div className="mt-3"><Board skin={skin} n={n} board={board} drag={null} fx={fx} wave={false} nums={nums || skin === 'window'} loopsShown={ls} /></div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {ls.map((l, i) => (
          <motion.span key={i} initial={{ scale: 0.4, opacity: 0 }} animate={i < shown ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className="num rounded-full px-2.5 py-1 text-sm font-bold text-white" style={{ background: LOOP_COLOURS[i % LOOP_COLOURS.length] }}>
            loop of {l.length} → {l.length - 1}
          </motion.span>
        ))}
        <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={shown > ls.length ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 400, damping: 14 }}
          className="num rounded-full bg-violet px-3 py-1 font-bold text-white shadow-[0_3px_0_#4a2fc4]">= {total} swaps · odd</motion.span>
      </div>
      <div className="mt-4 rounded-2xl bg-soft p-3"><SlideIsSwaps n={n} skin={skin} /></div>
      <p className="mx-auto mt-3 max-w-[36ch] font-semibold text-body">
        Every slide adds {n - 1} swaps, an even number, so the count stays odd forever. A solved board needs 0. No slides can get there.
      </p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}

function Results({ n, level, moves, par, ms, stars, onAgain }: { n: number; level: Level; moves: number; par: number; ms: number; stars: number; onAgain: () => void }) {
  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <motion.div initial={{ scale: 0.3, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="inline-block"><Mascot mood={stars === 3 ? 'starstruck' : 'party'} loop size={120} /></motion.div>
        <div className="mt-1 text-sm font-extrabold tracking-widest text-lilac-d">{n}×{n} · {level.toUpperCase()} · SOLVED</div>
        <div className="font-display text-5xl font-bold leading-tight text-violet-d">{stars === 3 ? 'At par!' : 'Solved!'}</div>
        <div className="mt-1 font-bold text-muted">Par is {par}. Best on this level: 0:31 · {par} moves</div>
      </div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }} className="mt-5 grid grid-cols-3 gap-2.5">
        <PopTile label="MOVES" tone="sun">{moves}/{par}</PopTile>
        <PopTile label="TIME" tone="sky">{fmt(ms)}</PopTile>
        <PopTile label="STARS" tone="orange">{stars}/3</PopTile>
      </motion.div>
      <Card className="mt-4">
        <div className="text-xs font-extrabold tracking-widest text-muted">WHY HALF THE BOARDS ARE STUCK</div>
        <p className="mt-1 font-semibold text-body">
          {n % 2 ? `On a ${n}-wide board a slide moves ${n} tiles round a loop: ${n - 1} swaps, always even. So a board that needs an odd number of swaps can never be solved.`
            : `On a ${n}-wide board a slide is ${n - 1} swaps, an odd number, so slides can fix either kind of board. Every ${n}×${n} board can be solved.`}
        </p>
      </Card>
      <div className="mt-6 flex flex-col gap-3">
        <Btn tone="mint" onClick={onAgain} className="w-full text-xl">Next board</Btn>
        <Btn tone="white" onClick={onAgain}>Back home (prototype)</Btn>
      </div>
    </div>
  )
}

/** The proposed Home card icon: a square with an arrow that leaves one side and comes back in the other. */
function WrapIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" strokeDasharray="3 3" />
      <path d="M1 12h7M16 12h7M20 9l3 3-3 3M5 9L8 12 5 15" />
    </svg>
  )
}
function HomeCardPreview() {
  const [face, side, text] = PALETTE.lime
  return (
    <div className="w-44 rounded-3xl" style={{ boxShadow: `0 5px 0 ${side}` }}>
      <div className="flex flex-col rounded-3xl p-4" style={{ background: face, color: text }}>
        <WrapIcon size={40} />
        <span className="mt-3 font-display text-xl font-bold leading-tight">Wrap</span>
        <span className="mt-0.5 text-sm font-bold opacity-80">Slide rows round the edge</span>
      </div>
    </div>
  )
}

// ---------- the page ----------

const DIRS: { v: Skin; label: string; blurb: string }[] = [
  { v: 'candy', label: 'A Candy', blurb: 'Slide\'s sibling. Row-coloured number tiles; drag a line or tap the chevrons at its ends. The line slides out one side and in the other. Calm, clean, fast.' },
  { v: 'gum', label: 'B Gumdrops', blurb: 'The tiles are a gang of gumdrop critters riding belts. They lean and look the way they are going, say "wheee" as they wrap, and bob with happy eyes once home. Louder and sillier.' },
  { v: 'window', label: 'C Window', blurb: 'One picture cut into pieces. A faded ring around the board shows what is on the far side, so the wrap is always visible; tap a faded piece to pull its line in. Seams vanish as the picture comes together. Calmest.' },
]

export default function WrapProto() {
  const [skin, setSkin] = useState<Skin>('candy')
  const [screen, setScreen] = useState<Screen>('play')
  const [level, setLevel] = useState<Level>('Easy')
  const [seed, setSeed] = useState(7)
  const [cant, setCant] = useState(false)
  const info = LEVEL_INFO[level], n = info.n
  const impossible = cant && n % 2 === 1
  const start = useMemo(() => scramble(n, info.len, impossible, seed), [n, info.len, impossible, seed])
  const proofBoard = useMemo(() => (n % 2 && impossible ? start : scramble(3, 6, true, seed)), [n, impossible, start, seed])
  const par = info.len // fake: the real par comes from the exact solver
  const [board, setBoard] = useState(start)
  const [history, setHistory] = useState<number[][]>([])
  const [moves, setMoves] = useState(0)
  const [t0, setT0] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [busy, setBusy] = useState(false)
  const [fx, setFx] = useState<Fx>({ k: 0, pops: [], lines: [], shake: 0 })
  const [cheered, setCheered] = useState<string[]>([])
  const [capped, setCapped] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [hint, setHint] = useState(0)
  const [won, setWon] = useState(false)
  const [nums, setNums] = useState(false)
  const [pi, react] = usePi('focus')
  const reduce = useReducedMotion()
  const cell = useRef(60)
  const touch = useRef<{ id: number; x0: number; y0: number; r: number; c: number; axis: Axis | null; crossed: number } | null>(null)

  const reset = useCallback((b: number[]) => {
    setBoard(b); setHistory([]); setMoves(0); setT0(null); setDrag(null); setBusy(false); setFx(f => ({ k: f.k + 1, pops: [], lines: [], shake: 0 }))
    setCheered(doneLines(b, n)); setCapped(false); setClaimed(false); setMsg(null); setHint(0); setWon(false)
  }, [n])
  useEffect(() => { reset(start) }, [start, reset])
  useEffect(() => { if (t0 === null || won) return; const id = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(id) }, [t0, won])

  const stars = starsFor(moves, par, capped)
  const prevStars = useRef(stars)
  useEffect(() => { if (stars < prevStars.current) { sfx.retract(); react('oops') } prevStars.current = stars }, [stars, react])

  /** Apply a finished shift of k cells to one line. */
  const commit = (axis: Axis, index: number, k: number) => {
    const steps = mod(k, n)
    if (!steps) { setDrag(null); return }
    const next = shift(board, n, axis, index, k)
    const cost = Math.min(steps, n - steps) // on 3×3, two right is one left
    const pops = next.filter((t, i) => t === i && board[i] !== i)
    const all = doneLines(next, n), win = solved(next)
    const lines = win ? [] : all.filter(l => !cheered.includes(l))
    setHistory(h => [...h, board]); setBoard(next); setMoves(m => m + cost); setDrag(null)
    setT0(t => t ?? performance.now()); setNow(performance.now())
    setCheered(c => [...c, ...lines]); setFx(f => ({ ...f, k: f.k + 1, pops, lines }))
    sfx.slide(n)
    if (pops.length) sfx.plink(Math.round((next.filter((t, i) => t === i).length / next.length) * 12))
    if (lines.length) { window.setTimeout(() => sfx.combo(), 120); buzz(30); react('aha') }
    if (win) {
      setWon(true); sfx.win(); blast(0.8); react('party')
      window.setTimeout(() => setScreen('results'), 1500)
    }
  }

  /** Animate a line from where it is to the snapped spot, then commit. */
  const settle = (axis: Axis, index: number, from: number, k: number) => {
    const to = k * cell.current
    if (reduce || from === to) { commit(axis, index, k); return }
    setBusy(true)
    animate(from, to, { type: 'spring', stiffness: 700, damping: 40, onUpdate: off => setDrag({ axis, index, off }), onComplete: () => { setBusy(false); commit(axis, index, k) } })
  }
  const nub = (axis: Axis, index: number, k: number) => {
    if (busy || won) return
    if (skin === 'gum') proto.wheee(index); else proto.wrap()
    settle(axis, index, 0, k)
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (busy || won || touch.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pad = skin === 'window' ? 0.42 : 0, cl = rect.width / (n + 2 * pad)
    const c = Math.floor((e.clientX - rect.left) / cl - pad), r = Math.floor((e.clientY - rect.top) / cl - pad)
    touch.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, r, c, axis: null, crossed: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0
    if (!s.axis) {
      if (Math.hypot(dx, dy) < 8) return
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col'
    }
    const index = s.axis === 'row' ? mod(s.r, n) : mod(s.c, n)
    const off = s.axis === 'row' ? dx : dy
    const crossed = Math.round(off / cell.current)
    if (crossed !== s.crossed) { s.crossed = crossed; if (skin === 'gum') proto.wheee(index); else proto.wrap() }
    setDrag({ axis: s.axis, index, off })
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    touch.current = null
    if (!s.axis) {
      // C: tapping a faded piece pulls its line in by one
      if (skin === 'window') {
        if (s.c < 0 && s.r >= 0 && s.r < n) nub('row', s.r, 1)
        else if (s.c >= n && s.r >= 0 && s.r < n) nub('row', s.r, -1)
        else if (s.r < 0 && s.c >= 0 && s.c < n) nub('col', s.c, 1)
        else if (s.r >= n && s.c >= 0 && s.c < n) nub('col', s.c, -1)
      }
      return
    }
    const off = drag?.off ?? 0
    settle(s.axis, drag?.index ?? 0, off, Math.round(off / cell.current))
  }

  const undo = () => {
    const prev = history[history.length - 1]
    if (!prev || won) return
    setHistory(h => h.slice(0, -1)); setBoard(prev); setMoves(m => m + 1); sfx.tap()
  }
  const claim = () => {
    if (claimed) return
    setClaimed(true)
    if (impossible) { sfx.correct(4); react('impressed'); setScreen('proof'); return }
    sfx.wrong(); buzz(80); react('oops'); setCapped(true)
    setFx(f => ({ ...f, k: f.k + 1, pops: [], lines: [], shake: f.shake + 1 }))
    setMsg(n % 2 ? wrongClaimMsg(Math.max(1, par - moves), 'move') : `Every ${n}×${n} board can be solved: one slide here is ${n - 1} swaps, an odd number. Max 2 stars now.`)
  }
  const HINTS = [
    `Think in swaps: one slide moves ${n} tiles round a loop. How many swaps is that?`,
    'Loops are drawn: follow each arrow from a tile to its home. Count how many swaps each loop needs.',
    'Pi rings one good move. (This one caps the stars at 2.)',
  ]
  const hintNub = hint >= 3 ? 'row0-1' : null
  const elapsed = t0 === null ? 0 : Math.max(0, now - t0)

  const moment = (m: string) => {
    if (m === 'move') nub('row', 0, -1)
    if (m === 'line') { setFx(f => ({ ...f, k: f.k + 1, pops: [0, 1, 2], lines: ['row0'] })); window.setTimeout(() => sfx.combo(), 120); buzz(30); react('aha') }
    if (m === 'par') setMoves(Math.max(moves, par) + 1)
    if (m === 'solve') { const b = Array.from({ length: n * n }, (_, i) => i); const lastRow = shift(b, n, 'row', n - 1, 1); setBoard(lastRow); window.setTimeout(() => settle('row', n - 1, 0, -1), 50) }
    if (m === 'wrong') { if (impossible) setCant(false); window.setTimeout(() => { setClaimed(false); claim() }, 60) }
    if (m === 'proof') { setLevel(n % 2 ? level : 'Easy'); setCant(true); setScreen('proof') }
  }

  return (
    <div className="mx-auto max-w-xl">
      <PictureDefs />
      <Card className="mb-5">
        <div className="text-xs font-extrabold tracking-widest text-muted">PROTOTYPE · PICK A DIRECTION</div>
        <div className="mt-2"><Segmented value={skin} onChange={v => { setSkin(v); setScreen('play') }} options={DIRS.map(d => ({ v: d.v, label: d.label }))} /></div>
        <p className="mt-2 text-sm font-semibold text-body">{DIRS.find(d => d.v === skin)!.blurb}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Segmented value={screen} onChange={setScreen} options={[{ v: 'play', label: 'Play' }, { v: 'proof', label: 'Proof' }, { v: 'results', label: 'Results' }]} />
          <Chip on={cant} onClick={() => { setCant(c => !c); setScreen('play') }} tone="coral">{cant ? (n % 2 ? 'Impossible board' : 'No impossible on 4×4') : 'Solvable board'}</Chip>
          {skin === 'window' && <Chip on={nums} onClick={() => setNums(v => !v)}>Numbers</Chip>}
        </div>
      </Card>

      {screen === 'results' ? (
        <Results n={n} level={level} moves={moves || par + 1} par={par} ms={elapsed || 42000} stars={starsFor(moves || par + 1, par, capped)} onAgain={() => { setSeed(s => s + 1); setScreen('play') }} />
      ) : screen === 'proof' ? (
        <>
          <PageTitle title="Wrap" back="/lab" />
          <Proof skin={skin} n={n % 2 ? n : 3} board={proofBoard} nums={nums} onCollect={() => setScreen('results')} />
        </>
      ) : (
        <>
          <PageTitle title="Wrap" back="/lab" sub={`Put every tile home: rows run ${skin === 'window' ? 'the picture' : `1 to ${n * n}`}. Slide a row or column; what falls off one edge comes back on the other.`} />
          <LevelBar levels={LEVELS} level={level} onLevel={l => { setLevel(l); setScreen('play') }} onNew={() => setSeed(s => s + 1)}
            info={<span>{n}×{n} · par {info.par}{info.cant ? ' · some can\'t be done' : ''}</span>} tone="lime" />
          <div className="mb-5 grid grid-cols-3 gap-2.5">
            <Stat label="MOVES" tone="sun" bump={moves}>{moves}<span className="text-sm text-muted">/{par}</span></Stat>
            <Stat label="TIME" tone="sky">{fmt(elapsed)}</Stat>
            <Stat label="STARS" tone="orange"><StarMeter stars={stars} capped={capped} /></Stat>
          </div>
          <Card className="relative p-4">
            <div className="pointer-events-none absolute -top-7 -right-2 z-10"><Mascot {...pi} size={48} /></div>
            <Board skin={skin} n={n} board={board} drag={drag} fx={fx} wave={won} nums={nums} disabled={busy || won}
              loopsShown={hint === 2 ? loops(board) : null} hintNub={hintNub}
              onDown={onDown} onMove={onMove} onUp={onUp} onNub={nub} cellRef={c => { cell.current = c }} />
            <AnimatePresence>{msg && (
              <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-coral-l p-2.5 text-center text-sm font-bold text-bad">{msg}</motion.p>
            )}</AnimatePresence>
            <AnimatePresence>{hint > 0 && (
              <motion.p key={hint} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl bg-soft p-2.5 text-center text-sm font-bold text-body">
                <Icon name="lightbulb" size={16} className="mr-1 inline text-sun-d" />{HINTS[hint - 1]}
              </motion.p>
            )}</AnimatePresence>
            <div className="mt-4 flex gap-2">
              <Btn tone="white" depth={5} className="px-3 text-base" onClick={undo} disabled={!history.length || won} silent>Undo</Btn>
              <Btn tone="sun" depth={5} className="flex-1 px-3 text-base" disabled={!moves || hint >= 3} onClick={() => { setHint(h => h + 1); if (hint === 2) setCapped(true) }}>
                {hint >= 3 ? 'No hints left' : `Hint ${hint + 1}`}
              </Btn>
              {info.cant || n % 2 === 0 ? <CantBtn onClick={claim} disabled={claimed || won} className="flex-1" /> : null}
            </div>
            <p className="mt-3 text-center text-sm font-bold text-muted">{skin === 'window' ? 'Drag a row or column · tap a faded piece to pull it in' : 'Drag a row or column · tap the arrows at its ends'}</p>
          </Card>
        </>
      )}

      <Card className="mt-6">
        <div className="text-xs font-extrabold tracking-widest text-muted">TRY EACH MOMENT</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {([['move', 'Move'], ['line', 'Row done'], ['par', 'Over par'], ['wrong', 'Wrong claim'], ['proof', 'Right claim'], ['solve', 'Solve']] as const).map(([k, l]) => (
            <Btn key={k} tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => { if (screen !== 'play' && k !== 'proof') setScreen('play'); moment(k) }}>{l}</Btn>
          ))}
        </div>
        <div className="mt-3 text-xs font-extrabold tracking-widest text-muted">PROPOSED NEW SOUNDS</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn tone="lime" depth={4} className="px-3 py-2 text-sm" onClick={() => proto.wrap()} silent>▶ wrap</Btn>
          <Btn tone="lime" depth={4} className="px-3 py-2 text-sm" onClick={() => proto.wheee(1)} silent>▶ wheee (B)</Btn>
          <Btn tone="lime" depth={4} className="px-3 py-2 text-sm" onClick={() => proto.proved()} silent>▶ proved</Btn>
        </div>
        <div className="mt-4 text-xs font-extrabold tracking-widest text-muted">HOME CARD</div>
        <div className="mt-2"><HomeCardPreview /></div>
      </Card>
    </div>
  )
}
