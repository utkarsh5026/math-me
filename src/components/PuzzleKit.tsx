import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Chip, Segmented, type Tone } from './ui'

/**
 * The shared puzzle kit's UI: the pieces every par-scored puzzle had its own
 * copy of. The scoring rules behind them live in src/lib/puzzle.ts.
 */

/**
 * The strip above a puzzle: the level picker, a line about the level (size,
 * par range, "some can't be done") and a button for a fresh board.
 */
export function LevelBar<L extends string>({ levels, level, onLevel, info, newLabel = 'New board', onNew, tone = 'sky', className = 'mb-3' }: {
  levels: readonly L[]; level: L; onLevel: (l: L) => void
  info: ReactNode; newLabel?: string; onNew: () => void; tone?: Tone; className?: string
}) {
  return <>
    <div className="mb-2 flex justify-center"><Segmented value={level} onChange={onLevel} options={levels.map(l => ({ v: l, label: l }))} /></div>
    <div className={`${className} flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-muted`}>
      {info}
      <Chip on={false} tone={tone} onClick={onNew}><span className="whitespace-nowrap">{newLabel}</span></Chip>
    </div>
  </>
}

/**
 * "Can't be done": the app's signature answer. The same everywhere: a right
 * claim plays the puzzle's reveal; a wrong one keeps the board going with the
 * stars capped (see wrongClaimMsg in src/lib/puzzle.ts), and the button is
 * spent so the claim can't be guessed twice.
 */
export function CantBtn({ onClick, disabled, className = '' }: { onClick: () => void; disabled?: boolean; className?: string }) {
  return <Btn tone="coral" depth={5} className={`px-3 text-base leading-tight ${className}`} disabled={disabled} onClick={onClick}>Can't be done</Btn>
}

/** Press and hold, so a hint that costs something is never taken by accident. */
export function HoldBtn({ onDone, disabled, children }: { onDone: () => void; disabled?: boolean; children: ReactNode }) {
  const [held, setHeld] = useState(false)
  const t = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(t.current), [])
  const start = () => { if (disabled) return; setHeld(true); t.current = window.setTimeout(() => { setHeld(false); onDone() }, 800) }
  const stop = () => { setHeld(false); clearTimeout(t.current) }
  return (
    <button type="button" disabled={disabled} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !held) { e.preventDefault(); start() } }} onKeyUp={stop}
      className="relative min-h-11 flex-1 touch-none overflow-hidden rounded-2xl bg-sun px-3 py-2.5 font-display font-bold text-deep shadow-[0_5px_0_#d99a00] disabled:opacity-50">
      <motion.span className="absolute inset-y-0 left-0 bg-white/50" initial={false} animate={{ width: held ? '100%' : '0%' }} transition={{ duration: held ? 0.8 : 0.1, ease: 'linear' }} />
      <span className="relative">{children}</span>
    </button>
  )
}
