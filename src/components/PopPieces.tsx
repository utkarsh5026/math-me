import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'

/** Pop's rule card, shared by the page and its How to play: Pi holds it up at the bottom of the tank. The bubbles are in popShow.ts. */

/** The rule card. In play it is the banner Pi holds up at the bottom; a new rule bounces in with its family's name. */
export function Sticker({ k, kicker = 'POP', ex, children }: { k: string | number; kicker?: string; ex?: { hit: string; miss: string } | null; children: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={k} initial={{ scale: 0.6, opacity: 0, rotate: -4, y: 12 }} animate={{ scale: 1, opacity: 1, rotate: 0, y: 0 }} exit={{ opacity: 0, y: 16, transition: { duration: 0.1 } }}
        transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="rounded-2xl bg-card px-4 py-2 text-center shadow-[0_5px_0_var(--color-side)]">
        <div className="text-[11px] font-extrabold uppercase tracking-widest text-pink-d">{kicker}</div>
        <div className="font-display text-2xl font-bold leading-tight" aria-live="polite">{children}</div>
        {ex && (
          <div className="num mt-0.5 flex justify-center gap-3 text-sm font-extrabold">
            <span className="text-mint-d">e.g. {ex.hit} ✓</span><span className="text-bad">{ex.miss} ✗</span>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
