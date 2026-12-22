import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PALETTE } from './ui'
import { allGears, paint, SIZE_NAME, SIZES, speedText, teeth, wayText, type Board, type Gear, type Machine, type Peg, type Size } from '../lib/gears'

/**
 * Gears' pieces, in the Workshop look: a pegboard on the bench, square-toothed
 * gears in brass and candy enamel with a chunky 3D edge. Shared by the page
 * (src/pages/Gears.tsx) and its How to play (GearsHowTo.tsx). The rules live
 * in src/lib/gears.ts; this file only draws.
 */

/** Face and 3D edge of each size; the motor is violet and locked gears lilac. */
const FACE: Record<Size, readonly [string, string]> = { 1: [PALETTE.sun[0], PALETTE.sun[1]], 2: [PALETTE.orange[0], PALETTE.orange[1]], 3: [PALETTE.sky[0], PALETTE.sky[1]] }
const MOTOR = [PALETTE.violet[0], PALETTE.violet[1]] as const
const FIXED = [PALETTE.lilac[0], PALETTE.lilac[1]] as const
/** The paint view: the motor's paint, and the other one. */
export const PAINT_SAME = PALETTE.mint[0]
export const PAINT_OTHER = PALETTE.pink[0]
const BAD = PALETTE.coral[0]

/** The motor turns 0.3 times a second; every other gear follows from the teeth. */
const OMEGA = 2 * Math.PI * 0.3

const pathCache = new Map<Size, string>()
/** A gear's outline at the origin: 8·r square teeth on a pitch circle of radius r, one tooth centred on angle 0. */
export function gearPath(r: Size): string {
  const hit = pathCache.get(r)
  if (hit) return hit
  const T = teeth(r), p = (2 * Math.PI) / T, h = 0.17
  const pt = (a: number, d: number) => `${(d * Math.cos(a)).toFixed(3)} ${(d * Math.sin(a)).toFixed(3)}`
  let s = `M ${pt(-0.5 * p, r - h)}`
  for (let i = 0; i < T; i++) {
    const c = i * p
    s += ` L ${pt(c - 0.24 * p, r - h)} L ${pt(c - 0.13 * p, r + h)} L ${pt(c + 0.13 * p, r + h)} L ${pt(c + 0.24 * p, r - h)} L ${pt(c + 0.5 * p, r - h)}`
  }
  s += ' Z'
  pathCache.set(r, s)
  return s
}

export type Kind = 'motor' | 'fixed' | 'gear'

/** One gear, drawn at the origin and turned `deg` degrees (clockwise on screen). */
export function GearArt({ r, kind, deg, out, hub }: { r: Size; kind: Kind; deg: number; out?: boolean; hub?: string }) {
  const [face, edge] = kind === 'motor' ? MOTOR : kind === 'fixed' ? FIXED : FACE[r]
  const d = gearPath(r)
  const hr = r === 1 ? 0.28 : 0.42
  return <>
    <g transform={`translate(0 0.2) rotate(${deg})`}><path d={d} fill={edge} /></g>
    <g transform={`rotate(${deg})`}>
      <path d={d} fill={face} stroke={edge} strokeWidth={0.05} strokeLinejoin="round" />
      {/* Holes turn with the gear, so the eye can follow the spin. */}
      {r > 1 ? [0, 1, 2].map(i => {
        const a = (i * 2 * Math.PI) / 3
        return <circle key={i} cx={r * 0.55 * Math.cos(a)} cy={r * 0.55 * Math.sin(a)} r={r * 0.17} fill={edge} />
      }) : <rect x={0.32} y={-0.07} width={0.3} height={0.14} rx={0.07} fill={edge} />}
      {out && <path d={`M 0 ${-hr * 0.6} L ${r - 0.35} 0 L 0 ${hr * 0.6} Z`} fill="#2a1f5c" opacity={0.85} />}
    </g>
    <circle r={hr} fill={hub ?? (kind === 'motor' ? '#fff' : edge)} />
    {kind === 'motor' && !hub && <path d="M 0.06 -0.28 L -0.14 0.04 L 0.02 0.04 L -0.06 0.28 L 0.16 -0.06 L 0 -0.06 Z" fill={MOTOR[0]} />}
    {kind === 'fixed' && !hub && <path d={`M ${-hr * 0.5} 0 H ${hr * 0.5} M 0 ${-hr * 0.5} V ${hr * 0.5}`} stroke={FIXED[0]} strokeWidth={0.09} strokeLinecap="round" />}
  </>
}

