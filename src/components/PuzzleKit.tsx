import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, Chip, Segmented, type Tone } from './ui'
import { Icon } from './icons'
import type { CelebrateProps } from './Celebrate'
import { CAPPED_STARS, HINT_STEPS, hintLabel, parVerdict } from '../lib/puzzle'

/**
 * The shared puzzle kit's UI: the pieces every par-scored puzzle had its own
 * copy of. The scoring rules behind them live in src/lib/puzzle.ts.
 */

/**
 * The strip above a puzzle: the level picker, a line about the level (size,
 * par range, "some can't be done") and a button for a fresh board.
 */
export function LevelBar<L extends string>({ levels, level, onLevel, info, newLabel = 'New board', onNew, tone = 'sky', className = 'mb-3', tight }: {
  levels: readonly L[]; level: L; onLevel: (l: L) => void
  info: ReactNode; newLabel?: string; onNew: () => void; tone?: Tone; className?: string; tight?: boolean
}) {
  return <>
    <div className="mb-2 flex justify-center"><Segmented tight={tight} value={level} onChange={onLevel} options={levels.map(l => ({ v: l, label: l }))} /></div>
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

/**
 * The hint ladder's button: a tap for each of the two free steps, then press
 * and hold for the last, which gives a move away and caps the stars. `step` is
 * how many hints are open and `unit` the thing to do once before they start
 * ("roll", "flip"). `again` replaces the last step's words and keeps it on
 * offer, for a puzzle where Pi plays the move and can play the next one too.
 * The page decides what each step shows; the rules are in src/lib/puzzle.ts.
 */
export function HintBtn({ step, ready, unit, onHint, disabled, again, className = '' }: {
  step: number; ready: boolean; unit: string; onHint: () => void; disabled?: boolean; again?: string; className?: string
}) {
  const off = disabled || (!ready && step === 0)
  if (step === HINT_STEPS - 1 || (again && step >= HINT_STEPS)) return <div className={`flex min-w-0 ${className}`}><HoldBtn onDone={onHint} disabled={off}>{again ?? hintLabel(step, ready, unit)}</HoldBtn></div>
  return (
    <Btn tone="white" depth={5} className={`px-3 text-base leading-tight ${className}`} disabled={off || step >= HINT_STEPS} onClick={onHint}>
      <Icon name="lightbulb" size={18} className="mr-1 inline" />{hintLabel(step, ready, unit)}
    </Btn>
  )
}

/** A finished try at a board: its stars, the XP that result is worth, and whether the player has seen the whole solution. */
interface Try { stars: number; xp: number; seen?: boolean }
export interface Retry {
  /** The most stars from earlier tries at this board, or null on the first try. */
  stars: number | null
  /** The XP this board has paid so far (`paid` in completeOther), undefined on the first try. */
  paid?: number
  /** The player has seen the whole solution of this board, so stars are capped. */
  seen: boolean
  again: (last: Try) => void
}

/** Retry for the third star: remembers how earlier tries at `board` went (forgotten when another board is dealt); `restart` puts the board back to its start. */
export function useRetry(board: object, restart: () => void): Retry {
  const [kept, setKept] = useState<null | { board: object; stars: number; xp: number; seen: boolean }>(null)
  const mine = kept?.board === board ? kept : null
  return {
    stars: mine?.stars ?? null, paid: mine?.xp, seen: mine?.seen ?? false,
    again: t => {
      setKept({ board, stars: Math.max(t.stars, mine?.stars ?? 0), xp: Math.max(t.xp, mine?.xp ?? 0), seen: !!t.seen || !!mine?.seen })
      restart()
    },
  }
}

/** What a board scored against par adds to its results screen: spread over Celebrate's props, after the puzzle's own words. Without `retry` (a board whose secret is out) there is only the near miss. */
export function parResult(t: Try & { moves: number; par: number | null; unit: string }, retry?: Retry, retryLabel?: string): Partial<Pick<CelebrateProps, 'headline' | 'sub' | 'mood' | 'party' | 'nailed' | 'onRetry' | 'retryLabel'>> {
  const v = parVerdict({ ...t, seen: !!t.seen || !!retry?.seen, before: retry?.stars ?? null })
  return {
    ...(v.headline ? { headline: v.headline } : {}),
    ...(v.sub && (retry || v.headline) ? { sub: v.sub } : {}),
    ...(v.nailed ? { mood: 'party', party: true, nailed: true } : {}),
    ...(v.canRetry && retry ? { onRetry: () => retry.again(t), ...(retryLabel ? { retryLabel } : {}) } : {}),
  }
}

/** Keeps a solution off the results screen until it's asked for, because seeing it caps a retry at 2 stars. */
export function PiWay({ hidden, onShow, label = "See Pi's way", children }: { hidden: boolean; onShow: () => void; label?: string; children: ReactNode }) {
  if (!hidden) return <>{children}</>
  return (
    <Card className="text-center">
      <Btn tone="white" depth={4} className="w-full text-base" onClick={onShow}><Icon name="lightbulb" size={18} className="mr-1.5 inline" />{label}</Btn>
      <p className="mt-2 text-sm font-bold text-muted">After that, a retry of this board counts for {CAPPED_STARS} stars at most.</p>
    </Card>
  )
}
