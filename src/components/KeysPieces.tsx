import type { ComponentProps, ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import Mascot from './Mascot'
import { Icon } from './icons'
import { HEARTS } from '../lib/keys'

/**
 * Keys' pieces, shared by the page and its How to play: key tags that flip
 * between their number and their picture, hearts, and Pi's speech bubbles. The
 * door is drawn in keysArt.ts and staged by keysShow.ts. The rules live in
 * src/lib/keys.ts.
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

/** A key for somebody who listens: its number only while it is face up. */
export const keyLabel = (i: number, value: number | null, uses: number) => `${look(i).shape} key${value === null ? '' : `, ${value}`}, ${uses === 0 ? 'worn out' : uses === 1 ? 'one use left' : 'two uses left'}`

/** A key tag: its number face up, its picture face down, and a pip for each use left. It turns over and nothing else: where each one is has to be remembered, so it never moves. */
export function KeyTag({ i, value, up, uses, state, onClick, size = 'md', still = false }: {
  i: number; value: number; up: boolean; uses: number; state: KeyState; onClick?: () => void; size?: 'sm' | 'md'; still?: boolean
}) {
  const { shape, tone } = look(i)
  const [face, side, ink] = PALETTE[tone]
  const worn = state === 'worn'
  const h = size === 'sm' ? 'h-14' : 'h-[clamp(54px,8.6dvh,84px)]'
  const ring = state === 'picked' ? '0 0 0 4px var(--color-violet)' : state === 'good' ? '0 0 0 4px var(--color-mint)' : state === 'bad' || state === 'trouble' ? '0 0 0 4px var(--color-coral)' : ''
  const body = (
    <motion.div className="relative w-full" style={{ perspective: 500 }} initial={false}
      animate={{ opacity: worn ? 0.4 : 1 }}>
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
                  <span className="num pt-1.5 font-display font-bold leading-none" style={{ color: worn ? 'var(--color-muted)' : ink, fontSize: size === 'sm' ? 24 : 'clamp(26px,4.2dvh,36px)' }}>{value}</span>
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
  const label = keyLabel(i, up ? value : null, uses)
  return onClick
    ? <button type="button" onClick={onClick} aria-disabled={worn} aria-pressed={state === 'picked'} aria-label={label} className="block w-full">{body}</button>
    : <div aria-label={label}>{body}</div>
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

/** What Pi says from the hall above it: a bubble whose tail points up at Pi. */
export function HallSays({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-12 rounded-2xl bg-card px-3 py-2 font-semibold leading-snug text-body shadow-[0_3px_0_var(--color-side)]" aria-live="polite">
      <span className="absolute -top-1.5 left-10 size-3 rotate-45 bg-card" />
      <div className="relative">{children}</div>
    </div>
  )
}
