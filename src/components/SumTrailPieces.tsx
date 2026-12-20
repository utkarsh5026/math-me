import type { ComponentProps, ReactNode, Ref, PointerEvent } from 'react'
import { AnimatePresence, motion, type LegacyAnimationControls, type TargetAndTransition } from 'motion/react'
import Mascot from './Mascot'
import { PALETTE, Ring, type Tone } from './ui'
import { Icon } from './icons'
import { dropRows, N, rungForWays, RUN, type Reveal } from '../lib/sumtrail'

/**
 * Sum Trail's pieces, shared by the game and its How to play: the target card
 * with its filling ring, and the board of number bubbles with the line being
 * drawn. The board's SVG uses one CELL per bubble, so a board of any size
 * scales to its box.
 */

export const CELL = 100, R = 38
/** Bubble colour follows its number, so equal numbers look alike. */
const BUBBLE_TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
export const toneFor = (v: number) => BUBBLE_TONES[(v - 1) % BUBBLE_TONES.length]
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

/** How long the trail and its twins take to leave before gravity starts. */
export const BURST_MS = 300

/** A clear in progress: the trail's cells shrink away and the popped twins burst. `key` changes with every clear. */
export interface Burst { key: number | string; clear: readonly number[]; pop: readonly number[]; board: readonly number[] }

/**
 * The board of number bubbles and the line through the trail, in its tray,
 * with the hint marks drawn on it. Bubbles are keyed by id and placed by a
 * spring, so after gravity a number slides down to its new cell, and a new
 * number drops in from above the board.
 */
export function TrailBoard({ board, ids, chain, over, tip, n = N, shake, svgRef, onDown, onMove, onUp, label, aim, still, faded, ring, next, src, burst, sparks, wouldPop }: {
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
  /** Hint 1: numbers in no longest trail, drawn faint (a number in the line stays bright). */
  faded?: readonly number[]
  /** Hint 2: where a longest trail starts, ringed. */
  ring?: number | null
  /** Hint 3: the number that trail goes to next, ringed with a dashed line from the start. */
  next?: number | null
  /** After gravity: where each cell's number came from (fall in sumtrail.ts), so new numbers drop in from the right height. */
  src?: readonly number[] | null
  /** A clear in progress: these bubbles leave, the popped ones with a burst. */
  burst?: Burst | null
  /** The dots and floating values of the last pops. Kept a little longer than the burst so they can fly out. */
  sparks?: Burst | null
  /** While drawing: what would pop if the line lifted now, ringed with a dashed line. */
  wouldPop?: readonly number[]
}) {
  const size = n * CELL
  const line = [...chain.map(i => centre(i, n)), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const keyed = typeof shake === 'number'
  return (
    <motion.div key={keyed ? `shake${shake}` : undefined} animate={keyed ? (shake && !still ? { x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } } : undefined) : shake}
      className="relative mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]">
      <svg ref={svgRef} viewBox={`0 0 ${size} ${size}`} className="block w-full cursor-crosshair touch-none overflow-hidden"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="img" aria-label={label}>
        {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? CORAL : VIOLET} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
        <AnimatePresence initial={!still}>
          {board.map((v, i) => {
            const c = centre(i, n), [face, side, text] = PALETTE[toneFor(v)], inChain = chain.includes(i)
            const faint = !inChain && !!faded?.includes(i)
            // A new number after gravity drops from above the board; one on a fresh board falls in a little way.
            const drop = src && src[i] < 0 ? dropRows(src, i, n) * CELL + 20 : 60
            const popping = !!burst?.pop.includes(i), leaving = popping || !!burst?.clear.includes(i)
            const order = popping ? burst!.pop.indexOf(i) : (burst?.clear.indexOf(i) ?? 0)
            return (
              <motion.g key={ids[i]}
                initial={{ x: c.x, y: c.y - drop, opacity: src && src[i] < 0 ? 1 : 0, scale: 1 }}
                animate={leaving && !still
                  ? { x: c.x, y: c.y, scale: popping ? [1, 1.35, 0] : [1.12, 0], opacity: popping ? [1, 1, 0] : [1, 0] }
                  : { x: c.x, y: c.y, opacity: leaving ? 0 : faint ? 0.25 : 1, scale: inChain ? 1.12 : 1 }}
                exit={{ scale: 0, opacity: 0, transition: { duration: 0.18 } }}
                transition={leaving
                  ? { duration: popping ? 0.26 : 0.18, delay: popping ? 0.06 + order * 0.035 : order * 0.015, ease: 'easeOut' }
                  : { type: 'spring', stiffness: 420, damping: 22, delay: src && src[i] < 0 ? (i % n) * 0.03 : 0 }}>
                <circle cx={0} cy={5} r={R} fill={side} />
                <circle cx={0} cy={0} r={R} fill={face} stroke={inChain ? (over ? CORAL : VIOLET) : 'none'} strokeWidth={6} />
                <text x={0} y={13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={v >= 10 ? 32 : 38} fill={text} style={{ pointerEvents: 'none' }}>{v}</text>
              </motion.g>
            )
          })}
        </AnimatePresence>
        {wouldPop?.map(i => {
          const c = centre(i, n)
          return (
            <motion.circle key={`pv${i}`} cx={c.x} cy={c.y} r={R + 8} fill="none" stroke={GOLD} strokeWidth={5} strokeDasharray="9 7" pointerEvents="none"
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: [1, 1.08, 1] }} transition={{ scale: { duration: 0.8, repeat: Infinity }, opacity: { duration: 0.12 } }}
              style={{ originX: `${c.x}px`, originY: `${c.y}px` }} />
          )
        })}
        {sparks && !still && <Sparks b={sparks} n={n} />}
        <HintMarks ring={ring} next={next} n={n} />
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

/** A pop: seven dots in the number's own colour fly out of each popped bubble, and its value floats up in pink. */
function Sparks({ b, n }: { b: Burst; n: number }) {
  return (
    <g pointerEvents="none" aria-hidden="true">
      {b.pop.map((i, k) => {
        const c = centre(i, n), [face] = PALETTE[toneFor(b.board[i])]
        return (
          <g key={`${b.key}-${i}`}>
            {Array.from({ length: 7 }, (_, s) => {
              const a = (s / 7) * Math.PI * 2 + k
              return (
                <motion.circle key={s} cx={c.x} cy={c.y} r={7} fill={face}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 62, y: Math.sin(a) * 62, opacity: 0, scale: 0.4 }}
                  transition={{ duration: 0.45, delay: 0.1 + k * 0.035, ease: 'easeOut' }} />
              )
            })}
            <motion.text x={c.x} y={c.y} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={34} fill={PINK} stroke="white" strokeWidth={6} paintOrder="stroke"
              initial={{ y: 0, opacity: 0 }} animate={{ y: -46, opacity: [0, 1, 1, 0] }} transition={{ duration: 0.65, delay: 0.1 + k * 0.035 }}>+{b.board[i]}</motion.text>
          </g>
        )
      })}
    </g>
  )
}
const PINK = '#ff4f9a'