/**
 * Where every gear points at time τ (the motor's angle): θ = a·τ + b. The
 * teeth interlock: a driven gear's gap sits where its driver's tooth is.
 * Drawing only; which way and how fast each gear turns comes from run().
 */
export function useAngles(gs: readonly Gear[], m: Machine): { a: number; b: number }[] {
  return useMemo(() => {
    const out = gs.map(() => ({ a: 0, b: 0 }))
    const seen = gs.map(() => false)
    seen[0] = true
    out[0] = { a: 1, b: 0 }
    const nb: number[][] = gs.map(() => [])
    for (const [i, j] of m.pairs) { nb[i].push(j); nb[j].push(i) }
    const q = [0]
    for (let h = 0; h < q.length; h++) {
      const u = q[h], gu = gs[u]
      for (const v of nb[u]) {
        if (seen[v]) continue
        seen[v] = true
        const gv = gs[v], ap = Math.atan2(gv.y - gu.y, gv.x - gu.x), k = gu.r / gv.r
        out[v] = { a: -out[u].a * k, b: ap + Math.PI - Math.PI / teeth(gv.r) + k * (ap - out[u].b) }
        q.push(v)
      }
    }
    if (m.jam) out.forEach(o => { o.a = 0 })
    return out
  }, [gs, m])
}

/** The motor's angle, ticking with the frame clock; stays at 0 when `run` is off (reduced motion, How to play stills). */
export function useTau(run: boolean): number {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!run) return
    let raf = 0
    const start = performance.now()
    const loop = (now: number) => { setT(((now - start) / 1000) * OMEGA); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [run])
  return t
}

const contact = (a: Gear, b: Gear) => { const f = a.r / (a.r + b.r); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } }

export interface BoardProps {
  board: Board
  placed: readonly Gear[]
  m: Machine
  /** The motor's angle now (see useTau). */
  tau: number
  /** No spinning: an arrow on every turning gear instead. */
  still?: boolean
  /** The paint view: a chessboard under the pegs, and every gear's hub in its paint. */
  paintView?: boolean
  /** The size the goal needs on the output axle, drawn as a ghost (the "Can't be done" proof). */
  needGhost?: Size | null
  /** A ring on the next gear to place (the last hint). */
  hint?: Gear | null
  /** A ring on the output axle (the second hint). */
  axle?: boolean
  /** The gear the player is about to place, under the pointer. */
  pick?: Size
  onTap?: (p: Peg) => void
  /** For How to play: pegs the ghost hand points at get an element with this ref. */
  aim?: (p: Peg) => ((el: HTMLElement | null) => void) | undefined
  aimPegs?: readonly Peg[]
  /** Bump to flash a peg red (a gear that can't go there). */
  refused?: { x: number; y: number; n: number } | null
  /** Whether a gear of size `pick` can go on a peg, for the ghost's colour. */
  canGo?: (p: Peg) => boolean
}

