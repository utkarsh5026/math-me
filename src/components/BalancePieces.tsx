import type { MouseEvent, ReactNode, Ref } from 'react'
import { motion } from 'motion/react'
import type { Out, Side } from '../lib/balance'

/**
 * Balance's pieces, shared by the page (src/pages/Balance.tsx) and its How to
 * play (BalanceHowTo.tsx), so the demo looks exactly like the game: the coin
 * critters, the seesaw and its two ends, the coin tray and the three paths.
 */

export const PICK = '#7b61ff', WRONG = '#ff6b6b'
export const PATH_LABEL: Record<Out, string> = { 1: 'left down', 0: 'even', [-1]: 'right down' } as Record<Out, string>

/** A coin with two eyes. The known-real spare is silver and marked R. */
export function Critter({ label, size = 34, ring, dim, silver }: { label: number | string; size?: number; ring?: string; dim?: boolean; silver?: boolean }) {
  return (
    <span className="relative block" style={{ width: size, height: size, opacity: dim ? 0.4 : 1, transition: 'opacity .3s' }}>
      <span className="num grid size-full place-items-center rounded-full font-display font-bold"
        style={{ fontSize: size * 0.42, color: silver ? '#3a4150' : '#5c3d00',
          background: silver ? 'radial-gradient(circle at 35% 30%, #ffffff 0 14%, #d9dee8 15% 60%, #a3acbd 61%)' : 'radial-gradient(circle at 35% 30%, #fff3c4 0 14%, #ffd75e 15% 60%, #e9ab14 61%)',
          boxShadow: `${ring ? `0 0 0 3px ${ring}, ` : ''}inset 0 -3px 0 rgba(0,0,0,.18), 0 2px 0 rgba(0,0,0,.12)` }}>
{label}
      </span>
      <span className="absolute left-[24%] top-[16%] size-1.5 rounded-full bg-deep" /><span className="absolute right-[24%] top-[16%] size-1.5 rounded-full bg-deep" />
    </span>
  )
}

/** A tiny seesaw showing one result. */
export function TiltIcon({ out, size = 28 }: { out: Out; size?: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden="true">
      <path d="M20 26V8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <g transform={`rotate(${out * -16} 20 8)`}><path d="M4 8h32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><circle cx="4" cy="12" r="3.5" fill="currentColor" /><circle cx="36" cy="12" r="3.5" fill="currentColor" /></g>
    </svg>
  )
}

/**
 * The playground seesaw: its two ends (the children) on an orange beam over a
 * violet fulcrum. `angle` tilts it; while Pi decides it wobbles for `decideMs`.
 */
export function Seesaw({ angle, deciding, decideMs, children }: { angle: number; deciding: boolean; decideMs: number; children: ReactNode }) {
  return (
    <div className="relative mx-auto mt-3 h-[178px] w-[320px] max-w-full">
      <motion.div className="absolute bottom-[26px] left-0 h-[150px] w-full" style={{ originY: 1 }}
        animate={deciding ? { rotate: [0, -3, 3, -1, 0] } : { rotate: angle }}
        transition={deciding ? { duration: decideMs / 1000 } : { type: 'spring', stiffness: 140, damping: 11 }}>
        {children}
        <div className="absolute bottom-0 h-3.5 w-full rounded-full" style={{ background: 'linear-gradient(#ffa76b, #d6702e)', boxShadow: '0 3px 0 rgba(0,0,0,.15)' }} />
      </motion.div>
      <div className="absolute bottom-0 left-1/2 h-0 w-0 -translate-x-1/2" style={{ borderLeft: '22px solid transparent', borderRight: '22px solid transparent', borderBottom: '30px solid var(--color-violet)' }} />
    </div>
  )
}

/** One end of the seesaw: its name, how many coins are on it, and the coins. `here` lights it as a place to put the picked-up coin. */
export function SeesawEnd({ ref, side, n, here, onClick, still, children }: {
  ref?: Ref<HTMLDivElement>; side: Side; n: number; here: boolean; onClick?: () => void; still?: boolean; children: ReactNode
}) {
  return (
    <div ref={ref} onClick={onClick}
      className={`absolute bottom-[14px] flex min-h-[88px] w-[136px] flex-col rounded-2xl border-2 border-dashed p-1.5 transition-colors ${side === 'L' ? 'left-0' : 'right-0'} ${here ? 'cursor-pointer border-violet bg-violet/10' : 'border-line bg-card/60'}`}>
      <div className="flex items-baseline justify-between px-1 text-[11px] font-extrabold tracking-wider text-muted">
        <span>{side === 'L' ? 'LEFT' : 'RIGHT'}</span>
        <motion.span key={n} initial={still ? false : { scale: 1.5 }} animate={{ scale: 1 }} className="num font-display text-lg text-ink">{n}</motion.span>
      </div>
      <div className="flex flex-1 flex-wrap-reverse content-start justify-center gap-0.5">
        {children}
      </div>
    </div>
  )
}

/** The "Put 3 here" pill inside a lit end of the seesaw. */
export function PutHere({ label, onClick }: { label: string; onClick?: (e: MouseEvent<HTMLButtonElement>) => void }) {
  return <button type="button" onClick={onClick} className="self-center rounded-full bg-violet px-2 py-0.5 text-[11px] font-black text-white">{label}</button>
}

/** The coin tray under the seesaw. `hot` lights it as a place to put a coin back; `head` is its label row, `foot` what sits under the coins. */
export function Tray({ ref, hot, onClick, head, foot, children }: {
  ref?: Ref<HTMLDivElement>; hot: boolean; onClick?: () => void; head?: ReactNode; foot?: ReactNode; children: ReactNode
}) {
  return (
    <div ref={ref} onClick={onClick}
      className={`mt-2 rounded-2xl border-2 border-dashed p-2.5 transition-colors ${hot ? 'cursor-pointer border-violet bg-violet/10' : 'border-transparent bg-soft'}`}>
      {head}
      <div className="flex flex-wrap justify-center gap-1.5">
        {children}
      </div>
      {foot}
    </div>
  )
}

/** The empty spot a coin leaves in the tray while it is on the seesaw. */
export function TraySpot() {
  return <span className="size-[34px] rounded-full border-2 border-dashed border-line" />
}

/**
 * One of the three paths: a result, a bar and how many possibilities it would
 * leave (`k`, null before the ends match). `isMost` marks Pi's pick; `hit` rings
 * the result the seesaw just showed.
 */
export function PathCard({ out, k, whole, isMost, hit, still }: { out: Out; k: number | null; whole: number; isMost: boolean; hit: boolean; still?: boolean }) {
  return (
    <motion.div animate={hit && !still ? { scale: [1, 1.08, 1] } : { scale: 1 }}
      className="flex flex-col items-center gap-1 rounded-2xl bg-card p-2 text-center"
      style={{ boxShadow: hit ? `0 0 0 3px ${PICK}, 0 4px 0 var(--color-side)` : '0 4px 0 var(--color-side)' }}>
      <span className="text-violet"><TiltIcon out={out} size={30} /></span>
      <span className="text-[11px] font-extrabold text-muted">{PATH_LABEL[out]}</span>
      <div className="h-2 w-full overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full" style={{ background: isMost ? PICK : '#c9b8ff' }} initial={still ? false : undefined} animate={{ width: `${((k ?? 0) / whole) * 100}%` }} />
      </div>
      <span className="num font-display text-xl font-bold">{k ?? '–'}</span>
      {isMost && <span className="text-[10px] font-black text-violet">Pi's pick</span>}
    </motion.div>
  )
}