/** Beside the board: the run's popped total, bumping each time it grows. */
export function PopCount({ total }: { total: number }) {
  return (
    <motion.div key={total} initial={{ scale: total ? 1.3 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      className="flex shrink-0 items-center gap-1 rounded-full bg-pink px-3 py-1 text-sm font-extrabold text-deep shadow-[0_3px_0_var(--color-pink-d)]" aria-label={`Pops ${total}`}>
      <Icon name="bubble" size={15} />POPS <span className="num">{total}</span>
    </motion.div>
  )
}

/** The ladder's rail: the last two targets made, the one now (big), the next two faint; the best and the clock beside it. */
export function LadderRail({ target, best, left, start }: { target: number; best: number; left: number | null; start: number }) {
  const rungs = [target - 2, target - 1, target, target + 1, target + 2].filter(v => v >= start)
  const low = left !== null && left < 15_000
  return (
    <div className="mt-4 flex items-center gap-2">
      <div className="flex flex-1 items-end justify-center gap-1.5" role="img" aria-label={`Target ${target}. Best ${best || 'none yet'}.`}>
        {rungs.map(v => {
          const done = v < target, now = v === target
          return (
            <motion.div key={v} layout transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`num grid place-items-center rounded-xl font-bold ${now ? 'h-11 w-14 bg-violet text-xl text-white shadow-[0_4px_0_#4a2fc4]' : done ? 'h-8 w-10 bg-mint text-sm text-deep shadow-[0_3px_0_var(--color-mint-d)]' : 'h-8 w-10 bg-soft text-sm text-muted'}`}>
              {done ? <Icon name="check" size={16} /> : v}
            </motion.div>
          )
        })}
      </div>
      <div className="flex shrink-0 flex-col items-end text-xs font-extrabold">
        <span className="text-muted">BEST <span className="num text-ink">{best || '—'}</span></span>
        {left !== null && (
          <motion.span animate={{ scale: low ? [1, 1.12, 1] : 1 }} transition={{ duration: 0.6, repeat: low ? Infinity : 0 }}
            className={`num flex items-center gap-1 text-base ${low ? 'text-bad' : 'text-sun-d'}`} aria-label={`${Math.ceil(left / 1000)} seconds left`}><Icon name="clock" size={14} />{Math.ceil(left / 1000)}s</motion.span>
        )}
      </div>
    </div>
  )
}

/** Hints 2 and 3 on the board: a pulsing gold ring where a longest trail starts, then a dashed ring and a line to its next number. */
function HintMarks({ ring, next, n }: { ring?: number | null; next?: number | null; n: number }) {
  if (ring == null) return null
  const a = centre(ring, n)
  const b = next != null ? centre(next, n) : null
  // The line runs between the two rings, so it never covers a number.
  const gap = R + 10
  const d = b ? Math.hypot(b.x - a.x, b.y - a.y) : 1, ux = b ? (b.x - a.x) / d : 0, uy = b ? (b.y - a.y) / d : 0
  return (
    <g pointerEvents="none" aria-hidden="true">
      <motion.circle key={`ring${ring}`} cx={a.x} cy={a.y} r={R + 9} fill="none" stroke={GOLD} strokeWidth={7}
        initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: [1, 1.1, 1] }}
        transition={{ scale: { duration: 1.2, repeat: Infinity }, opacity: { duration: 0.2 } }} style={{ originX: `${a.x}px`, originY: `${a.y}px` }} />
      {b && <>
        <motion.line x1={a.x + ux * gap} y1={a.y + uy * gap} x2={b.x - ux * gap} y2={b.y - uy * gap} stroke={GOLD} strokeWidth={10} strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
        <circle cx={b.x} cy={b.y} r={R + 9} fill="none" stroke={GOLD} strokeWidth={5} strokeDasharray="10 8" />
      </>}
    </g>
  )
}
const GOLD = '#ffc83d'

