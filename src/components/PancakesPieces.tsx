import type { ReactNode, Ref } from 'react'
import { motion } from 'motion/react'
import { sfx } from '../lib/sound'

/**
 * Pancakes' pieces, shared by the page (src/pages/Pancakes.tsx) and its How to
 * play (PancakesHowTo.tsx), so the demo looks exactly like the game: a
 * pancake, the plate, the spatula, the syrup and butter, and Pi's resting line.
 */

/** Cascade timing: each pancake starts this long after the one above it, and takes HOP ms. */
export const STEP = 55, HOP = 340
/** Symmetric top to bottom, so a pancake looks the same turned over. */
export const BATTER = 'linear-gradient(to bottom,#c9822f 0,#e0a148 16%,#f9d27e 30%,#fbe0a0 50%,#f9d27e 70%,#e0a148 84%,#c9822f 100%)'

/** How tall each pancake is drawn in a stack of n: shorter stacks get thicker pancakes. */
export const pancakeHeight = (n: number) => (n <= 5 ? 46 : n <= 7 ? 42 : 38)

/** What Pi says when nothing else is going on. */
export const restLine = (sorted: boolean, flips: number) =>
  sorted ? 'Sorted! Breakfast is served.' : flips === 0 ? 'Press a pancake to lift it and everything above it, slide to change, let go to flip.' : 'Smallest on top, biggest at the bottom.'

/**
 * Pancake `v` (size 1..n) at place `i` from the top. `up`: lifted with the
 * spatula under it; `ring`: the hint's ring; `gap`: the ✕ marking a gap under it.
 */
export function Pancake({ ref, v, i, n, up, snap, ring, home = false, gap, children }: {
  ref?: Ref<HTMLDivElement>; v: number; i: number; n: number; up: boolean; snap: boolean; ring: boolean; home?: boolean; gap: boolean; children?: ReactNode
}) {
  return (
    <div ref={ref} data-i={i}
      className={`relative my-[3px] flex items-center justify-center rounded-full font-display text-lg font-bold text-[#5c3d00] ${i === 0 ? 'cursor-default' : 'cursor-pointer'} ${ring ? 'outline-4 outline-offset-3 outline-violet' : home ? 'outline-4 outline-dotted outline-offset-2 outline-mint' : ''}`}
      style={{ width: `${34 + (66 * v) / n}%`, height: pancakeHeight(n), background: BATTER, boxShadow: '0 2px 0 rgba(120,70,10,.25)', translate: up ? '0 -8px' : '0 0', filter: up ? 'brightness(1.07)' : undefined, willChange: 'transform', transition: snap ? 'none' : 'translate .15s, filter .15s' }}>
      {v}
      {gap && <span aria-hidden className="absolute -bottom-2.5 left-[calc(100%+6px)] font-extrabold text-coral">✕</span>}
      {children}
    </div>
  )
}

/** The plate under the stack; `gap` marks a gap between the bottom pancake and the plate, `home` that the top pancake belongs on it. */
export function Plate({ gap, home = false }: { gap: boolean; home?: boolean }) {
  return (
    <div className={`relative mt-1 h-4 w-full rounded-full bg-card shadow-[0_5px_0_var(--color-side)] ${home ? 'outline-4 outline-dotted outline-offset-2 outline-mint' : ''}`}>
      {gap && <span aria-hidden className="absolute -right-6 -top-3 font-extrabold text-coral">✕</span>}
    </div>
  )
}

/** The spatula, slid in at `top` px under the lifted pancake. */
export function Spatula({ top, reduce }: { top: number; reduce: boolean }) {
  return (
    <motion.div aria-hidden initial={reduce ? false : { x: '40%', opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.14 }}
      className="pointer-events-none absolute -left-[6%] -right-[6%] h-2 rounded-full transition-[top] duration-100 bg-violet shadow-[0_2px_0_#4a2fc4]" style={{ top }} />
  )
}

/** Syrup runs down the top pancake, then a pat of butter drops on. `silent` keeps the butter's flop quiet (the How to play demo). */
export function Syrup({ reduce, silent }: { reduce: boolean; silent?: boolean }) {
  const drips: [number, number][] = [[12, 22], [38, 34], [64, 18], [86, 28]]
  const t = (delay: number) => (reduce ? { duration: 0 } : { delay, duration: 0.6 })
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-[8%] -top-1 h-3">
      <motion.span initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 0.92 }} transition={t(0)} className="absolute inset-0 origin-top rounded-[10px] bg-[#8a3d12]" />
      {drips.map(([x, h], i) => (
        <motion.span key={x} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={t(0.3 + i * 0.12)} className="absolute top-1.5 w-[9px] origin-top rounded-b-lg bg-[#8a3d12]" style={{ left: `${x}%`, height: h }} />
      ))}
      <motion.span initial={reduce ? false : { y: -160, rotate: -20 }} animate={{ y: [-160, 0, -14, 0], rotate: [-20, 0, 4, 0] }} transition={reduce ? { duration: 0 } : { delay: 0.45, duration: 0.7, times: [0, 0.6, 0.78, 1] }}
        onAnimationComplete={() => { if (!reduce && !silent) sfx.flop() }}
        className="absolute -top-5 left-1/2 -ml-[15px] h-[18px] w-[30px] rounded-md bg-[#ffe680] shadow-[inset_0_-4px_0_#f2c94c]" />
    </span>
  )
}
