import { motion } from 'motion/react'
import type { Out } from '../lib/balance'

/**
 * Balance's flat pieces, beside the show (BalanceStage.tsx): the three paths,
 * shared by the page and its How to play, and the small coin and scales of the
 * plan tree (BalancePlan.tsx).
 */

const PICK = '#7b61ff'
export const PATH_LABEL: Record<Out, string> = { 1: 'left down', 0: 'even', [-1]: 'right down' } as Record<Out, string>

/** A small coin with two eyes, for the plan tree. */
export function Critter({ label, size, ring }: { label: number | string; size: number; ring?: string }) {
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <span className="num grid size-full place-items-center rounded-full font-display font-bold text-[#5c3d00]"
        style={{ fontSize: size * 0.42, background: 'radial-gradient(circle at 35% 30%, #fff3c4 0 14%, #ffd75e 15% 60%, #e9ab14 61%)',
          boxShadow: `${ring ? `0 0 0 3px ${ring}, ` : ''}inset 0 -3px 0 rgba(0,0,0,.18), 0 2px 0 rgba(0,0,0,.12)` }}>
        {label}
      </span>
      <span className="absolute left-[24%] top-[16%] size-1.5 rounded-full bg-deep" /><span className="absolute right-[24%] top-[16%] size-1.5 rounded-full bg-deep" />
    </span>
  )
}

/** Tiny scales showing one result. */
export function TiltIcon({ out, size = 28 }: { out: Out; size?: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden="true">
      <path d="M20 26V8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <g transform={`rotate(${out * -16} 20 8)`}><path d="M4 8h32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><circle cx="4" cy="12" r="3.5" fill="currentColor" /><circle cx="36" cy="12" r="3.5" fill="currentColor" /></g>
    </svg>
  )
}

/**
 * One of the three paths: a result, a bar and how many possibilities it would
 * leave (`k`, null before the ends match). `isMost` marks Pi's pick; `hit` rings
 * the result the trays just showed.
 */
export function PathCard({ out, k, whole, isMost, hit, still }: { out: Out; k: number | null; whole: number; isMost: boolean; hit: boolean; still?: boolean }) {
  return (
    <motion.div animate={hit && !still ? { scale: [1, 1.08, 1] } : { scale: 1 }}
      className="flex flex-col items-center gap-0.5 rounded-2xl bg-card px-2 py-1.5 text-center"
      style={{ boxShadow: hit ? `0 0 0 3px ${PICK}, 0 4px 0 var(--color-side)` : '0 4px 0 var(--color-side)' }}>
      <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-extrabold text-muted"><span className="text-violet"><TiltIcon out={out} size={24} /></span>{PATH_LABEL[out]}</span>
      <div className="h-2 w-full overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full" style={{ background: isMost ? PICK : '#c9b8ff' }} initial={still ? false : undefined} animate={{ width: `${((k ?? 0) / whole) * 100}%` }} />
      </div>
      <span className="num font-display text-xl font-bold leading-6">{k ?? '–'}</span>
      <span className={`text-[10px] font-black leading-3 text-violet ${isMost ? '' : 'invisible'}`}>Pi's pick</span>
    </motion.div>
  )
}
