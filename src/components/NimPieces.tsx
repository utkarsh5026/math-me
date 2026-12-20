import { motion } from 'motion/react'
import { moundSpot } from '../lib/nim'

/**
 * Nim's pieces: the wrapped sweets, a heap of them on its plate, and the
 * bowls taken candies land in. The page (src/pages/Nim.tsx) and the How to
 * play sheet (NimHowTo.tsx) both draw with them. Each candy keeps an id
 * (`heap-index`) so motion can fly it from its mound to a bowl.
 */

export type Who = 'you' | 'pi'
export const SWEET = ['#ff8fb8', '#ffa76b', '#6fd3ff', '#b8f28c']
const sweetOf = (id: string) => SWEET[Number(id.split('-')[0]) % SWEET.length]
/** The ring round candies being taken: yours sun-yellow, Pi's violet. */
export const RING: Record<Who, string> = { you: '#ffc83d', pi: '#7b61ff' }

/**
 * One heap: its candies in a brick-pattern mound, the plate and the count.
 * `lit` candies lift (and wiggle when Pi is the `taker`); `coach` is the
 * candy Pi's coaching makes glow. `candyRef` lets the How to play hand point
 * at a candy, and `still` starts lit candies already lifted (its still frame).
 */
export function Mound({ heap, ids, size, height, disabled, popped, lit, taker, coach, onLeave, onHover, onTap, candyRef, still }: {
  heap: number; ids: readonly string[]; size: number; height: number; disabled: boolean; popped: boolean
  lit: (i: number) => boolean; taker: Who | null; coach: number | null
  onLeave?: () => void; onHover?: (i: number | null) => void; onTap: (i: number) => void
  candyRef?: (i: number) => (el: HTMLElement | null) => void; still?: boolean
}) {
  const rise = size * 0.78
  return (
    <div onMouseLeave={onLeave}>
      <div className="relative mx-auto" style={{ width: size * 3, height }}>
        {ids.map((id, i) => {
          const spot = moundSpot(i), on = lit(i), who = taker ?? 'you'
          const glow = coach === i
          return (
            <motion.button key={id} ref={candyRef?.(i)} layoutId={id} type="button" disabled={disabled} initial={still ? false : undefined}
              aria-label={`Heap ${heap + 1}: take ${ids.length - i} ${ids.length - i === 1 ? 'candy' : 'candies'}, leaving ${i}`}
              onMouseEnter={() => onHover?.(i)} onFocus={() => onHover?.(i)} onBlur={() => onHover?.(null)}
              onClick={() => onTap(i)}
              className="absolute disabled:cursor-default" style={{ left: spot.half * size / 2, bottom: spot.row * rise, zIndex: i }}
              animate={{ y: on ? -6 : 0, rotate: on && taker === 'pi' ? [0, -8, 8, 0] : 0, scale: glow ? [1, 1.12, 1] : 1 }}
              transition={glow ? { scale: { duration: 0.8, repeat: Infinity }, default: { type: 'spring', stiffness: 400, damping: 20 } } : { type: 'spring', stiffness: 400, damping: 20 }}>
              <Sweet color={SWEET[heap % SWEET.length]} size={size} ring={on ? RING[who] : glow ? RING.you : null} />
            </motion.button>
          )
        })}
      </div>
      <div className="mx-auto h-2 rounded-full bg-line" style={{ width: size * 3.4 }} />
      <motion.span key={`${heap}-${ids.length}`} initial={popped ? { scale: 1.5, color: '#7b61ff' } : false} animate={{ scale: 1, color: 'var(--color-ink)' }}
        transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="num mt-1 block text-center font-display text-2xl font-bold">{ids.length}</motion.span>
    </div>
  )
}

/** A wrapped sweet: a round candy with a shine and a twist of wrapper on each side. */
export function Sweet({ color, size, ring }: { color: string; size: number; ring: string | null }) {
  const end = { borderTop: `${size * 0.2}px solid transparent`, borderBottom: `${size * 0.2}px solid transparent` }
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <span className="absolute top-1/2 -translate-y-1/2" style={{ ...end, left: -size * 0.18, borderRight: `${size * 0.26}px solid ${color}` }} />
      <span className="absolute top-1/2 -translate-y-1/2" style={{ ...end, right: -size * 0.18, borderLeft: `${size * 0.26}px solid ${color}` }} />
      <span className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #ffffffcc 0 18%, ${color} 19%)`, boxShadow: ring ? `0 0 0 3px ${ring}` : 'inset 0 -3px 0 rgba(0,0,0,0.15)' }} />
    </span>
  )
}

/** Where taken candies land. The latest batch arrives one after another. */
export function Bowl({ ids, label, batch, size }: { ids: string[]; label: string; batch: string[]; size: number }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line px-2 py-1.5">
      <div className="mb-1 flex justify-between text-xs font-extrabold text-muted"><span>{label}</span><span className="num">{ids.length}</span></div>
      <div className="flex min-h-6 flex-wrap gap-1 pl-1">
        {ids.map(id => {
          const k = batch.indexOf(id)
          return (
            <motion.span key={id} layoutId={id} transition={{ type: 'spring', stiffness: 220, damping: 20, delay: k >= 0 ? k * 0.06 : 0 }}>
              <Sweet color={sweetOf(id)} size={size * 0.55} ring={null} />
            </motion.span>
          )
        })}
      </div>
    </div>
  )
}
