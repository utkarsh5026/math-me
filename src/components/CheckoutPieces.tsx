import { useEffect, useRef, type RefObject } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Card } from './ui'
import { FINISH, proof, TWO, TWO_MAX } from '../lib/checkout'
import { useTheme } from '../lib/theme'
import { HOUSE } from './checkoutHouse'
import { CheckoutShow } from './checkoutShow'
import { makeCanvas, useShow } from './show/stage'

/**
 * Checkout's pieces beside the stage: the house on the first page, and the
 * proof card for a score with no checkout. The rules behind them are in
 * src/lib/checkout.ts; the game itself is drawn by checkoutShow.ts.
 */

/** The bottom of the house with nobody playing: Pi just above the gate, and a friend behind it. */
export function LiftPicture({ held }: { held: RefObject<boolean> }) {
  const show = useRef<CheckoutShow | null>(null), cv = useShow(show, held), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  useEffect(() => { show.current = new CheckoutShow({ level: 'Easy', card: 4, quick: true, make: makeCanvas }) }, [])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  return (
    <div className="overflow-hidden rounded-2xl" style={{ aspectRatio: `360 / ${HOUSE.floor - 3}` }} role="img" aria-label="Pi waits in a lift, just above a gate with a gold lock. A friend stands behind the gate.">
      <canvas ref={cv} className="block w-full" style={{ aspectRatio: `360 / ${HOUSE.H}` }} />
    </div>
  )
}

/**
 * The proof for a score with no checkout. The last dart must be a double, so
 * try each: most leave more than two darts can make (120); the one or two that
 * don't land in a gap on the strip of two-dart totals.
 */
export function ProofCard({ score, still, compact }: { score: number; still?: boolean; compact?: boolean }) {
  const reduce = useReducedMotion() || still
  const { close, far } = proof(score)
  const need = new Set(close.map(r => r.left))
  const strip = Array.from({ length: TWO_MAX - 99 }, (_, i) => 100 + i)
  const top = FINISH.reduce((a, b) => (b.v > a.v ? b : a))
  return (
    <Card className={compact ? '!p-3' : 'mt-3'}>
      <div className="text-[11px] font-extrabold tracking-widest text-mint-d">PROVED</div>
      <div className={`font-display font-bold ${compact ? 'text-lg' : 'text-2xl'}`}>{score} has no checkout</div>
      {!compact && <p className="mt-1 text-sm font-semibold text-body">The last dart has to be a double. Two darts before it make {TWO_MAX} at most (T20 T20), so only the biggest doubles are worth a look:</p>}
      <ul className="mt-2 grid gap-1 text-sm font-bold">
        {close.map(r => <li key={r.d.label}><span className="num text-mint-d">{r.d.label}</span> leaves <span className="num">{r.left}</span>, and no two darts add up to {r.left}.</li>)}
        {far && !compact && <li><span className="num text-mint-d">{far.d.label}</span> or less leaves <span className="num">{far.left}</span> or more: too much for two darts.</li>}
        {close.length === 0 && <li>Even the {top.label} leaves too much for two darts.</li>}
      </ul>
      <div className="mt-3 text-[11px] font-extrabold tracking-widest text-muted">WHAT TWO DARTS CAN MAKE, 100 TO {TWO_MAX}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {strip.map((t, i) => {
          const ok = TWO.has(t), needed = need.has(t)
          return (
            <motion.div key={t} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : i * 0.035, type: 'spring', stiffness: 500, damping: 22 }}
              className={`num relative grid place-items-center rounded-xl text-sm font-bold ${compact ? 'h-7' : 'h-9'} ${ok ? 'bg-mint text-deep shadow-[0_3px_0_#138a66]' : 'bg-soft text-muted'}`}
              style={needed ? { outline: '3px solid #ff6b6b', outlineOffset: 1 } : undefined}>
              {t}
              {needed && <motion.span initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.9, type: 'spring', stiffness: 600, damping: 18 }}
                className="absolute -right-1 -top-1.5 grid size-4 place-items-center rounded-full bg-coral text-[10px] text-white">✕</motion.span>}
            </motion.div>
          )
        })}
      </div>
      {!compact && <p className="mt-2 text-xs font-bold text-muted">Green: totals two darts can make. Ringed: what {score} would need. They fall in the gaps.</p>}
    </Card>
  )
}
