import { motion } from 'motion/react'
import { Icon } from './icons'

/**
 * Pour's pieces: the glass jug and the tap and sink buttons. Shared by the
 * Pour page and its How to play demo, so the demo always looks like the game.
 */

const WATER = 'linear-gradient(#8fe0ff, #2a9fd6)'

/** A glass jug. Its height is its capacity; the water springs to its new level. Three jugs (Trio) use a narrower `width`. */
export function Jug({ cap, amount, unit, width = 84, lifted, tilt, glow, pulse }: { cap: number; amount: number; unit: number; width?: number; lifted: boolean; tilt: number; glow: boolean; pulse: boolean }) {
  return (
    <motion.span
      animate={pulse ? { y: [0, -8, 0], rotate: 0 } : { y: lifted ? -12 : 0, rotate: tilt }}
      transition={pulse ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative block overflow-hidden rounded-b-[26px] rounded-t-md border-4 border-t-0"
      style={{ width, height: cap * unit, borderColor: glow ? '#22c493' : lifted || pulse ? '#7b61ff' : 'var(--color-lilac-d)', background: 'color-mix(in srgb, var(--color-card) 65%, transparent)', boxShadow: glow ? '0 0 0 5px #22c49355' : lifted ? '0 0 0 4px #7b61ff40' : undefined }}>
      <motion.span className="absolute inset-x-0 bottom-0 block" initial={false} animate={{ height: amount * unit }} transition={{ type: 'spring', stiffness: 220, damping: 22 }} style={{ background: WATER }}>
        {amount > 0 && <span className="absolute -top-1.5 left-[-10%] right-[-10%] block h-3 rounded-[50%] bg-[#bdeeff]" />}
      </motion.span>
      <span className="absolute inset-y-1 left-2.5 block w-2.5 rounded-lg bg-white/40" />
    </motion.span>
  )
}

/** The tap (fill) or the sink (empty). It shakes when `nudge` changes. */
export function Station({ kind, active, nudge, onClick }: { kind: 'faucet' | 'sink'; active: boolean; nudge: number; onClick: () => void }) {
  return (
    <motion.button key={nudge} type="button" onClick={onClick} initial={nudge ? { x: 0 } : false} animate={nudge ? { x: [0, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.3 }}
      className="mx-auto flex min-h-11 items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-2 font-display font-semibold"
      style={{ background: active ? '#7b61ff22' : 'var(--color-soft)', borderColor: active ? '#7b61ff' : 'var(--color-line)', color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}>
      <Icon name={kind} />{kind === 'faucet' ? 'Tap: fill' : 'Sink: empty'}
    </motion.button>
  )
}
