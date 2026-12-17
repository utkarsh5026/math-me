import { motion } from 'motion/react'
import { PALETTE } from './ui'
import { PI, YOU, type Cell, type Who } from '../lib/hex'

/**
 * Hex's board in the Race look, shared by the page and its How to play:
 * pointy-top hexagons on a rhombus, your sun sides along the top and bottom,
 * Pi's violet sides down the left and right, your shortest route drawn as
 * dashed outlines, and a meter of how many more hexes each side needs.
 */

const SQ3 = Math.sqrt(3)
/** Hex radius in board units. */
const R = 20
const PAD = 10
export const YOU_C = PALETTE.sun
export const PI_C = PALETTE.violet

const centre = (n: number, i: number) => {
  const r = Math.floor(i / n), c = i % n
  return { x: PAD + (SQ3 * R) / 2 + SQ3 * R * (c + r / 2), y: PAD + R + 1.5 * R * r }
}
const extent = (n: number) => ({ w: PAD * 2 + SQ3 * R * (n + (n - 1) / 2), h: PAD * 2 + 2 * R + 1.5 * R * (n - 1) + 4 })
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

export type BoardProps = {
  n: number
  cells: readonly Cell[]
  /** Your turn: tapping an empty hex claims it. */
  onTap?: (i: number) => void
  /** A finished chain, lit one hex after another. */
  chainOf?: number[]
  chainWho?: Who
  /** Empty hexes on your shortest route, drawn dashed. */
  route?: number[]
  /** The hex the coach suggests, pulsing. */
  tip?: number | null
  /** The hex Pi is about to take. */
  aiming?: number | null
  /** Spots the How to play hand can point at. */
  anchor?: (i: number) => ((el: HTMLElement | null) => void) | undefined
  /** Reduced motion: no pop-ins or pulses. */
  still?: boolean
}

export function HexBoard({ n, cells, onTap, chainOf = [], chainWho = YOU, route = [], tip = null, aiming = null, anchor, still = false }: BoardProps) {
  const { w, h } = extent(n)
  const lit = new Map(chainOf.map((i, k) => [i, k]))
  const onRoute = new Set(route)
  const label = (i: number) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}, ${cells[i] === YOU ? 'yours' : cells[i] === PI ? "Pi's" : 'empty'}${i === tip ? ', the coach suggests this one' : ''}`
  return (
    <div className="relative mx-auto w-full" style={{ maxWidth: Math.min(w * 1.25, 560) }}>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full touch-manipulation select-none" role="group" aria-label={`Hex board, ${n} by ${n}`}>
        <Sides n={n} />
        {cells.map((v, i) => {
          const { x, y } = centre(n, i)
          const tone = v === YOU ? YOU_C : v === PI ? PI_C : null
          const k = lit.get(i)
          const can = !!onTap && v === 0
          const dashed = onRoute.has(i) && v === 0
          return (
            <g key={i} role={onTap ? 'button' : undefined} tabIndex={can ? 0 : undefined} aria-label={onTap ? label(i) : undefined} aria-disabled={onTap && !can ? true : undefined}
              onClick={can ? () => onTap!(i) : undefined}
              onKeyDown={can ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap!(i) } } : undefined}
              className={can ? 'cursor-pointer outline-none [&:focus-visible>polygon:first-child]:stroke-[var(--color-violet)] [&:hover>polygon:first-child]:fill-[var(--color-line)]' : undefined}>
              <polygon points={hexPts(x, y)} fill="var(--color-soft)" stroke={dashed ? YOU_C[1] : 'var(--color-line)'}
                strokeWidth={dashed ? 2.2 : 1.5} strokeDasharray={dashed ? '3 3' : undefined} />
              {tone && (
                <motion.g key={`s${v}`} initial={still ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
                  <polygon points={hexPts(x, y + 2.5, R - 3)} fill={tone[1]} />
                  <polygon points={hexPts(x, y, R - 3)} fill={tone[0]} />
                  {k !== undefined && (
                    <motion.polygon points={hexPts(x, y, R - 3)} fill="none" stroke={chainWho === YOU ? '#ffffff' : YOU_C[0]} strokeWidth={3}
                      initial={still ? false : { opacity: 0 }} animate={still ? { opacity: 1 } : { opacity: [0, 1, 0.75] }} transition={{ delay: k * 0.07, duration: 0.35 }} />
                  )}
                </motion.g>
              )}
              {i === tip && v === 0 && (
                <motion.polygon points={hexPts(x, y, R - 4)} fill={YOU_C[0]} fillOpacity={0.35} stroke={YOU_C[1]} strokeWidth={2.5} pointerEvents="none"
                  animate={still ? undefined : { opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity }} />
              )}
              {i === aiming && (
                <motion.polygon points={hexPts(x, y, R - 3)} fill={PI_C[0]} fillOpacity={0.3} stroke={PI_C[0]} strokeWidth={2.5} pointerEvents="none"
                  initial={still ? false : { opacity: 0 }} animate={still ? { opacity: 1 } : { opacity: [0, 1, 0.6, 1] }} transition={{ duration: 0.45 }} />
              )}
            </g>
          )
        })}
      </svg>
      {anchor && cells.map((_, i) => {
        const { x, y } = centre(n, i)
        return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }} />
      })}
    </div>
  )
}

/** "You need 3 · Pi needs 4", as two rows of pips: how many more hexes each side needs to link. */
export function RaceMeter({ you, pi, n, compact = false }: { you: number; pi: number; n: number; compact?: boolean }) {
  const say = (k: number) => (k === Infinity ? 'cut off' : `${k}`)
  const row = (label: string, k: number, tone: readonly [string, string, string]) => {
    const on = k === Infinity ? 0 : k
    return (
    <div className="flex items-center gap-2">
      <span className={`${compact ? 'w-16 text-xs' : 'w-20 text-sm'} text-right font-extrabold text-muted`}>{label}</span>
      <div className="flex gap-1">
        {Array.from({ length: n }, (_, j) => (
          <motion.span key={j} className={`block rounded-full ${compact ? 'size-2.5' : 'size-3.5'}`} animate={{ scale: j < on ? 1 : 0.7 }}
            style={{ background: j < on ? tone[0] : 'var(--color-line)', boxShadow: j < on ? `0 2px 0 ${tone[1]}` : undefined }} />
        ))}
      </div>
      <b className={`num w-14 font-display ${compact ? 'text-base' : 'text-lg'}`}>{say(k)}</b>
    </div>
    )
  }
  return (
    <div className={`grid justify-center gap-1.5 rounded-2xl bg-soft px-3 ${compact ? 'py-1.5' : 'mt-3 py-2'}`}
      aria-label={`You need ${say(you)} more ${you === 1 ? 'hex' : 'hexes'}, Pi needs ${say(pi)}`}>
      {row('You need', you, YOU_C)}
      {row('Pi needs', pi, PI_C)}
    </div>
  )
}
