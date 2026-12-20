import type { ReactNode, Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PALETTE } from './ui'
import { Burst } from './Celebrate'
import { Icon } from './icons'
import { DOT_COLOURS, DOT_NAMES, Prism, wedgeCentre } from './Prism'
import { coloursOf } from '../lib/dots'

/**
 * Dots' pieces, shared by the page (src/pages/Dots.tsx) and its How to play
 * (DotsHowTo.tsx): the violet board, the big prism the picks stack on, a card
 * in its table slot, the clock, the hint bulb and the deck-empty banner. The
 * prism tile itself is src/components/Prism.tsx.
 */

export const BOARD = { face: PALETTE.violet[0], side: PALETTE.violet[1] }
/** Cards per row, centred: 4-3 for seven cards and so on. */
export const ROWS: Record<number, number[]> = { 7: [4, 3], 6: [3, 3], 5: [3, 2] }
export const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
/** What the banner says when the deck runs out. */
export const DECK_EMPTY = 'Deck empty! Everything left is one group.'

/** The violet play board with a faint candy-dot pattern. */
export function DotsBoard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-[32px] p-4 pb-5 text-white ${className}`}
      style={{ background: BOARD.face, boxShadow: `0 8px 0 ${BOARD.side}`, backgroundImage: 'radial-gradient(rgba(255,255,255,0.13) 1.6px, transparent 1.8px)', backgroundSize: '18px 18px' }}>
      {children}
    </div>
  )
}

/** The line under the big prism. */
export const prismLine = (picked: number, mask: number) => (picked ? (mask ? 'Clear the prism' : 'Clear!') : 'Stack tiles to clear the prism')

/** The big prism: the picked cards' colours stacked, a wedge lit where its colour is odd, with a burst where a pair just cancelled. */
export function Stack({ k, mask, picked, pops, size = 170, spin }: { k: number; mask: number; picked: number; pops: readonly { id: number; c: number }[]; size?: number; spin?: Ref<HTMLDivElement> }) {
  return (
    <div className="relative mx-auto -mt-1 mb-2 w-fit" role="img"
      aria-label={mask ? `Odd colours: ${coloursOf(mask, k).map(c => DOT_NAMES[c]).join(', ')}` : picked ? 'Every colour even' : 'Prism empty'}>
      <div ref={spin}><Prism k={k} mask={mask} size={size} animated side={BOARD.side} /></div>
      {pops.map(p => { const [cx, cy] = wedgeCentre(k, p.c); return <span key={p.id} className="absolute" style={{ left: `${cx * 100}%`, top: `${cy * 100}%` }}><Burst color={DOT_COLOURS[p.c].face} r={40} /></span> })}
    </div>
  )
}

/**
 * One table slot: its card drops in, lifts when picked, fades when a hint
 * rules it out, pulses when a hint points at it, and flies off when its
 * group clears. Empty once the deck has run out. `still` skips the drop-in;
 * `slotRef` marks the slot (How to play's hand points at it).
 */
export function CardSlot({ slot, card: m, k, sel, out = false, glow = false, size = 78, still = false, onPress, slotRef }: {
  slot: number; card: number | null; k: number; sel: boolean; out?: boolean; glow?: boolean; size?: number; still?: boolean; onPress: () => void; slotRef?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={slotRef} className="relative w-[22%]">
      <AnimatePresence mode="popLayout">
        {m !== null && (
          <motion.button key={m} type="button" onClick={onPress} aria-pressed={sel} className="relative grid w-full place-items-center"
            aria-label={`Card ${slot + 1}: ${coloursOf(m, k).map(c => DOT_NAMES[c]).join(', ')}${out ? ' (in no group)' : ''}`}
            initial={still ? false : { y: -60, opacity: 0, scale: 0.6, rotate: -10 }}
            animate={{ y: sel ? -12 : 0, opacity: out ? 0.3 : 1, scale: sel ? 1.06 : 1, rotate: sel ? (slot % 2 ? 4 : -4) : 0 }}
            exit={{ y: -90, opacity: 0, scale: 0.4, rotate: 20, transition: { duration: 0.25 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 22 }} whileTap={{ scale: 0.93 }}>
            <Prism k={k} mask={m} size={size} ring={sel ? PALETTE.sun[0] : undefined} />
            {glow && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 4px ${PALETTE.sun[0]}` }}
              animate={{ opacity: [1, 0.1, 1] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
          </motion.button>
        )}
      </AnimatePresence>
      {m === null && <div className="aspect-square w-full" />}
    </div>
  )
}

/** The running clock, hint penalties included. */
export function ClockPill({ ms }: { ms: number }) {
  return <span className="num rounded-full bg-card px-3.5 py-1.5 text-lg font-bold shadow-[0_3px_0_var(--color-side)]" aria-label="Time">{clock(ms)}</span>
}

/** The hint button: each press adds HINT_MS to the clock. */
export function HintBulb({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <motion.button type="button" whileTap={{ y: 3 }} onClick={onClick} disabled={disabled} aria-label="Hint (adds 5 seconds)"
      className="grid size-11 place-items-center rounded-full bg-sun text-deep shadow-[0_4px_0_#d99a00] disabled:opacity-50"><Icon name="lightbulb" size={22} /></motion.button>
  )
}

/** The sunny banner over the board (the deck ran out). Put it in an AnimatePresence. */
export function Banner({ children, still = false }: { children: ReactNode; still?: boolean }) {
  return (
    <motion.div initial={still ? false : { y: 20, opacity: 0, scale: 0.85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
      role="status" className="absolute inset-x-6 top-1/3 z-20 rounded-3xl bg-sun p-4 text-center font-display text-xl font-bold text-deep shadow-[0_6px_0_#d99a00]">{children}</motion.div>
  )
}
