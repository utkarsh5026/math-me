import type { ComponentProps, ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import Mascot from './Mascot'
import { Icon } from './icons'
import { HEARTS, type Pair } from '../lib/keys'

/**
 * Keys' pieces, shared by the page and its How to play: key tags that flip
 * between their number and their picture, padlocks whose shackle lifts, the
 * tray that adds two keys up against a lock, hearts, and Pi's speech bubble.
 * The rules live in src/lib/keys.ts.
 */

/** Each key's picture, kept when it is face down, and its colour. */
export const LOOKS: { shape: Shape; tone: Tone }[] = [
  { shape: 'star', tone: 'sun' }, { shape: 'heart', tone: 'pink' }, { shape: 'moon', tone: 'violet' }, { shape: 'drop', tone: 'sky' },
  { shape: 'diamond', tone: 'mint' }, { shape: 'triangle', tone: 'orange' }, { shape: 'circle', tone: 'lime' },
]
type Shape = 'star' | 'heart' | 'moon' | 'drop' | 'diamond' | 'triangle' | 'circle'
const look = (i: number) => LOOKS[i % LOOKS.length]

export function ShapeIcon({ shape, size, fill }: { shape: Shape; size: number; fill: string }) {
  const p = { fill, stroke: 'rgb(42 31 92 / .35)', strokeWidth: 1.2, strokeLinejoin: 'round' as const }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="block">
      {shape === 'star' && <polygon {...p} points="12,2.8 14.7,8.6 21,9.3 16.3,13.6 17.6,19.9 12,16.7 6.4,19.9 7.7,13.6 3,9.3 9.3,8.6" />}
      {shape === 'heart' && <path {...p} d="M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z" />}
      {shape === 'moon' && <path {...p} d="M15.5 3.2a8.8 8.8 0 1 0 5.3 13.5A7.2 7.2 0 0 1 15.5 3.2z" />}
      {shape === 'drop' && <path {...p} d="M12 2.8c4.3 5.2 6.5 8.6 6.5 11.7a6.5 6.5 0 0 1-13 0c0-3.1 2.2-6.5 6.5-11.7z" />}
      {shape === 'diamond' && <polygon {...p} points="12,2.5 20.5,12 12,21.5 3.5,12" />}
      {shape === 'triangle' && <polygon {...p} points="12,3.5 21,19.5 3,19.5" />}
      {shape === 'circle' && <circle {...p} cx="12" cy="12" r="8" />}
    </svg>
  )
}

export type KeyState = 'idle' | 'picked' | 'good' | 'bad' | 'worn' | 'trouble'

