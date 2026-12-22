import { animate, motion, useMotionValue, useTransform, type HTMLMotionProps } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from './icons'
import { sfx } from '../lib/sound'

/** Each colour: face, the darker "side" that makes it look 3D, and the text colour on it. */
export const PALETTE = {
  violet: ['#7b61ff', '#4a2fc4', '#ffffff'],
  mint: ['#22c493', '#138a66', '#0b3d2e'],
  sun: ['#ffc83d', '#d99a00', '#4a2c00'],
  pink: ['#ff8fb8', '#d65a8a', '#5c0f30'],
  sky: ['#6fd3ff', '#2a9fd6', '#063a52'],
  lime: ['#b8f28c', '#7cc24a', '#244a08'],
  orange: ['#ffa76b', '#d6702e', '#5c2400'],
  lilac: ['#c9b8ff', '#9a85e6', '#2a1f5c'],
  coral: ['#ff6b6b', '#d64545', '#ffffff'],
  white: ['var(--color-card)', 'var(--color-side)', 'var(--color-ink)'],
} as const
export type Tone = keyof typeof PALETTE

type BtnProps = Omit<HTMLMotionProps<'button'>, 'children'> & { tone?: Tone; depth?: number; children?: ReactNode; silent?: boolean }

/** A chunky button that physically "presses down" when tapped. */
export function Btn({ tone = 'violet', depth = 6, className = '', style, children, onClick, silent, disabled, ...rest }: BtnProps) {
  const [face, side, text] = PALETTE[tone]
  return (
    <motion.button
      {...rest}
      disabled={disabled}
      onClick={e => { if (!silent) sfx.tap(); onClick?.(e) }}
      whileTap={disabled ? undefined : { y: depth - 1, boxShadow: `0 1px 0 ${side}` }}
      whileHover={disabled ? undefined : { y: -1 }}
      transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      className={`font-display font-bold rounded-2xl px-5 py-3.5 text-lg disabled:opacity-50 ${className}`}
      style={{ background: face, color: text, boxShadow: `0 ${depth}px 0 ${side}`, border: tone === 'white' ? '2px solid var(--color-line)' : undefined, ...style }}
    >
      {children}
    </motion.button>
  )
}

/** Same look as Btn, as a router link. */
export function BtnLink({ to, tone = 'violet', className = '', children }: { to: string; tone?: Tone; className?: string; children: ReactNode }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <motion.div whileTap={{ y: 5 }} whileHover={{ y: -1 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }} className="rounded-2xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
      <Link to={to} onClick={() => sfx.tap()} className={`block rounded-2xl px-5 py-3.5 text-center font-display text-lg font-bold ${className}`} style={{ background: face, color: text }}>{children}</Link>
    </motion.div>
  )
}

export function Card({ children, className = '', tone }: { children: ReactNode; className?: string; tone?: Tone }) {
  const [face, side] = tone ? PALETTE[tone] : ['var(--color-card)', 'var(--color-side)']
  // A candy face stays bright in both themes, so its text must not follow the page's ink (light in dark mode).
  const ink = tone && !/\btext-(white|\[)/.test(className) ? 'text-deep ' : ''
  return <div className={`${ink}rounded-3xl p-5 ${className}`} style={{ background: face, boxShadow: `0 5px 0 ${side}` }}>{children}</div>
}

export function Pill({ icon, color, children, title }: { icon: IconName; color: string; children: ReactNode; title?: string }) {
  return (
    <div title={title} className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-extrabold shadow-[0_3px_0_var(--color-side)]" style={{ color }}>
      <Icon name={icon} size={18} />{children}
    </div>
  )
}

/** A page's back link, title and subtitle. `action` sits at the right of the title (Pour's How to play button). */
export function PageTitle({ title, sub, back = '/', action }: { title: string; sub?: ReactNode; back?: string | false; action?: ReactNode }) {
  return (
    <div className="mb-5">
      {back !== false && (
        <Link to={back} className="mb-2 inline-flex items-center gap-1 rounded-xl py-1 pr-2 text-sm font-extrabold text-muted hover:text-ink">
          <Icon name="back" size={18} />Back
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold leading-tight">{title}</h1>
          {sub && <p className="mt-1 font-semibold text-muted">{sub}</p>}
        </div>
        {action}
      </div>
    </div>
  )
}

export function Chip({ on, onClick, children, tone = 'violet' }: { on: boolean; onClick: () => void; children: ReactNode; tone?: Tone }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <motion.button type="button" onClick={() => { sfx.tap(); onClick() }} aria-pressed={on} whileTap={{ scale: 0.92 }}
      className="rounded-2xl px-3.5 py-2 font-display font-semibold transition-colors"
      style={on ? { background: face, color: text, boxShadow: `0 4px 0 ${side}` } : { background: 'var(--color-card)', color: 'var(--color-muted)', boxShadow: '0 4px 0 var(--color-side)' }}>
      {children}
    </motion.button>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange, tight = options.length > 5 }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; tight?: boolean }) {
  return (
    // Many options (Pour has seven) wrap onto a second row and sit a little tighter, so the bar fits a phone.
    <div className="relative inline-flex max-w-full flex-wrap justify-center rounded-2xl bg-card p-1 shadow-[0_4px_0_var(--color-side)]">
      {options.map(o => (
        <button key={String(o.v)} type="button" onClick={() => { sfx.tap(); onChange(o.v) }} aria-pressed={o.v === value}
          className={`relative z-10 rounded-xl ${tight ? 'px-2.5' : 'px-3.5'} py-2 font-display font-semibold transition-colors ${o.v === value ? 'text-white' : 'text-muted hover:text-ink'}`}>
          {o.v === value && <motion.span layoutId={`seg-${options.map(x => x.v).join()}`} className="absolute inset-0 -z-10 rounded-xl bg-violet" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A coloured stat tile: label band on top, white value box below. */
export function Tile({ label, tone, children }: { label: string; tone: Tone; children: ReactNode }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 5px 0 ${side}` }}>
      <div className="px-1 py-1.5 text-[11px] font-extrabold tracking-wider" style={{ color: text }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-2.5 text-2xl font-bold" style={{ color: `light-dark(${side}, ${face})` }}>{children}</div>
    </div>
  )
}

export function Ring({ value, size = 74, stroke = 9, color = '#ffc83d', track = '#5a3fe0', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, value))) }}
          transition={{ type: 'spring', stiffness: 60, damping: 15 }} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}

/** A number that counts up from `from` to `to` when it appears. */
export function CountUp({ to, from = 0, duration = 1.1, format = (n: number) => Math.round(n).toLocaleString() }: { to: number; from?: number; duration?: number; format?: (n: number) => string }) {
  const mv = useMotionValue(from)
  const text = useTransform(mv, v => format(v))
  useEffect(() => { const c = animate(mv, to, { duration, ease: [0.2, 0.8, 0.2, 1] }); return () => c.stop() }, [to, duration, mv])
  return <motion.span>{text}</motion.span>
}
