import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Icon } from './icons'

/** Dots' pieces round the stage (DotsStage.tsx), shared by the page and its How to play. The cards' own look is Prism.tsx. */

export const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** What the line under the lantern says: how many wait for a partner, and that the last cards are one group. */
export const waiting = (odd: number, picked: number, deckEmpty: boolean, left: number) =>
  !left ? '' : odd ? `${odd} still ${odd > 1 ? 'need partners' : 'needs a partner'}` : picked ? 'Everybody has a partner!' : deckEmpty ? 'Deck empty! These are all one group' : 'Let everybody out in pairs'

/** A patch of the meadow, for the menu. */
export function DotsBoard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[32px] p-4 pb-5 text-deep shadow-[0_8px_0_#5f9d55] ${className}`} style={{ background: 'linear-gradient(#ffe3b4, #fff3cf 34%, #b4d489 34.5%, #8fc46c)' }}>{children}</div>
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
