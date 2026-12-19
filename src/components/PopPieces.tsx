import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE, type Tone } from './ui'

/**
 * Pop's pieces, shared by the page and its How to play demo: the candy bubble
 * and the rule card Pi holds up at the bottom of the tank.
 */

/** A number bubble's size; sum bubbles are bigger. */
export const S = 64

/** A candy bubble: glossy highlight and a darker bottom rim, like the 3D buttons. Golden ones get a white ring. */
export function Face({ n, t, size = S, dim, golden }: { n: number | string; t: Tone; size?: number; dim?: boolean; golden?: boolean }) {
  const [face, side] = PALETTE[t]
  // Numbers fill the bubble; a sum like "40 − 16" gets smaller type to fit.
  const len = String(n).length
  return (
    <div className="num grid place-items-center rounded-full font-bold text-deep"
      style={{ width: size, height: size, fontSize: size * (len <= 2 ? 0.38 : len === 3 ? 0.32 : 0.21), whiteSpace: 'nowrap', opacity: dim ? 0.45 : 1,
        background: `radial-gradient(circle at 30% 26%, rgba(255,255,255,.9) 0 11%, rgba(255,255,255,0) 12%), radial-gradient(circle at 50% 40%, rgba(255,255,255,.35), rgba(255,255,255,0) 60%), ${face}`,
        boxShadow: `inset 0 -${Math.round(size / 11)}px 0 ${side}, 0 3px 0 rgba(0,0,0,.08)${golden ? ', 0 0 0 3px #fff, 0 0 14px 4px rgba(255,200,61,.75)' : ''}` }}>{n}</div>
  )
}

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