/** The pegboard with every gear on it, turning. */
export function GearsBoard({ board, placed, m, tau, still, paintView, needGhost, hint, axle, pick, onTap, aim, aimPegs, refused, canGo }: BoardProps) {
  const n = board.n
  const gs = useMemo(() => allGears(board, placed), [board, placed])
  const ang = useAngles(gs, m)
  const svg = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<Peg | null>(null)
  const fixedN = board.fixed.length
  const kind = (i: number): Kind => (i === 0 ? 'motor' : i <= fixedN ? 'fixed' : 'gear')
  const motorPaint = paint(board.motor.x, board.motor.y, board.motor.r)
  const loop = new Set(m.jam?.loop ?? [])

  // Rings spark where two gears have just started to mesh.
  const pairSig = m.pairs.map(([i, j]) => `${gs[i].x},${gs[i].y}-${gs[j].x},${gs[j].y}`).join(' ')
  const before = useRef<Set<string> | null>(null)
  const [sparks, setSparks] = useState<{ key: string; x: number; y: number }[]>([])
  useEffect(() => {
    const keys = pairSig ? pairSig.split(' ') : []
    const prev = before.current
    before.current = new Set(keys)
    if (!prev || still) return
    const fresh = m.pairs.filter((_, k) => !prev.has(keys[k]))
    if (!fresh.length) return
    const stamp = Date.now()
    setSparks(fresh.map(([i, j], k) => ({ key: `${stamp}-${k}`, ...contact(gs[i], gs[j]) })))
    const t = window.setTimeout(() => setSparks([]), 400)
    return () => clearTimeout(t)
  }, [pairSig, gs, m.pairs, still])

  const at = (e: RPointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    return { x: Math.round(((e.clientX - b.left) / b.width) * (n + 1) - 0.5), y: Math.round(((e.clientY - b.top) / b.height) * (n + 1) - 0.5) }
  }
  const inside = (p: Peg) => p.x >= 0 && p.y >= 0 && p.x <= n && p.y <= n

  return (
    <div className="relative rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)]">
      <svg ref={svg} viewBox={`-0.5 -0.5 ${n + 1} ${n + 1}`} className="block aspect-square w-full touch-none select-none"
        role="img" aria-label={`Gear board, ${n} by ${n}`}
        onPointerDown={onTap ? e => { const p = at(e); if (inside(p)) onTap(p) } : undefined}
        onPointerMove={onTap ? e => { const p = at(e); setHover(inside(p) ? p : null) } : undefined}
        onPointerLeave={() => setHover(null)}>
        {/* Pegs: holes in the board, or a chessboard in the paint view */}
        {Array.from({ length: (n + 1) * (n + 1) }, (_, i) => {
          const x = i % (n + 1), y = Math.floor(i / (n + 1))
          return paintView
            ? <rect key={i} x={x - 0.5} y={y - 0.5} width={1} height={1} fill={(x + y) % 2 ? 'var(--color-soft)' : 'transparent'} />
            : <circle key={i} cx={x} cy={y} r={0.11} fill="var(--color-line)" />
        })}
        {paintView && Array.from({ length: (n + 1) * (n + 1) }, (_, i) => <circle key={`p${i}`} cx={i % (n + 1)} cy={Math.floor(i / (n + 1))} r={0.08} fill="var(--color-line)" />)}

        {/* The output axle */}
        <circle cx={board.out.x} cy={board.out.y} r={0.55} fill="none" stroke="var(--color-ink)" strokeWidth={0.08} strokeDasharray="0.18 0.14" opacity={0.6} />
        <circle cx={board.out.x} cy={board.out.y} r={0.14} fill="var(--color-ink)" opacity={0.6} />

        {/* The size the goal needs, in its paint: the proof on a board that can't be done */}
        {needGhost && <g transform={`translate(${board.out.x} ${board.out.y})`} opacity={0.55}>
          <path d={gearPath(needGhost)} fill="none" stroke={BAD} strokeWidth={0.1} strokeDasharray="0.25 0.15" />
          <circle r={needGhost === 1 ? 0.28 : 0.42} fill={paint(board.out.x, board.out.y, needGhost) === motorPaint ? PAINT_SAME : PAINT_OTHER} />
        </g>}

        {/* The gear about to be placed */}
        {hover && pick && !still && !gs.some(g => g.x === hover.x && g.y === hover.y) && (
          <g transform={`translate(${hover.x} ${hover.y})`} opacity={0.3} pointerEvents="none">
            <path d={gearPath(pick)} fill={canGo?.(hover) ? FACE[pick][0] : BAD} />
          </g>
        )}

        {gs.map((g, i) => {
          const s = ang[i], k = kind(i)
          const hub = paintView ? (paint(g.x, g.y, g.r) === motorPaint ? PAINT_SAME : PAINT_OTHER) : undefined
          const jammed = !!m.jam && !!m.way[i]
          return (
            <motion.g key={`${g.x},${g.y},${g.r},${k}`} initial={k === 'gear' && !still ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 700, damping: 30 }} style={{ x: g.x, y: g.y }}>
              <motion.g key={jammed ? 'jam' : 'ok'} animate={jammed && !still ? { rotate: [0, 7, -6, 4, -2, 0] } : {}} transition={{ duration: 0.4 }}>
                <GearArt r={g.r} kind={k} deg={((s.a * tau + s.b) * 180) / Math.PI} out={i === m.outIdx} hub={hub} />
              </motion.g>
              {loop.has(i) && <circle r={g.r + 0.32} fill="none" stroke={BAD} strokeWidth={0.12} strokeDasharray="0.3 0.18" />}
              {still && m.way[i] !== 0 && !m.jam && <text y={0.25} textAnchor="middle" fontSize={0.8} fontWeight={800} fill="#2a1f5c">{wayText(m.way[i] as 1 | -1)}</text>}
            </motion.g>
          )
        })}

        {hint && <motion.circle cx={hint.x} cy={hint.y} r={hint.r + 0.35} fill="none" stroke={PALETTE.violet[0]} strokeWidth={0.14} strokeDasharray="0.3 0.2"
          initial={{ opacity: 0 }} animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.2, repeat: Infinity }} />}

        {axle && <motion.circle cx={board.out.x} cy={board.out.y} r={0.85} fill="none" stroke={PALETTE.mint[0]} strokeWidth={0.18} strokeDasharray="0.02 0.3" strokeLinecap="round"
          initial={{ opacity: 0 }} animate={{ opacity: still ? 1 : [0.4, 1, 0.4] }} transition={still ? undefined : { duration: 1.2, repeat: Infinity }} />}

        <AnimatePresence>
          {sparks.map(sp => <motion.circle key={sp.key} cx={sp.x} cy={sp.y} initial={{ r: 0.1, opacity: 1 }} animate={{ r: 0.7, opacity: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }} fill="none" stroke="var(--color-ink)" strokeWidth={0.08} />)}
        </AnimatePresence>

        {/* The jam: each gear round the loop shows the way it is pushed, and a zigzag marks the clash */}
        {m.jam && m.jam.loop.map((i, k) => (
          <motion.g key={`w${i}`} initial={still ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.35 + k * 0.18, type: 'spring', stiffness: 500, damping: 20 }} style={{ x: gs[i].x, y: gs[i].y - gs[i].r - 0.55 }}>
            <circle r={0.48} fill={BAD} />
            <text y={0.2} textAnchor="middle" fontSize={0.62} fontWeight={800} fill="#fff">{wayText(m.way[i] as 1 | -1)}</text>
          </motion.g>
        ))}
        {m.jam && (() => {
          const c = contact(gs[m.jam.clash[0]], gs[m.jam.clash[1]])
          return <motion.path key="clash" d="M -0.5 -0.1 L -0.15 -0.35 L 0 0.05 L 0.2 -0.3 L 0.5 0.1" fill="none" stroke={BAD} strokeWidth={0.16} strokeLinecap="round" strokeLinejoin="round"
            initial={still ? false : { scale: 0 }} animate={{ scale: [0, 1.3, 1] }} transition={{ delay: 0.35 + m.jam.loop.length * 0.18, duration: 0.3 }} style={{ x: c.x, y: c.y }} />
        })()}

        <AnimatePresence>{refused && <motion.circle key={refused.n} cx={refused.x} cy={refused.y} r={0.35} fill={BAD} initial={{ opacity: 0.8 }} animate={{ opacity: 0 }} transition={{ duration: 0.4 }} />}</AnimatePresence>
      </svg>
      {aim && aimPegs?.map(p => (
        <span key={`${p.x},${p.y}`} ref={aim(p)} className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `calc(0.5rem + (100% - 1rem) * ${(p.x + 0.5) / (n + 1)})`, top: `calc(0.5rem + (100% - 1rem) * ${(p.y + 0.5) / (n + 1)})` }} />
      ))}
    </div>
  )
}