/** A key tag: its number face up, its picture face down, and a pip for each use left. */
export function KeyTag({ i, value, up, uses, state, onClick, size = 'md', still = false }: {
  i: number; value: number; up: boolean; uses: number; state: KeyState; onClick?: () => void; size?: 'sm' | 'md'; still?: boolean
}) {
  const { shape, tone } = look(i)
  const [face, side, ink] = PALETTE[tone]
  const worn = state === 'worn'
  const h = size === 'sm' ? 'h-14' : 'h-[clamp(62px,10dvh,86px)]'
  const ring = state === 'picked' ? '0 0 0 4px var(--color-violet)' : state === 'good' ? '0 0 0 4px var(--color-mint)' : state === 'bad' || state === 'trouble' ? '0 0 0 4px var(--color-coral)' : ''
  const body = (
    <motion.div className="relative w-full" style={{ perspective: 500 }} initial={false}
      animate={{ y: state === 'picked' ? -7 : 0, rotate: worn ? -7 : 0, opacity: worn ? 0.4 : 1, x: state === 'bad' ? [0, -6, 6, -4, 4, 0] : 0 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30, x: { type: 'tween', duration: 0.3 } }}>
      <motion.div className={`relative w-full ${h}`} style={{ transformStyle: 'preserve-3d' }} initial={false}
        animate={{ rotateY: up ? 0 : 180 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 24 }}>
        {[true, false].map(front => (
          <div key={String(front)} className="absolute inset-0 grid place-items-center rounded-2xl"
            style={{
              background: worn ? 'var(--color-soft)' : face, boxShadow: `0 5px 0 ${worn ? 'var(--color-line)' : side}${ring ? ', ' + ring : ''}`,
              backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: front ? undefined : 'rotateY(180deg)',
            }}>
            {/* The tag's hole, so it reads as a key tag. */}
            <span className="absolute left-1/2 top-1.5 size-2.5 -translate-x-1/2 rounded-full bg-bg" />
            {front
              ? <>
                  <span className="num pt-1.5 font-display font-bold leading-none" style={{ color: worn ? 'var(--color-muted)' : ink, fontSize: size === 'sm' ? 24 : 'clamp(26px,4.4dvh,36px)' }}>{value}</span>
                  <span className="absolute bottom-1 right-1.5"><ShapeIcon shape={shape} size={size === 'sm' ? 12 : 15} fill="#fff" /></span>
                </>
              : <span className="pt-1.5"><ShapeIcon shape={shape} size={size === 'sm' ? 26 : 34} fill={worn ? 'var(--color-line)' : '#fff'} /></span>}
          </div>
        ))}
      </motion.div>
      <div className="mt-2.5 flex justify-center gap-1" aria-hidden>
        {[0, 1].map(u => (
          <motion.span key={u} className="block size-2.5 rounded-full" initial={false} style={{ background: u < uses ? '#ffc83d' : 'var(--color-line)' }}
            animate={{ scale: u < uses ? 1 : 0.7 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} />
        ))}
      </div>
    </motion.div>
  )
  const label = `${shape} key${up ? `, ${value}` : ''}, ${uses === 0 ? 'worn out' : uses === 1 ? 'one use left' : 'two uses left'}`
  return onClick
    ? <button type="button" onClick={onClick} disabled={worn} aria-pressed={state === 'picked'} aria-label={label} className="block w-full">{body}</button>
    : <div aria-label={label}>{body}</div>
}

export type LockState = 'shut' | 'sel' | 'open' | 'trouble'

/** A padlock with the number its two keys must add up to. Its shackle lifts when it opens. */
export function Lock({ target, state, onClick, size = 'md', shake = 0 }: { target: number; state: LockState; onClick?: () => void; size?: 'sm' | 'md'; shake?: number }) {
  const open = state === 'open'
  const [face, side, ink] = state === 'sel' ? PALETTE.sun : open ? PALETTE.mint : state === 'trouble' ? PALETTE.coral : PALETTE.white
  const w = size === 'sm' ? 54 : 64
  const body = (
    <motion.div key={shake} className="flex flex-col items-center" style={{ width: w }}
      animate={shake ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }} transition={{ duration: 0.32 }}>
      <svg width={w * 0.62} height={w * 0.42} viewBox="0 0 40 27" aria-hidden className="overflow-visible">
        <motion.path d="M9 27V15a11 11 0 0 1 22 0v12" fill="none" strokeWidth={6} strokeLinecap="round"
          stroke={open ? 'var(--color-mint-d)' : state === 'sel' ? 'var(--color-sun-d)' : 'var(--color-muted)'}
          initial={false} animate={open ? { y: -7, rotate: -28, x: -3 } : { y: 0, rotate: 0, x: 0 }}
          style={{ originX: '31px', originY: '27px' }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} />
      </svg>
      <motion.div className="-mt-0.5 grid w-full place-items-center rounded-2xl" initial={false}
        animate={{ scale: state === 'sel' ? 1.06 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
        style={{ height: size === 'sm' ? 40 : 'clamp(44px,6.6dvh,54px)', background: face, boxShadow: `0 4px 0 ${side}`, border: state === 'shut' ? '2px solid var(--color-line)' : undefined }}>
        {open
          ? <Icon name="check" size={size === 'sm' ? 22 : 26} weight={3} style={{ color: ink }} />
          : <span className="num font-display font-bold leading-none" style={{ color: ink, fontSize: size === 'sm' ? 22 : 'clamp(22px,3.4dvh,28px)' }}>{target}</span>}
      </motion.div>
    </motion.div>
  )
  return onClick && !open
    ? <button type="button" onClick={onClick} aria-pressed={state === 'sel'} aria-label={`Lock ${target}`}>{body}</button>
    : <div aria-label={`Lock ${target}${open ? ', open' : ''}`}>{body}</div>
}

/** A key named inline in text: its picture, and its number when shown. */
export function K({ i, keys, show }: { i: number; keys: readonly number[]; show?: boolean }) {
  const { shape, tone } = look(i)
  const [face, side, ink] = PALETTE[tone]
  return (
    <span className="mx-0.5 inline-flex translate-y-[3px] items-center gap-0.5 rounded-lg px-1 align-baseline leading-none" style={{ background: face, boxShadow: `0 2px 0 ${side}`, color: ink }}>
      <ShapeIcon shape={shape} size={14} fill="#fff" />
      {show && <b className="num font-display text-[15px]">{keys[i]}</b>}
    </span>
  )
}

export function Hearts({ n, of = HEARTS }: { n: number; of?: number }) {
  return (
    <div className="flex gap-1" aria-label={`${n} hearts left`}>
      {Array.from({ length: of }, (_, i) => (
        <motion.span key={i} initial={false} animate={{ scale: i < n ? 1 : 0.8, opacity: i < n ? 1 : 0.35 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
          <Icon name="heart" size={22} weight={2} style={{ fill: i < n ? '#ff6b6b' : 'transparent', color: i < n ? '#d64545' : 'var(--color-line)' }} />
        </motion.span>
      ))}
    </div>
  )
}

/** Pi with a speech bubble beside it. */
export function PiSays({ pi, size = 54, children }: { pi: Pick<ComponentProps<typeof Mascot>, 'mood' | 'play' | 'rest'>; size?: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Mascot {...pi} size={size} />
      <div className="relative min-h-12 flex-1 rounded-2xl bg-card px-3 py-2 font-semibold leading-snug text-body shadow-[0_3px_0_var(--color-side)]" aria-live="polite">
        <span className="absolute -left-1.5 top-1/2 size-3 -translate-y-1/2 rotate-45 bg-card" />
        <div className="relative">{children}</div>
      </div>
    </div>
  )
}

/** Two keys just tried on a lock: what they add up to, and whether it opened. */
export type Flash = { pair: Pair; sum: number; ok: boolean }

/** The two keys you're trying, and what they add up to against the chosen lock. */
export function Tray({ keys, picks, flash, target }: { keys: readonly number[]; picks: readonly number[]; flash: Flash | null; target: number | null }) {
  const slot = (k: number | undefined) => {
    if (k === undefined) return <span className="grid size-11 place-items-center rounded-xl border-2 border-dashed border-line font-display text-xl font-bold text-muted">?</span>
    const { shape, tone } = look(k)
    const [face, side, ink] = PALETTE[tone]
    return (
      <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}
        className="grid size-11 place-items-center rounded-xl" style={{ background: face, boxShadow: `0 3px 0 ${side}`, color: ink }}>
        {flash ? <b className="num font-display text-xl">{keys[k]}</b> : <ShapeIcon shape={shape} size={22} fill="#fff" />}
      </motion.span>
    )
  }
  const shown = flash ? flash.pair : picks
  return (
    <div className="flex items-center justify-center gap-2 font-display text-2xl font-bold text-muted">
      {slot(shown[0])}<span>+</span>{slot(shown[1])}<span>=</span>
      {flash && !flash.ok
        ? <span className="flex items-center gap-1.5">
            <span className="num text-bad line-through decoration-2">{flash.sum}</span>
            <span className="rounded-full bg-coral px-2 py-0.5 text-sm text-white">{flash.sum > (target ?? 0) ? 'too high' : 'too low'}</span>
          </span>
        : <span className={`num ${flash?.ok ? 'text-mint-d' : 'text-ink'}`}>{target ?? ''}</span>}
    </div>
  )
}
