import { motion } from 'motion/react'
import { CREAM, MACARON } from './nimColours'

/**
 * Nim's pieces drawn flat: macarons, a tower of them on its plate, and the
 * bowls they land in. How to play (NimHowTo.tsx) is made of them, and so is
 * the board where the 3D table can't be shown (NimTable.tsx). Each macaron
 * keeps an id (`heap-index`) so motion can fly it from its tower to a bowl.
 */

export type Who = 'you' | 'pi'
const heapOf = (id: string) => Number(id.split('-')[0])
/** The ring round macarons being taken: yours sun-yellow, Ip's violet. */
export const RING: Record<Who, string> = { you: '#ffc83d', pi: '#7b61ff' }
/** How high each macaron in a tower stands on the one below, for its width. */
export const STEP = 0.36
export const towerHeight = (n: number, size: number) => n * size * STEP + 14

/**
 * One heap: a tower of macarons, its plate and its count. `lit` macarons lift
 * (and wiggle when Ip is the `taker`); `coach` is the lowest one Pi's coaching
 * makes glow. `sweetRef` lets the How to play hand point at one, and `still`
 * starts lit ones already lifted (its still frame). With `deaf` they are only
 * a picture: something else takes the taps from a keyboard or a screen reader.
 */
export function Tower({ heap, ids, size, height, disabled, popped, lit, taker, coach, onLeave, onHover, onTap, sweetRef, still, deaf }: {
  heap: number; ids: readonly string[]; size: number; height: number; disabled: boolean; popped: boolean
  lit: (i: number) => boolean; taker: Who | null; coach: number | null
  onLeave?: () => void; onHover?: (i: number) => void; onTap: (i: number) => void
  sweetRef?: (i: number) => (el: HTMLElement | null) => void; still?: boolean; deaf?: boolean
}) {
  return (
    <div onMouseLeave={onLeave} aria-hidden={deaf}>
      <div className="relative mx-auto" style={{ width: size, height }}>
        {ids.map((id, i) => {
          const on = lit(i), glow = coach !== null && i >= coach
          return (
            <motion.button key={id} ref={sweetRef?.(i)} layoutId={id} type="button" disabled={disabled} tabIndex={deaf ? -1 : undefined} initial={still ? false : undefined}
              aria-label={`Heap ${heap + 1}: take ${ids.length - i} ${ids.length - i === 1 ? 'macaron' : 'macarons'}, leaving ${i}`}
              onMouseEnter={() => onHover?.(i)} onClick={() => onTap(i)}
              className="absolute left-0 disabled:cursor-default" style={{ bottom: i * size * STEP, zIndex: i }}
              animate={{ y: on ? -7 : 0, rotate: on && taker === 'pi' ? [0, -5, 5, 0] : 0, scale: glow ? [1, 1.07, 1] : 1 }}
              transition={glow ? { scale: { duration: 0.8, repeat: Infinity }, default: { type: 'spring', stiffness: 400, damping: 20 } } : { type: 'spring', stiffness: 400, damping: 20 }}>
              <Sweet heap={heap} size={size} ring={on ? RING[taker ?? 'you'] : glow ? RING.you : null} />
            </motion.button>
          )
        })}
      </div>
      <div className="mx-auto h-2 rounded-full bg-line" style={{ width: size * 1.35 }} />
      <motion.span key={`${heap}-${ids.length}`} initial={popped ? { scale: 1.5, color: '#7b61ff' } : false} animate={{ scale: 1, color: 'var(--color-ink)' }}
        transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="num mt-1 block text-center font-display text-2xl font-bold">{ids.length}</motion.span>
    </div>
  )
}

/** A macaron from the side: two shells in the heap's colour, and cream between them. */
export function Sweet({ heap, size, ring }: { heap: number; size: number; ring: string | null }) {
  const c = MACARON[heap % MACARON.length], shell = size * 0.17
  return (
    <span className="relative block" style={{ width: size, height: size * 0.42, borderRadius: size * 0.16, boxShadow: ring ? `0 0 0 3px ${ring}` : undefined }}>
      <span className="absolute inset-x-0 top-0" style={{ height: shell, borderRadius: `${size * 0.3}px ${size * 0.3}px ${size * 0.05}px ${size * 0.05}px / ${shell}px ${shell}px ${size * 0.05}px ${size * 0.05}px`, background: `linear-gradient(#ffffff88, #ffffff00 55%), ${c}` }} />
      <span className="absolute" style={{ top: shell, left: '5%', right: '5%', height: size * 0.08, background: CREAM[heap % CREAM.length] }} />
      <span className="absolute inset-x-0 bottom-0" style={{ height: shell, borderRadius: `${size * 0.05}px ${size * 0.05}px ${size * 0.3}px ${size * 0.3}px / ${size * 0.05}px ${size * 0.05}px ${shell}px ${shell}px`, background: `linear-gradient(#00000000 40%, #0000001f), ${c}` }} />
    </span>
  )
}

/** Where taken macarons land. The latest batch arrives one after another. */
export function Bowl({ ids, label, batch, size }: { ids: readonly string[]; label: string; batch: readonly string[]; size: number }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line px-2 py-1.5">
      <div className="mb-1 flex justify-between text-xs font-extrabold text-muted"><span>{label}</span><span className="num">{ids.length}</span></div>
      <div className="flex min-h-6 flex-wrap items-center gap-1 pl-1">
        {ids.map(id => {
          const k = batch.indexOf(id)
          return (
            <motion.span key={id} layoutId={id} transition={{ type: 'spring', stiffness: 220, damping: 20, delay: k >= 0 ? k * 0.06 : 0 }}>
              <Sweet heap={heapOf(id)} size={size * 0.5} ring={null} />
            </motion.span>
          )
        })}
      </div>
    </div>
  )
}