/** Each rung of the climb has a colour, from many longest trails (mint) to only one (coral). */
export const RUNG_TONES: Tone[] = ['mint', 'sky', 'sun', 'coral']

/** Under the MAKE card: how many longest trails the target has, and the par dots that fill as the line grows (gold at par). */
export function ParStrip({ parWays, par, len, pop }: { parWays: number; par: number; len: number; pop: number | string }) {
  const [face, side, ink] = PALETTE[RUNG_TONES[rungForWays(parWays)]]
  return (
    <div className="mt-3 flex min-h-7 items-center justify-between gap-2">
      <motion.div key={pop} initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: parWays === 1 ? [0, -6, 6, -3, 0] : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 18 }} data-testid="ways"
        className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold" style={{ background: face, color: ink, boxShadow: `0 3px 0 ${side}` }}>
        <Icon name="target" size={14} />{parWays === 1 ? 'Only 1 longest' : `${parWays} longest`}
      </motion.div>
      <div className="flex items-center gap-1" role="img" aria-label={`Par ${par} numbers; the line has ${len}`}>
        <span className="mr-1 text-xs font-extrabold tracking-widest text-lilac-d">PAR</span>
        {Array.from({ length: par }, (_, i) => (
          <motion.span key={i} animate={{ scale: i < len ? [1, 1.35, 1] : 1 }} transition={{ duration: 0.18 }}
            className={`${par > 8 ? 'size-2' : 'size-3'} rounded-full`}
            style={{ background: i < len ? (len >= par ? GOLD : VIOLET) : 'var(--color-line)', boxShadow: i < len && len >= par ? '0 0 0 2px #d99a00' : undefined }} />
        ))}
        <span className="num ml-1 text-sm font-bold text-muted" data-testid="par">{par}</span>
      </div>
    </div>
  )
}