/** The strip above the board: the goal, what the output does now, and gears against par. */
export function GoalStrip({ board, m, placed, solved, showPar = true }: { board: Board; m: Machine; placed: number; solved: boolean; showPar?: boolean }) {
  const now = m.jam ? 'jammed' : m.output ? `${wayText(m.output.way)} ${speedText(m.output.speed)}` : 'still'
  const off = !!m.output && !solved
  return (
    <div className="flex flex-wrap items-center gap-2">
      <motion.div key={`goal-${solved}`} animate={solved ? { scale: [1, 1.12, 1] } : {}} transition={{ duration: 0.35 }}
        className="rounded-2xl px-3 py-1.5 font-display text-lg font-bold"
        style={solved ? { background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 4px 0 ${PALETTE.mint[1]}` } : { background: 'var(--color-card)', boxShadow: '0 4px 0 var(--color-side)' }}>
        Goal {wayText(board.goal.way)} {speedText(board.goal.speed)}
      </motion.div>
      <motion.div key={now} animate={off ? { x: [0, -5, 5, -3, 0] } : {}} transition={{ duration: 0.3 }}
        className="num rounded-2xl bg-soft px-3 py-1.5 font-display font-bold" style={{ color: m.jam ? 'var(--color-bad)' : 'var(--color-muted)' }}>
        Now {now}
      </motion.div>
      <div className="num ml-auto text-sm font-extrabold text-muted">Gears <b className="font-display text-lg text-ink">{placed}</b>{showPar && board.par !== null ? <> · par {board.par}</> : null}</div>
    </div>
  )
}

/** The tray: one button per size, with its teeth and how many are left. */
export function Tray({ pick, left, onPick, aim }: { pick: Size; left: (r: Size) => number; onPick: (r: Size) => void; aim?: (r: Size) => (el: HTMLElement | null) => void }) {
  return (
    <div className="flex items-end justify-center gap-2" role="radiogroup" aria-label="Gear size">
      {SIZES.map(r => (
        <motion.button key={r} ref={aim?.(r)} type="button" role="radio" aria-checked={pick === r} onClick={() => onPick(r)} whileTap={{ scale: 0.92 }}
          className="flex min-w-20 flex-col items-center rounded-2xl px-2 pb-1.5 pt-2"
          style={{ background: pick === r ? 'var(--color-soft)' : 'transparent', outline: pick === r ? `3px solid ${PALETTE.violet[0]}` : 'none', opacity: left(r) > 0 ? 1 : 0.4 }}>
          <svg viewBox={`${-r - 0.5} ${-r - 0.5} ${2 * r + 1} ${2 * r + 1.2}`} width={20 + r * 14} height={20 + r * 14} aria-hidden>
            <GearArt r={r} kind="gear" deg={0} />
          </svg>
          <span className="mt-1 font-display text-sm font-bold">{SIZE_NAME[r]} · {teeth(r)}</span>
          <span className="num text-xs font-extrabold text-muted">{left(r)} left</span>
        </motion.button>
      ))}
    </div>
  )
}
