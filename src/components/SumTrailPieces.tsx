import type { ComponentProps, ReactNode, Ref, PointerEvent } from 'react'
import { AnimatePresence, motion, type LegacyAnimationControls, type TargetAndTransition } from 'motion/react'
import Mascot from './Mascot'
import { PALETTE, Ring, type Tone } from './ui'
import { N } from '../lib/sumtrail'

/**
 * Sum Trail's pieces, shared by the game and its How to play: the target card
 * with its filling ring, and the board of number bubbles with the line being
 * drawn. The board's SVG uses one CELL per bubble, so a board of any size
 * scales to its box.
 */

export const CELL = 100, R = 38
/** Bubble colour follows its number, so equal numbers look alike. */
const BUBBLE_TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
const toneFor = (v: number) => BUBBLE_TONES[(v - 1) % BUBBLE_TONES.length]
export const centre = (i: number, n = N) => ({ x: (i % n) * CELL + CELL / 2, y: Math.floor(i / n) * CELL + CELL / 2 })
const VIOLET = '#7b61ff', CORAL = '#ff6b6b'

export interface Floater { id: number; text: string; color: string }

/** The MAKE card: Pi, the ring that fills with the running total, the target, the sum so far, and floating XP. */
export function TargetCard({ pi, sum, target, targetKey, parts, over, card, floaters, children }: {
  /** Pi's props: mood, combo and so on. */
  pi: Omit<ComponentProps<typeof Mascot>, 'size'>
  sum: number; target: number
  /** Changes whenever the target should pop in again. */
  targetKey: string
  /** The numbers drawn so far. */
  parts: number[]
  over: boolean
  card?: LegacyAnimationControls | TargetAndTransition
  floaters: Floater[]
  /** Drawn over the card, like the combo burst. */
  children?: ReactNode
}) {
  const ringColor = over ? CORAL : sum === target ? '#22c493' : '#ffc83d'
  return (
    <div className="relative mt-6">
      <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} size={64} /></div>
      <motion.div animate={card} className="relative flex items-center gap-4 rounded-[28px] bg-card px-5 py-4 shadow-[0_6px_0_var(--color-side)]">
        <Ring value={sum / target} size={78} color={ringColor} track="var(--color-line)">
          <span className={`num text-2xl font-bold ${over ? 'text-bad' : ''}`} data-testid="sum">{sum}</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">MAKE</div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={targetKey} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
              className="num text-5xl font-bold leading-none" aria-live="polite" data-testid="target">{target}</motion.div>
          </AnimatePresence>
          <div className="num mt-1 h-5 truncate text-sm font-bold text-muted">{parts.join(' + ')}</div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-2" aria-hidden="true">
          <AnimatePresence>
            {floaters.map(f => (
              <motion.div key={f.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.9, ease: 'easeOut' }} className="num absolute right-6 text-3xl font-bold" style={{ color: f.color }}>{f.text}</motion.div>
            ))}
          </AnimatePresence>
        </div>
      </motion.div>
      {children}
    </div>
  )
}

/** The board of number bubbles and the line through the trail, in its tray. */
export function TrailBoard({ board, ids, chain, over, tip, n = N, shake, svgRef, onDown, onMove, onUp, label, aim, still }: {
  board: readonly number[]; ids: readonly number[]
  /** The cells drawn so far, in order. */
  chain: readonly number[]
  over: boolean
  /** Where the pen is, so the line follows it between bubbles. */
  tip?: { x: number; y: number } | null
  n?: number
  /** Shakes the tray: the game's controls, or a key that replays the shake. */
  shake?: LegacyAnimationControls | number
  svgRef?: Ref<SVGSVGElement>
  onDown?: (e: PointerEvent<SVGSVGElement>) => void
  onMove?: (e: PointerEvent<SVGSVGElement>) => void
  onUp?: (e: PointerEvent<SVGSVGElement>) => void
  label: string
  /** How to play: marks each bubble for the ghost hand. */
  aim?: (i: number) => (el: HTMLElement | null) => void
  /** Reduced motion in How to play: bubbles start where they end. */
  still?: boolean
}) {
  const size = n * CELL
  const line = [...chain.map(i => centre(i, n)), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const keyed = typeof shake === 'number'
  return (
    <motion.div key={keyed ? `shake${shake}` : undefined} animate={keyed ? (shake && !still ? { x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } } : undefined) : shake}
      className="relative mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]">
      <svg ref={svgRef} viewBox={`0 0 ${size} ${size}`} className="block w-full cursor-crosshair touch-none"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="img" aria-label={label}>
        {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? CORAL : VIOLET} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
        <AnimatePresence initial={!still}>
          {board.map((v, i) => {
            const c = centre(i, n), [face, side, text] = PALETTE[toneFor(v)], inChain = chain.includes(i)
            return (
              <motion.g key={ids[i]} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1, scale: inChain ? 1.12 : 1 }} exit={{ scale: 0, opacity: 0, transition: { duration: 0.18 } }}
                transition={{ type: 'spring', stiffness: 500, damping: 26 }} style={{ originX: `${c.x}px`, originY: `${c.y}px` }}>
                <circle cx={c.x} cy={c.y + 5} r={R} fill={side} />
                <circle cx={c.x} cy={c.y} r={R} fill={face} stroke={inChain ? (over ? CORAL : VIOLET) : 'none'} strokeWidth={6} />
                <text x={c.x} y={c.y + 13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={v >= 10 ? 32 : 38} fill={text} style={{ pointerEvents: 'none' }}>{v}</text>
              </motion.g>
            )
          })}
        </AnimatePresence>
      </svg>
      {aim && (
        <div className="pointer-events-none absolute inset-2" aria-hidden="true">
          {board.map((_, i) => (
            <div key={i} ref={aim(i)} className="absolute" style={{ left: `${((i % n) / n) * 100}%`, top: `${(Math.floor(i / n) / n) * 100}%`, width: `${100 / n}%`, height: `${100 / n}%` }} />
          ))}
        </div>
      )}
    </motion.div>
  )
}
