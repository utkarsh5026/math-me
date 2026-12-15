import { useRef, type PointerEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Burst } from './Celebrate'
import { PALETTE } from './ui'
import { extend } from '../lib/trace'

/**
 * Trace's pieces, shared by the game and its How to play: the board of candy
 * letter tiles with the line being traced, and the drag that draws it.
 *
 * Tiles sit at fixed fractions of a square (tile k's centre is at (k + ½) / n
 * of the side), so the line's SVG and the finger's position use the same
 * coordinates: one board unit per tile.
 */

const [VIOLET, VIOLET_SIDE] = PALETTE.violet
const [SUN, SUN_SIDE, SUN_INK] = PALETTE.sun
const [MINT, MINT_SIDE, MINT_INK] = PALETTE.mint

/** A point on the board in tile units: (0, 0) is the top left corner, (n, n) the bottom right. */
export type Pt = { x: number; y: number }

export function TraceBoard({ letters, n, path, tip, pop, glow, hot, half, heat, small, still, aim, onDown, onMove, onUp, label }: {
  letters: string; n: number
  /** The tiles traced so far, in order. */
  path: readonly number[]
  /** Where the finger is, so the line follows it between tiles. */
  tip?: Pt | null
  /** A word that just landed: its tiles pop one after another and flash mint. `k` replays it. */
  pop?: { cells: readonly number[]; k: number } | null
  /** The hidden word: its tiles and line turn gold, with sparks at its last tile. */
  glow?: readonly number[] | null
  /** Hint 2: a ring round the tile where the most words left start. */
  hot?: number | null
  /** Hint 3: the first half of a word's path, as a dashed gold line. */
  half?: readonly number[] | null
  /** After play: how many words pass through each tile, drawn as a gold ring that thickens. */
  heat?: readonly number[] | null
  small?: boolean; still?: boolean
  aim?: (i: number) => (el: HTMLElement | null) => void
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
  label?: string
}) {
  const reduce = useReducedMotion() || still
  const c = (i: number): Pt => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 })
  const gold = !path.length && !!glow?.length
  const shown = path.length ? path : gold ? glow! : []
  const pts = [...shown.map(c), ...(tip && path.length ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const hmax = heat ? Math.max(1, ...heat) : 1
  const pad = small ? 0.06 : 0.07
  const end = gold ? c(glow!.at(-1)!) : null
  return (
    <div className={`touch-none select-none rounded-[28px] bg-soft shadow-[inset_0_3px_0_var(--color-side)] ${small ? 'p-1.5' : 'p-2.5'}`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="img" aria-label={label}>
      <div data-board className="relative aspect-square w-full" style={{ containerType: 'inline-size' }}>
        {[...letters].map((ch, i) => {
          const k = path.indexOf(i), on = k >= 0
          const g = gold && glow!.includes(i), p = pop?.cells.indexOf(i) ?? -1, popped = p >= 0
          const [face, side, ink] = g ? [SUN, SUN_SIDE, SUN_INK] : on ? [VIOLET, VIOLET_SIDE, '#fff'] : popped ? [MINT, MINT_SIDE, MINT_INK] : ['var(--color-card)', 'var(--color-side)', 'var(--color-ink)']
          const ring = heat && heat[i] ? `, inset 0 0 0 ${Math.max(1, Math.round((heat[i] / hmax) * (small ? 4 : 6)))}px ${SUN}` : ''
          return (
            <div key={i} ref={aim?.(i)} className="absolute" style={{ left: `${((i % n) / n) * 100}%`, top: `${(Math.floor(i / n) / n) * 100}%`, width: `${100 / n}%`, height: `${100 / n}%`, padding: `${(pad * 100) / n}%` }}>
              <motion.div className={`relative grid size-full place-items-center font-display font-bold uppercase ${small ? 'rounded-xl' : 'rounded-2xl'}`}
                style={{ background: face, color: ink, boxShadow: `0 ${small ? 3 : 5}px 0 ${side}${ring}`, fontSize: `${46 / n}cqw` }}
                animate={popped && !reduce ? { scale: [1, 1.16, 1], y: [0, -5, 0] } : { scale: on && !reduce ? 1.06 : 1, y: 0 }}
                transition={popped && !reduce ? { duration: 0.22, delay: p * 0.04 } : { type: 'spring', stiffness: 700, damping: 26 }}
                key={popped ? `p${pop!.k}` : 'k'}>
                {ch}
                {hot === i && <motion.span aria-hidden className="pointer-events-none absolute -inset-1 rounded-2xl border-4" style={{ borderColor: SUN }}
                  animate={reduce ? {} : { scale: [1, 1.08, 1], opacity: [1, 0.6, 1] }} transition={{ duration: 1.2, repeat: Infinity }} />}
              </motion.div>
            </div>
          )
        })}
        <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
          {half && half.length > 0 && <polyline points={half.map(c).map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={SUN_SIDE} strokeWidth={0.09} strokeDasharray="0.12 0.12" strokeLinecap="round" strokeLinejoin="round" />}
          {shown.length > 0 && <polyline points={pts} fill="none" stroke={gold ? SUN_SIDE : VIOLET_SIDE} strokeWidth={small ? 0.08 : 0.1} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
        </svg>
        {end && !reduce && <div className="pointer-events-none absolute" style={{ left: `${(end.x / n) * 100}%`, top: `${(end.y / n) * 100}%` }}><Burst key={pop?.k ?? 0} color={SUN} r={60} n={12} /></div>}
      </div>
    </div>
  )
}

/**
 * The drag: press on a tile to start, slide through touching tiles (back over
 * the last one undoes it), lift to check. Only the middle of a tile catches the
 * finger, so cutting a corner doesn't grab a diagonal by accident. A palm on
 * the screen is ignored once a pen has been seen, as in Sum Trail.
 */
export function useTraceDrag({ n, path, setPath, setTip, onLift, onStep, disabled }: {
  n: number; path: readonly number[]
  setPath: (p: number[]) => void; setTip: (p: Pt | null) => void
  onLift: (p: number[]) => void; onStep?: (p: number[]) => void; disabled?: boolean
}) {
  const active = useRef<number | null>(null)
  const pen = useRef(false)
  const cur = useRef<number[]>([])
  cur.current = [...path]
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = (e.currentTarget.querySelector('[data-board]') as HTMLElement).getBoundingClientRect()
    const p = { x: ((e.clientX - r.left) / r.width) * n, y: ((e.clientY - r.top) / r.height) * n }
    const col = Math.floor(p.x), row = Math.floor(p.y)
    const inside = col >= 0 && col < n && row >= 0 && row < n && Math.hypot(p.x - col - 0.5, p.y - row - 0.5) < 0.42
    return { p, i: inside ? row * n + col : -1 }
  }
  const go = (next: number[]) => {
    if (next.join() === cur.current.join()) return
    cur.current = next; setPath(next); onStep?.(next)
  }
  return {
    onDown(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType === 'pen') pen.current = true
      if ((e.pointerType === 'touch' && pen.current) || disabled || active.current !== null) return
      const { p, i } = at(e)
      if (i < 0) return
      e.preventDefault()
      active.current = e.pointerId
      e.currentTarget.setPointerCapture?.(e.pointerId)
      cur.current = []; setTip(p); go([i])
    },
    onMove(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId !== active.current) return
      const { p, i } = at(e)
      setTip(p)
      if (i >= 0) go(extend(cur.current, i, n))
    },
    onUp(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId !== active.current) return
      active.current = null
      const p = cur.current
      setTip(null); setPath([]); cur.current = []
      onLift(p)
    },
  }
}