/** Over the MAKE card after a clear: PAR! in gold, or how far short, with the stars. */
export function Stamp({ s }: { s: { len: number; par: number; stars: number } | null }) {
  return (
    <AnimatePresence>
      {s && (
        <motion.div initial={{ scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} exit={{ opacity: 0, scale: 0.8 }}
          transition={{ type: 'spring', stiffness: 520, damping: 20 }} className="pointer-events-none absolute -top-5 right-2 z-20" aria-hidden="true">
          <div className={`whitespace-nowrap rounded-2xl px-3 py-1 font-display text-xl font-bold ${s.len >= s.par ? 'bg-sun text-[#4a2c00] shadow-[0_4px_0_#d99a00]' : 'bg-card text-ink shadow-[0_4px_0_var(--color-side)]'}`}>
            {s.len >= s.par ? 'PAR!' : `${s.len} of ${s.par}`}
            <span className="ml-2 text-sun-d">{'★'.repeat(s.stars)}<span className="text-line">{'★'.repeat(3 - s.stars)}</span></span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The run's progress: one slot per target, filling with its stars in its rung's colour. The last slot, the hunt, wears a target. */
export function RunSlots({ stars, at, rungOf }: { stars: number[]; at: number; rungOf: (k: number) => number }) {
  return (
    <div className="mt-4 mb-6 grid grid-cols-10 gap-1" role="img" aria-label={`Target ${Math.min(at + 1, RUN)} of ${RUN}, ${stars.reduce((a, b) => a + b, 0)} stars so far`}>
      {Array.from({ length: RUN }, (_, i) => {
        const [face, side, ink] = PALETTE[RUNG_TONES[rungOf(i)]], done = stars[i] !== undefined, hunt = i === RUN - 1
        return (
          <motion.div key={i} animate={{ y: i === at ? -3 : 0 }} className="flex h-9 items-center justify-center rounded-lg text-[10px] font-extrabold leading-none"
            style={{ background: done ? face : hunt ? 'light-dark(#ffe1e1, #3d1f24)' : 'var(--color-soft)', boxShadow: i === at ? `0 0 0 2px ${VIOLET}` : `0 3px 0 ${done ? side : 'var(--color-line)'}`, color: done ? ink : 'var(--color-muted)' }}>
            {done ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>{'★'.repeat(stars[i])}</motion.span>
              : hunt ? <Icon name="target" size={16} /> : i + 1}
          </motion.div>
        )
      })}
    </div>
  )
}

/**
 * After a clear: the last target's board in miniature, with the line drawn
 * (violet) and a longest trail (gold), and par in words. It stays until the
 * next clear and never blocks the board, so the player can look or carry on.
 */
export function ParReveal({ r, n = N }: { r: Reveal; n?: number }) {
  const size = n * CELL
  const pts = (cells: readonly number[]) => cells.map(i => centre(i, n)).map(p => `${p.x},${p.y}`).join(' ')
  const atPar = r.mine.length >= r.par
  const sumText = (cells: readonly number[]) => cells.map(i => r.board[i]).join(' + ')
  return (
    <motion.div key={`${r.target}-${r.mine.join()}`} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className="flex items-center gap-3 rounded-2xl bg-card p-2.5 shadow-[0_4px_0_var(--color-side)]" data-testid="reveal">
      <svg viewBox={`0 0 ${size} ${size}`} className="size-20 shrink-0 rounded-xl bg-soft" role="img"
        aria-label={`Last target ${r.target}. A longest trail: ${sumText(r.trail)}. Yours: ${sumText(r.mine)}.`}>
        {!atPar && <polyline points={pts(r.mine)} fill="none" stroke={VIOLET} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />}
        <motion.polyline points={pts(atPar ? r.mine : r.trail)} fill="none" stroke={GOLD} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.15 }} />
        {r.board.map((v, i) => {
          const c = centre(i, n), on = (atPar ? r.mine : r.trail).includes(i)
          return <g key={i}>
            <circle cx={c.x} cy={c.y} r={R - 4} fill={on ? '#fff3d1' : 'var(--color-card)'} stroke={on ? '#d99a00' : 'var(--color-line)'} strokeWidth={5} />
            <text x={c.x} y={c.y + 13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={38} fill={on ? '#4a2c00' : 'var(--color-muted)'}>{v}</text>
          </g>
        })}
      </svg>
      <div className="min-w-0 text-left">
        <div className="text-[11px] font-extrabold tracking-widest text-lilac-d">LAST TARGET · {r.target}</div>
        <div className="font-display text-lg font-bold leading-tight">{atPar ? `You hit par: ${r.par} numbers` : `Par was ${r.par} numbers`}</div>
        <div className="num text-sm font-bold leading-snug text-muted">{atPar ? sumText(r.mine) : <>{sumText(r.trail)} <span className="text-body">· yours had {r.mine.length}</span></>}</div>
      </div>
    </motion.div>
  )
}
