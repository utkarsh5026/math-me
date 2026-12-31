import { useEffect, useRef, type ReactNode } from 'react'
import { animate, motion } from 'motion/react'
import { Icon } from './icons'

/**
 * Slide's flat pieces, in the colours of the 3D toy tray (slideShow.ts): the
 * wooden blocks, the hole, the star block that drops in on a solve, and the
 * stat chips. Shared by the board without 3D (SlideFlat.tsx) and How to play
 * (SlideHowTo.tsx).
 */

/** Tiles take the colour of the row they belong in: face, wooden side, ink. */
export const ROW_COLOURS = [
  ['#6fd3ff', '#e2bf8c', '#063a52'],
  ['#ff8fb8', '#e2bf8c', '#5c0f30'],
  ['#ffc83d', '#e2bf8c', '#4a2c00'],
  ['#4fd6a8', '#e2bf8c', '#0b3d2e'],
  ['#c9b8ff', '#e2bf8c', '#2a1f5c'],
]
/** The wooden tray they lie in. */
export const TRAY = { background: 'light-dark(#ffeccf, #a78d9e)', boxShadow: 'inset 0 0 0 3px light-dark(#efc88f, #c3a196), inset 0 6px 0 light-dark(#dfb277, #8b6f7d)' } as const
export const SPRING = { type: 'spring', stiffness: 700, damping: 34 } as const

/** The gap: a round hole in the tray, breathing a little to show where blocks can go. */
export function Gap({ at, w, h }: { at: { x: number; y: number }; w: number; h: number }) {
  return (
    <motion.div aria-hidden="true" initial={false} animate={at} transition={SPRING}
      className="pointer-events-none absolute top-0 left-0 grid place-items-center" style={{ width: w, height: h }}>
      <motion.div className="aspect-square h-[84%] rounded-full" style={{ background: '#3a2350', boxShadow: '0 0 0 3px #e2bf8c, inset 0 5px 0 #26163a' }}
        animate={{ scale: [0.94, 1, 0.94] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
    </motion.div>
  )
}

/** Solved: the missing last tile drops into the corner (`at`) of an n×n board. `still` shows it already there. */
export function LastTile({ n, at, w, h, still = false }: { n: number; at: { x: number; y: number }; w: number; h: number; still?: boolean }) {
  const [lastFace, lastSide, lastInk] = ROW_COLOURS[n - 1]
  return (
    <motion.div aria-hidden="true" className="absolute top-0 left-0 z-10 grid place-items-center rounded-xl"
      style={{ ...at, width: w, height: h, background: lastFace, color: lastInk, boxShadow: `0 5px 0 ${lastSide}` }}
      initial={still ? false : { opacity: 0, scale: 0.3, rotate: -40 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 400, damping: 14, delay: (2 * n - 1) * 0.06 + 0.15 }}>
      <Icon name="star" size={Math.min(w, h) * 0.5} />
    </motion.div>
  )
}

interface TileProps {
  pos: number; x: number; y: number; w: number; h: number; dragging: boolean; delay: number
  face: string; side: string; ink: string; movable: boolean
  fxKey: number; shake: boolean; pop: boolean; hop: number | null; wave: number | null
  label: string; className: string; onKey: () => void; children: ReactNode
  /** For How to play: lets the ghost hand point at this tile. */
  btnRef?: (el: HTMLElement | null) => void
}

/**
 * One tile. Three layers, each with its own job so animations never fight:
 * the button slides to its cell (or follows a drag 1:1), a plain wrapper plays
 * one-off effects (shake, home pop, row hop), and the face presses down.
 */
export function Tile({ pos, x, y, w, h, dragging, delay, face, side, ink, movable, fxKey, shake, pop, hop, wave, label, className, onKey, children, btnRef }: TileProps) {
  const fxRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = fxRef.current, ring = ringRef.current
    if (!el || !ring || fxKey === 0) return
    if (shake) animate(el, { x: [0, -7, 7, -5, 5, 0] }, { duration: 0.35 })
    if (pop) {
      animate(el, { scale: [1, 1.12, 1] }, { duration: 0.35, delay: 0.12 })
      animate(ring, { opacity: [0.95, 0], scale: [0.9, 1.3] }, { duration: 0.55, delay: 0.12, ease: 'easeOut' })
    }
    if (hop !== null) animate(el, { y: [0, -12, 0] }, { duration: 0.42, delay: 0.15 + hop, ease: 'easeOut' })
    // only replay when a new move happens
  }, [fxKey])

  return (
    <motion.button ref={btnRef} type="button" data-pos={pos} aria-label={label} initial={false}
      animate={{ x, y }} transition={dragging ? { duration: 0 } : { ...SPRING, delay }}
      onClick={e => { if (e.detail === 0) onKey() }} // keyboard Enter/Space; pointer taps are handled by the board
      className={`absolute top-0 left-0 ${movable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
      style={{ width: w, height: h, zIndex: dragging ? 3 : 1 }}>
      <div ref={fxRef} className="h-full w-full">
        <motion.div className={`relative grid h-full w-full place-items-center rounded-xl ${className}`}
          style={{ background: face, color: ink, boxShadow: `0 5px 0 ${side}` }}
          whileTap={{ y: 3, boxShadow: `0 2px 0 ${side}` }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}>
          <motion.span animate={wave !== null ? { scale: [1, 1.18, 1], rotate: [0, -5, 0] } : { scale: 1, rotate: 0 }}
            transition={{ delay: wave ?? 0, duration: 0.45 }}>
            {children}
          </motion.span>
          <span ref={ringRef} aria-hidden="true" className="pointer-events-none absolute -inset-1 rounded-2xl border-4 border-white opacity-0" />
        </motion.div>
      </div>
    </motion.button>
  )
}

export function Stat({ label, face, side, ink, text, bump, children }: { label: string; face: string; side: string; ink: string; text: string; bump?: number; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-1.5 text-xl font-bold tabular-nums" style={{ color: text }}>
        {/* the number pops each time it changes */}
        <motion.span key={bump} className="inline-block" initial={bump ? { scale: 1.35, y: -2 } : false} animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 15 }}>{children}</motion.span>
      </div>
    </div>
  )
}
